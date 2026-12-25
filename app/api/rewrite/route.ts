import { hasGeminiKey, rewriteGuide } from "@/lib/gemini";
import { guideLanguage } from "@/lib/languages";
import { overLimit } from "@/lib/limits";
import { sharedRateLimit } from "@/lib/ratelimit";
import { fail, failWith } from "@/lib/respond";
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
    return fail("badRequest", 400);
  }
  const target = guideLanguage(body.language);
  if (body.mode === "translate" && !target) {
    return fail("chooseLanguage", 400);
  }
  if (!hasGeminiKey()) {
    return fail("noAiKey", 400);
  }
  // Only plain strings of a limited size reach the prompt.
  const steps = (body.steps as unknown[]).map((raw) => {
    const s = (raw ?? {}) as Record<string, unknown>;
    return { title: text(s.title), description: text(s.description), tip: text(s.tip) };
  });
  const guide = { title: text(body.title), summary: text(body.summary), steps };
  const problem = overLimit(guide);
  if (problem) return failWith(problem, 400);
  try {
    return Response.json(await rewriteGuide(guide, body.mode, deadline, target?.name));
  } catch (e) {
    console.error(e);
    return failWith(e, 502);
  }
}
