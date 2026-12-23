import { connection } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { pingStorage } from "@/lib/store";

/**
 * Called once a day by the Vercel cron in vercel.json. Free Supabase projects pause after about
 * a week without activity, which would break every share link until restored by hand; one tiny
 * query a day keeps the project awake. It also deletes the rate-limit counts that have run out.
 */
export async function GET(req: Request) {
  // Request-time only: never prerender this at build time.
  await connection();
  // Vercel sends "Authorization: Bearer $CRON_SECRET" when CRON_SECRET is set; then require it.
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = rateLimit(req, "keepalive", 10, 60_000);
  if (limited) return limited;

  try {
    const result = await pingStorage();
    return Response.json(result, { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, error: (e as Error).message }, { status: 503 });
  }
}
