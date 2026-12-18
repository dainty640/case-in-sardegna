// PATCH /api/admin/requests/:id  { status: "confirmed" | "declined" | "pending", email?: { subject, body } }
// If `email` is given (confirm/decline), that e-mail is sent to the guest after the status changes.
// Confirming blocks the dates on the public calendar; declining or moving back
// to pending frees them again.  DELETE removes the request entirely.

import { getDb, json, handleError, readJson, HttpError, overlapsBlocks, getSetting, clean } from "../../../_lib/db.js";
import { sendEmail } from "../../../_lib/mail.js";

async function load(db, id) {
  const req = await db.prepare("SELECT * FROM requests WHERE id = ?").bind(id).first();
  if (!req) throw new HttpError(404, "Richiesta non trovata");
  return req;
}

export async function onRequestPatch({ request, env, params }) {
  try {
    const id = Number(params.id);
    const { status, email } = await readJson(request);
    if (!["confirmed", "declined", "pending"].includes(status)) throw new HttpError(400, "Stato non valido");
    const db = await getDb(env);
    const req = await load(db, id);

    const ops = [db.prepare("UPDATE requests SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(status, id)];

    if (status === "confirmed" && req.status !== "confirmed") {
      const { results } = await db.prepare("SELECT id, checkin, checkout FROM blocks WHERE property = ?").bind(req.property).all();
      if (overlapsBlocks(results, req.checkin, req.checkout)) {
        throw new HttpError(409, "Queste date si sovrappongono a una prenotazione già confermata o a un blocco. Rifiuta questa richiesta, oppure rimuovi prima l'altro blocco.");
      }
      ops.push(
        db.prepare("INSERT INTO blocks (property, checkin, checkout, note, request_id) VALUES (?, ?, ?, ?, ?)")
          .bind(req.property, req.checkin, req.checkout, `Booking: ${req.name}`, id)
      );
    }
    if (status !== "confirmed") {
      ops.push(db.prepare("DELETE FROM blocks WHERE request_id = ?").bind(id));
    }
    await db.batch(ops);

    let emailError = null;
    let emailSent = false;
    if (email && (status === "confirmed" || status === "declined")) {
      const r = await sendEmail(env, {
        to: req.email,
        subject: clean(email.subject, 200),
        text: clean(email.body, 10000),
        replyTo: (await getSetting(db, "reply_to", "")) || undefined,
      });
      if (r.ok) {
        emailSent = true;
        await db.prepare("UPDATE requests SET email_type = ?, email_sent_at = datetime('now') WHERE id = ?")
          .bind(status === "confirmed" ? "confirm" : "decline", id).run();
      } else {
        emailError = r.error;
      }
    }
    return json({ ok: true, emailSent, emailError, request: await load(db, id) });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestDelete({ env, params }) {
  try {
    const id = Number(params.id);
    const db = await getDb(env);
    await db.batch([
      db.prepare("DELETE FROM blocks WHERE request_id = ?").bind(id),
      db.prepare("DELETE FROM requests WHERE id = ?").bind(id),
    ]);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
