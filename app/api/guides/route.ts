import { currentUser } from "@/lib/auth";
import { KEY } from "@/lib/keys";
import { readGuide } from "@/lib/publish";
import { rateLimit, sharedRateLimit } from "@/lib/ratelimit";
import { fail, failSaving, failWith } from "@/lib/respond";
import { deletePublished, saveGuide } from "@/lib/store";

/**
 * Publish a guide. X-Guide-Token is the key it can be changed and deleted with later. The browser makes it up, so when our
 * answer gets lost, sending the guide again with the same key leads to the same link. Without it, we make up the key.
 */
export async function POST(req: Request) {
  const limited = await sharedRateLimit(req, "publish", 20, 10 * 60_000);
  if (limited) return limited;
  const token = req.headers.get("x-guide-token") ?? undefined;
  if (token !== undefined && !KEY.test(token)) return fail("badRequest", 400);

  const guide = await readGuide(req);
  if (guide instanceof Response) return guide;

  try {
    // The publisher's browser keeps the key; only its hash is stored.
    return Response.json(await saveGuide(guide, currentUser(req)?.id, token));
  } catch (e) {
    return failSaving(e);
  }
}

/** Take back what was sent with this key, for a browser that never got our answer. Also fine when nothing had arrived. */
export async function DELETE(req: Request) {
  const limited = rateLimit(req, "delete", 30, 10 * 60_000);
  if (limited) return limited;
  try {
    await deletePublished(req.headers.get("x-guide-token") ?? "");
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return failWith(e, 500);
  }
}
