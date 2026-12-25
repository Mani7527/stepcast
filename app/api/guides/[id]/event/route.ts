import { rateLimit } from "@/lib/ratelimit";
import { fail } from "@/lib/respond";
import { countEvent, GUIDE_EVENTS } from "@/lib/store";

/** Count a view or a "was this helpful?" answer. No cookies, nothing about the visitor is stored. */
export async function POST(req: Request, ctx: RouteContext<"/api/guides/[id]/event">) {
  const limited = rateLimit(req, "event", 60, 60_000);
  if (limited) return limited;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const event = GUIDE_EVENTS.find((e) => e === body?.event);
  if (!event) return fail("badRequest", 400);
  try {
    await countEvent(id, event);
  } catch (e) {
    console.warn("Couldn't count an event:", (e as Error).message); // never worth an error on the reader's page
  }
  return new Response(null, { status: 204 });
}
