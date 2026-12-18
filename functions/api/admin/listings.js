// Listings (houses) — edited from /admin → Alloggi.
// GET    /api/admin/listings                      → all listings with every field
// POST   /api/admin/listings  { name, ... }       → create (web address made from the name)
// PUT    /api/admin/listings  { id, ...fields }   → update texts / numbers / published
// PATCH  /api/admin/listings  { order: [ids] }    → new order on the website
// DELETE /api/admin/listings?id=...               → delete (only if it has no booking requests)

import {
  getDb, json, handleError, readJson, HttpError, assertProperty, clean, slugify,
  LISTING_TEXT_FIELDS, LISTING_NUMBER_FIELDS,
} from "../../_lib/db.js";

const LIMITS = { cin: 40, name: 80, description_it: 6000, description_en: 6000, amenities_it: 3000, amenities_en: 3000, teaser_it: 300, teaser_en: 300 };

function readFields(body) {
  const out = {};
  for (const f of LISTING_TEXT_FIELDS) if (f in body) out[f] = clean(body[f], LIMITS[f] || 160);
  for (const f of LISTING_NUMBER_FIELDS) {
    if (f in body) {
      const n = body[f] === "" || body[f] === null ? null : parseInt(body[f], 10);
      if (n !== null && (isNaN(n) || n < 0 || n > 10000)) throw new HttpError(400, "Controlla i numeri (ospiti, m², camere)");
      out[f] = n;
    }
  }
  if ("published" in body) out.published = body.published ? 1 : 0;
  if ("name" in out && !out.name) throw new HttpError(400, "Il nome è obbligatorio");
  return out;
}

export async function onRequestGet({ env }) {
  try {
    const db = await getDb(env);
    const [props, counts] = await Promise.all([
      db.prepare("SELECT * FROM properties ORDER BY sort_order, name").all(),
      db.prepare("SELECT property, COUNT(*) AS n FROM requests GROUP BY property").all(),
    ]);
    const n = Object.fromEntries(counts.results.map((c) => [c.property, c.n]));
    return json({ listings: props.results.map((p) => ({ ...p, requests: n[p.id] || 0 })) });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await readJson(request);
    const fields = readFields(body);
    if (!fields.name) throw new HttpError(400, "Il nome è obbligatorio");
    const db = await getDb(env);
    const base = slugify(fields.name);
    let id = base;
    for (let i = 2; await db.prepare("SELECT 1 FROM properties WHERE id = ?").bind(id).first(); i++) id = `${base}-${i}`;
    if (["admin", "api", "en", "photos", "functions"].includes(id)) id = `casa-${id}`;
    const max = await db.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM properties").first();
    const cols = Object.keys(fields);
    await db
      .prepare(`INSERT INTO properties (id, sort_order, min_nights, published, fallback_image${cols.map((c) => ", " + c).join("")})
                VALUES (?, ?, 1, ?, '/images/hero-coast.jpg'${", ?".repeat(cols.length)})`)
      .bind(id, max.m + 1, fields.published ?? 0, ...cols.map((c) => fields[c]))
      .run();
    return json({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const body = await readJson(request);
    const db = await getDb(env);
    const id = (await assertProperty(db, body.id)).id;
    const fields = readFields(body);
    const cols = Object.keys(fields);
    if (!cols.length) return json({ ok: true });
    await db.prepare(`UPDATE properties SET ${cols.map((c) => c + " = ?").join(", ")} WHERE id = ?`)
      .bind(...cols.map((c) => fields[c]), id).run();
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPatch({ request, env }) {
  try {
    const { order } = await readJson(request);
    if (!Array.isArray(order)) throw new HttpError(400, "Ordine mancante");
    const db = await getDb(env);
    await db.batch(order.map((id, i) => db.prepare("UPDATE properties SET sort_order = ? WHERE id = ?").bind(i, String(id))));
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const db = await getDb(env);
    const id = (await assertProperty(db, new URL(request.url).searchParams.get("id"))).id;
    const n = await db.prepare("SELECT COUNT(*) AS n FROM requests WHERE property = ?").bind(id).first();
    if (n.n > 0) {
      throw new HttpError(409, "Questo alloggio ha delle richieste di prenotazione, quindi non si può eliminare. Puoi nasconderlo dal sito togliendo la spunta \"Visibile sul sito\".");
    }
    await db.batch([
      db.prepare("DELETE FROM photos WHERE property = ?").bind(id),
      db.prepare("DELETE FROM seasons WHERE property = ?").bind(id),
      db.prepare("DELETE FROM blocks WHERE property = ?").bind(id),
      db.prepare("DELETE FROM properties WHERE id = ?").bind(id),
    ]);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
