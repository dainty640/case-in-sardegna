// GET    /api/admin/messages                → contact-form messages, newest first
// PATCH  /api/admin/messages  { id, read }  → mark read / unread
// DELETE /api/admin/messages?id=...         → delete

import { getDb, json, handleError, readJson } from "../../_lib/db.js";

export async function onRequestGet({ env }) {
  try {
    const db = await getDb(env);
    const { results } = await db.prepare("SELECT * FROM messages ORDER BY created_at DESC LIMIT 500").all();
    return json({ messages: results });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPatch({ request, env }) {
  try {
    const { id, read } = await readJson(request);
    const db = await getDb(env);
    await db.prepare("UPDATE messages SET is_read = ? WHERE id = ?").bind(read ? 1 : 0, Number(id)).run();
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    const db = await getDb(env);
    await db.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
