// Builds the public listing pages and the "Our homes" grid from the database,
// on the server, so visitors and search engines get the full text straight away.
// The page layout itself comes from listing.html / en/listing.html and
// accommodations.html / en/accommodations.html (edit those for design changes).

export const LANGS = {
  it: {
    listingBase: "/alloggi/", otherLang: "en", template: "/listing", grid: "/accommodations",
    viewDetails: "Vedi i dettagli", siteName: "Case in Sardegna",
    updated: "Ultimo aggiornamento",
    guests: (a, c) => [a ? `${a} ${a === 1 ? "adulto" : "adulti"}` : "", c ? `${c} ${c === 1 ? "bambino" : "bambini"}` : ""].filter(Boolean).join(" · "),
    bedrooms: (n) => `${n} ${n === 1 ? "camera da letto" : "camere da letto"}`,
  },
  en: {
    listingBase: "/en/homes/", otherLang: "it", template: "/en/listing", grid: "/en/accommodations",
    viewDetails: "View details", siteName: "Case in Sardegna",
    updated: "Last updated",
    guests: (a, c) => [a ? `${a} ${a === 1 ? "adult" : "adults"}` : "", c ? `${c} ${c === 1 ? "child" : "children"}` : ""].filter(Boolean).join(" · "),
    bedrooms: (n) => `${n} ${n === 1 ? "bedroom" : "bedrooms"}`,
  },
};

// Public pages that are served through the server (Italian path, English path).
export const PAGES = {
  home: { it: "/", en: "/en/" },
  accommodations: { it: "/accommodations", en: "/en/accommodations" },
  contact: { it: "/contact", en: "/en/contact" },
  privacy: { it: "/privacy", en: "/en/privacy" },
};

// canonical / language alternates / share-preview address and picture, as absolute URLs.
export function metaSlots(url, itPath, enPath, lang, imagePath) {
  const abs = (p) => new URL(p, url).toString();
  return {
    "canonical": { attrs: { href: abs(lang === "en" ? enPath : itPath) } },
    "alt-it": { attrs: { href: abs(itPath) } },
    "alt-en": { attrs: { href: abs(enPath) } },
    "alt-x": { attrs: { href: abs(itPath) } },
    "og-url": { attrs: { content: abs(lang === "en" ? enPath : itPath) } },
    "og-image": { attrs: { content: abs(imagePath || "/images/hero-coast.jpg") } },
  };
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Texts fall back to the other language if one side hasn't been written yet.
export function t(p, field, lang) {
  return p[`${field}_${lang}`] || p[`${field}_${LANGS[lang].otherLang}`] || "";
}

export function chips(p, lang, withBedrooms) {
  const L = LANGS[lang];
  const out = [];
  const g = L.guests(p.adults, p.children);
  if (g) out.push(g);
  if (p.size_m2) out.push(`${p.size_m2} m²`);
  const h = t(p, "highlight", lang);
  if (h) out.push(h);
  if (withBedrooms && p.bedrooms) out.push(L.bedrooms(p.bedrooms));
  return out.map((c) => `<span>${esc(c)}</span>`).join("");
}

export function paragraphs(text) {
  return String(text || "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
    .map((x) => `<p>${esc(x).replace(/\n/g, "<br>")}</p>`).join("");
}

export function lines(text) {
  return String(text || "").split("\n").map((x) => x.trim()).filter(Boolean);
}

export async function loadPublished(db) {
  const [props, covers] = await Promise.all([
    db.prepare("SELECT * FROM properties WHERE published = 1 ORDER BY sort_order, name").all(),
    db.prepare(
      `SELECT property, id FROM photos p
       WHERE id = (SELECT id FROM photos q WHERE q.property = p.property ORDER BY position, id LIMIT 1)`
    ).all(),
  ]);
  const cover = Object.fromEntries(covers.results.map((c) => [c.property, `/photos/${c.id}`]));
  return props.results.map((p) => ({ ...p, cover: cover[p.id] || p.fallback_image || "/images/hero-coast.jpg" }));
}

// Replaces the inner HTML / text / attributes of [data-slot="..."] elements.
export function fillSlots(response, slots) {
  let rw = new HTMLRewriter();
  for (const [name, spec] of Object.entries(slots)) {
    rw = rw.on(`[data-slot="${name}"]`, {
      element(el) {
        if (spec === null) { el.remove(); return; }
        if (spec.html !== undefined) el.setInnerContent(spec.html, { html: true });
        if (spec.text !== undefined) el.setInnerContent(spec.text);
        for (const [k, v] of Object.entries(spec.attrs || {})) el.setAttribute(k, v);
        el.removeAttribute("data-slot");
      },
    });
  }
  return rw.transform(response);
}

export function htmlResponse(res) {
  const out = new Response(res.body, res);
  out.headers.set("content-type", "text/html; charset=utf-8");
  out.headers.set("cache-control", "no-store");
  return out;
}

// ---------- Listing page ----------

export async function renderListing({ request, env, params }, lang, getDb) {
  const L = LANGS[lang];
  const url = new URL(request.url);
  let db;
  try { db = await getDb(env); } catch (e) { return new Response("Database non disponibile", { status: 503 }); }
  const p = await db.prepare("SELECT * FROM properties WHERE id = ? AND published = 1").bind(String(params.slug)).first();
  if (!p) return Response.redirect(new URL(L.grid, url).toString(), 302);

  const photos = (await db.prepare("SELECT id FROM photos WHERE property = ? ORDER BY position, id").bind(p.id).all()).results;
  const alt = `${p.name} — ${t(p, "location", lang)}`;
  const imgs = photos.length
    ? photos.map((ph, i) => `<img src="/photos/${ph.id}" alt="${esc(alt)}${photos.length > 1 ? ` (${i + 1}/${photos.length})` : ""}"${i ? ' loading="lazy"' : ""}>`).join("")
    : `<img src="${esc(p.fallback_image || "/images/hero-coast.jpg")}" alt="${esc(alt)}">`;
  const cover = new URL(photos.length ? `/photos/${photos[0].id}` : p.fallback_image || "/images/hero-coast.jpg", url).toString();
  const desc = t(p, "teaser", lang) || t(p, "description", lang).slice(0, 160);
  const amen = lines(t(p, "amenities", lang));

  const tpl = await env.ASSETS.fetch(new Request(new URL(L.template, url)));
  return htmlResponse(fillSlots(tpl, {
    "title": { text: `${p.name} — ${L.siteName}` },
    "meta-description": { attrs: { content: `${p.name} — ${desc}` } },
    "og-title": { attrs: { content: `${p.name} — ${L.siteName}` } },
    "og-description": { attrs: { content: desc } },
    ...metaSlots(url, LANGS.it.listingBase + p.id, LANGS.en.listingBase + p.id, lang, cover),
    "lang": { attrs: { href: LANGS[L.otherLang].listingBase + p.id } },
    "cin": p.cin ? { text: `CIN: ${p.cin}` } : null,
    "breadcrumb-name": { text: p.name },
    "photos": { html: imgs },
    "location": { text: t(p, "location", lang) },
    "name": { text: p.name },
    "description": { html: paragraphs(t(p, "description", lang)) },
    "details": { html: chips(p, lang, true) },
    "amenities-title": amen.length ? {} : null,
    "amenities": amen.length ? { html: amen.map((a) => `<li>${esc(a)}</li>`).join("") } : null,
    "booking-name": { text: p.name },
    "booking-mount": { attrs: { "data-property": p.id } },
  }));
}

// ---------- Other pages (home, "Our homes", contact, privacy) ----------

export function cardsHtml(listings, lang) {
  const L = LANGS[lang];
  return listings.map((p) => `
      <a href="${L.listingBase}${esc(p.id)}" class="property-card">
        <div class="property-card-photo">
          <img src="${esc(p.cover)}" alt="${esc(p.name)} — ${esc(t(p, "location", lang))}" loading="lazy">
        </div>
        <div class="property-card-body">
          <div class="property-card-location">${esc(t(p, "location", lang))}</div>
          <h3>${esc(p.name)}</h3>
          <p class="teaser">${esc(t(p, "teaser", lang))}</p>
          <div class="property-card-details">${chips(p, lang, false)}</div>
          <div class="property-card-footer">
            ${p.cin ? `<span class="property-card-cin">CIN ${esc(p.cin)}</span>` : ""}
            <span class="btn btn-outline btn-small">${L.viewDetails}</span>
          </div>
        </div>
      </a>`).join("\n");
}

// key: one of PAGES. withGrid: fill .property-grid with the published houses.
// extraSlots(db) may return more [data-slot] replacements (e.g. the privacy text).
export async function renderPage({ request, env }, lang, key, getDb, { withGrid = false, extraSlots = null } = {}) {
  const url = new URL(request.url);
  const paths = PAGES[key];
  const page = await env.ASSETS.fetch(new Request(new URL(paths[lang], url)));
  if (!page.ok) return page;
  let slots = metaSlots(url, paths.it, paths.en, lang);
  let db = null;
  try { db = await getDb(env); } catch (e) { /* database down: serve the page as it is */ }
  let rw = null;
  if (db) {
    if (extraSlots) slots = { ...slots, ...(await extraSlots(db)) };
    if (withGrid) {
      const listings = await loadPublished(db);
      const cards = cardsHtml(listings, lang);
      rw = new HTMLRewriter().on(".property-grid", { element(el) { el.setInnerContent(cards, { html: true }); } });
    }
  }
  const filled = fillSlots(page, slots);
  return htmlResponse(rw ? rw.transform(filled) : filled);
}

export async function renderGrid(ctx, lang, getDb) {
  return renderPage(ctx, lang, "accommodations", getDb, { withGrid: true });
}

// Very small text format for the privacy page: blank line = new paragraph,
// "## " = heading, "- " = bullet point.
export function simpleMarkup(text) {
  const out = [];
  for (const block of String(text || "").split(/\n\s*\n/)) {
    const ls = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!ls.length) continue;
    let para = [];
    let list = [];
    const flushPara = () => { if (para.length) { out.push(`<p>${para.map(esc).join("<br>")}</p>`); para = []; } };
    const flushList = () => { if (list.length) { out.push(`<ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`); list = []; } };
    for (const l of ls) {
      if (l.startsWith("## ")) { flushPara(); flushList(); out.push(`<h2>${esc(l.slice(3))}</h2>`); }
      else if (l.startsWith("- ")) { flushPara(); list.push(l.slice(2)); }
      else { flushList(); para.push(l); }
    }
    flushPara(); flushList();
  }
  return out.join("\n");
}
