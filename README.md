# Case in Sardegna — website files

## What's in this folder

The site is now bilingual. **Italian is the main/default language**, served at the root. English lives under `/en/` and is reached via the "EN" link in the nav (the Italian pages link back via "IT").

- `index.html`, `accommodations.html`, `casa-bella.html`, `villa-azzurra.html`, `contact.html` — the **Italian** pages, served at the site root (e.g. `case-in-sardegna.pages.dev/`)
- `en/` — the same five pages in **English** (e.g. `case-in-sardegna.pages.dev/en/`)
- `css/style.css` — shared styling for both languages (Mediterranean theme: terracotta, olive, sand, sea blue, off-white; Playfair Display + Nunito Sans)
- `js/carousel.js` — shared, dependency-free photo carousel used on the property pages; works with any number of photos (nav arrows/dots auto-hide if there's only one)
- `images/` — shared by both languages. `hero-coast.jpg` is the real photo you sent (Capo Testa); `casa-bella.jpg` and `villa-azzurra.jpg` are still the flat-illustration placeholders — swap in real photos whenever you're ready, keeping the same file names (or add more and list them in the relevant page's `.carousel-track` to grow the carousel)

### Home page structure

- Hero: real photo + "La Tua Fuga in Sardegna" / "Your Sardinia Escape" headline only (no subtext, just the button through to Accommodations)
- Below it, a single "Who We Are" / "Chi Siamo" section: a richer paragraph about the business plus three short feature highlights (handpicked homes, direct booking, local know-how)

### Keeping the two languages in sync

There's no translation automation here — each language is a separate, plain HTML file. If you change wording on one side, the other side's file needs the same edit by hand (or ask me to mirror a change across both). The two sets of pages share the same `css/`, `js/`, and `images/` folders, so style and photo changes apply to both automatically.

## Getting it live — GitHub + Cloudflare Pages

1. **Create a GitHub repo.** On github.com, "New repository" → name it (e.g. `case-in-sardegna`) → keep it empty (no README) → Create.
2. **Upload these files to it.** Easiest way: on the new repo's page, click "uploading an existing file", drag in everything from this folder — keeping the `css/`, `js/`, `images/`, and `en/` folders intact — commit.
3. **Connect Cloudflare Pages.** In the Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick the repo. Build settings: leave "Framework preset" as None, build command blank, output directory `/`. Deploy.
4. Cloudflare gives you a free `*.pages.dev` URL immediately. Once your friend approves, point your Namecheap domain at it (Cloudflare's setup screen gives you the exact DNS records to add).

Every time you push a change to the GitHub repo, Cloudflare redeploys automatically — no manual re-upload.

## Booking widget

The booking calendars on `accommodations.html` are placeholders (pointing at cal.com's homepage) so the layout is in place. Once you pick a real booking tool — Cal.com, Lodgify, Checkfront etc. — you just swap the `src="..."` in the two `<iframe>` tags for that property's real embed link. No other changes needed.

## Contact form

The form on `contact.html` doesn't send anywhere yet (it's plain HTML). Cheapest fix once live: sign up for a free Cloudflare Pages Forms or Formspree account and point the form's `action` at the URL they give you — a couple of minutes, no code changes beyond that one line.

## Editing text/content yourself

Everything is plain HTML — open any `.html` file in a text editor, find the text you want to change between the tags, edit, save, and push to GitHub. No build step, no plugins.
