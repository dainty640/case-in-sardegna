// GET  /api/admin/blocks                         → all booked/blocked ranges (upcoming and past)
// POST /api/admin/blocks { property, checkin, checkout, note }
//   e.g. a booking taken by phone, or days the owners use the house themselves.

import { getDb, json, handleError, readJson, HttpError, assertProperty, isDate, overlapsBlocks, clean } from "../../../_lib/db.js";

export async function onRequestGet({ env }) {
  try {
    const db = await getDb(env);
    const { results } = await db
      .prepare(
        `SELECT b.*, r.name AS guest_name, r.email AS guest_email
         FROM blocks b LEFT JOIN requests r ON r.id = b.request_id
         ORDER BY b.checkin`
      )
      .all();
    return json({ blocks: results });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await readJson(request);
    const { checkin, checkout } = body;
    if (!isDate(checkin) || !isDate(checkout) || checkout <= checkin) {
      throw new HttpError(400, "Scegli una data di arrivo e una data di partenza successiva");
    }
    const db = await getDb(env);
    const property = (await assertProperty(db, body.property)).id;
    const { results } = await db.prepare("SELECT id, checkin, checkout FROM blocks WHERE property = ?").bind(property).all();
    if (overlapsBlocks(results, checkin, checkout)) throw new HttpError(409, "Queste date si sovrappongono a una prenotazione o a un blocco esistente");
    const r = await db
      .prepare("INSERT INTO blocks (property, checkin, checkout, note) VALUES (?, ?, ?, ?)")
      .bind(property, checkin, checkout, clean(body.note, 200))
      .run();
    return json({ ok: true, id: r.meta.last_row_id });
  } catch (err) {
    return handleError(err);
  }
}
