import { rateLimit } from "@/lib/ratelimit";
import { deleteGuide } from "@/lib/store";

/** Delete a published guide. Needs the secret token returned when it was published. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/guides/[id]">) {
  const limited = rateLimit(req, "delete", 30, 10 * 60_000);
  if (limited) return limited;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  try {
    if (await deleteGuide(id, token)) return Response.json({ ok: true });
    return Response.json(
      { error: "Guide not found, or this browser doesn't hold its delete key." },
      { status: 404 },
    );
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
