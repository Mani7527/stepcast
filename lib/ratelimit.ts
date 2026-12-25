// Fixed-window rate limits, per client IP. `rateLimit` counts in memory, per server instance: free and
// instant. `sharedRateLimit` also counts in Postgres, so the limit holds across all serverless instances;
// it guards the calls that cost money (AI) or storage. If the database can't answer, the in-memory count stands.

import { AppError } from "./errors";
import { failWith } from "./respond";
import { sharedRateHit } from "./store";

const buckets = new Map<string, { count: number; resetAt: number }>();

/** One IPv6 customer usually has a whole /64 of addresses, so those count as one. IPv4 is used as it is. */
function network(ip: string): string {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1); // IPv4 written as IPv6: "::ffff:1.2.3.4"
  const [head, tail] = ip.split("::").map((s) => s.split(":").filter(Boolean));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  return groups.slice(0, 4).join(":");
}

function clientIp(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim();
  return ip ? network(ip) : "local";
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
  const wait =
    retryAfter > 90
      ? new AppError("waitMinutes", { n: Math.ceil(retryAfter / 60) })
      : new AppError("waitSeconds", { n: retryAfter });
  return failWith(wait, 429, { "Retry-After": String(retryAfter) });
}

export async function sharedRateLimit(req: Request, name: string, limit: number, windowMs: number): Promise<Response | null> {
  const local = rateLimit(req, name, limit, windowMs);
  if (local) return local;
  const wait = await sharedRateHit(`${name}:${clientIp(req)}`, limit, Math.round(windowMs / 1000));
  return wait ? tooMany(wait) : null;
}
