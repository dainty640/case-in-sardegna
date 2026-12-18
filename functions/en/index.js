// Served through the server so the page gets its full address, language links
// and share preview, plus the houses row built from the listings.
import { getDb } from "../_lib/db.js";
import { renderPage } from "../_lib/render.js";
export const onRequestGet = (ctx) => renderPage(ctx, "en", "home", getDb, { withGrid: true });
