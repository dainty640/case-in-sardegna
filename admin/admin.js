// Owner dashboard for Case in Sardegna. Talks to /api/admin/* (Cloudflare Pages Functions + D1).
(function () {
  "use strict";

  let PROPS = {}; // id → name, filled from the database
  let listings = [];
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (k) => new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(k + "T00:00:00Z"));
  const fmtShort = (k) => new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(k + "T00:00:00Z"));
  const fmtMoney = (n, c = "EUR") => new Intl.NumberFormat("it-IT", { style: "currency", currency: c, maximumFractionDigits: 2 }).format(n);
  const fmtWhen = (s) => new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(s.replace(" ", "T") + "Z"));
  const addDays = (k, n) => { const d = new Date(k + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const today = new Date().toISOString().slice(0, 10);

  // ---------- API ----------
  async function api(path, opts = {}) {
    const res = await fetch("/api/admin/" + path, {
      method: opts.method || "GET",
      headers: opts.body ? { "content-type": "application/json" } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 401 && path !== "login") { showLogin(); throw new Error("Accedi di nuovo"); }
    if (!res.ok) throw new Error(data.error || "Qualcosa è andato storto (" + res.status + ")");
    return data;
  }

  let toastTimer;
  function toast(msg, bad) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast" + (bad ? " bad" : "");
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), bad ? 6000 : 3000);
  }
  const fail = (e) => toast(e.message, true);

  // ---------- Login ----------
  function showLogin() { $("#app-view").hidden = true; $("#login-view").hidden = false; $("#password").focus(); }
  function showApp() { $("#login-view").hidden = true; $("#app-view").hidden = false; loadAll(); }

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#login-error").hidden = true;
    try {
      await api("login", { method: "POST", body: { password: $("#password").value } });
      $("#password").value = "";
      showApp();
    } catch (err) {
      $("#login-error").textContent = err.message;
      $("#login-error").hidden = false;
    }
  });

  $("#logout").addEventListener("click", async () => {
    await api("login", { method: "DELETE" }).catch(() => {});
    showLogin();
  });

  // ---------- Tabs ----------
  $$(".tabs button").forEach((b) => b.addEventListener("click", () => {
    $$(".tabs button").forEach((x) => x.classList.toggle("active", x === b));
    $$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
  }));

  // ---------- Data ----------
  let requests = [], blocks = [], rates = [], messages = [];
  let reqFilter = "pending";

  async function loadAll() {
    await loadListings().catch(fail);
    await Promise.all([loadRequests(), loadBlocks(), loadRates(), loadMessages(), loadEmails(), loadPhotos(), loadPrivacy()]).catch(fail);
  }
  async function loadRequests() { requests = (await api("requests?status=all")).requests; renderRequests(); renderCalendar(); }
  async function loadBlocks() { blocks = (await api("blocks")).blocks; renderBlocks(); renderCalendar(); }
  async function loadRates() { rates = (await api("rates")).properties; renderPrices(); }
  async function loadMessages() { messages = (await api("messages")).messages; renderMessages(); }

  function setBadge(id, n) { const b = $(id); b.textContent = n; b.hidden = !n; }

  // ---------- Requests ----------
  $$("#request-filter button").forEach((b) => b.addEventListener("click", () => {
    reqFilter = b.dataset.status;
    $$("#request-filter button").forEach((x) => x.classList.toggle("active", x === b));
    renderRequests();
  }));

  function overlapsConfirmed(r) {
    return blocks.some((b) => b.property === r.property && b.request_id !== r.id && r.checkin < b.checkout && b.checkin < r.checkout);
  }

  function renderRequests() {
    setBadge("#badge-requests", requests.filter((r) => r.status === "pending").length);
    const list = requests.filter((r) => reqFilter === "all" || r.status === reqFilter);
    const el = $("#request-list");
    if (!list.length) {
      el.innerHTML = '<div class="empty">' + (reqFilter === "pending" ? "Nessuna nuova richiesta: sei in pari." : "Ancora niente qui.") + "</div>";
      return;
    }
    el.innerHTML = list.map((r) => {
      const clash = r.status === "pending" && overlapsConfirmed(r);
      const past = r.checkout <= today;
      let actions = "";
      if (r.status === "pending") {
        actions = '<button class="btn btn-ok btn-small" data-act="confirmed">Conferma</button>' +
                  '<button class="btn btn-outline btn-small" data-act="declined">Rifiuta</button>';
      } else if (r.status === "confirmed") {
        actions = '<button class="btn btn-outline btn-small" data-act="pending">Annulla conferma</button>' +
                  '<button class="btn btn-danger btn-small" data-act="declined" data-cancel="1">Cancella prenotazione</button>';
      } else {
        actions = '<button class="btn btn-outline btn-small" data-act="pending">Rimetti in attesa</button>';
      }
      const subject = encodeURIComponent("Case in Sardegna — " + PROPS[r.property] + ", " + fmtShort(r.checkin) + " – " + fmtShort(r.checkout));
      actions += '<a class="btn btn-outline btn-small" href="mailto:' + esc(r.email) + "?subject=" + subject + '">Rispondi via email</a>' +
                 '<button class="btn btn-danger btn-small" data-act="delete" style="margin-left:auto">Elimina</button>';
      return '<article class="card req" data-id="' + r.id + '">' +
        "<div>" +
          '<div class="req-top"><span class="req-prop">' + esc(PROPS[r.property] || r.property) + '</span><span class="pill pill-' + r.status + '">' + ({ pending: "in attesa", confirmed: "confermata", declined: "rifiutata" }[r.status] || r.status) + "</span>" +
          (past ? '<span class="muted" style="font-size:.8rem">soggiorno passato</span>' : "") + "</div>" +
          '<div class="req-dates">' + fmtDate(r.checkin) + " → " + fmtDate(r.checkout) + "</div>" +
          '<div class="req-meta"><strong>' + esc(r.name) + '</strong> · <a href="mailto:' + esc(r.email) + '">' + esc(r.email) + "</a>" +
            (r.phone ? ' · <a href="tel:' + esc(r.phone) + '">' + esc(r.phone) + "</a>" : "") +
            (r.guests ? " · " + esc(r.guests) : "") + (r.lang ? " · " + esc(r.lang.toUpperCase()) : "") + "</div>" +
          '<div class="req-meta">Ricevuta il ' + fmtWhen(r.created_at) + "</div>" +
          (r.email_sent_at ? '<div class="email-sent">✓ ' + "Email di " + (r.email_type === "confirm" ? "conferma" : "rifiuto") + " inviata il " + fmtWhen(r.email_sent_at) + "</div>" : "") +
          (clash ? '<div class="warn">⚠ Queste date si sovrappongono a una prenotazione già confermata.</div>' : "") +
          (r.message ? '<div class="req-msg">' + esc(r.message) + "</div>" : "") +
        "</div>" +
        '<div class="req-total"><span class="muted">' + r.nights + (r.nights === 1 ? " notte" : " notti") + "</span><strong>" + fmtMoney(r.total, r.currency) + "</strong></div>" +
        '<div class="req-actions">' + actions + "</div>" +
      "</article>";
    }).join("");
  }

  $("#request-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const id = btn.closest("[data-id]").dataset.id;
    const act = btn.dataset.act;
    try {
      if (act === "delete") {
        if (!confirm("Eliminare definitivamente questa richiesta? Se era confermata, le date tornano libere.")) return;
        await api("requests/" + id, { method: "DELETE" });
        toast("Richiesta eliminata");
      } else if ((act === "confirmed" || act === "declined") && requests.find((x) => String(x.id) === id)?.status === "pending") {
        openEmailModal(requests.find((x) => String(x.id) === id), act);
        return;
      } else {
        if (act === "declined" && btn.dataset.cancel && !confirm("Cancellare questa prenotazione? Le date torneranno disponibili sul sito.")) return;
        await api("requests/" + id, { method: "PATCH", body: { status: act } });
        toast(act === "confirmed" ? "Confermata: le date ora sono occupate sul sito" : act === "declined" ? "Rifiutata" : "Rimessa in attesa");
      }
      await Promise.all([loadRequests(), loadBlocks()]);
    } catch (err) { fail(err); }
  });

  // ---------- Calendar ----------
  const calProp = $("#cal-property");
  function fillCalSelect() {
    const keep = calProp.value;
    calProp.innerHTML = Object.entries(PROPS).map(([id, n]) => '<option value="' + id + '">' + esc(n) + "</option>").join("");
    if (keep && PROPS[keep]) calProp.value = keep;
  }
  let calY = Number(today.slice(0, 4)), calM = Number(today.slice(5, 7)) - 1;
  calProp.addEventListener("change", () => { renderCalendar(); renderBlocks(); });
  $("#cal-prev").addEventListener("click", () => { if (--calM < 0) { calM = 11; calY--; } renderCalendar(); });
  $("#cal-next").addEventListener("click", () => { if (++calM > 11) { calM = 0; calY++; } renderCalendar(); });

  function renderCalendar() {
    const prop = calProp.value;
    $("#cal-month").textContent = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(calY, calM, 1)));
    const grid = $("#cal-grid");
    const wd = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map((d) => '<div class="cal-wd">' + d + "</div>").join("");
    const first = new Date(Date.UTC(calY, calM, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(calY, calM + 1, 0)).getUTCDate();
    let html = wd + '<div></div>'.repeat(offset);
    const pb = blocks.filter((b) => b.property === prop);
    const pending = requests.filter((r) => r.property === prop && r.status === "pending");
    for (let d = 1; d <= days; d++) {
      const k = new Date(Date.UTC(calY, calM, d)).toISOString().slice(0, 10);
      let tags = "";
      pb.filter((b) => k >= b.checkin && k < b.checkout).forEach((b) => {
        const label = b.guest_name || b.note || "Bloccato";
        tags += '<span class="tag ' + (b.request_id ? "tag-booking" : "tag-block") + '" title="' + esc(label) + '">' + esc(label) + "</span>";
      });
      pending.filter((r) => k >= r.checkin && k < r.checkout).forEach((r) => {
        tags += '<span class="tag tag-pending" title="In attesa: ' + esc(r.name) + '">' + esc(r.name) + "</span>";
      });
      html += '<div class="cal-day' + (k < today ? " past" : "") + (k === today ? " today" : "") + '"><span class="n">' + d + "</span>" + tags + "</div>";
    }
    grid.innerHTML = html;
  }

  function renderBlocks() {
    const prop = calProp.value;
    const list = blocks.filter((b) => b.property === prop && b.checkout > today);
    const el = $("#block-list");
    if (!list.length) { el.innerHTML = '<p class="muted">Nessuna prenotazione in arrivo per ' + PROPS[prop] + ".</p>"; return; }
    el.innerHTML = list.map((b) =>
      '<div class="block-item" data-id="' + b.id + '"><div><strong>' + fmtShort(b.checkin) + " → " + fmtShort(b.checkout) + "</strong><br>" +
      '<span class="muted">' + (b.request_id ? "Prenotazione · " + esc(b.guest_name || "") : esc(b.note || "Bloccato")) + "</span></div>" +
      '<button class="btn btn-danger btn-small">' + (b.request_id ? "Cancella" : "Rimuovi") + "</button></div>"
    ).join("");
  }

  $("#block-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const id = btn.closest("[data-id]").dataset.id;
    const b = blocks.find((x) => String(x.id) === id);
    const msg = b && b.request_id
      ? "Cancellare questa prenotazione? Le date tornano libere e la richiesta torna \"in attesa\"."
      : "Rimuovere questo blocco? Le date torneranno disponibili sul sito.";
    if (!confirm(msg)) return;
    try {
      await api("blocks/" + id, { method: "DELETE" });
      toast("Date liberate");
      await Promise.all([loadBlocks(), loadRequests()]);
    } catch (err) { fail(err); }
  });

  $("#block-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api("blocks", { method: "POST", body: { property: calProp.value, checkin: f.checkin.value, checkout: f.checkout.value, note: f.note.value } });
      f.reset();
      toast("Date bloccate: ora risultano occupate sul sito");
      await loadBlocks();
    } catch (err) { fail(err); }
  });

  // ---------- Prices ----------
  function rowHtml(s) {
    return "<tr>" +
      '<td><input type="date" class="p-from" value="' + esc(s.from || "") + '" required></td>' +
      '<td><input type="date" class="p-to" value="' + esc(s.to || "") + '" required></td>' +
      '<td><input type="number" class="p-price" min="1" step="1" value="' + esc(s.price ?? "") + '" placeholder="€" required></td>' +
      '<td class="x"><button type="button" class="link-btn p-del" title="Rimuovi">✕</button></td></tr>';
  }

  function gapsOf(seasons) {
    const s = seasons.filter((x) => x.to >= today).sort((a, b) => (a.from < b.from ? -1 : 1));
    const gaps = [];
    for (let i = 1; i < s.length; i++) if (addDays(s[i - 1].to, 1) < s[i].from) gaps.push(fmtShort(addDays(s[i - 1].to, 1)) + " – " + fmtShort(addDays(s[i].from, -1)));
    return gaps;
  }

  function renderPrices() {
    $("#price-list").innerHTML = rates.map((p) => {
      const last = p.seasons.length ? p.seasons[p.seasons.length - 1].to : null;
      const gaps = gapsOf(p.seasons);
      return '<form class="card price-card" data-prop="' + p.id + '">' +
        "<h2>" + esc(p.name) + "</h2>" +
        '<div class="min-nights"><label>Soggiorno minimo</label><input type="number" class="p-min" min="1" max="60" value="' + p.minNights + '"> <span class="muted">notti</span></div>' +
        '<table class="price-table"><thead><tr><th>Dal</th><th>Al (incluso)</th><th>€ / notte</th><th></th></tr></thead><tbody>' +
        p.seasons.map(rowHtml).join("") + "</tbody></table>" +
        (gaps.length ? '<p class="warn">⚠ Nessun prezzo per: ' + gaps.join(", ") + " — queste notti non si possono prenotare.</p>" : "") +
        (last && last < addDays(today, 180) ? '<p class="warn">⚠ I prezzi finiscono il ' + fmtDate(last) + ". Aggiungi la stagione successiva così gli ospiti possono prenotare più avanti.</p>" : "") +
        (!p.seasons.length ? '<p class="warn">⚠ Nessun prezzo inserito: per questa casa non si può prenotare nulla.</p>' : "") +
        '<div class="price-foot"><button type="button" class="btn btn-outline btn-small p-add">+ Aggiungi periodo</button>' +
        '<button type="submit" class="btn btn-primary btn-small">Salva prezzi</button></div>' +
      "</form>";
    }).join("");
  }

  $("#price-list").addEventListener("click", (e) => {
    if (e.target.closest(".p-del")) e.target.closest("tr").remove();
    if (e.target.closest(".p-add")) {
      const tbody = e.target.closest("form").querySelector("tbody");
      const lastTo = $$(".p-to", tbody).map((i) => i.value).filter(Boolean).sort().pop();
      const from = lastTo ? addDays(lastTo, 1) : today;
      tbody.insertAdjacentHTML("beforeend", rowHtml({ from, to: "", price: "" }));
    }
  });

  $("#price-list").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const seasons = $$("tbody tr", f).map((tr) => ({ from: $(".p-from", tr).value, to: $(".p-to", tr).value, price: $(".p-price", tr).value }));
    try {
      await api("rates", { method: "PUT", body: { property: f.dataset.prop, minNights: $(".p-min", f).value, seasons } });
      toast("Prezzi salvati: il sito li usa subito");
      await loadRates();
    } catch (err) { fail(err); }
  });

  // ---------- Messages ----------
  function renderMessages() {
    setBadge("#badge-messages", messages.filter((m) => !m.is_read).length);
    const el = $("#message-list");
    if (!messages.length) { el.innerHTML = '<div class="empty">Nessun messaggio per ora.</div>'; return; }
    el.innerHTML = messages.map((m) =>
      '<article class="card msg' + (m.is_read ? "" : " unread") + '" data-id="' + m.id + '">' +
      '<div class="msg-head"><div><strong>' + esc(m.name) + '</strong> · <a href="mailto:' + esc(m.email) + '">' + esc(m.email) + "</a>" +
      (m.phone ? ' · <a href="tel:' + esc(m.phone) + '">' + esc(m.phone) + "</a>" : "") + (m.lang ? ' <span class="muted">· ' + esc(m.lang.toUpperCase()) + "</span>" : "") + '</div><span class="muted">' + fmtWhen(m.created_at) + "</span></div>" +
      '<div class="req-msg">' + esc(m.message) + "</div>" +
      '<div class="req-actions"><a class="btn btn-outline btn-small" href="mailto:' + esc(m.email) + '?subject=Re%3A%20Case%20in%20Sardegna">Rispondi via email</a>' +
      '<button class="btn btn-outline btn-small" data-act="read">' + (m.is_read ? "Segna come non letto" : "Segna come letto") + "</button>" +
      '<button class="btn btn-danger btn-small" data-act="delete" style="margin-left:auto">Elimina</button></div></article>'
    ).join("");
  }

  $("#message-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const id = Number(btn.closest("[data-id]").dataset.id);
    const m = messages.find((x) => x.id === id);
    try {
      if (btn.dataset.act === "delete") {
        if (!confirm("Eliminare questo messaggio?")) return;
        await api("messages?id=" + id, { method: "DELETE" });
      } else {
        await api("messages", { method: "PATCH", body: { id, read: !m.is_read } });
      }
      await loadMessages();
    } catch (err) { fail(err); }
  });




  // ---------- Alloggi (listings) ----------
  const LANG_FIELDS = [
    ["location", "Zona", "es. Costa sud, Sardegna", "input"],
    ["highlight", "Caratteristica principale", "es. Vista mare", "input"],
    ["teaser", "Frase breve (per la scheda in \"Le nostre case\")", "Una frase che invogli a cliccare", "input"],
    ["description", "Descrizione", "Lascia una riga vuota per iniziare un nuovo paragrafo", "textarea6"],
    ["amenities", "Servizi (uno per riga)", "Aria condizionata\nWi-Fi\n…", "textarea6"],
  ];
  const openListings = new Set();

  async function loadListings() {
    listings = (await api("listings")).listings;
    PROPS = Object.fromEntries(listings.map((l) => [l.id, l.name]));
    fillCalSelect();
    renderListings();
  }

  function listingForm(l) {
    const field = (name, label, ph, kind) => kind === "input"
      ? "<label>" + label + '</label><input type="text" name="' + name + '" value="' + esc(l[name] || "") + '" placeholder="' + esc(ph) + '">'
      : "<label>" + label + '</label><textarea name="' + name + '" rows="6" placeholder="' + esc(ph) + '">' + esc(l[name] || "") + "</textarea>";
    const num = (name, label) => "<div><label>" + label + '</label><input type="number" min="0" name="' + name + '" value="' + (l[name] ?? "") + '"></div>';
    const side = (lang, title) => "<div><h3>" + title + "</h3>" + LANG_FIELDS.map(([f, label, ph, kind]) => field(f + "_" + lang, label, lang === "en" ? "" : ph, kind)).join("") + "</div>";
    return '<form class="listing-form" data-id="' + esc(l.id) + '">' +
      '<label>Nome della casa</label><input type="text" name="name" value="' + esc(l.name) + '" required>' +
      '<p class="l-hint">Indirizzo della pagina: <a href="/alloggi/' + esc(l.id) + '" target="_blank" rel="noopener">/alloggi/' + esc(l.id) + "</a> (non cambia se rinomini la casa)</p>" +
      '<label>CIN — Codice Identificativo Nazionale</label><input type="text" name="cin" value="' + esc(l.cin || "") + '" placeholder="es. IT090000C2XXXXXXXX" style="max-width:360px">' +
      '<p class="l-hint">Obbligatorio per legge per gli affitti brevi: compare sulla pagina della casa e sulla sua scheda. Si ottiene dalla Banca Dati Strutture Ricettive del Ministero del Turismo.</p>' +
      '<div class="l-grid4">' + num("adults", "Adulti") + num("children", "Bambini") + num("size_m2", "Metri quadri") + num("bedrooms", "Camere da letto") + "</div>" +
      '<div class="l-lang">' + side("it", "Italiano") + side("en", "Inglese") + "</div>" +
      '<p class="l-hint">Se lasci vuoto un campo in inglese, sul sito inglese compare il testo italiano (e viceversa).</p>' +
      '<label class="check"><input type="checkbox" name="published"' + (l.published ? " checked" : "") + "> Visibile sul sito</label>" +
      '<div class="l-actions"><button type="submit" class="btn btn-primary btn-small">Salva</button>' +
      '<button type="button" class="btn btn-outline btn-small" data-act="up">↑ Sposta su</button>' +
      '<button type="button" class="btn btn-outline btn-small" data-act="down">↓ Sposta giù</button>' +
      '<button type="button" class="btn btn-danger btn-small" data-act="delete" style="margin-left:auto">Elimina alloggio</button></div>' +
      "</form>";
  }

  function renderListings() {
    const el = $("#listing-list");
    if (!listings.length) { el.innerHTML = '<div class="empty">Nessun alloggio. Premi "+ Nuovo alloggio" per crearne uno.</div>'; return; }
    el.innerHTML = listings.map((l) => {
      const cover = (photos[l.id] && photos[l.id][0] && photos[l.id][0].url) || l.fallback_image || "/images/hero-coast.jpg";
      return '<details class="card listing-card" data-id="' + esc(l.id) + '"' + (openListings.has(l.id) ? " open" : "") + ">" +
        '<summary><img src="' + esc(cover) + '" alt=""><div><div class="l-name">' + esc(l.name) + '</div><div class="l-sub">' + esc(l.location_it || "Zona non ancora indicata") + "</div></div>" +
        '<div class="l-right">' + (l.cin ? "" : '<span class="pill pill-pending">CIN mancante</span>') + '<span class="pill ' + (l.published ? "pill-live" : "pill-hidden") + '">' + (l.published ? "visibile" : "nascosto") + "</span>" +
        (l.published ? '<a class="btn btn-outline btn-small" href="/alloggi/' + esc(l.id) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">Vedi ↗</a>' : "") +
        '<span class="chev">›</span></div></summary>' + listingForm(l) + "</details>";
    }).join("");
    $$("#listing-list details").forEach((d) => d.addEventListener("toggle", () => { d.open ? openListings.add(d.dataset.id) : openListings.delete(d.dataset.id); }));
  }

  $("#listing-list").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { id: f.dataset.id, published: f.published.checked };
    $$("input[name], textarea[name]", f).forEach((el) => { if (el.name !== "published") body[el.name] = el.value; });
    try {
      await api("listings", { method: "PUT", body });
      const hasPrices = (rates.find((r) => r.id === f.dataset.id) || {}).seasons?.length;
      toast(body.published && !hasPrices ? "Salvato. Attenzione: questa casa non ha ancora prezzi, quindi non si può prenotare (scheda Prezzi)." : "Salvato: le modifiche sono già sul sito", body.published && !hasPrices);
      await Promise.all([loadListings(), loadRates(), loadPhotos()]);
    } catch (err) { fail(err); }
  });

  $("#listing-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const id = btn.closest("[data-id]").dataset.id;
    const order = listings.map((l) => l.id);
    const i = order.indexOf(id);
    try {
      if (btn.dataset.act === "delete") {
        if (!confirm("Eliminare \"" + PROPS[id] + "\" con le sue foto, i prezzi e i blocchi? L'operazione non si può annullare.")) return;
        await api("listings?id=" + encodeURIComponent(id), { method: "DELETE" });
        toast("Alloggio eliminato");
      } else {
        const j = btn.dataset.act === "up" ? i - 1 : i + 1;
        if (j < 0 || j >= order.length) return;
        [order[i], order[j]] = [order[j], order[i]];
        await api("listings", { method: "PATCH", body: { order } });
        toast("Ordine aggiornato sul sito");
      }
      await Promise.all([loadListings(), loadRates(), loadPhotos()]);
    } catch (err) { fail(err); }
  });

  $("#listing-new").addEventListener("click", async () => {
    const name = (prompt("Come si chiama il nuovo alloggio? (es. Casa del Faro)") || "").trim();
    if (!name) return;
    try {
      const r = await api("listings", { method: "POST", body: { name } });
      openListings.add(r.id);
      await Promise.all([loadListings(), loadRates(), loadPhotos()]);
      toast("Creato (nascosto). Compila i testi, poi aggiungi prezzi e foto nelle rispettive schede.");
      const card = $('#listing-list details[data-id="' + r.id + '"]');
      if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) { fail(err); }
  });

  // ---------- Photos ----------
  let photos = {};
  async function loadPhotos() { photos = await api("photos"); renderPhotos(); if (listings.length) renderListings(); }

  function renderPhotos() {
    $("#photo-list").innerHTML = Object.entries(PROPS).map(([id, name]) => {
      const list = photos[id] || [];
      return '<div class="card" data-prop="' + id + '">' +
        '<div class="photo-head"><h2>' + name + ' <span class="muted" style="font-size:.9rem;font-family:var(--font-body)">· ' + list.length + " foto</span></h2>" +
        '<label class="btn btn-primary btn-small upload-btn">+ Aggiungi foto<input type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple></label></div>' +
        '<p class="upload-status" hidden></p>' +
        (list.length
          ? '<div class="photo-grid">' + list.map((p, i) =>
              '<div class="photo" data-id="' + p.id + '"><img src="' + p.url + '" alt="" loading="lazy">' +
              (i === 0 ? '<span class="cover">Copertina</span>' : "") + '<span class="num">' + (i + 1) + "</span>" +
              '<div class="photo-tools"><span><button data-act="left" title="Sposta prima"' + (i === 0 ? " disabled" : "") + '>←</button> ' +
              '<button data-act="right" title="Sposta dopo"' + (i === list.length - 1 ? " disabled" : "") + ">→</button></span>" +
              '<button data-act="delete" class="del" title="Elimina">✕</button></div></div>').join("") + "</div>"
          : '<div class="empty">Nessuna foto caricata: il sito mostra l\'immagine provvisoria di ' + name + ".</div>") +
      "</div>";
    }).join("");
  }

  // Shrink to max 2000 px and re-encode as JPEG so every photo uploads quickly and fits the database.
  async function preparePhoto(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (e) { throw new Error(file.name + ": questo browser non riesce a leggere il file. Prova con un JPG o PNG (su iPhone, condividi/esporta come JPG)."); }
    let max = 2000;
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(bmp, 0, 0, w, h);
      const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", attempt < 2 ? 0.85 - attempt * 0.1 : 0.72));
      if (blob && blob.size <= 1350000) return { blob, w, h };
      if (attempt >= 1) max = Math.round(max * 0.8);
    }
    throw new Error(file.name + ": non è stato possibile ridurre abbastanza questa foto");
  }

  async function uploadPhoto(prop, file) {
    const { blob, w, h } = await preparePhoto(file);
    const res = await fetch("/api/admin/photos?property=" + prop + "&w=" + w + "&h=" + h, {
      method: "POST", headers: { "content-type": "image/jpeg" }, body: blob, credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { showLogin(); throw new Error("Accedi di nuovo"); }
    if (!res.ok) throw new Error(file.name + ": " + (data.error || "caricamento non riuscito"));
  }

  $("#photo-list").addEventListener("change", async (e) => {
    const input = e.target.closest("input[type=file]");
    if (!input || !input.files.length) return;
    const card = input.closest("[data-prop]");
    const prop = card.dataset.prop;
    const files = Array.from(input.files);
    const status = card.querySelector(".upload-status");
    status.hidden = false;
    const errors = [];
    for (let i = 0; i < files.length; i++) {
      status.textContent = "Caricamento " + (i + 1) + " di " + files.length + "…";
      try { await uploadPhoto(prop, files[i]); } catch (err) { errors.push(err.message); }
    }
    await loadPhotos().catch(fail);
    const done = files.length - errors.length;
    if (errors.length) toast((done ? done + " caricate. " : "") + errors.join(" · "), true);
    else toast(done === 1 ? "1 foto aggiunta: già visibile sul sito" : done + " foto aggiunte: già visibili sul sito");
  });

  $("#photo-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const prop = btn.closest("[data-prop]").dataset.prop;
    const id = Number(btn.closest("[data-id]").dataset.id);
    const order = (photos[prop] || []).map((p) => p.id);
    const i = order.indexOf(id);
    try {
      if (btn.dataset.act === "delete") {
        if (!confirm("Eliminare questa foto dal sito?")) return;
        await api("photos?id=" + id, { method: "DELETE" });
        toast("Foto eliminata");
      } else {
        const j = btn.dataset.act === "left" ? i - 1 : i + 1;
        [order[i], order[j]] = [order[j], order[i]];
        await api("photos", { method: "PUT", body: { property: prop, order } });
      }
      await loadPhotos();
    } catch (err) { fail(err); }
  });

  // ---------- Privacy ----------
  async function loadPrivacy() {
    const p = await api("privacy");
    $("#privacy-it").value = p.it;
    $("#privacy-en").value = p.en;
    renderPrivacyStatus(p);
  }
  function renderPrivacyStatus(p) {
    const left = [...new Set(unfilled($("#privacy-it").value + "\n" + $("#privacy-en").value))];
    let html = p.isDraft
      ? '<div class="notice notice-warn">Sul sito ora compare la <strong>bozza</strong> iniziale. Non è ancora stata salvata una versione vostra.</div>'
      : '<div class="notice notice-ok">Ultimo salvataggio: <strong>' + fmtDate(p.updated) + "</strong></div>";
    if (left.length) html += '<div class="notice notice-warn">Ancora da compilare: ' + esc(left.join(", ")) + "</div>";
    $("#privacy-status").innerHTML = html;
  }
  $("#privacy-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("privacy", { method: "PUT", body: { it: $("#privacy-it").value, en: $("#privacy-en").value } });
      toast("Informativa salvata: è già online");
      await loadPrivacy();
    } catch (err) { fail(err); }
  });

  // ---------- Guest e-mails ----------
  let emailCfg = { templates: null, configured: false, replyTo: "", from: "", notifyEmail: "" };
  let emailLang = "it";

  async function loadEmails() { emailCfg = await api("emails"); renderEmailTab(); }

  function fillTemplate(text, r, lang) {
    const loc = lang === "en" ? "en-GB" : "it-IT";
    const d = (k) => new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(k + "T00:00:00Z"));
    const vals = {
      name: (r.name || "").split(" ")[0] || r.name, house: PROPS[r.property] || r.property,
      checkin: d(r.checkin), checkout: d(r.checkout), nights: r.nights,
      total: new Intl.NumberFormat(loc, { style: "currency", currency: r.currency || "EUR" }).format(r.total),
      guests: r.guests || "",
    };
    // Italian placeholder names, with the earlier English names still accepted.
    const alias = { nome: "name", casa: "house", arrivo: "checkin", partenza: "checkout", notti: "nights", totale: "total", ospiti: "guests" };
    return text.replace(/\{(nome|casa|arrivo|partenza|notti|totale|ospiti|name|house|checkin|checkout|nights|total|guests)\}/g, (_, k) => vals[alias[k] || k]);
  }
  const unfilled = (t) => (t.match(/\[[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9 ,.]{1,50}\]/g) || []);

  function renderEmailTab() {
    const st = $("#email-status");
    if (!emailCfg.configured) {
      st.innerHTML = '<div class="notice notice-warn"><strong>L\'invio delle email non è ancora attivo.</strong> Puoi già scrivere e salvare i testi: ' +
        "partiranno appena sarà collegato un indirizzo mittente sul vostro dominio (vedi README → \"E-mails to guests\"). Nel frattempo puoi confermare e rifiutare normalmente, solo senza email.</div>";
    } else {
      st.innerHTML = '<div class="notice notice-ok">Le email partono da <strong>' + esc(emailCfg.from) + "</strong>" +
        (emailCfg.notifyEmail ? " · test e avvisi arrivano a <strong>" + esc(emailCfg.notifyEmail) + "</strong>" : "") + "</div>";
    }
    $$("#email-form [data-field]").forEach((el) => {
      const [type, key] = el.dataset.field.split(".");
      el.value = emailCfg.templates[type][emailLang][key];
    });
    $("#reply-to").value = emailCfg.replyTo || "";
    const missing = unfilled(JSON.stringify(emailCfg.templates));
    if (missing.length) {
      st.insertAdjacentHTML("beforeend", '<div class="notice notice-warn">Ancora da compilare: ' + esc([...new Set(missing)].join(", ")) + " — sostituiscili con i dati reali (in entrambe le lingue).</div>");
    }
  }

  function keepEmailEdits() {
    $$("#email-form [data-field]").forEach((el) => {
      const [type, key] = el.dataset.field.split(".");
      emailCfg.templates[type][emailLang][key] = el.value;
    });
    emailCfg.replyTo = $("#reply-to").value.trim();
  }

  $$("#email-lang button").forEach((b) => b.addEventListener("click", () => {
    keepEmailEdits();
    emailLang = b.dataset.lang;
    $$("#email-lang button").forEach((x) => x.classList.toggle("active", x === b));
    renderEmailTab();
  }));

  $("#email-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    keepEmailEdits();
    try {
      await api("emails", { method: "PUT", body: { templates: emailCfg.templates, replyTo: emailCfg.replyTo } });
      toast("Testi delle email salvati");
      await loadEmails();
    } catch (err) { fail(err); }
  });

  $$(".email-test").forEach((b) => b.addEventListener("click", async () => {
    keepEmailEdits();
    const sample = { name: "Maria Rossi", property: "casa-bella", checkin: addDays(today, 30), checkout: addDays(today, 34), nights: 4, total: 380, currency: "EUR", guests: "2 adulti" };
    const t = emailCfg.templates[b.dataset.type][emailLang];
    try {
      const r = await api("emails", { method: "POST", body: { subject: fillTemplate(t.subject, sample, emailLang), body: fillTemplate(t.body, sample, emailLang) } });
      toast("Email di prova inviata a " + r.to);
    } catch (err) { fail(err); }
  }));

  // Confirm / decline dialog with the e-mail preview
  let modalCtx = null;
  function openEmailModal(r, act) {
    const lang = r.lang === "en" ? "en" : "it";
    const type = act === "confirmed" ? "confirm" : "decline";
    const t = emailCfg.templates ? emailCfg.templates[type][lang] : { subject: "", body: "" };
    modalCtx = { r, act };
    $("#modal-title").textContent = (act === "confirmed" ? "Conferma prenotazione — " : "Rifiuta richiesta — ") + r.name;
    $("#modal-intro").textContent = PROPS[r.property] + ", " + fmtDate(r.checkin) + " → " + fmtDate(r.checkout) +
      (act === "confirmed" ? ". Le date risulteranno occupate sul sito." : ".");
    $("#modal-to").value = r.name + " <" + r.email + ">  ·  " + (lang === "en" ? "Inglese" : "Italiano");
    $("#modal-subject").value = fillTemplate(t.subject, r, lang);
    $("#modal-body").value = fillTemplate(t.body, r, lang);
    const send = $("#modal-send");
    send.disabled = !emailCfg.configured;
    send.checked = emailCfg.configured;
    const warn = [];
    if (!emailCfg.configured) warn.push("L'invio delle email non è ancora attivo, quindi non partirà nessuna email: rispondi tu all'ospite.");
    const left = unfilled($("#modal-body").value + $("#modal-subject").value);
    if (left.length) warn.push("Il testo contiene ancora " + [...new Set(left)].join(", ") + ": compilalo qui sotto, oppure una volta per tutte nella scheda Email.");
    $("#modal-warn").textContent = warn.join(" ");
    $("#modal-warn").hidden = !warn.length;
    syncModal();
    $("#email-modal").hidden = false;
  }
  function syncModal() {
    const on = $("#modal-send").checked;
    $("#modal-email").style.opacity = on ? 1 : 0.45;
    $$("#modal-email input:not([readonly]), #modal-email textarea").forEach((el) => (el.disabled = !on));
    $("#modal-ok").textContent = (modalCtx?.act === "confirmed" ? "Conferma prenotazione" : "Rifiuta richiesta") + (on ? " e invia email" : "");
  }
  $("#modal-send").addEventListener("change", syncModal);
  $("#modal-cancel").addEventListener("click", () => { $("#email-modal").hidden = true; });
  $("#modal-ok").addEventListener("click", async () => {
    const { r, act } = modalCtx;
    const body = { status: act };
    if ($("#modal-send").checked) body.email = { subject: $("#modal-subject").value, body: $("#modal-body").value };
    const ok = $("#modal-ok");
    ok.disabled = true;
    try {
      const res = await api("requests/" + r.id, { method: "PATCH", body });
      $("#email-modal").hidden = true;
      const what = act === "confirmed" ? "Confermata: date occupate sul sito" : "Rifiutata";
      if (res.emailError) toast(what + ", ma l'email non è partita: " + res.emailError, true);
      else toast(what + (res.emailSent ? " · email inviata a " + r.email : ""));
      await Promise.all([loadRequests(), loadBlocks()]);
    } catch (err) { fail(err); }
    finally { ok.disabled = false; }
  });

  // ---------- Start ----------
  fetch("/api/admin/login", { credentials: "same-origin" })
    .then((r) => r.json())
    .then((d) => {
      if (!d.configured) {
        showLogin();
        $("#login-error").textContent = "La password di amministrazione non è ancora stata impostata (ADMIN_PASSWORD — vedi README).";
        $("#login-error").hidden = false;
      } else if (d.loggedIn) showApp();
      else showLogin();
    })
    .catch(() => {
      showLogin();
      $("#login-error").textContent = "Impossibile raggiungere il server. Riprova tra poco.";
      $("#login-error").hidden = false;
    });

  // Refresh requests/messages every 2 minutes while the dashboard is open.
  setInterval(() => { if (!$("#app-view").hidden) { loadRequests().catch(() => {}); loadMessages().catch(() => {}); } }, 120000);
})();
