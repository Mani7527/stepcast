import { currentUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { readGuide } from "@/lib/publish";
import { rateLimit, sharedRateLimit } from "@/lib/ratelimit";
import { fail, failSaving, failWith } from "@/lib/respond";
import { type Access, deleteGuide, loadGuide, updateGuide } from "@/lib/store";

/** The published guide as JSON, screenshots included (the same content the share page shows). Used to edit it. */
export async function GET(req: Request, ctx: RouteContext<"/api/guides/[id]">) {
  const limited = rateLimit(req, "read", 60, 60_000);
  if (limited) return limited;
  try {
    const guide = await loadGuide((await ctx.params).id);
    return guide ? Response.json(guide, { headers: { "Cache-Control": "no-store" } }) : fail("notFound", 404);
  } catch (e) {
    console.error(e);
    return fail("cantLoad", 503);
  }
}

/**
 * Replace a published guide's content; its link stays the same. Two headers go with it: X-Guide-Token, the key it was
 * published with, and X-Guide-Version, the `updatedAt` of the version that was changed ("first" when it never was updated).
 * When another version is public by now, the answer is 409 with that one's `version`, and nothing changes.
 */
export async function PUT(req: Request, ctx: RouteContext<"/api/guides/[id]">) {
  const limited = await sharedRateLimit(req, "publish", 20, 10 * 60_000);
  if (limited) return limited;
  const { id } = await ctx.params;
  const access: Access = { token: req.headers.get("x-guide-token") ?? undefined, owner: currentUser(req)?.id };
  if (!access.token && !access.owner) return fail("notYours", 404);
  const version = req.headers.get("x-guide-version");
  if (!version) return fail("badRequest", 400);

  const guide = await readGuide(req);
  if (guide instanceof Response) return guide;
  try {
    // readGuide has just put the present time there. The guide keeps the date it was first published.
    const changed = { ...guide, updatedAt: guide.createdAt };
    const result = await updateGuide(id, access, changed, version === "first" ? null : version);
    if (!result) return fail("notYours", 404);
    const { done, updatedAt } = result;
    if (!done) return failWith(new AppError("changedElsewhere", { version: updatedAt ?? "first" }), 409);
    return Response.json({ id, updatedAt });
  } catch (e) {
    return failSaving(e);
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
    return fail("notYours", 404);
  } catch (e) {
    console.error(e);
    return failWith(e, 500);
  }
}
