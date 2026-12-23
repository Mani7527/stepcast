import { hasGeminiKey, rewriteGuide } from "@/lib/gemini";
import { guideLanguage } from "@/lib/languages";
import { sharedRateLimit } from "@/lib/ratelimit";
import type { RewriteMode } from "@/lib/types";
import { text } from "@/lib/validate";

export const maxDuration = 60;

const MODES: RewriteMode[] = ["simplify", "concise", "detailed", "translate", "fix"];

export async function POST(req: Request) {
  const deadline = Date.now() + 52_000;
  const limited = await sharedRateLimit(req, "rewrite", 30, 10 * 60_000);
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  if (!body || !MODES.includes(body.mode) || !Array.isArray(body.steps) || body.steps.length === 0) {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  const target = guideLanguage(body.language);
  if (body.mode === "translate" && !target) {
    return Response.json({ error: "Choose a language to translate to." }, { status: 400 });
  }
  if (!hasGeminiKey()) {
    return Response.json({ error: "AI rewrite needs GEMINI_API_KEY to be set." }, { status: 400 });
  }
  // Only plain, capped strings reach the prompt.
  const steps = (body.steps as unknown[]).slice(0, 60).map((raw) => {
    const s = (raw ?? {}) as Record<string, unknown>;
    return { title: text(s.title, 300), description: text(s.description, 3000), tip: text(s.tip, 1000) };
  });
  try {
    const out = await rewriteGuide(
      { title: text(body.title, 200), summary: text(body.summary, 1000), steps },
      body.mode,
      deadline,
      target?.name,
    );
    return Response.json(out);
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
