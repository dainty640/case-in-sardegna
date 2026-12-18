# Case in Sardegna — website files

## What's in this folder

The site is bilingual. **Italian is the main language**, served at the root. English lives under `/en/` (the "EN" / "IT" link in the menu switches between them).

- `index.html`, `accommodations.html`, `casa-bella.html`, `villa-azzurra.html`, `contact.html` — the **Italian** pages
- `en/` — the same five pages in **English**
- `css/style.css` — shared styling. Colour roles: **sea blue** for structure (headings, page header bands, footer), **terracotta** for accents only (buttons, small labels, highlights), sand/off-white backgrounds. Layout is fluid: the header spans the full window, and every page adapts to wide screens, laptops, tablets and phones.
- `js/carousel.js` — photo carousel on the property pages
- `js/booking-calendar.js` — the booking calendar on the property pages (reads live prices/booked dates, sends requests)
- `js/contact-form.js` — sends the contact form to the dashboard
- `images/` — `hero-coast.jpg` is the real Capo Testa photo; `casa-bella.jpg` / `villa-azzurra.jpg` are still placeholders (replace them keeping the same names)
- `admin/` — **the owners' dashboard** at `/admin/`
- `functions/` — the small backend that runs on Cloudflare (booking requests, prices, booked dates, messages, login). You don't need to touch it.

### Keeping the two languages in sync

Each language is a separate plain HTML file. If you change wording on one side, make the same edit on the other (or ask me to mirror it).

## The booking system

The website is the main booking platform:

1. A guest picks dates on a property page → sees the total price → sends a request (name, email, phone, guests, message).
2. The request appears in the **dashboard** (`/admin/`) under *Booking requests*.
3. You **Confirm** or **Decline** it. Confirming greys those dates out on the website straight away, and the guest gets the matching e-mail (once e-mail sending is set up — see below).

The price is always recalculated on the server, and a request for dates that are already booked is refused, so there are no double bookings. A guest's departure day stays free for the next arrival (same-day changeover).

### Dashboard tabs

- **Booking requests** — pending / confirmed / declined. Confirm, decline, undo, cancel a booking, reply by email, delete. Shows a warning if a pending request clashes with a confirmed booking.
- **Calendar** — month view per house showing confirmed bookings, your own blocks and pending requests. "Block dates" for bookings taken by phone or days you use the house yourselves; remove/cancel from the list.
- **Prices** — price per night for each period, and the minimum stay. Warns you about gaps (nights with no price can't be booked) and when prices are about to run out.
- **Photos** — upload, reorder and delete each house's photos. The first one is the cover on the "Our homes" page. Photos are shrunk automatically in the browser before upload, so straight-from-the-phone pictures are fine. A house with no uploaded photos shows the image from `/images/`.
- **Messages** — everything sent from the contact page (name, e-mail, optional phone).
- **E-mails** — the texts guests receive when you confirm or decline, in Italian and English (each guest gets the language they used on the site). Placeholders like `{name}`, `{checkin}`, `{total}` are filled in automatically. When you press Confirm/Decline you see the finished e-mail and can still edit it for that guest. **Replace `[IBAN]` and `[NOME INTESTATARIO]` / `[ACCOUNT HOLDER]` with the real bank details** — the dashboard reminds you until you do.

It works on phones too. It refreshes on its own every 2 minutes while open.

## One-time setup on Cloudflare (about 10 minutes)

The backend uses Cloudflare's free tier: **Pages Functions** (100,000 requests/day free) and a **D1 database** (5 GB free). No credit card needed.

Do steps 1–3 in the Cloudflare dashboard, then upload the files (step 4).

1. **Create the database.** Cloudflare dashboard → *Storage & Databases* → *D1 SQL Database* → *Create* → name it `case-in-sardegna` → Create. (The tables create themselves on first use.)
2. **Connect it to the site.** *Workers & Pages* → `case-in-sardegna` → *Settings* → *Bindings* → *Add* → *D1 database* → Variable name: **`DB`** (exactly, capitals) → pick `case-in-sardegna` → Save.
3. **Set the dashboard password.** Same project → *Settings* → *Variables and Secrets* → *Add* → Type: **Secret**, Variable name: **`ADMIN_PASSWORD`**, Value: a long password only the owners know → Save.
4. **Upload the files to GitHub** as usual (keep the folder structure — `admin/` and `functions/` must be at the top level, next to `index.html`). Cloudflare redeploys automatically and picks up the database and password.
   - If you uploaded the files *before* doing steps 1–3, go to *Deployments* → latest deployment → *⋯* → *Retry deployment* so the settings take effect.
5. Open `https://case-in-sardegna.pages.dev/admin/`, log in, and **set the real prices first** (the database starts with example prices: €95/night for Casa Bella, €70 for Villa Azzurra).

Until steps 1–3 are done, the calendar on the property pages shows "can't be loaded right now — contact us" instead of breaking.

## E-mails to guests (needs your own domain)

To e-mail guests you need a domain you own (e.g. `caseinsardegna.it`, around €10/year) — e-mail services won't send to strangers from a made-up or Gmail address, because those messages would land in spam or be rejected. Everything below is free.

1. **Domain on Cloudflare.** Buy the domain (Namecheap, or Cloudflare Registrar) and add it to Cloudflare (*Add a domain*). If it's at Namecheap, change its nameservers to the two Cloudflare shows you.
2. **Receiving: an address that forwards to your real inbox.** Cloudflare dashboard → your domain → *Email* → *Email Routing* → enable → create e.g. `prenotazioni@caseinsardegna.it` → forward to the owners' Gmail. Guests' replies arrive in that Gmail.
3. **Sending: Resend** (resend.com, free up to 3,000 e-mails/month). Create an account → *Domains* → add your domain → use the "Sign in to Cloudflare" button to add its DNS records automatically → wait until it says *Verified* → *API Keys* → create a key.
4. **Tell the site.** Pages project → *Settings* → *Variables and Secrets* → add:
   - `RESEND_API_KEY` (Secret) — the key from Resend
   - `MAIL_FROM` — e.g. `Case in Sardegna <prenotazioni@caseinsardegna.it>`
   - `NOTIFY_EMAIL` — the owners' own e-mail: gets an alert for every new request/message, and the dashboard's test e-mails
   Then *Deployments* → *Retry deployment*.
5. In the dashboard → *E-mails*: set the reply-to address to the forwarding address from step 2, fill in the bank details, and press *Send me a test*.

Until this is done, everything else works — confirming/declining just doesn't send an e-mail, and the dashboard says so.

Tip: to also *reply* from the domain address inside Gmail, add it in Gmail → Settings → Accounts → "Send mail as", using Resend's SMTP details (smtp.resend.com, port 465, user `resend`, password = an API key).

## Getting it live — GitHub + Cloudflare Pages (already done)

The repo `case-in-sardegna` on GitHub is connected to Cloudflare Pages; every change you upload redeploys automatically. Build settings: framework preset None, build command blank, output directory `/`. When the custom domain is ready, add it in the Pages project under *Custom domains*.

## Editing text yourself

Everything is plain HTML — open a `.html` file, change the text between the tags, save, upload to GitHub.
