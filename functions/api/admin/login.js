// POST /api/admin/login  { password }   → sets the session cookie
// DELETE /api/admin/login               → logs out
// GET /api/admin/login                  → { loggedIn: true|false }

import { checkPassword, makeSessionCookie, clearSessionCookie, isLoggedIn } from "../../_lib/auth.js";
import { json, readJson } from "../../_lib/db.js";

const isSecure = (request) => new URL(request.url).protocol === "https:";

export async function onRequestGet({ request, env }) {
  return json({ loggedIn: await isLoggedIn(request, env), configured: !!env.ADMIN_PASSWORD });
}

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD) return json({ error: "La password ADMIN_PASSWORD non è impostata per questo progetto (vedi README)." }, 503);
  const { password } = await readJson(request).catch(() => ({}));
  if (!(await checkPassword(env, password))) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return json({ error: "Password errata" }, 401);
  }
  return json({ ok: true }, 200, { "set-cookie": await makeSessionCookie(env, isSecure(request)) });
}

export async function onRequestDelete({ request }) {
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie(isSecure(request)) });
}
