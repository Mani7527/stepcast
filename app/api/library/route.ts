import { connection } from "next/server";
import { currentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { claimGuide, listGuides } from "@/lib/store";

const signedOut = () => Response.json({ error: "Sign in to use your library." }, { status: 401 });

/** The signed-in person's guides. */
export async function GET(req: Request) {
  await connection();
  const user = currentUser(req);
  if (!user) return signedOut();
  try {
    return Response.json({ guides: await listGuides(user.id) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Move guides this browser published before signing in into the account. */
export async function POST(req: Request) {
  const limited = rateLimit(req, "claim", 10, 60_000);
  if (limited) return limited;
  const user = currentUser(req);
  if (!user) return signedOut();
  const body = await req.json().catch(() => null);
  const items = (Array.isArray(body?.guides) ? body.guides : []).slice(0, 50) as { id?: unknown; token?: unknown }[];
  try {
    const claimed: string[] = [];
    for (const g of items) {
      if (typeof g?.id === "string" && typeof g.token === "string" && (await claimGuide(g.id, g.token, user.id))) claimed.push(g.id);
    }
    return Response.json({ claimed });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
