// Dashboard photo management.
// GET    /api/admin/photos                         → { "casa-bella": [{ id, url, width, height }], ... }
// POST   /api/admin/photos?property=..&w=..&h=..   body = the image file (already resized in the browser)
// PUT    /api/admin/photos  { property, order: [id, id, ...] }   → new display order (first = cover)
// DELETE /api/admin/photos?id=...

import { getDb, json, handleError, readJson, HttpError, assertProperty, PROPERTIES } from "../../_lib/db.js";

const MAX_BYTES = 1400000; // keeps each photo safely under D1's 2 MB row limit after encoding
const TYPES = ["image/jpeg", "image/webp", "image/png"];
const MAX_PER_HOUSE = 40;

export async function onRequestGet({ env }) {
  try {
    const db = await getDb(env);
    const { results } = await db.prepare("SELECT id, property, width, height FROM photos ORDER BY position, id").all();
    const out = {};
    for (const id of Object.keys(PROPERTIES)) out[id] = [];
    for (const p of results) if (out[p.property]) out[p.property].push({ id: p.id, url: `/photos/${p.id}`, width: p.width, height: p.height });
    return json(out);
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const url = new URL(request.url);
    const property = assertProperty(url.searchParams.get("property"));
    const mime = (request.headers.get("content-type") || "").split(";")[0].trim();
    if (!TYPES.includes(mime)) throw new HttpError(400, "Please upload a JPG, PNG or WebP photo");
    const buf = new Uint8Array(await request.arrayBuffer());
    if (!buf.length) throw new HttpError(400, "Empty file");
    if (buf.length > MAX_BYTES) throw new HttpError(413, "Photo too large after resizing — try a smaller one");

    const db = await getDb(env);
    const count = await db.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(position), -1) AS last FROM photos WHERE property = ?").bind(property).first();
    if (count.n >= MAX_PER_HOUSE) throw new HttpError(400, `Maximum ${MAX_PER_HOUSE} photos per house`);

    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    const w = parseInt(url.searchParams.get("w"), 10) || null;
    const h = parseInt(url.searchParams.get("h"), 10) || null;
    const r = await db
      .prepare("INSERT INTO photos (property, position, mime, data, width, height) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(property, count.last + 1, mime, btoa(bin), w, h)
      .run();
    const id = r.meta.last_row_id;
    return json({ ok: true, photo: { id, url: `/photos/${id}`, width: w, height: h } });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const { property, order } = await readJson(request);
    assertProperty(property);
    if (!Array.isArray(order)) throw new HttpError(400, "Missing order");
    const db = await getDb(env);
    await db.batch(
      order.map((id, i) => db.prepare("UPDATE photos SET position = ? WHERE id = ? AND property = ?").bind(i, Number(id), property))
    );
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    const db = await getDb(env);
    await db.prepare("DELETE FROM photos WHERE id = ?").bind(id).run();
    // Drop the edge-cached copy so the deleted photo stops being served.
    await caches.default.delete(new URL(`/photos/${id}`, request.url).toString()).catch(() => {});
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
