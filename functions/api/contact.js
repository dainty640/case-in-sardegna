// POST /api/contact — the contact page form. Messages appear in /admin.

import { getDb, json, handleError, readJson, HttpError, clean } from "../_lib/db.js";
import { notify } from "../_lib/mail.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function onRequestPost({ request, env }) {
  try {
    const body = await readJson(request);
    if (body.website) return json({ ok: true }); // honeypot
    const name = clean(body.name, 120);
    const email = clean(body.email, 200);
    const message = clean(body.message, 5000);
    if (!name || !EMAIL_RE.test(email) || !message) throw new HttpError(400, "Please fill in all fields");

    const db = await getDb(env);
    await db.prepare("INSERT INTO messages (name, email, phone, message, lang) VALUES (?, ?, ?, ?, ?)")
      .bind(name, email, clean(body.phone, 40), message, clean(body.lang, 5)).run();

    await notify(env, `New message from ${name}`, [`${name} <${email}>${body.phone ? " · " + clean(body.phone, 40) : ""}`, "", message, "", "Dashboard: /admin/"]);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
