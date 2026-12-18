// Served through the server so the page gets its full address, language links
// and share preview.
import { getDb } from "../_lib/db.js";
import { renderPage } from "../_lib/render.js";
export const onRequestGet = (ctx) => renderPage(ctx, "en", "contact", getDb);
