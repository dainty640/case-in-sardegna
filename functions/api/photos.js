// GET /api/photos?property=casa-bella  → { photos: [{ id, url, width, height }] } in display order
// GET /api/photos                      → { covers: { "casa-bella": url, ... } } (first photo of each house)
// Public; used by the carousel and the accommodation cards. If a house has no
// uploaded photos, the pages keep showing the images in /images/.

import { getDb, json, handleError, assertProperty } from "../_lib/db.js";

export async function onRequestGet({ request, env }) {
  try {
    const db = await getDb(env);
    const property = new URL(request.url).searchParams.get("property");
    if (property) {
      await assertProperty(db, property, true);
      const { results } = await db
        .prepare("SELECT id, width, height FROM photos WHERE property = ? ORDER BY position, id")
        .bind(property)
        .all();
      return json({ photos: results.map((p) => ({ id: p.id, url: `/photos/${p.id}`, width: p.width, height: p.height })) });
    }
    const { results } = await db
      .prepare(
        `SELECT property, id FROM photos p
         WHERE id = (SELECT id FROM photos q WHERE q.property = p.property ORDER BY position, id LIMIT 1)`
      )
      .all();
    const covers = {};
    for (const r of results) covers[r.property] = `/photos/${r.id}`;
    return json({ covers });
  } catch (err) {
    return handleError(err);
  }
}
