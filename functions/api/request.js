// POST /api/request — a guest asks to book specific dates.
// The price is recalculated here (never trusted from the browser) and the
// dates are re-checked against booked ranges before the request is saved.

import {
  getDb, json, handleError, readJson, HttpError, assertProperty, isDate, todayUTC,
  priceStay, overlapsBlocks, clean, PROPERTIES,
} from "../_lib/db.js";
import { notify } from "../_lib/mail.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function onRequestPost({ request, env }) {
  try {
    const body = await readJson(request);
    if (body.website) return json({ ok: true }); // honeypot: bots fill hidden fields

    const property = assertProperty(body.property);
    const { checkin, checkout } = body;
    if (!isDate(checkin) || !isDate(checkout) || checkout <= checkin) throw new HttpError(400, "Invalid dates");
    if (checkin < todayUTC()) throw new HttpError(400, "Check-in is in the past");

    const name = clean(body.name, 120);
    const email = clean(body.email, 200);
    if (!name || !EMAIL_RE.test(email)) throw new HttpError(400, "Please enter your name and a valid email");

    const db = await getDb(env);
    const [prop, seasons, blocks] = await Promise.all([
      db.prepare("SELECT min_nights, currency FROM properties WHERE id = ?").bind(property).first(),
      db.prepare("SELECT start_date, end_date, price FROM seasons WHERE property = ?").bind(property).all(),
      db.prepare("SELECT id, checkin, checkout FROM blocks WHERE property = ?").bind(property).all(),
    ]);

    if (overlapsBlocks(blocks.results, checkin, checkout)) throw new HttpError(409, "Some of these dates are no longer available");
    const nightly = priceStay(seasons.results, checkin, checkout);
    if (nightly.some((p) => p === null)) throw new HttpError(409, "No price is set for some of these dates");
    const total = nightly.reduce((a, b) => a + b, 0);
    const nights = nightly.length;
    if (nights > 60) throw new HttpError(400, "For stays longer than 60 nights please contact us");

    const result = await db
      .prepare(
        `INSERT INTO requests (property, checkin, checkout, nights, total, currency, name, email, phone, guests, message, lang)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(property, checkin, checkout, nights, total, prop?.currency || "EUR", name, email,
        clean(body.phone, 40), clean(body.guests, 40), clean(body.message, 3000), clean(body.lang, 5))
      .run();

    await notify(env, `New booking request — ${PROPERTIES[property].name}, ${checkin} → ${checkout}`, [
      `${name} <${email}>${body.phone ? " · " + clean(body.phone, 40) : ""}`,
      `${PROPERTIES[property].name}: ${checkin} → ${checkout} (${nights} nights, ${total} ${prop?.currency || "EUR"})`,
      body.guests ? `Guests: ${clean(body.guests, 40)}` : "",
      "",
      clean(body.message, 3000),
      "",
      "Confirm or decline it in the dashboard: /admin/",
    ]);

    return json({ ok: true, id: result.meta.last_row_id, nights, total });
  } catch (err) {
    return handleError(err);
  }
}
