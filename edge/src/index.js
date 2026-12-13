export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = new URL(env.ORIGIN);
    const target = new URL(url.pathname + url.search, origin);

    // The app only answers GET; link previewers and uptime checks often send HEAD.
    const isHead = request.method === "HEAD";
    const proxied = new Request(target, isHead ? new Request(request, { method: "GET" }) : request);
    proxied.headers.set("X-Forwarded-Host", url.host);
    proxied.headers.set("X-Forwarded-Proto", "https");

    const isStatic = url.pathname.startsWith("/static/");
    const versioned = isStatic && url.searchParams.has("v");
    let response;
    try {
      // The origin is in Europe; cache static files at the edge so phones in the room load fast.
      // Short lifetimes on purpose: a deploy must reach every browser within minutes.
      const cf = isStatic ? { cacheEverything: true, cacheTtl: versioned ? 300 : 60 } : undefined;
      response = await fetch(proxied, { redirect: "manual", cf });
    } catch {
      return new Response("Santa Claude is checking his list. Try again in a moment.", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "10" },
      });
    }

    // Keep visitors on our domain if the app ever redirects to its own host.
    const location = response.headers.get("location");
    if (location && location.startsWith(origin.origin)) {
      const headers = new Headers(response.headers);
      headers.set("location", url.origin + location.slice(origin.origin.length));
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    if (isStatic && response.ok) {
      // Cloudflare's default would tell browsers to keep static files for 4 hours, which paired
      // stale modules with new ones after a deploy.
      const headers = new Headers(response.headers);
      headers.set("cache-control", versioned ? "public, max-age=300" : "public, max-age=0, must-revalidate");
      response = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    return isHead ? new Response(null, response) : response;
  },
};
