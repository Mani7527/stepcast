import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoGuide, GeminiError, generateGuide, rewriteGuide, splitDataUrl } from "@/lib/gemini";
import { en } from "@/lib/i18n/en";

const frames = [
  { t: 0.2, dataUrl: "data:image/jpeg;base64,AAAA" },
  { t: 3.1, dataUrl: "data:image/jpeg;base64,BBBB" },
];
/** A successful generateContent response whose text is `out` as JSON (plus a thought part to ignore). */
const ok = (out: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: "thinking…", thought: true }, { text: JSON.stringify(out) }] } }],
    }),
    { status: 200 },
  );
const aiGuide = (steps: object[]) => ({ title: "T", summary: "S", transcript: "", steps });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODEL", "");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const modelOf = (call: unknown[]) => /models\/([^:]+):/.exec(String(call[0]))![1];

describe("generateGuide", () => {
  it("sends screenshots in order with the key in a header, never the URL", async () => {
    fetchMock.mockResolvedValueOnce(ok(aiGuide([{ frameIndex: 1, title: "Click **New**", description: "d" }])));
    await generateGuide({ frames, hint: "Create a repo" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain("test-key");
    expect(init.headers["x-goog-api-key"]).toBe("test-key");
    const parts = JSON.parse(init.body).contents[0].parts;
    expect(parts[1].text).toBe("Screenshot 0 (t=0.2s):");
    expect(parts[2].inline_data).toEqual({ mime_type: "image/jpeg", data: "AAAA" });
    expect(parts[0].text).toContain('"Create a repo"');
  });

  it("clamps frame indexes and keeps only valid bounding boxes", async () => {
    fetchMock.mockResolvedValueOnce(
      ok(
        aiGuide([
          { frameIndex: 7, title: "a", description: "d", box_2d: [125, 859, 192, 945] },
          { frameIndex: -2, title: "b", description: "d", box_2d: [0, 0, 1000, 1000] },
        ]),
      ),
    );
    const out = await generateGuide({ frames });
    expect(out.steps.map((s) => s.frameIndex)).toEqual([1, 0]);
    expect(out.steps[0].box_2d).toEqual([125, 859, 192, 945]);
    expect(out.steps[1].box_2d).toBeNull();
  });

  it("leaves the AI's words whole, even when they are longer than what can be published", async () => {
    const long = "word ".repeat(1000);
    const step = { title: long, description: long, tip: long };
    fetchMock.mockResolvedValueOnce(ok({ title: long, summary: long, transcript: long, steps: [{ frameIndex: 0, ...step }] }));
    const out = await generateGuide({ frames });
    expect(out).toMatchObject({ title: long, summary: long, transcript: long, steps: [step] });
  });

  it("falls back to the next model when one is overloaded", async () => {
    fetchMock.mockResolvedValueOnce(new Response("overloaded", { status: 503 }));
    fetchMock.mockResolvedValueOnce(ok(aiGuide([{ frameIndex: 0, title: "a", description: "d" }])));
    const out = await generateGuide({ frames });
    expect(out.title).toBe("T");
    expect(fetchMock.mock.calls.map(modelOf)).toEqual(["gemini-3.5-flash-lite", "gemini-3.5-flash"]);
  });

  it("retries the same model without thinkingConfig if the model rejects it", async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"error":{"message":"thinking_level is not supported"}}', { status: 400 }));
    fetchMock.mockResolvedValueOnce(ok(aiGuide([])));
    await generateGuide({ frames });
    const [first, second] = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body).generationConfig);
    expect(first.thinkingConfig).toEqual({ thinkingLevel: "low" });
    expect(second.thinkingConfig).toBeUndefined();
    expect(fetchMock.mock.calls.map(modelOf)).toEqual(["gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]);
  });

  it("surfaces other 400s as GeminiError(400) so the route can retry without audio", async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"error":{"message":"Unsupported MIME type audio/webm"}}', { status: 400 }));
    const err = await generateGuide({ frames, audio: { mime: "audio/webm", data: "AAAA" } }).catch((e) => e);
    expect(err).toBeInstanceOf(GeminiError);
    expect(err.status).toBe(400);
  });

  it("reports 'busy' after every model failed", async () => {
    fetchMock.mockImplementation(async () => new Response("rate limited", { status: 429 }));
    const err = await generateGuide({ frames }).catch((e) => e);
    expect(err).toBeInstanceOf(GeminiError);
    expect(err.status).toBe(503);
    expect(err.code).toBe("aiBusy");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("goes round again when every model is overloaded, leaving out rate-limited ones", async () => {
    vi.useFakeTimers();
    try {
      for (const status of [503, 429, 503, 404]) fetchMock.mockResolvedValueOnce(new Response("x", { status }));
      fetchMock.mockResolvedValueOnce(new Response("still busy", { status: 503 }));
      fetchMock.mockResolvedValueOnce(ok(aiGuide([])));
      const guide = generateGuide({ frames }, Date.now() + 50_000);
      await vi.advanceTimersByTimeAsync(1900);
      expect(fetchMock).toHaveBeenCalledTimes(4); // still pausing
      await vi.advanceTimersByTimeAsync(200);
      expect((await guide).title).toBe("T");
      expect(fetchMock.mock.calls.slice(4).map(modelOf)).toEqual(["gemini-3.5-flash-lite", "gemini-flash-lite-latest"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("doesn't ask a model again that took too long", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockRejectedValueOnce(new DOMException("", "TimeoutError"));
      for (const status of [404, 503, 404]) fetchMock.mockResolvedValueOnce(new Response("x", { status }));
      fetchMock.mockResolvedValueOnce(ok(aiGuide([])));
      const guide = generateGuide({ frames }, Date.now() + 50_000);
      await vi.advanceTimersByTimeAsync(2100);
      expect((await guide).title).toBe("T");
      expect(fetchMock.mock.calls.map(modelOf)[4]).toBe(fetchMock.mock.calls.map(modelOf)[2]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("doesn't start a round it has no time for", async () => {
    fetchMock.mockImplementation(async () => new Response("overloaded", { status: 503 }));
    const err = await generateGuide({ frames }, Date.now() + 9000).catch((e) => e);
    expect(err.code).toBe("aiBusy");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("stops trying once the request deadline has passed", async () => {
    const err = await generateGuide({ frames }, Date.now() + 1000).catch((e) => e);
    expect(err).toBeInstanceOf(GeminiError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("rewriteGuide", () => {
  const guide = { title: "T", summary: "S", steps: ["a", "b"].map((title) => ({ title, description: "d", tip: "" })) };

  it("returns the texts whole, tips included: a translation can be longer than what can be published", async () => {
    const long = { title: "x".repeat(500), summary: "S", steps: [{ title: "a", description: "y".repeat(5000), tip: "z" }, guide.steps[1]] };
    fetchMock.mockResolvedValueOnce(ok(long));
    expect(await rewriteGuide(guide, "concise")).toEqual({ ...long, steps: [long.steps[0], { title: "b", description: "d" }] });
  });

  it("refuses more or fewer steps than it was given, because texts go back to their screenshots by position", async () => {
    for (const steps of [guide.steps.slice(1), [...guide.steps, guide.steps[0]], undefined]) {
      fetchMock.mockResolvedValueOnce(ok({ ...guide, steps }));
      await expect(rewriteGuide(guide, "concise")).rejects.toMatchObject({ code: "aiMixedUp", status: 502 });
    }
  });
});

describe("helpers", () => {
  it("splits data URLs", () => {
    expect(splitDataUrl("data:image/png;base64,iVBO")).toEqual({ mime: "image/png", data: "iVBO" });
    expect(() => splitDataUrl("https://x")).toThrow();
  });
  it("demo guide points at real frames", () => {
    const g = demoGuide(10, en.pages.demo);
    expect(g.steps.length).toBe(4);
    expect(g.steps.every((s) => s.frameIndex >= 0 && s.frameIndex < 10)).toBe(true);
  });
});
