// Shared helpers for the Pages Functions (no routes are created from this file).
//
// Storage: a Cloudflare D1 database bound to the Pages project as "DB".
// Tables are created automatically on first use. The listings (houses) live in
// the "properties" table and are edited from /admin → Alloggi; the two original
// houses are seeded below with their texts and an example price.

const SEED_LISTINGS = [
  {
    id: "casa-bella", name: "Casa Bella", min_nights: 3, defaultPrice: 95, sort_order: 0,
    adults: 4, children: 2, size_m2: 120, bedrooms: 3, fallback_image: "/images/casa-bella.jpg",
    location_it: "Costa sud, Sardegna", location_en: "South coast, Sardinia",
    highlight_it: "Vista mare", highlight_en: "Sea view",
    teaser_it: "Una casa luminosa e ariosa con una terrazza avvolgente affacciata direttamente sul mare.",
    teaser_en: "A bright, airy home with a wraparound terrace looking straight out to the sea.",
    description_it: "Una casa luminosa e ariosa con una terrazza avvolgente affacciata direttamente sul mare. Lo spazio living si apre su una veranda ombreggiata, ideale per lunghi pranzi dopo la spiaggia. Perfetta per famiglie che desiderano spazio per distendersi.",
    description_en: "A bright, airy home with a wraparound terrace looking straight out to the sea. The living space opens onto a shaded veranda, ideal for long lunches after the beach. Perfect for families who want space to spread out.",
    amenities_it: "Terrazza vista mare\nAria condizionata\nCucina completamente attrezzata\nParcheggio privato\nWi-Fi\nLavatrice",
    amenities_en: "Sea-view terrace\nAir conditioning\nFully equipped kitchen\nPrivate parking\nWi-Fi\nWashing machine",
  },
  {
    id: "villa-azzurra", name: "Villa Azzurra", min_nights: 3, defaultPrice: 70, sort_order: 1,
    adults: 2, children: 2, size_m2: 80, bedrooms: 2, fallback_image: "/images/villa-azzurra.jpg",
    location_it: "Costa nord-ovest, Sardegna", location_en: "North-west coast, Sardinia",
    highlight_it: "Vista giardino", highlight_en: "Garden view",
    teaser_it: "Una villa accogliente tra fichi e lavanda, a pochi passi dal paese.",
    teaser_en: "A cosy villa tucked among fig trees and lavender, a short walk from the village.",
    description_it: "Una villa accogliente tra fichi e lavanda, a pochi passi dal paese. Stanze semplici e confortevoli e un giardino privato la rendono ideale per un soggiorno più tranquillo.",
    description_en: "A cosy villa tucked among fig trees and lavender, a short walk from the village. Simple, comfortable rooms and a private garden make it ideal for a quieter kind of stay.",
    amenities_it: "Giardino privato\nAria condizionata\nCucina completamente attrezzata\nParcheggio gratuito nelle vicinanze\nWi-Fi\nLavatrice",
    amenities_en: "Private garden\nAir conditioning\nFully equipped kitchen\nFree parking nearby\nWi-Fi\nWashing machine",
  },
];

// Editable listing fields (all of them except id/min_nights/currency).
export const LISTING_TEXT_FIELDS = [
  "name", "location_it", "location_en", "highlight_it", "highlight_en", "teaser_it", "teaser_en",
  "description_it", "description_en", "amenities_it", "amenities_en",
  "cin", // Codice Identificativo Nazionale, required by Italian law on every listing
];
export const LISTING_NUMBER_FIELDS = ["adults", "children", "size_m2", "bedrooms"];

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS properties (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     min_nights INTEGER NOT NULL DEFAULT 1,
     currency TEXT NOT NULL DEFAULT 'EUR',
     sort_order INTEGER NOT NULL DEFAULT 0,
     published INTEGER NOT NULL DEFAULT 1,
     adults INTEGER, children INTEGER, size_m2 INTEGER, bedrooms INTEGER,
     fallback_image TEXT,
     location_it TEXT, location_en TEXT, highlight_it TEXT, highlight_en TEXT,
     teaser_it TEXT, teaser_en TEXT, description_it TEXT, description_en TEXT,
     amenities_it TEXT, amenities_en TEXT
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
    throw new HttpError(500, "Database non collegato: aggiungi un collegamento D1 chiamato DB a questo progetto (vedi README).");
  }
  if (!schemaReady) {
    await env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql)));
    // Columns added after the first version; ignore "duplicate column" errors.
    const added = [
      "ALTER TABLE messages ADD COLUMN phone TEXT",
      "ALTER TABLE requests ADD COLUMN email_type TEXT",
      "ALTER TABLE requests ADD COLUMN email_sent_at TEXT",
      "ALTER TABLE properties ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE properties ADD COLUMN published INTEGER NOT NULL DEFAULT 1",
      "ALTER TABLE properties ADD COLUMN fallback_image TEXT",
      ...LISTING_NUMBER_FIELDS.map((f) => `ALTER TABLE properties ADD COLUMN ${f} INTEGER`),
      ...LISTING_TEXT_FIELDS.filter((f) => f !== "name").map((f) => `ALTER TABLE properties ADD COLUMN ${f} TEXT`),
    ];
    for (const sql of added) {
      try { await env.DB.prepare(sql).run(); } catch (e) { /* already there */ }
    }

    const { results } = await env.DB.prepare("SELECT id, location_it FROM properties").all();
    const existing = new Map(results.map((r) => [r.id, r]));
    const year = new Date().getUTCFullYear();
    const fields = ["name", "min_nights", "sort_order", "fallback_image", ...LISTING_NUMBER_FIELDS, ...LISTING_TEXT_FIELDS.filter((f) => f !== "name")];
    const seed = [];
    for (const p of SEED_LISTINGS) {
      const row = existing.get(p.id);
      if (!row) {
        seed.push(env.DB.prepare(`INSERT INTO properties (id, ${fields.join(", ")}) VALUES (?${", ?".repeat(fields.length)})`)
          .bind(p.id, ...fields.map((f) => p[f] ?? null)));
        // One example price covering this year and next; change it in /admin.
        seed.push(env.DB.prepare("INSERT INTO seasons (property, start_date, end_date, price) VALUES (?, ?, ?, ?)")
          .bind(p.id, `${year}-01-01`, `${year + 1}-12-31`, p.defaultPrice));
      } else if (!row.location_it) {
        // House created by an earlier version without texts: fill them in once.
        const f2 = fields.filter((f) => f !== "name" && f !== "min_nights");
        seed.push(env.DB.prepare(`UPDATE properties SET ${f2.map((f) => f + " = ?").join(", ")} WHERE id = ?`)
          .bind(...f2.map((f) => p[f] ?? null), p.id));
      }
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
  return json({ error: err.message || "Errore del server" }, status);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Dati non validi");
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

// Throws unless `id` is an existing listing (and, if publishedOnly, a visible one).
export async function assertProperty(db, id, publishedOnly = false) {
  if (typeof id !== "string" || !id) throw new HttpError(400, "Casa sconosciuta");
  const row = await db.prepare("SELECT id, name, published, min_nights, currency FROM properties WHERE id = ?").bind(id).first();
  if (!row || (publishedOnly && !row.published)) throw new HttpError(404, "Casa sconosciuta");
  return row;
}

export function slugify(name) {
  return String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "casa";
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
