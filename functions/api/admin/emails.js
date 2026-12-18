// GET  /api/admin/emails  → guest e-mail templates + whether sending is set up
// PUT  /api/admin/emails  { templates, replyTo }  → save
// POST /api/admin/emails  { subject, body }       → send a test to NOTIFY_EMAIL

import { getDb, json, handleError, readJson, HttpError, getSetting, setSettingStmt, clean } from "../../_lib/db.js";
import { DEFAULT_TEMPLATES, mailConfigured, sendEmail } from "../../_lib/mail.js";

export async function loadTemplates(db) {
  const saved = await getSetting(db, "email_templates", {});
  const out = {};
  for (const type of Object.keys(DEFAULT_TEMPLATES)) {
    out[type] = {};
    for (const lang of ["it", "en"]) {
      out[type][lang] = { ...DEFAULT_TEMPLATES[type][lang], ...(saved?.[type]?.[lang] || {}) };
    }
  }
  return out;
}

export async function onRequestGet({ env }) {
  try {
    const db = await getDb(env);
    return json({
      templates: await loadTemplates(db),
      replyTo: await getSetting(db, "reply_to", ""),
      configured: mailConfigured(env),
      from: env.MAIL_FROM || "",
      notifyEmail: env.NOTIFY_EMAIL || "",
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const body = await readJson(request);
    const templates = {};
    for (const type of Object.keys(DEFAULT_TEMPLATES)) {
      templates[type] = {};
      for (const lang of ["it", "en"]) {
        const t = body.templates?.[type]?.[lang] || {};
        const subject = clean(t.subject, 200);
        const text = clean(t.body, 10000);
        if (!subject || !text) throw new HttpError(400, `L'email di ${type === "confirm" ? "conferma" : "rifiuto"} (${lang.toUpperCase()}) deve avere un oggetto e un testo`);
        templates[type][lang] = { subject, body: text };
      }
    }
    const replyTo = clean(body.replyTo, 200);
    if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) throw new HttpError(400, "L'indirizzo per le risposte non sembra un indirizzo email valido");
    const db = await getDb(env);
    await db.batch([setSettingStmt(db, "email_templates", templates), setSettingStmt(db, "reply_to", replyTo)]);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const { subject, body } = await readJson(request);
    if (!env.NOTIFY_EMAIL) throw new HttpError(400, "Imposta NOTIFY_EMAIL nelle impostazioni di Cloudflare per ricevere le email di prova.");
    const db = await getDb(env);
    const r = await sendEmail(env, {
      to: env.NOTIFY_EMAIL,
      subject: "[PROVA] " + clean(subject, 200),
      text: clean(body, 10000),
      replyTo: (await getSetting(db, "reply_to", "")) || undefined,
    });
    if (!r.ok) throw new HttpError(502, r.error);
    return json({ ok: true, to: env.NOTIFY_EMAIL });
  } catch (err) {
    return handleError(err);
  }
}
