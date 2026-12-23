// Turns an untrusted request body into a guide that is safe to store. Shared by publishing and updating.

import { guideLanguage } from "./languages";
import { overLimit } from "./limits";
import { fail, failWith } from "./respond";
import type { Guide } from "./types";
import { cleanHighlight, cleanImage, text } from "./validate";

/** Matches the client's shrink threshold, with headroom; Vercel rejects bodies over ~4.5 MB anyway. */
const MAX_BODY_CHARS = 4_200_000;

export async function readGuide(req: Request): Promise<Guide | Response> {
  const raw = await req.text();
  if (raw.length > MAX_BODY_CHARS) {
    return fail("tooLarge", 413);
  }
  let g: Partial<Guide> | null = null;
  try {
    g = JSON.parse(raw);
  } catch {}
  if (!g || typeof g.title !== "string" || !g.title.trim() || !Array.isArray(g.steps) || g.steps.length === 0) {
    return fail("emptyGuide", 400);
  }

  const lang = guideLanguage(g.lang)?.code;
  const guide: Guide = {
    title: text(g.title),
    summary: text(g.summary),
    // Not stored: no page shows the narration, and it can contain things never meant to be published.
    transcript: "",
    createdAt: new Date().toISOString(),
    ...(lang ? { lang } : {}),
    steps: g.steps.map((s, i) => {
      const tip = text(s?.tip).trim();
      return {
        id: text(s?.id ?? i, 40),
        title: text(s?.title),
        description: text(s?.description),
        ...(tip ? { tip } : {}),
        image: cleanImage(s?.image),
        highlight: cleanHighlight(s?.highlight),
      };
    }),
  };
  const problem = overLimit(guide);
  return problem ? failWith(problem, 400) : guide;
}
