import { connection } from "next/server";
import { currentUser } from "@/lib/auth";
import { KEYS_AT_ONCE } from "@/lib/limits";
import { rateLimit } from "@/lib/ratelimit";
import { fail, failWith } from "@/lib/respond";
import { claimGuide, listGuides } from "@/lib/store";

/** The signed-in person's guides. */
export async function GET(req: Request) {
  await connection();
  const user = currentUser(req);
  if (!user) return fail("signInFirst", 401);
  try {
    return Response.json({ guides: await listGuides(user.id) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    return failWith(e, 500);
  }
}

/** Move guides this browser published before signing in into the account. */
export async function POST(req: Request) {
  const limited = rateLimit(req, "claim", 10, 60_000);
  if (limited) return limited;
  const user = currentUser(req);
  if (!user) return fail("signInFirst", 401);
  const body = await req.json().catch(() => null);
  const items = (Array.isArray(body?.guides) ? body.guides : []).slice(0, KEYS_AT_ONCE) as { id?: unknown; token?: unknown }[];
  try {
    const claimed: string[] = [];
    for (const g of items) {
      if (typeof g?.id === "string" && typeof g.token === "string" && (await claimGuide(g.id, g.token, user.id))) claimed.push(g.id);
    }
    return Response.json({ claimed });
  } catch (e) {
    console.error(e);
    return failWith(e, 500);
  }
}
