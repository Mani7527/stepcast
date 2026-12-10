import { demoGuide, GeminiError, generateGuide, hasGeminiKey } from "@/lib/gemini";

export const maxDuration = 60;

interface Body {
  frames: { t: number; dataUrl: string }[];
  audio?: { mime: string; data: string } | null;
  transcript?: string;
  hint?: string;
  language?: string;
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!Array.isArray(body.frames) || body.frames.length === 0) {
    return Response.json({ error: "No screenshots were captured." }, { status: 400 });
  }
  if (body.frames.length > 40) body.frames = body.frames.slice(0, 40);

  if (!hasGeminiKey()) {
    return Response.json({ guide: demoGuide(body.frames.length), demo: true });
  }
  const input = {
    frames: body.frames,
    audio: body.audio ?? null,
    transcript: body.transcript?.slice(0, 20000),
    hint: body.hint?.slice(0, 300),
    language: body.language?.slice(0, 40),
  };
  try {
    try {
      return Response.json({ guide: await generateGuide(input) });
    } catch (e) {
      // Gemini may reject some browser audio formats (e.g. webm) with a 400: retry from screenshots alone.
      // Don't retry on timeouts/overload, or the second attempt would run past maxDuration.
      if (!input.audio || !(e instanceof GeminiError) || e.status !== 400) throw e;
      console.warn("Retrying without audio:", (e as Error).message);
      return Response.json({ guide: await generateGuide({ ...input, audio: null }) });
    }
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
