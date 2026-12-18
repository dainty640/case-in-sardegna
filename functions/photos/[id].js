// GET /photos/:id — serves an uploaded photo.
// Photos never change once uploaded (a new upload gets a new id), so they are
// cached hard by browsers and by Cloudflare's edge cache, which keeps database reads low.

import { getDb } from "../_lib/db.js";

export async function onRequestGet({ request, env, params, waitUntil }) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Not found", { status: 404 });

  const cache = caches.default;
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const db = await getDb(env);
    const row = await db.prepare("SELECT mime, data FROM photos WHERE id = ?").bind(id).first();
    if (!row) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    const bin = atob(row.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const res = new Response(bytes, {
      headers: { "content-type": row.mime, "cache-control": "public, max-age=31536000, immutable" },
    });
    waitUntil(cache.put(request, res.clone()));
    return res;
  } catch (e) {
    return new Response("Error", { status: 500 });
  }
}
