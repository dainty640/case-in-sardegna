// Hides the backend source files: without this, Cloudflare Pages would also
// serve the /functions folder as plain static files.
export function onRequest() {
  return new Response("Not found", { status: 404 });
}
