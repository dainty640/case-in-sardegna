// GET /api/admin/privacy → { it, en, updated, isDraft }
// PUT /api/admin/privacy  { it, en } → save (and set today's date as "last updated")
import { getDb, json, handleError, readJson, HttpError, clean, getSetting, setSettingStmt, todayUTC } from "../../_lib/db.js";
import { loadPrivacy } from "../../_lib/privacy.js";

export async function onRequestGet({ env }) {
  try {
    return json(await loadPrivacy(await getDb(env), getSetting));
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const body = await readJson(request);
    const it = clean(body.it, 30000);
    const en = clean(body.en, 30000);
    if (!it || !en) throw new HttpError(400, "Il testo italiano e quello inglese non possono essere vuoti");
    const db = await getDb(env);
    await setSettingStmt(db, "privacy", { it, en, updated: todayUTC() }).run();
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
