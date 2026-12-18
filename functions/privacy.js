// Privacy policy page: the text comes from the dashboard (Privacy tab).
import { getDb, getSetting } from "./_lib/db.js";
import { renderPage, simpleMarkup, LANGS } from "./_lib/render.js";
import { loadPrivacy } from "./_lib/privacy.js";

export const onRequestGet = (ctx) =>
  renderPage(ctx, "it", "privacy", getDb, {
    extraSlots: async (db) => {
      const p = await loadPrivacy(db, getSetting);
      const date = p.updated
        ? new Intl.DateTimeFormat("it" === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(p.updated + "T00:00:00Z"))
        : null;
      return {
        "privacy-body": { html: simpleMarkup(p.it) },
        "privacy-updated": date ? { text: LANGS.it.updated + ": " + date } : null,
      };
    },
  });
