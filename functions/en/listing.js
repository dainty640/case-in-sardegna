// The bare listing template isn't a page of its own.
export const onRequest = () => new Response("Not found", { status: 404 });
