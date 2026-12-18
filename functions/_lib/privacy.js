// Starting draft of the privacy policy (GDPR information notice), shown until the
// owners save their own version in /admin → Privacy. Words in [SQUARE BRACKETS]
// must be filled in; the dashboard lists any that are left.
// Format: blank line = new paragraph, "## " = heading, "- " = bullet point.

export const DEFAULT_PRIVACY = {
  it: `Questa informativa spiega come trattiamo i dati personali di chi visita il sito Case in Sardegna e ci contatta, ai sensi del Regolamento (UE) 2016/679 ("GDPR").

## Titolare del trattamento
[NOME E COGNOME O RAGIONE SOCIALE]
[INDIRIZZO COMPLETO]
Email: [EMAIL DI CONTATTO]

## Quali dati raccogliamo
- Con il modulo di prenotazione: nome, email, telefono (facoltativo), ospiti, date del soggiorno e messaggio.
- Con il modulo contatti: nome, email, telefono (facoltativo) e messaggio.
- Dati tecnici necessari al funzionamento del sito, come l'indirizzo IP, trattati dal fornitore di hosting per motivi di sicurezza.

Non usiamo strumenti di analisi, pubblicità o profilazione.

## Perché li usiamo e su quale base giuridica
- Per rispondere alle tue richieste e gestire la prenotazione: misure precontrattuali ed esecuzione del contratto (art. 6.1.b GDPR).
- Per adempiere agli obblighi di legge legati al soggiorno, ad esempio fiscali e di comunicazione degli ospiti alle autorità: obbligo legale (art. 6.1.c GDPR).
- Per proteggere il sito da abusi: legittimo interesse (art. 6.1.f GDPR).

## Per quanto tempo li conserviamo
- Richieste non confermate e messaggi: [12 MESI] dall'ultimo contatto.
- Prenotazioni confermate: per il tempo richiesto dagli obblighi di legge (ad esempio quelli fiscali).

## Chi tratta i dati per nostro conto
- Cloudflare, Inc. — hosting del sito e del database.
- [SERVIZIO EMAIL, ES. RESEND] — invio delle email relative alle prenotazioni (se attivato).

Alcuni di questi fornitori possono trattare dati fuori dall'Unione Europea, con le garanzie previste dal GDPR (ad esempio l'EU-U.S. Data Privacy Framework o le clausole contrattuali standard). I tuoi dati non vengono venduti né ceduti a terzi per fini commerciali.

## Cookie
Ai visitatori il sito non installa cookie. L'unico cookie tecnico serve per l'accesso all'area riservata dei proprietari.

## I tuoi diritti
Puoi chiedere in qualsiasi momento di accedere ai tuoi dati, correggerli o cancellarli, limitarne il trattamento, opporti o riceverli in un formato leggibile (artt. 15–22 GDPR), scrivendo a [EMAIL DI CONTATTO]. Hai anche il diritto di presentare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it).

## Modifiche a questa informativa
Possiamo aggiornare questa informativa: la data dell'ultimo aggiornamento è indicata in fondo alla pagina.`,

  en: `This notice explains how we handle the personal data of people who visit the Case in Sardegna website and get in touch with us, under Regulation (EU) 2016/679 ("GDPR").

## Data controller
[FULL NAME OR COMPANY NAME]
[FULL ADDRESS]
Email: [CONTACT EMAIL]

## What data we collect
- Through the booking form: name, email, phone (optional), guests, dates of stay and message.
- Through the contact form: name, email, phone (optional) and message.
- Technical data needed to run the website, such as your IP address, handled by our hosting provider for security purposes.

We don't use analytics, advertising or profiling tools.

## Why we use it and on what legal basis
- To answer your requests and manage your booking: pre-contractual steps and performance of a contract (Art. 6(1)(b) GDPR).
- To meet legal obligations linked to your stay, such as tax rules and reporting guests to the authorities: legal obligation (Art. 6(1)(c) GDPR).
- To protect the website from abuse: legitimate interest (Art. 6(1)(f) GDPR).

## How long we keep it
- Unconfirmed requests and messages: [12 MONTHS] after the last contact.
- Confirmed bookings: for as long as the law requires (for example for tax purposes).

## Who processes data on our behalf
- Cloudflare, Inc. — hosting of the website and database.
- [EMAIL SERVICE, E.G. RESEND] — sending booking-related emails (if switched on).

Some of these providers may process data outside the European Union, with the safeguards required by the GDPR (for example the EU-U.S. Data Privacy Framework or standard contractual clauses). Your data is never sold or passed to third parties for marketing.

## Cookies
The website sets no cookies for visitors. The only technical cookie is used to log in to the owners' private area.

## Your rights
You can ask at any time to access, correct or delete your data, restrict or object to its processing, or receive it in a portable format (Arts. 15–22 GDPR), by writing to [CONTACT EMAIL]. You also have the right to lodge a complaint with the Italian data protection authority, the Garante per la protezione dei dati personali (www.garanteprivacy.it).

## Changes to this notice
We may update this notice; the date of the last update is shown at the bottom of the page.`,
};

export async function loadPrivacy(db, getSetting) {
  const saved = await getSetting(db, "privacy", null);
  return {
    it: saved?.it || DEFAULT_PRIVACY.it,
    en: saved?.en || DEFAULT_PRIVACY.en,
    updated: saved?.updated || null,
    isDraft: !saved,
  };
}
