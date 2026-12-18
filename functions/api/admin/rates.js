// GET /api/admin/rates            → every property with its min nights and price periods
// PUT /api/admin/rates  { property, minNights, seasons: [{ from, to, price }] }
//   replaces that property's price periods in one go.

import { getDb, json, handleError, readJson, HttpError, assertProperty, isDate, PROPERTIES } from "../../_lib/db.js";

export async function onRequestGet({ env }) {
  try {
    const db = await getDb(env);
    const [props, seasons] = await Promise.all([
      db.prepare("SELECT * FROM properties ORDER BY name").all(),
      db.prepare("SELECT * FROM seasons ORDER BY start_date").all(),
    ]);
    return json({
      properties: props.results
        .filter((p) => PROPERTIES[p.id])
        .map((p) => ({
          id: p.id,
          name: p.name,
          minNights: p.min_nights,
          currency: p.currency,
          seasons: seasons.results.filter((s) => s.property === p.id).map((s) => ({ from: s.start_date, to: s.end_date, price: s.price })),
        })),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const body = await readJson(request);
    const property = assertProperty(body.property);
    const minNights = Math.max(1, Math.min(60, parseInt(body.minNights, 10) || 1));
    const seasons = Array.isArray(body.seasons) ? body.seasons : [];
    if (seasons.length > 200) throw new HttpError(400, "Too many periods");

    const clean = seasons.map((s, i) => {
      const price = Number(s.price);
      if (!isDate(s.from) || !isDate(s.to) || s.to < s.from) throw new HttpError(400, `Row ${i + 1}: check the dates`);
      if (!(price > 0) || price > 100000) throw new HttpError(400, `Row ${i + 1}: check the price`);
      return { from: s.from, to: s.to, price: Math.round(price * 100) / 100 };
    }).sort((a, b) => (a.from < b.from ? -1 : 1));

    for (let i = 1; i < clean.length; i++) {
      if (clean[i].from <= clean[i - 1].to) {
        throw new HttpError(400, `Two periods overlap (${clean[i - 1].from}–${clean[i - 1].to} and ${clean[i].from}–${clean[i].to})`);
      }
    }

    const db = await getDb(env);
    await db.batch([
      db.prepare("UPDATE properties SET min_nights = ? WHERE id = ?").bind(minNights, property),
      db.prepare("DELETE FROM seasons WHERE property = ?").bind(property),
      ...clean.map((s) =>
        db.prepare("INSERT INTO seasons (property, start_date, end_date, price) VALUES (?, ?, ?, ?)").bind(property, s.from, s.to, s.price)
      ),
    ]);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
