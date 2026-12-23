// Thin wrapper over the Gemini REST API (no SDK, so nothing to break on upgrades).
// Docs: https://ai.google.dev/api/generate-content

import { AppError, type ErrorCode } from "./errors";
import type { English } from "./i18n/en";
import { fill } from "./i18n/format";
import { LIMITS } from "./limits";
import type { AiGuide, RewriteMode, Step } from "./types";
import { cleanBox, text } from "./validate";

const API = "https://generativelanguage.googleapis.com/v1beta/models";

export const hasGeminiKey = () => Boolean(process.env.GEMINI_API_KEY);
/**
 * Models to try in order. Google retires model names and returns 503 or answers very
 * slowly under load, so we fall through to the next one instead of failing the request.
 * gemini-3.5-flash-lite goes first: through Dec 2026 it kept answering in 1-5 s while the larger models were often
 * overloaded (503) or took over 25 s even for a tiny prompt.
 */
const models = () =>
  [
    ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
  ].filter((m, i, a) => a.indexOf(m) === i);

/** Default time budget when the caller gives no deadline; kept under the routes' 60 s maxDuration. */
const BUDGET_MS = 50_000;
/** Longest we wait for one model before moving on, so a slow model can't use up the whole budget. */
const ATTEMPT_MS = 18_000;
/** Don't start another round with less time than this: an answer usually takes 1-5 s. */
const MIN_ROUND_MS = 8_000;

/** Error from the Gemini API that the caller may want to inspect (e.g. status 400 = bad input). */
export class GeminiError extends AppError {
  constructor(code: ErrorCode, status: number, detail: string) {
    super(code, { status, detail });
  }
}

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

/** One HTTP attempt. Returns the response, or a short string describing a network failure / timeout. */
async function post(model: string, key: string, body: unknown, timeoutMs: number): Promise<Response | string> {
  try {
    return await fetch(`${API}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(body),
    });
  } catch (e) {
    return (e as Error).name === "TimeoutError" ? "timed out" : (e as Error).message;
  }
}

/**
 * Call Gemini with model fallback. `deadline` (ms since epoch) bounds all attempts, so a route can
 * share one budget across several calls and never run past its maxDuration.
 */
async function callGemini(parts: Part[], schema: object, deadline = Date.now() + BUDGET_MS): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");

  // Temperature is left at the default: Google advises against lowering it for Gemini 3 models.
  // "low" thinking keeps latency down; this task is mostly reading screenshots.
  const request = (thinking: boolean) => ({
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: schema,
      ...(thinking ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
    },
  });

  const errors: string[] = [];
  let list = models();

  // Each round asks every model once. An overload (503) often clears within seconds, so while there is time, go
  // round again with the models that may still answer.
  for (let round = 0; list.length > 0; round++) {
    if (round > 0) {
      const pause = Math.min(round * 2000, 6000);
      if (deadline - Date.now() < pause + MIN_ROUND_MS) break;
      await new Promise((r) => setTimeout(r, pause));
    }
    const again: string[] = [];

    for (const [i, model] of list.entries()) {
      const remaining = deadline - Date.now();
      if (remaining < 3000) break;
      const lastHope = i === list.length - 1 && again.length === 0;
      const timeoutMs = lastHope ? remaining : Math.min(remaining, ATTEMPT_MS);
      const attemptEnd = Date.now() + timeoutMs;

      let res = await post(model, key, request(true), timeoutMs);
      if (typeof res !== "string" && res.status === 400) {
        const body = await res.text();
        if (!/thinking/i.test(body)) throw new GeminiError("aiRefused", 400, `Gemini 400: ${body.slice(0, 300)}`);
        // This model doesn't accept our thinking setting: retry once with its default.
        res = await post(model, key, request(false), Math.max(1000, attemptEnd - Date.now()));
      }
      if (typeof res === "string") {
        errors.push(`${model}: ${res}`);
        console.warn(`Gemini ${model} ${res}, trying next model`);
        if (res !== "timed out") again.push(model); // too slow once is likely too slow again
        continue;
      }

      if (!res.ok) {
        const body = (await res.text()).slice(0, 300);
        errors.push(`${model}: ${res.status}`);
        // Try the next model when this one is gone (404), rate limited (429) or overloaded (5xx). Anything else is
        // a problem with the request itself.
        if (res.status === 404 || res.status === 429 || res.status >= 500) {
          console.warn(`Gemini ${model} ${res.status}, trying next model`);
          if (res.status >= 500) again.push(model);
          continue;
        }
        throw new GeminiError("aiRefused", res.status, `Gemini ${res.status}: ${body}`);
      }

      const json = await res.json();
      const text: string | undefined = json?.candidates?.[0]?.content?.parts
        ?.filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text?: string }) => p.text ?? "")
        .join("");
      if (!text) throw new GeminiError("aiEmpty", 200, "Gemini returned no content (it may have been blocked).");
      try {
        return JSON.parse(text);
      } catch {
        errors.push(`${model}: invalid JSON`);
        again.push(model);
      }
    }
    list = again;
  }

  // Details go to the server log; the user gets a message they can act on.
  const why = `no model succeeded (${errors.join("; ") || "no time left"})`;
  console.warn(`Gemini: ${why}`);
  throw new GeminiError("aiBusy", 503, `The AI service is busy: ${why}`);
}

/** Split "data:image/jpeg;base64,AAAA" into mime + base64. */
export function splitDataUrl(dataUrl: string) {
  const m = /^data:([^;]+);base64,([\s\S]*)$/.exec(dataUrl);
  if (!m) throw new Error("Bad data URL");
  return { mime: m[1], data: m[2] };
}

const GUIDE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    summary: { type: "STRING" },
    transcript: { type: "STRING" },
    steps: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          frameIndex: { type: "INTEGER" },
          title: { type: "STRING" },
          description: { type: "STRING" },
          tip: { type: "STRING" },
          box_2d: {
            type: "ARRAY",
            items: { type: "INTEGER" },
            description: "[ymin, xmin, ymax, xmax] of the element the step acts on, normalised to 0-1000",
          },
        },
        required: ["frameIndex", "title", "description"],
      },
    },
    sensitive: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          frameIndex: { type: "INTEGER" },
          box_2d: { type: "ARRAY", items: { type: "INTEGER" }, description: "[ymin, xmin, ymax, xmax], 0-1000" },
          what: { type: "STRING" },
        },
        required: ["frameIndex", "box_2d", "what"],
      },
    },
  },
  required: ["title", "summary", "transcript", "steps"],
};

/** Boxes the AI flagged as private: valid, on a real screenshot, and capped (they are only suggestions). */
export function cleanSensitive(v: unknown, frameCount: number): NonNullable<AiGuide["sensitive"]> {
  if (!Array.isArray(v)) return [];
  return v
    .flatMap((raw) => {
      const s = (raw ?? {}) as Record<string, unknown>;
      const box = cleanBox(s.box_2d);
      const i = s.frameIndex;
      if (!box || typeof i !== "number" || !Number.isInteger(i) || i < 0 || i >= frameCount) return [];
      return [{ frameIndex: i, box_2d: box as number[], what: text(s.what, 40) }];
    })
    .slice(0, 30);
}

/** The AI's words, no longer than what can be published. */
const withinLimits = (s: { title: string; description: string; tip?: string }) => ({
  title: text(s.title, LIMITS.stepTitle),
  description: text(s.description, LIMITS.description),
  ...(s.tip ? { tip: text(s.tip, LIMITS.tip) } : {}),
});

export async function generateGuide(input: {
  frames: { t: number; dataUrl: string }[];
  audio?: { mime: string; data: string } | null;
  /** Live speech-to-text captured in the browser, lines like "[12.3s] text". */
  transcript?: string;
  hint?: string;
  /** English name of the language to write in. */
  language?: string;
  /** English name of the language the author's buttons are in: for what only the author sees. */
  siteLanguage?: string;
}, deadline?: number): Promise<AiGuide> {
  const narrated = Boolean(input.audio || input.transcript);
  const language = input.language || "English";
  const parts: Part[] = [
    {
      text: `You are a technical writer. A user recorded their screen while doing a task in some software${
        narrated ? " and narrated what they were doing" : ""
      }.
Below are ${input.frames.length} screenshots in chronological order, each labelled with its index and timestamp.
${
  input.transcript
    ? `The user's narration (speech-to-text, timestamps in seconds, may contain recognition errors):\n${input.transcript}`
    : input.audio
      ? "The attached audio is the user's narration."
      : "There is no narration; infer the task from the screenshots."
}
Use the timestamps to match narration to screenshots.
${input.hint ? `The user describes the task as: "${input.hint}".` : ""}

Write a clear step-by-step how-to guide in ${language} that someone else could follow.
Rules:
- One step per meaningful user action (click, type, select, navigate). Skip idle or duplicate screenshots.
- Usually 3-12 steps. Step titles are short imperative sentences ("Click **Settings**").
- Descriptions are 1-3 sentences, mention exact button/menu labels visible on screen in **bold**.
- frameIndex = index of the screenshot that best shows that step. For a click or typing step, prefer the
  screenshot taken just before the action, where the button/field is still visible.
- box_2d = bounding box of the one UI element the reader acts on (the button, link, menu item or field), located
  in the screenshot you chose as frameIndex, as [ymin, xmin, ymax, xmax] normalised to 0-1000. Leave box_2d out
  when that element is not visible in that screenshot or the step has no single target.
- "tip" is optional: only add one if there is a genuinely useful hint or warning.
- "transcript" = a clean, punctuated transcript of the narration (empty string if there is none).
- "title" = a short title for the whole guide; "summary" = one sentence on what the reader will achieve.
- "sensitive" = private details of a real person or account visible in a screenshot you used as a frameIndex: email
  addresses, phone numbers, home addresses, card or bank numbers, passwords, API keys. For each: its frameIndex, a tight
  box_2d around just that text, and "what" = the kind of detail in 1-3 words, always in ${input.siteLanguage || "English"}, whatever
  language the guide is in. Not button labels, product names or placeholder text such as "you@example.com". Empty list
  if there are none.`,
    },
  ];

  input.frames.forEach((f, i) => {
    const { mime, data } = splitDataUrl(f.dataUrl);
    parts.push({ text: `Screenshot ${i} (t=${f.t.toFixed(1)}s):` });
    parts.push({ inline_data: { mime_type: mime, data } });
  });
  if (input.audio) parts.push({ inline_data: { mime_type: input.audio.mime, data: input.audio.data } });

  const out = (await callGemini(parts, GUIDE_SCHEMA, deadline)) as AiGuide;
  const max = input.frames.length - 1;
  return {
    title: text(out.title, LIMITS.title),
    summary: text(out.summary, LIMITS.summary),
    transcript: text(out.transcript),
    steps: (out.steps || []).slice(0, LIMITS.steps).map((s) => ({
      ...withinLimits(s),
      frameIndex: Math.min(Math.max(0, Math.round(s.frameIndex ?? 0)), Math.max(0, max)),
      box_2d: cleanBox(s.box_2d),
    })),
    sensitive: cleanSensitive(out.sensitive, input.frames.length),
  };
}

const REWRITE_INSTRUCTIONS: Record<Exclude<RewriteMode, "translate">, string> = {
  simplify: "Rewrite for a complete beginner: plain words, no jargon, short sentences.",
  concise: "Make every step as short as possible while keeping exact UI labels.",
  detailed: "Explain each step more fully (why it is done, what to check before moving on), max 3 sentences each.",
  fix: "Fix grammar, spelling and consistency. Keep meaning and length the same.",
};

const REWRITE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    summary: { type: "STRING" },
    steps: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          description: { type: "STRING" },
          tip: { type: "STRING" },
        },
        required: ["title", "description"],
      },
    },
  },
  required: ["title", "summary", "steps"],
};

export async function rewriteGuide(
  guide: { title: string; summary: string; steps: Pick<Step, "title" | "description" | "tip">[] },
  mode: RewriteMode,
  deadline?: number,
  /** English name of the target language, for "translate". */
  language = "English",
) {
  const task =
    mode === "translate"
      ? `Translate everything into simple, natural ${language}. Keep UI button labels in their original language, in **bold**.`
      : `${REWRITE_INSTRUCTIONS[mode]} Keep the language the guide is written in.`;
  const parts: Part[] = [
    {
      text: `${task}
Rules:
- You cannot see the screen. Never invent details that are not in the guide (button colours, positions, extra menus or fields).
- Keep every UI label wrapped in **double asterisks** exactly as in the original.
- Return exactly ${guide.steps.length} steps in the same order. Leave "tip" empty if the original has none.

Guide JSON:
${JSON.stringify(guide)}`,
    },
  ];
  const out = (await callGemini(parts, REWRITE_SCHEMA, deadline)) as {
    title: string;
    summary: string;
    steps: { title: string; description: string; tip?: string }[];
  };
  // Texts go back to their screenshots by position, so one step more or less would mix them up.
  if (out.steps?.length !== guide.steps.length) {
    throw new GeminiError("aiMixedUp", 502, `Asked to rewrite ${guide.steps.length} steps, the AI returned ${out.steps?.length ?? "none"}.`);
  }
  return { title: text(out.title, LIMITS.title), summary: text(out.summary, LIMITS.summary), steps: out.steps.map(withinLimits) };
}

/** Used when no API key is configured, so the UI can still be demoed end-to-end. */
export function demoGuide(frameCount: number, t: English["pages"]["demo"]): AiGuide {
  const n = Math.max(1, Math.min(frameCount, 4));
  return {
    title: t.title,
    summary: t.summary,
    transcript: "",
    steps: Array.from({ length: n }, (_, i) => ({
      frameIndex: Math.round((i * (frameCount - 1)) / Math.max(1, n - 1)),
      title: fill(t.step, { n: i + 1 }),
      description: t.text,
      tip: i === 0 ? t.tip : undefined,
    })),
  };
}
