import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as generate } from "@/app/api/generate/route";
import { POST as rewrite } from "@/app/api/rewrite/route";
import { POST as speak } from "@/app/api/voice/route";
import hi from "@/lib/i18n/hi";
import { LIMITS } from "@/lib/limits";

const frame = { t: 1, dataUrl: "data:image/jpeg;base64,AAAA" };
const audio = { mime: "audio/webm", data: "SOUND" };
const step = { title: "Open", description: "Press **Save**", tip: "Careful" };
const written = { title: "T", summary: "S", transcript: "", steps: [{ frameIndex: 0, ...step }] };

const says = (out: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }));
const ask = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const asked = () => ask.mock.calls.map(([, init]) => String(init.body));
const post = async (route: (req: Request) => Promise<Response>, body: unknown) => {
  const res = await route(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
  return [res.status, await res.json().catch(() => null)] as const;
};

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubGlobal("fetch", ask.mockReset().mockImplementation(async () => says(written)));
  for (const method of ["warn", "error"] as const) vi.spyOn(console, method).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/generate", () => {
  it("only sends screenshots that are screenshots, and needs one", async () => {
    const odd = [null, { t: 0, dataUrl: "https://example.com/a.jpg" }, { t: 0, dataUrl: "data:image/svg+xml;base64,AAAA" }];
    expect(await post(generate, { frames: odd })).toMatchObject([400, { code: "noScreenshots" }]);
    expect(ask).not.toHaveBeenCalled();
    expect(await post(generate, { frames: [...odd, frame] })).toMatchObject([200, { guide: { title: "T", steps: [{ title: "Open" }] } }]);
    expect(asked()[0].match(/"AAAA"/g)).toHaveLength(1);
  });

  it("goes on without the sound when the AI can't read it", async () => {
    ask.mockImplementation(async (_, init) =>
      String(init.body).includes("SOUND") ? new Response('{"error":{"message":"Unsupported audio"}}', { status: 400 }) : says(written),
    );
    expect(await post(generate, { frames: [frame], audio })).toMatchObject([200, { guide: { title: "T" } }]);
    expect(asked().map((body) => body.includes("SOUND"))).toEqual([true, false]);
  });

  it("doesn't call it a guide when the AI wrote no steps, so that the recording can be tried again", async () => {
    ask.mockImplementation(async () => says({ ...written, steps: [] }));
    expect(await post(generate, { frames: [frame] })).toMatchObject([502, { code: "aiNoSteps" }]);
  });

  it("makes an example in the language of the guide when the site has no AI", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(await post(generate, { frames: [frame], language: "hi-IN" })).toMatchObject([200, { demo: true, guide: { title: hi.pages.demo.title } }]);
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("POST /api/rewrite", () => {
  const guide = { title: "T", summary: "S", steps: [step] };

  it("refuses a text that is too long, instead of letting the AI see part of it", async () => {
    const long = { ...step, description: "x".repeat(LIMITS.description + 1) };
    expect(await post(rewrite, { ...guide, mode: "fix", steps: [step, long] })).toMatchObject([400, { code: "stepTooLong", n: 2 }]);
    expect(ask).not.toHaveBeenCalled();
  });

  it("knows what to do, and into which language", async () => {
    expect(await post(rewrite, { ...guide, mode: "shout" })).toMatchObject([400, { code: "badRequest" }]);
    expect(await post(rewrite, { ...guide, mode: "translate", language: "xx" })).toMatchObject([400, { code: "chooseLanguage" }]);
    expect(await post(rewrite, { ...guide, mode: "translate", language: "hi-IN" })).toMatchObject([200, { steps: [{ tip: "Careful" }] }]);
    expect(asked()).toEqual([expect.stringContaining("Hindi")]);
  });
});

describe("POST /api/voice", () => {
  it("needs something to say, and takes a voice it knows", async () => {
    expect(await post(speak, { text: " " })).toMatchObject([400, { code: "nothingToRead" }]);
    expect(ask).not.toHaveBeenCalled();
    await post(speak, { text: "Press Save.", voice: "Darth Vader" });
    expect(asked()[0]).toContain('"Kore"');
  });
});
