/**
 * Passes visits on to our analytics (github.com/joncoronel/analytics) through this site's own
 * address, as blockers stop some requests to other domains. The script itself comes in
 * through a rewrite in next.config.mjs.
 *
 * To our analytics, this server is the one that's connected. So it names the visitor in
 * headers, which count only with the key: STATS_FORWARD_KEY, the same value as FORWARD_KEY of
 * the analytics Worker. Names of places come encoded from Vercel, and are decoded over there.
 */
export async function POST(request: Request): Promise<Response> {
  const key = process.env.STATS_FORWARD_KEY;
  const ip = request.headers.get("x-real-ip");
  // Nothing to count: not set up here, or not on Vercel.
  if (!key || !ip) return new Response(null, { status: 204 });

  const headers = new Headers({
    "x-forward-key": key,
    "x-visitor-ip": ip,
  });
  const pass = (from: string, to = from): void => {
    const value = request.headers.get(from);
    if (value) headers.set(to, value);
  };
  pass("origin");
  pass("user-agent");
  pass("x-vercel-ip-country", "x-visitor-country");
  pass("x-vercel-ip-country-region", "x-visitor-region");
  pass("x-vercel-ip-city", "x-visitor-city");

  const site = new URL(request.url).searchParams.get("site") ?? "";
  try {
    const answer = await fetch(
      `https://stats.joncoronel.com/api/track?site=${encodeURIComponent(site)}`,
      {
        method: "POST",
        headers,
        body: await request.text(),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    // A page view is answered with its id, which the script needs to add time to it.
    return new Response(answer.status === 204 ? null : await answer.text(), {
      status: answer.status,
      headers: {
        "content-type": answer.headers.get("content-type") ?? "text/plain",
        "cache-control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
