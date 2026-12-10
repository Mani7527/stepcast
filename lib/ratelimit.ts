// Tiny fixed-window rate limiter, kept in memory per server instance.
// Not a hard guarantee on serverless (each instance counts separately), but it stops
// casual scripts from burning the Gemini quota or filling the database.

const buckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "local"
  );
}

/**
 * Returns a 429 response when `req`'s IP has made more than `limit` calls to `name`
 * in the current window, otherwise null (and counts the call).
 */
export function rateLimit(req: Request, name: string, limit: number, windowMs: number): Response | null {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const key = `${name}:${clientIp(req)}`;
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  if (bucket.count >= limit) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    return Response.json(
      { error: `Too many requests — please wait ${retryAfter} seconds and try again.` },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }
  bucket.count++;
  return null;
}
