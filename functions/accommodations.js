// Italian "Le nostre case" page, with the cards built from the listings in the database.
import { getDb } from "./_lib/db.js";
import { renderGrid } from "./_lib/render.js";
export const onRequestGet = (ctx) => renderGrid(ctx, "it", getDb);
