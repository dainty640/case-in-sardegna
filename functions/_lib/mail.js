// Sending e-mail through Resend (resend.com, free up to 3,000 e-mails/month).
//
// Environment variables (Pages project → Settings → Variables and Secrets):
//   RESEND_API_KEY  (secret)  the Resend API key
//   MAIL_FROM                 sender, e.g. "Case in Sardegna <prenotazioni@yourdomain.it>"
//                             — the domain must be verified in Resend to e-mail guests
//   NOTIFY_EMAIL              where the owners get "new request / new message" alerts
//                             and dashboard test e-mails

export function mailConfigured(env) {
  return !!(env.RESEND_API_KEY && env.MAIL_FROM);
}

export async function sendEmail(env, { to, subject, text, replyTo }) {
  if (!mailConfigured(env)) return { ok: false, error: "E-mail sending isn't set up yet (RESEND_API_KEY and MAIL_FROM — see README)." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (!res.ok) {
      let msg = `E-mail provider error (${res.status})`;
      try { const d = await res.json(); if (d.message) msg = "E-mail not sent: " + d.message; } catch { /* keep default */ }
      return { ok: false, error: msg };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: "E-mail not sent: " + e.message };
  }
}

// Alert to the owners. Silent no-op if NOTIFY_EMAIL or sending isn't configured.
export async function notify(env, subject, lines) {
  if (!env.NOTIFY_EMAIL || !mailConfigured(env)) return;
  const r = await sendEmail(env, { to: env.NOTIFY_EMAIL, subject, text: lines.filter((l) => l !== null).join("\n") });
  if (!r.ok) console.error("notify failed:", r.error);
}

// ---------- Guest e-mail templates (editable in the dashboard → E-mails) ----------
// Placeholders: {name} {house} {checkin} {checkout} {nights} {total} {guests}

export const DEFAULT_TEMPLATES = {
  confirm: {
    it: {
      subject: "Il tuo soggiorno a {house} è confermato",
      body:
`Ciao {name},

grazie per aver scelto Case in Sardegna! Siamo felici di confermare il tuo soggiorno:

{house}
Arrivo: {checkin}
Partenza: {checkout}
{nights} notti — totale {total}

Per completare la prenotazione ti chiediamo di effettuare il pagamento con bonifico bancario entro 5 giorni:

Intestatario: [NOME INTESTATARIO]
IBAN: [IBAN]
Causale: Prenotazione {house} {checkin}

Appena riceviamo il pagamento ti manderemo tutte le informazioni per l'arrivo.

A presto in Sardegna!
Case in Sardegna`,
    },
    en: {
      subject: "Your stay at {house} is confirmed",
      body:
`Hi {name},

thank you for choosing Case in Sardegna! We're happy to confirm your stay:

{house}
Check-in: {checkin}
Check-out: {checkout}
{nights} nights — total {total}

To complete your booking, please make the payment by bank transfer within 5 days:

Account holder: [ACCOUNT HOLDER]
IBAN: [IBAN]
Reference: Booking {house} {checkin}

As soon as we receive the payment, we'll send you everything you need for your arrival.

See you soon in Sardinia!
Case in Sardegna`,
    },
  },
  decline: {
    it: {
      subject: "La tua richiesta per {house}",
      body:
`Ciao {name},

grazie per il tuo interesse per {house}. Ci dispiace molto, ma purtroppo non siamo riusciti a confermare la tua richiesta per le date dal {checkin} al {checkout}.

Se le tue date sono flessibili, dai un'occhiata al calendario sul nostro sito: saremo felici di ospitarti in un altro periodo.

Un caro saluto,
Case in Sardegna`,
    },
    en: {
      subject: "Your request for {house}",
      body:
`Hi {name},

thank you for your interest in {house}. We're very sorry, but unfortunately we weren't able to confirm your request for {checkin} to {checkout}.

If your dates are flexible, have a look at the calendar on our website — we'd love to welcome you at another time.

Warm regards,
Case in Sardegna`,
    },
  },
};
