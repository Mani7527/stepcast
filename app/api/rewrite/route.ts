import { hasGeminiKey, rewriteGuide } from "@/lib/gemini";
import type { RewriteMode } from "@/lib/types";

export const maxDuration = 60;

const MODES: RewriteMode[] = ["simplify", "concise", "detailed", "hindi", "fix"];

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || !MODES.includes(body.mode) || !Array.isArray(body.steps)) {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  if (!hasGeminiKey()) {
    return Response.json({ error: "AI rewrite needs GEMINI_API_KEY to be set." }, { status: 400 });
  }
  try {
    const out = await rewriteGuide(
      { title: String(body.title ?? ""), summary: String(body.summary ?? ""), steps: body.steps },
      body.mode,
    );
    return Response.json(out);
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
