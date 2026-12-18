/*
  Dependency-free booking calendar + price calculator.

  How it works
  ------------
  - Reads a small JSON file (in /data/) listing nightly rates by date range
    ("seasons") and any already-booked date ranges ("blocked").
  - Renders a one-month-at-a-time calendar. Past dates and blocked dates
    are disabled. The guest clicks a check-in day, then a check-out day.
  - The total price is calculated client-side by adding up the nightly
    rate for every night in the selected range.
  - Once a valid range is selected, the request form (name/email/message)
    is revealed with the dates and price filled into a hidden field, so
    whoever receives the form submission sees exactly what was requested.

  This does NOT talk to Airbnb/Booking.com or take payment — it's a
  self-hosted "check availability + get a quote" tool. You keep the
  rates and already-booked dates up to date by editing the JSON file in
  /data/ (see README.md).
*/

(function () {
  "use strict";

  const MS_PER_DAY = 86400000;

  function toDateKey(d) {
    return d.toISOString().slice(0, 10);
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  function startOfTodayUTC() {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  function inRange(dateKey, fromKey, toKey) {
    return dateKey >= fromKey && dateKey <= toKey;
  }

  function rateForNight(dateKey, rates) {
    for (const season of rates.seasons || []) {
      if (inRange(dateKey, season.from, season.to)) return season.pricePerNight;
    }
    return null;
  }

  function isBlocked(dateKey, rates) {
    for (const range of rates.blocked || []) {
      if (inRange(dateKey, range.from, range.to)) return true;
    }
    return false;
  }

  function formatMoney(amount, currency) {
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "EUR", maximumFractionDigits: 0 }).format(amount);
    } catch (e) {
      return (currency || "EUR") + " " + amount;
    }
  }

  function formatDate(dateKey, locale) {
    const d = parseDateKey(dateKey);
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
  }

  function init(container) {
    const ratesUrl = container.getAttribute("data-rates");
    const locale = container.getAttribute("data-locale") || "en";
    let labels;
    try {
      labels = JSON.parse(container.getAttribute("data-labels") || "{}");
    } catch (e) {
      labels = {};
    }
    const L = Object.assign({
      prev: "‹",
      next: "›",
      checkin: "Check-in",
      checkout: "Check-out",
      nights: "nights",
      total: "Total",
      selectCheckin: "Select your check-in date",
      selectCheckout: "Now select your check-out date",
      noRate: "No rate set for these dates yet — contact us for a quote.",
      minNights: "Minimum stay",
      request: "Request this stay",
      namePlaceholder: "Your full name",
      emailPlaceholder: "you@example.com",
      messagePlaceholder: "Anything else we should know?",
      send: "Send request",
      nameLabel: "Name",
      emailLabel: "Email",
      messageLabel: "Message"
    }, labels);

    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "booking-calendar";
    container.appendChild(wrap);

    const nav = document.createElement("div");
    nav.className = "booking-cal-nav";
    nav.innerHTML =
      '<button type="button" class="booking-cal-prev" aria-label="' + L.prev + '">' + L.prev + "</button>" +
      '<div class="booking-cal-month"></div>' +
      '<button type="button" class="booking-cal-next" aria-label="' + L.next + '">' + L.next + "</button>";
    wrap.appendChild(nav);

    const grid = document.createElement("div");
    grid.className = "booking-cal-grid";
    wrap.appendChild(grid);

    const summary = document.createElement("div");
    summary.className = "booking-cal-summary";
    wrap.appendChild(summary);

    const formBox = document.createElement("div");
    formBox.className = "booking-request-form";
    formBox.hidden = true;
    formBox.innerHTML =
      '<form class="booking-form" action="#" method="post">' +
      '<input type="hidden" name="stay" class="booking-stay-field">' +
      "<div>" +
      '<label>' + L.nameLabel + "</label>" +
      '<input type="text" name="name" placeholder="' + L.namePlaceholder + '" required>' +
      "</div>" +
      "<div>" +
      '<label>' + L.emailLabel + "</label>" +
      '<input type="email" name="email" placeholder="' + L.emailPlaceholder + '" required>' +
      "</div>" +
      "<div>" +
      '<label>' + L.messageLabel + "</label>" +
      '<textarea name="message" placeholder="' + L.messagePlaceholder + '"></textarea>' +
      "</div>" +
      '<button type="submit" class="btn btn-primary">' + L.send + "</button>" +
      "</form>";
    wrap.appendChild(formBox);

    let rates = null;
    let viewYear, viewMonth; // viewMonth is 0-indexed
    let checkin = null; // dateKey
    let checkout = null; // dateKey

    const today = startOfTodayUTC();
    viewYear = today.getUTCFullYear();
    viewMonth = today.getUTCMonth();

    fetch(ratesUrl)
      .then((r) => r.json())
      .then((data) => {
        rates = data;
        render();
      })
      .catch(() => {
        summary.textContent = L.noRate;
      });

    function render() {
      renderMonthLabel();
      renderGrid();
      renderSummary();
    }

    function renderMonthLabel() {
      const d = new Date(Date.UTC(viewYear, viewMonth, 1));
      nav.querySelector(".booking-cal-month").textContent =
        new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(d);
    }

    function renderGrid() {
      grid.innerHTML = "";
      const firstOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1));
      const startWeekday = (firstOfMonth.getUTCDay() + 6) % 7; // Monday = 0
      const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

      for (let i = 0; i < startWeekday; i++) {
        const blank = document.createElement("div");
        blank.className = "booking-cal-day booking-cal-blank";
        grid.appendChild(blank);
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(Date.UTC(viewYear, viewMonth, day));
        const key = toDateKey(date);
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "booking-cal-day";
        cell.textContent = String(day);

        const isPast = key < toDateKey(today);
        const blocked = rates && isBlocked(key, rates);
        const hasRate = rates && rateForNight(key, rates) !== null;

        if (isPast || blocked || !hasRate) {
          cell.classList.add("is-disabled");
          cell.disabled = true;
        } else {
          cell.addEventListener("click", () => onDayClick(key));
        }

        if (checkin && key === checkin) cell.classList.add("is-checkin");
        if (checkout && key === checkout) cell.classList.add("is-checkout");
        if (checkin && checkout && key > checkin && key < checkout) cell.classList.add("is-in-range");

        grid.appendChild(cell);
      }
    }

    function onDayClick(key) {
      if (!checkin || (checkin && checkout)) {
        checkin = key;
        checkout = null;
      } else if (key > checkin) {
        // verify every night between checkin and key is available
        let ok = true;
        let cursor = parseDateKey(checkin);
        const end = parseDateKey(key);
        while (cursor < end) {
          const cKey = toDateKey(cursor);
          if (isBlocked(cKey, rates) || rateForNight(cKey, rates) === null) {
            ok = false;
            break;
          }
          cursor = new Date(cursor.getTime() + MS_PER_DAY);
        }
        if (ok) {
          checkout = key;
        } else {
          checkin = key;
          checkout = null;
        }
      } else {
        checkin = key;
        checkout = null;
      }
      render();
    }

    function renderSummary() {
      if (!checkin) {
        summary.innerHTML = '<p class="booking-cal-hint">' + L.selectCheckin + "</p>";
        formBox.hidden = true;
        return;
      }
      if (checkin && !checkout) {
        summary.innerHTML =
          '<p class="booking-cal-hint">' + L.checkin + ": <strong>" + formatDate(checkin, locale) + "</strong> — " + L.selectCheckout + "</p>";
        formBox.hidden = true;
        return;
      }

      let cursor = parseDateKey(checkin);
      const end = parseDateKey(checkout);
      let nights = 0;
      let total = 0;
      let allRated = true;
      while (cursor < end) {
        const cKey = toDateKey(cursor);
        const rate = rateForNight(cKey, rates);
        if (rate === null) allRated = false;
        else total += rate;
        nights++;
        cursor = new Date(cursor.getTime() + MS_PER_DAY);
      }

      const minNights = rates.minNights || 1;
      let html =
        '<div class="booking-cal-dates">' +
        "<span>" + L.checkin + ": <strong>" + formatDate(checkin, locale) + "</strong></span>" +
        "<span>" + L.checkout + ": <strong>" + formatDate(checkout, locale) + "</strong></span>" +
        "</div>";

      if (!allRated) {
        html += '<p class="booking-cal-hint">' + L.noRate + "</p>";
        summary.innerHTML = html;
        formBox.hidden = true;
        return;
      }

      html +=
        '<p class="booking-cal-total">' + nights + " " + L.nights + " · " +
        "<strong>" + formatMoney(total, rates.currency) + "</strong> " + L.total.toLowerCase() + "</p>";

      if (nights < minNights) {
        html += '<p class="booking-cal-hint">' + L.minNights + ": " + minNights + "+ </p>";
      }

      summary.innerHTML = html;

      const stayField = formBox.querySelector(".booking-stay-field");
      stayField.value =
        formatDate(checkin, locale) + " \u2192 " + formatDate(checkout, locale) +
        " (" + nights + " " + L.nights + ", " + formatMoney(total, rates.currency) + ")";
      formBox.hidden = false;
    }

    nav.querySelector(".booking-cal-prev").addEventListener("click", () => {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      render();
    });
    nav.querySelector(".booking-cal-next").addEventListener("click", () => {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      render();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".booking-calendar-mount").forEach(init);
  });
})();
