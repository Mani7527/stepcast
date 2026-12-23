// Fixed-window rate limits, per client IP. `rateLimit` counts in memory, per server instance: free and
// instant. `sharedRateLimit` also counts in Postgres, so the limit holds across all serverless instances;
// it guards the calls that cost money (AI) or storage. If the database can't answer, the in-memory count stands.

import { sharedRateHit } from "./store";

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
  if (bucket.count >= limit) return tooMany(Math.ceil((bucket.resetAt - now) / 1000));
  bucket.count++;
  return null;
}

function tooMany(retryAfter: number): Response {
  const wait = retryAfter > 90 ? `${Math.ceil(retryAfter / 60)} minutes` : `${retryAfter} seconds`;
  return Response.json(
    { error: `Too many requests. Wait ${wait}, then try again.` },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

export async function sharedRateLimit(req: Request, name: string, limit: number, windowMs: number): Promise<Response | null> {
  const local = rateLimit(req, name, limit, windowMs);
  if (local) return local;
  const wait = await sharedRateHit(`${name}:${clientIp(req)}`, limit, Math.round(windowMs / 1000));
  return wait ? tooMany(wait) : null;
}
