// Shared helpers for the Pages Functions (no routes are created from this file).
//
// Storage: a Cloudflare D1 database bound to the Pages project as "DB".
// Tables are created automatically on first use, and seeded with the two
// properties and some example prices that can be changed from /admin.

export const PROPERTIES = {
  "casa-bella": { name: "Casa Bella", minNights: 3, defaultPrice: 95 },
  "villa-azzurra": { name: "Villa Azzurra", minNights: 3, defaultPrice: 70 },
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS properties (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     min_nights INTEGER NOT NULL DEFAULT 1,
     currency TEXT NOT NULL DEFAULT 'EUR'
   )`,
  `CREATE TABLE IF NOT EXISTS seasons (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     property TEXT NOT NULL,
     start_date TEXT NOT NULL,
     end_date TEXT NOT NULL,
     price REAL NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS blocks (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     property TEXT NOT NULL,
     checkin TEXT NOT NULL,
     checkout TEXT NOT NULL,
     note TEXT,
     request_id INTEGER,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE TABLE IF NOT EXISTS requests (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     property TEXT NOT NULL,
     checkin TEXT NOT NULL,
     checkout TEXT NOT NULL,
     nights INTEGER NOT NULL,
     total REAL NOT NULL,
     currency TEXT NOT NULL DEFAULT 'EUR',
     name TEXT NOT NULL,
     email TEXT NOT NULL,
     phone TEXT,
     guests TEXT,
     message TEXT,
     lang TEXT,
     status TEXT NOT NULL DEFAULT 'pending',
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT,
     email_type TEXT,
     email_sent_at TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS messages (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     email TEXT NOT NULL,
     phone TEXT,
     message TEXT NOT NULL,
     lang TEXT,
     is_read INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE TABLE IF NOT EXISTS photos (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     property TEXT NOT NULL,
     position INTEGER NOT NULL DEFAULT 0,
     mime TEXT NOT NULL,
     data TEXT NOT NULL,
     width INTEGER,
     height INTEGER,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE INDEX IF NOT EXISTS idx_photos_property ON photos(property, position)`,
  `CREATE INDEX IF NOT EXISTS idx_blocks_property ON blocks(property)`,
  `CREATE INDEX IF NOT EXISTS idx_seasons_property ON seasons(property)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status)`,
];

let schemaReady = false;

export async function getDb(env) {
  if (!env.DB) {
    throw new HttpError(500, "Database not connected: add a D1 binding called DB to this Pages project (see README).");
  }
  if (!schemaReady) {
    await env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql)));
    // Columns added after the first version; ignore "duplicate column" errors.
    for (const sql of [
      "ALTER TABLE messages ADD COLUMN phone TEXT",
      "ALTER TABLE requests ADD COLUMN email_type TEXT",
      "ALTER TABLE requests ADD COLUMN email_sent_at TEXT",
    ]) {
      try { await env.DB.prepare(sql).run(); } catch (e) { /* already there */ }
    }
    const { results } = await env.DB.prepare("SELECT id FROM properties").all();
    const existing = new Set(results.map((r) => r.id));
    const year = new Date().getUTCFullYear();
    const seed = [];
    for (const [id, p] of Object.entries(PROPERTIES)) {
      if (existing.has(id)) continue;
      seed.push(env.DB.prepare("INSERT INTO properties (id, name, min_nights) VALUES (?, ?, ?)").bind(id, p.name, p.minNights));
      // One example price covering this year and next; change it in /admin.
      seed.push(
        env.DB.prepare("INSERT INTO seasons (property, start_date, end_date, price) VALUES (?, ?, ?, ?)")
          .bind(id, `${year}-01-01`, `${year + 1}-12-31`, p.defaultPrice)
      );
    }
    if (seed.length) await env.DB.batch(seed);
    schemaReady = true;
  }
  return env.DB;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export function handleError(err) {
  const status = err instanceof HttpError ? err.status : 500;
  if (status === 500) console.error(err);
  return json({ error: err.message || "Server error" }, status);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

// ---------- Dates ----------
// All dates are plain "YYYY-MM-DD" strings, compared as strings.
// A stay / block runs from checkin (first night) to checkout (departure day, not a night).

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDate(s) {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}

export function addDays(s, n) {
  const d = new Date(s + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

export function assertProperty(id) {
  if (!PROPERTIES[id]) throw new HttpError(400, "Unknown property");
  return id;
}

// Nightly prices for a stay; returns null for nights with no price set.
export function priceStay(seasons, checkin, checkout) {
  const nights = [];
  for (let d = checkin; d < checkout; d = addDays(d, 1)) {
    const s = seasons.find((x) => d >= x.start_date && d <= x.end_date);
    nights.push(s ? s.price : null);
  }
  return nights;
}

// True if [checkin, checkout) overlaps any block.
export function overlapsBlocks(blocks, checkin, checkout, ignoreId = null) {
  return blocks.some((b) => b.id !== ignoreId && checkin < b.checkout && b.checkin < checkout);
}

export function clean(s, max = 2000) {
  if (s === undefined || s === null) return "";
  return String(s).trim().slice(0, max);
}

// ---------- Settings (key/value, values stored as JSON) ----------

export async function getSetting(db, key, fallback) {
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}

export function setSettingStmt(db, key, value) {
  return db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, JSON.stringify(value));
}
