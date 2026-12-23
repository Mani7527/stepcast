import { currentUser } from "@/lib/auth";
import { readGuide } from "@/lib/publish";
import { sharedRateLimit } from "@/lib/ratelimit";
import { saveGuide } from "@/lib/store";

export async function POST(req: Request) {
  const limited = await sharedRateLimit(req, "publish", 20, 10 * 60_000);
  if (limited) return limited;

  const guide = await readGuide(req);
  if (guide instanceof Response) return guide;

  try {
    // The delete token goes to the publisher once (their browser keeps it); only its hash is stored.
    const { id, deleteToken } = await saveGuide(guide, currentUser(req)?.id ?? null);
    return Response.json({ id, deleteToken });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
