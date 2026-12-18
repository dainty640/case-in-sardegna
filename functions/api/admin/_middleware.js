// Every /api/admin/* call needs a valid login cookie, except the login call itself.

import { isLoggedIn } from "../../_lib/auth.js";
import { json } from "../../_lib/db.js";

export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname.replace(/\/+$/, "");
  if (path === "/api/admin/login") return next();
  if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD is not set for this project (see README)." }, 503);
  if (!(await isLoggedIn(request, env))) return json({ error: "Not logged in" }, 401);
  // Block cross-site form posts (belt and braces on top of the SameSite cookie).
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return json({ error: "Bad origin" }, 403);
  }
  return next();
}
