export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Optional: add API/Worker routes here using env.CASHFREE_SECRET_KEY, etc.
    if (url.pathname.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "API route not configured" }), {
        status: 501,
        headers: { "content-type": "application/json" },
      });
    }

    // Serve Vite SPA assets from dist/
    return env.ASSETS.fetch(request);
  },
};
