/*
  Booking calendar + price calculator + request form (no dependencies).

  - Reads prices and booked dates live from /api/availability?property=...
    (managed in the dashboard at /admin/).
  - Past and booked days are disabled; booked days are shown struck through.
  - A booked day can still be chosen as a DEPARTURE day (same-day changeover).
  - After choosing dates, the guest sees the total and can send a request,
    which is saved for the owners to confirm in /admin/.

  Markup:  <div class="booking-calendar-mount" data-property="casa-bella"
                data-locale="it-IT" data-labels='{...}'></div>
*/

(function () {
  "use strict";

  function addDays(key, n) {
    const d = new Date(key + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function todayKey() {
    const n = new Date();
    return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())).toISOString().slice(0, 10);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function init(container) {
    const property = container.getAttribute("data-property");
    const locale = container.getAttribute("data-locale") || "en-GB";
    const lang = locale.slice(0, 2);
    let labels = {};
    try { labels = JSON.parse(container.getAttribute("data-labels") || "{}"); } catch (e) { /* defaults */ }
    const L = Object.assign({
      checkin: "Check-in", checkout: "Check-out", nights: "nights", night: "night", total: "Total",
      selectCheckin: "Select your check-in date", selectCheckout: "Now select your check-out date",
      noRate: "No price is set for some of these dates — please contact us.",
      minNights: "Minimum stay", available: "Available", selected: "Your stay", booked: "Booked",
      nameLabel: "Name", emailLabel: "Email", phoneLabel: "Phone (optional)", guestsLabel: "Guests",
      messageLabel: "Message", namePlaceholder: "Your full name", emailPlaceholder: "you@example.com",
      guestsPlaceholder: "e.g. 2 adults, 1 child", messagePlaceholder: "Anything else we should know?",
      send: "Send request", sending: "Sending…",
      success: "Thank you! Your request has been sent. We'll get back to you within 24 hours.",
      error: "Something went wrong. Please try again or contact us.",
      unavailable: "The calendar can't be loaded right now — please contact us for availability.",
      reset: "Change dates"
    }, labels);

    const fmtDate = (k) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(k + "T00:00:00Z"));
    let currency = "EUR";
    const fmtMoney = (n) => {
      try { return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(n); }
      catch (e) { return n + " " + currency; }
    };

    // Weekday initials, Monday first
    const weekdays = [];
    for (let i = 0; i < 7; i++) {
      weekdays.push(new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i))));
    }

    container.innerHTML =
      '<div class="booking-calendar">' +
        "<div>" +
          '<div class="booking-cal-nav">' +
            '<button type="button" class="booking-cal-prev" aria-label="‹">‹</button>' +
            '<div class="booking-cal-month"></div>' +
            '<button type="button" class="booking-cal-next" aria-label="›">›</button>' +
          "</div>" +
          '<div class="booking-cal-weekdays">' + weekdays.map((w) => "<span>" + esc(w) + "</span>").join("") + "</div>" +
          '<div class="booking-cal-grid"></div>' +
          '<div class="booking-cal-legend"><span>' + esc(L.available) + '</span><span class="lg-selected">' + esc(L.selected) +
            '</span><span class="lg-booked">' + esc(L.booked) + "</span></div>" +
        "</div>" +
        '<div class="booking-cal-side">' +
          '<div class="booking-cal-summary"></div>' +
          '<div class="booking-request-form" hidden>' +
            '<form class="booking-form" novalidate>' +
              '<div class="hp-field" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>' +
              "<div><label>" + esc(L.nameLabel) + '</label><input type="text" name="name" placeholder="' + esc(L.namePlaceholder) + '" required autocomplete="name"></div>' +
              "<div><label>" + esc(L.emailLabel) + '</label><input type="email" name="email" placeholder="' + esc(L.emailPlaceholder) + '" required autocomplete="email"></div>' +
              '<div class="form-row">' +
                "<div><label>" + esc(L.phoneLabel) + '</label><input type="tel" name="phone" autocomplete="tel"></div>' +
                "<div><label>" + esc(L.guestsLabel) + '</label><input type="text" name="guests" placeholder="' + esc(L.guestsPlaceholder) + '"></div>' +
              "</div>" +
              "<div><label>" + esc(L.messageLabel) + '</label><textarea name="message" placeholder="' + esc(L.messagePlaceholder) + '"></textarea></div>' +
              '<p class="booking-error" hidden></p>' +
              '<button type="submit" class="btn btn-primary">' + esc(L.send) + "</button>" +
              (L.privacyUrl ? '<p class="form-note">' + esc(L.privacyText) + ' <a href="' + esc(L.privacyUrl) + '">' + esc(L.privacyLink) + "</a>.</p>" : "") +
            "</form>" +
          "</div>" +
        "</div>" +
      "</div>";

    const $ = (sel) => container.querySelector(sel);
    const grid = $(".booking-cal-grid");
    const summary = $(".booking-cal-summary");
    const formBox = $(".booking-request-form");
    const form = $(".booking-form");
    const errorEl = $(".booking-error");

    let rates = null;
    let checkin = null, checkout = null;
    const today = todayKey();
    let viewYear = Number(today.slice(0, 4)), viewMonth = Number(today.slice(5, 7)) - 1;

    const rateFor = (k) => {
      for (const s of rates.seasons) if (k >= s.from && k <= s.to) return s.pricePerNight;
      return null;
    };
    const isBooked = (k) => rates.blocked.some((b) => k >= b.from && k <= b.to);
    const nightOk = (k) => k >= today && !isBooked(k) && rateFor(k) !== null;
    function rangeOk(a, b) { // every night from a to the night before b
      for (let k = a; k < b; k = addDays(k, 1)) if (!nightOk(k)) return false;
      return true;
    }

    fetch("/api/availability?property=" + encodeURIComponent(property))
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((data) => { rates = data; currency = data.currency || "EUR"; render(); })
      .catch(() => {
        $(".booking-calendar").innerHTML = '<p class="booking-cal-hint">' + esc(L.unavailable) + "</p>";
      });

    function render() {
      $(".booking-cal-month").textContent = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" })
        .format(new Date(Date.UTC(viewYear, viewMonth, 1)));
      const atStart = viewYear === Number(today.slice(0, 4)) && viewMonth === Number(today.slice(5, 7)) - 1;
      $(".booking-cal-prev").disabled = atStart;
      $(".booking-cal-prev").style.visibility = atStart ? "hidden" : "visible";
      renderGrid();
      renderSummary();
    }

    function renderGrid() {
      grid.innerHTML = "";
      const first = new Date(Date.UTC(viewYear, viewMonth, 1));
      const offset = (first.getUTCDay() + 6) % 7;
      const days = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
      for (let i = 0; i < offset; i++) {
        const b = document.createElement("div");
        b.className = "booking-cal-day booking-cal-blank";
        grid.appendChild(b);
      }
      for (let d = 1; d <= days; d++) {
        const k = new Date(Date.UTC(viewYear, viewMonth, d)).toISOString().slice(0, 10);
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "booking-cal-day";
        cell.textContent = d;

        const choosingCheckout = checkin && !checkout && k > checkin;
        const selectable = choosingCheckout ? rangeOk(checkin, k) : nightOk(k);

        if (!selectable) {
          cell.disabled = true;
          cell.classList.add("is-disabled");
          if (k >= today && isBooked(k)) cell.classList.add("is-booked");
        } else {
          cell.addEventListener("click", () => pick(k));
        }
        if (k === checkin) cell.classList.add("is-checkin");
        if (k === checkout) cell.classList.add("is-checkout");
        if (checkin && checkout && k > checkin && k < checkout) cell.classList.add("is-in-range");
        grid.appendChild(cell);
      }
    }

    function pick(k) {
      if (!checkin || checkout || k <= checkin) { checkin = k; checkout = null; }
      else if (rangeOk(checkin, k)) { checkout = k; }
      else { checkin = k; checkout = null; }
      render();
    }

    function renderSummary() {
      if (!checkin) {
        summary.innerHTML = '<p class="booking-cal-hint">' + esc(L.selectCheckin) + "</p>" +
          (rates.minNights > 1 ? '<p class="booking-cal-hint">' + esc(L.minNights) + ": " + rates.minNights + " " + esc(L.nights) + "</p>" : "");
        formBox.hidden = true;
        return;
      }
      if (!checkout) {
        summary.innerHTML = '<p class="booking-cal-hint">' + esc(L.checkin) + ": <strong>" + esc(fmtDate(checkin)) + "</strong></p>" +
          '<p class="booking-cal-hint">' + esc(L.selectCheckout) + "</p>";
        formBox.hidden = true;
        return;
      }
      let nights = 0, total = 0, missing = false;
      for (let k = checkin; k < checkout; k = addDays(k, 1)) {
        const r = rateFor(k);
        if (r === null) missing = true; else total += r;
        nights++;
      }
      let html = '<div class="booking-cal-dates"><span>' + esc(L.checkin) + ": <strong>" + esc(fmtDate(checkin)) + "</strong></span><span>" +
        esc(L.checkout) + ": <strong>" + esc(fmtDate(checkout)) + "</strong></span></div>";
      if (missing) {
        summary.innerHTML = html + '<p class="booking-cal-hint">' + esc(L.noRate) + "</p>";
        formBox.hidden = true;
        return;
      }
      html += '<p class="booking-cal-total">' + nights + " " + esc(nights === 1 ? L.night : L.nights) + " · <strong>" + esc(fmtMoney(total)) + "</strong> " + esc(L.total.toLowerCase()) + "</p>";
      if (nights < rates.minNights) {
        html += '<p class="booking-error">' + esc(L.minNights) + ": " + rates.minNights + " " + esc(L.nights) + "</p>";
        summary.innerHTML = html;
        formBox.hidden = true;
        return;
      }
      summary.innerHTML = html;
      formBox.hidden = false;
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      errorEl.hidden = true;
      const fd = new FormData(form);
      const payload = Object.fromEntries(fd.entries());
      if (!payload.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email.trim())) {
        errorEl.textContent = L.nameLabel + " / " + L.emailLabel + " ✱";
        errorEl.hidden = false;
        return;
      }
      Object.assign(payload, { property, checkin, checkout, lang });
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.textContent = L.sending;
      fetch("/api/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
        .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
        .then(({ ok, data }) => {
          if (!ok) throw new Error(data.error || L.error);
          summary.innerHTML = '<div class="booking-success">' + esc(L.success) + "</div>";
          formBox.hidden = true;
          form.reset();
        })
        .catch((err) => {
          errorEl.textContent = err.message && err.message !== "Failed to fetch" ? err.message : L.error;
          errorEl.hidden = false;
        })
        .finally(() => { btn.disabled = false; btn.textContent = L.send; });
    });

    $(".booking-cal-prev").addEventListener("click", () => { if (--viewMonth < 0) { viewMonth = 11; viewYear--; } render(); });
    $(".booking-cal-next").addEventListener("click", () => { if (++viewMonth > 11) { viewMonth = 0; viewYear++; } render(); });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".booking-calendar-mount").forEach(init);
  });
})();
