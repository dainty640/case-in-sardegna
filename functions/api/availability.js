// GET /api/availability?property=casa-bella
// Public: prices by date range and booked ranges, for the calendar on the property pages.
// Booked ranges are returned as { from: first night, to: last night } (inclusive).

import { getDb, json, handleError, assertProperty, addDays, todayUTC } from "../_lib/db.js";

export async function onRequestGet({ request, env }) {
  try {
    const db = await getDb(env);
    const property = (await assertProperty(db, new URL(request.url).searchParams.get("property"), true)).id;
    const today = todayUTC();
    const [prop, seasons, blocks] = await Promise.all([
      db.prepare("SELECT min_nights, currency FROM properties WHERE id = ?").bind(property).first(),
      db.prepare("SELECT start_date, end_date, price FROM seasons WHERE property = ? AND end_date >= ? ORDER BY start_date").bind(property, today).all(),
      db.prepare("SELECT checkin, checkout FROM blocks WHERE property = ? AND checkout > ? ORDER BY checkin").bind(property, today).all(),
    ]);
    return json(
      {
        currency: prop?.currency || "EUR",
        minNights: prop?.min_nights || 1,
        seasons: seasons.results.map((s) => ({ from: s.start_date, to: s.end_date, pricePerNight: s.price })),
        blocked: blocks.results.map((b) => ({ from: b.checkin, to: addDays(b.checkout, -1) })),
      },
      200,
      { "cache-control": "no-store" }
    );
  } catch (err) {
    return handleError(err);
  }
}
