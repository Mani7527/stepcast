import { demoGuide, GeminiError, generateGuide, hasGeminiKey } from "@/lib/gemini";
import { dictionary } from "@/lib/i18n";
import { isLocale, toLocale } from "@/lib/i18n/config";
import { guideLanguage } from "@/lib/languages";
import { sharedRateLimit } from "@/lib/ratelimit";
import { fail, failWith } from "@/lib/respond";
import type { AiGuide } from "@/lib/types";
import { text } from "@/lib/validate";

export const maxDuration = 60;

const FRAME_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const AUDIO_MIMES = ["audio/ogg", "audio/mp4", "audio/webm", "audio/mpeg", "audio/wav"];
/** The client sends at most 24 shrunk JPEG frames; allow a little headroom. */
const MAX_FRAMES = 24;
const MAX_FRAME_CHARS = 800_000;
const MAX_AUDIO_CHARS = 1_700_000;

/** A guide without steps is no guide. As an error, the recording stays on the page and can be tried again. */
const answer = (guide: AiGuide) => (guide.steps.length > 0 ? Response.json({ guide }) : fail("aiNoSteps", 502));

export async function POST(req: Request) {
  // One budget for the whole request (including the no-audio retry), under maxDuration.
  const deadline = Date.now() + 52_000;
  const limited = await sharedRateLimit(req, "generate", 12, 10 * 60_000);
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.frames)) {
    return fail("badRequest", 400);
  }
  const frames = (body.frames as unknown[])
    .slice(0, MAX_FRAMES)
    .map((raw) => {
      const f = (raw ?? {}) as Record<string, unknown>;
      const dataUrl = typeof f.dataUrl === "string" ? f.dataUrl : "";
      return {
        t: typeof f.t === "number" && Number.isFinite(f.t) ? f.t : 0,
        dataUrl,
        ok: dataUrl.length <= MAX_FRAME_CHARS && FRAME_RE.test(dataUrl),
      };
    })
    .filter((f) => f.ok)
    .map(({ t, dataUrl }) => ({ t, dataUrl }));
  if (frames.length === 0) {
    return fail("noScreenshots", 400);
  }

  const a = body.audio as { mime?: unknown; data?: unknown } | null | undefined;
  const audio =
    a && typeof a.mime === "string" && AUDIO_MIMES.includes(a.mime) && typeof a.data === "string" && a.data.length <= MAX_AUDIO_CHARS
      ? { mime: a.mime, data: a.data }
      : null;

  const language = guideLanguage(body.language);
  if (!hasGeminiKey()) {
    // In the language asked for, where we have the words.
    const { pages } = await dictionary(toLocale(language?.code ?? "") ?? "en");
    return Response.json({ guide: demoGuide(frames.length, pages.demo), demo: true });
  }
  const input = {
    frames,
    audio,
    transcript: text(body.transcript, 20000),
    hint: text(body.hint, 300),
    language: language?.name,
    siteLanguage: isLocale(body.site) ? new Intl.DisplayNames("en", { type: "language" }).of(body.site) : undefined,
  };
  try {
    try {
      return answer(await generateGuide(input, deadline));
    } catch (e) {
      // Gemini may reject some browser audio formats (e.g. webm) with a 400: retry from screenshots alone,
      // within the same deadline.
      if (!input.audio || !(e instanceof GeminiError) || e.status !== 400) throw e;
      console.warn("Retrying without audio:", (e as Error).message);
      return answer(await generateGuide({ ...input, audio: null }, deadline));
    }
  } catch (e) {
    console.error(e);
    return failWith(e, 502);
  }
}
