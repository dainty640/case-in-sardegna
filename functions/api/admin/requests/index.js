// GET /api/admin/requests?status=pending|confirmed|declined|all

import { getDb, json, handleError } from "../../../_lib/db.js";

export async function onRequestGet({ request, env }) {
  try {
    const status = new URL(request.url).searchParams.get("status") || "all";
    const db = await getDb(env);
    const stmt =
      status === "all"
        ? db.prepare("SELECT * FROM requests ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 500")
        : db.prepare("SELECT * FROM requests WHERE status = ? ORDER BY created_at DESC LIMIT 500").bind(status);
    const { results } = await stmt.all();
    return json({ requests: results });
  } catch (err) {
    return handleError(err);
  }
}
