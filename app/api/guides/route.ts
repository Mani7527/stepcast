import { rateLimit } from "@/lib/ratelimit";
import { saveGuide } from "@/lib/store";
import type { Guide } from "@/lib/types";
import { cleanHighlight, cleanImage, text } from "@/lib/validate";

/** Matches the client's shrink threshold, with headroom; Vercel rejects bodies over ~4.5 MB anyway. */
const MAX_BODY_CHARS = 4_200_000;

export async function POST(req: Request) {
  const limited = rateLimit(req, "publish", 20, 10 * 60_000);
  if (limited) return limited;

  const raw = await req.text();
  if (raw.length > MAX_BODY_CHARS) {
    return Response.json({ error: "This guide is too large to publish. Remove some screenshots and try again." }, { status: 413 });
  }
  let g: Partial<Guide> | null = null;
  try {
    g = JSON.parse(raw);
  } catch {}
  if (!g || typeof g.title !== "string" || !Array.isArray(g.steps) || g.steps.length === 0) {
    return Response.json({ error: "Guide is empty" }, { status: 400 });
  }

  const guide: Guide = {
    title: text(g.title, 200),
    summary: text(g.summary, 1000),
    // Not stored: no page shows the narration, and it can contain things never meant to be published.
    transcript: "",
    createdAt: new Date().toISOString(),
    steps: g.steps.slice(0, 60).map((s, i) => {
      const tip = text(s?.tip, 1000);
      return {
        id: text(s?.id ?? i, 40),
        title: text(s?.title, 300),
        description: text(s?.description, 3000),
        ...(tip ? { tip } : {}),
        image: cleanImage(s?.image),
        highlight: cleanHighlight(s?.highlight),
      };
    }),
  };

  try {
    // The delete token goes to the publisher once (their browser keeps it); only its hash is stored.
    const { id, deleteToken } = await saveGuide(guide);
    return Response.json({ id, deleteToken });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
