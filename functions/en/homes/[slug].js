// English listing page: /en/homes/<web-address>
import { getDb } from "../../_lib/db.js";
import { renderListing } from "../../_lib/render.js";
export const onRequestGet = (ctx) => renderListing(ctx, "en", getDb);
