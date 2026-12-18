// DELETE /api/admin/blocks/:id — frees the dates again.
// If the block came from a confirmed request, that request goes back to "pending".

import { getDb, json, handleError, HttpError } from "../../../_lib/db.js";

export async function onRequestDelete({ env, params }) {
  try {
    const id = Number(params.id);
    const db = await getDb(env);
    const block = await db.prepare("SELECT * FROM blocks WHERE id = ?").bind(id).first();
    if (!block) throw new HttpError(404, "Non trovato");
    const ops = [db.prepare("DELETE FROM blocks WHERE id = ?").bind(id)];
    if (block.request_id) {
      ops.push(db.prepare("UPDATE requests SET status = 'pending', updated_at = datetime('now') WHERE id = ?").bind(block.request_id));
    }
    await db.batch(ops);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
