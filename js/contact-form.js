// Sends the contact page form to /api/contact (messages show up in /admin/).
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", () => {
    const form = document.querySelector("form.contact-form");
    if (!form) return;
    const ok = form.getAttribute("data-success");
    const fail = form.getAttribute("data-error");
    const status = document.createElement("p");
    status.hidden = true;
    form.appendChild(status);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const btn = form.querySelector("button[type=submit]");
      const label = btn.textContent;
      btn.disabled = true;
      status.hidden = true;
      const payload = Object.fromEntries(new FormData(form).entries());
      payload.lang = document.documentElement.lang;
      fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
        .then((r) => { if (!r.ok) throw new Error(); })
        .then(() => {
          form.reset();
          status.className = "booking-success";
          status.textContent = ok;
          status.hidden = false;
        })
        .catch(() => {
          status.className = "booking-error";
          status.textContent = fail;
          status.hidden = false;
        })
        .finally(() => { btn.disabled = false; btn.textContent = label; });
    });
  });
})();
