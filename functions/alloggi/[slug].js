// Italian listing page: /alloggi/<web-address>
import { getDb } from "../_lib/db.js";
import { renderListing } from "../_lib/render.js";
export const onRequestGet = (ctx) => renderListing(ctx, "it", getDb);
