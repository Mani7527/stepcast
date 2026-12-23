import { currentUser } from "@/lib/auth";
import { readGuide } from "@/lib/publish";
import { rateLimit, sharedRateLimit } from "@/lib/ratelimit";
import { type Access, deleteGuide, getGuide, updateGuide } from "@/lib/store";

const DENIED = "Guide not found, or it was published from another browser or account.";

/** The published guide as JSON, screenshots included (the same content the share page shows). Used to edit it. */
export async function GET(req: Request, ctx: RouteContext<"/api/guides/[id]">) {
  const limited = rateLimit(req, "read", 60, 60_000);
  if (limited) return limited;
  try {
    const guide = await getGuide((await ctx.params).id);
    return guide ? Response.json(guide) : Response.json({ error: "Guide not found." }, { status: 404 });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Couldn't load the guide. Try again in a moment." }, { status: 503 });
  }
}

/** Replace a published guide's content; its link stays the same. The token travels in a header, next to the guide. */
export async function PUT(req: Request, ctx: RouteContext<"/api/guides/[id]">) {
  const limited = await sharedRateLimit(req, "publish", 20, 10 * 60_000);
  if (limited) return limited;
  const { id } = await ctx.params;
  const access: Access = { token: req.headers.get("x-guide-token") ?? undefined, owner: currentUser(req)?.id };
  if (!access.token && !access.owner) return Response.json({ error: DENIED }, { status: 404 });

  const guide = await readGuide(req);
  if (guide instanceof Response) return guide;
  try {
    const before = await getGuide(id);
    const now = guide.createdAt;
    if (before && (await updateGuide(id, access, { ...guide, createdAt: before.createdAt, updatedAt: now }))) {
      return Response.json({ id, updatedAt: now });
    }
    return Response.json({ error: DENIED }, { status: 404 });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Delete a published guide. Needs the secret token returned when it was published, or the owner's session. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/guides/[id]">) {
  const limited = rateLimit(req, "delete", 30, 10 * 60_000);
  if (limited) return limited;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : undefined;
  try {
    if (await deleteGuide(id, { token, owner: currentUser(req)?.id })) return Response.json({ ok: true });
    return Response.json({ error: DENIED }, { status: 404 });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
