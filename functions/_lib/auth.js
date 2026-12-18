// Admin login: one password, set as the ADMIN_PASSWORD environment variable
// (encrypted "secret") in the Cloudflare Pages project settings.
// After login the browser gets an HttpOnly cookie signed with that password,
// valid for 14 days. Changing the password logs everyone out.

const COOKIE = "cs_admin";
const MAX_AGE = 60 * 60 * 24 * 14;
const enc = new TextEncoder();

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function secretOf(env) {
  if (!env.ADMIN_PASSWORD) return null;
  return "case-in-sardegna:" + env.ADMIN_PASSWORD;
}

export async function checkPassword(env, password) {
  const secret = secretOf(env);
  if (!secret || typeof password !== "string") return false;
  // Compare HMACs rather than raw strings so timing reveals nothing.
  const [a, b] = await Promise.all([hmac(secret, "pw:" + password), hmac(secret, "pw:" + env.ADMIN_PASSWORD)]);
  return safeEqual(a, b);
}

export async function makeSessionCookie(env, secure) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const sig = await hmac(secretOf(env), "session:" + exp);
  return `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${MAX_AGE}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}

export async function isLoggedIn(request, env) {
  const secret = secretOf(env);
  if (!secret) return false;
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(new RegExp("(?:^|;\\s*)" + COOKIE + "=(\\d+)\\.([A-Za-z0-9_-]+)"));
  if (!m) return false;
  const exp = Number(m[1]);
  if (!exp || exp < Date.now() / 1000) return false;
  const expected = await hmac(secret, "session:" + exp);
  return safeEqual(expected, m[2]);
}
