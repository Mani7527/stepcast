import { KEYS_AT_ONCE } from "@/lib/limits";
import { rateLimit } from "@/lib/ratelimit";
import { fail } from "@/lib/respond";
import { guideStats } from "@/lib/store";

/** Views and answers for guides published without an account. Each one's key shows that the caller published it. */
export async function POST(req: Request) {
  const limited = rateLimit(req, "stats", 30, 60_000);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.guides)) return fail("badRequest", 400);
  const asked = (body.guides as unknown[]).slice(0, KEYS_AT_ONCE).flatMap((raw) => {
    const { id, token } = (raw ?? {}) as Record<string, unknown>;
    return typeof id === "string" && typeof token === "string" ? [{ id, token }] : [];
  });
  try {
    return Response.json({ stats: await guideStats(asked) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    return fail("cantLoad", 503);
  }
}
