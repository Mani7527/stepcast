import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import { LIMITS } from "@/lib/limits";
import type { Guide } from "@/lib/types";

const { saveGuide } = vi.hoisted(() => ({ saveGuide: vi.fn() }));
vi.mock("@/lib/store", () => ({ saveGuide, sharedRateHit: async () => null }));

import { POST } from "@/app/api/guides/route";

let ip = 0;
const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/guides", {
      method: "POST",
      // A fresh client IP per request keeps the per-IP rate limit out of these tests.
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${++ip}` },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const JPEG = "data:image/jpeg;base64,/9j/4AAQ";
const saved = () => saveGuide.mock.calls.at(-1)![0] as Guide;

beforeEach(() => {
  saveGuide.mockReset();
  saveGuide.mockResolvedValue({ id: "abc123def0", deleteToken: "abcdefghijkmnpqrstuvwxyz" });
});

describe("POST /api/guides", () => {
  it("returns the id and the delete token", async () => {
    const res = await post({ title: "T", steps: [{ title: "s" }] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "abc123def0", deleteToken: "abcdefghijkmnpqrstuvwxyz" });
  });

  it("drops injected highlights and non-raster images, clamps coordinates", async () => {
    await post({
      title: "T",
      steps: [
        { title: "a", image: JPEG, highlight: { x: 50, y: "0;position:fixed;inset:0" } },
        { title: "b", image: "data:image/svg+xml;base64,PHN2Zz4=", highlight: { x: 150, y: -5 } },
      ],
    });
    const [a, b] = saved().steps;
    expect(a.image).toBe(JPEG);
    expect(a.highlight).toBeNull();
    expect(b.image).toBeNull();
    expect(b.highlight).toEqual({ x: 100, y: 0 });
  });

  it("never stores the narration transcript", async () => {
    await post({ title: "T", transcript: "enter the OTP 482913 for Priya's account", steps: [{ title: "a" }] });
    expect(saved().transcript).toBe("");
    expect(JSON.stringify(saved())).not.toContain("482913");
  });

  it("keeps a guide of the largest size whole, and omits empty tips", async () => {
    const step = { title: "t".repeat(LIMITS.stepTitle), description: "d".repeat(LIMITS.description), tip: "p".repeat(LIMITS.tip) };
    const steps = Array.from({ length: LIMITS.steps }, (_, i) => ({ id: `${i}`, ...step }));
    const g = { title: "x".repeat(LIMITS.title), summary: "s".repeat(LIMITS.summary), steps };
    expect((await post(g)).status).toBe(200);
    expect(saved()).toMatchObject(g);
    await post({ title: "T", steps: [{ id: "i".repeat(100), title: "a", tip: "" }] });
    expect(saved().steps[0].id).toHaveLength(40);
    expect(saved().steps[0]).not.toHaveProperty("tip");
  });

  it("says what is too long instead of cutting it off", async () => {
    const ok = { title: "T", summary: "", steps: [{ title: "a" }, { title: "b" }] };
    const cases = [
      [{ ...ok, title: "x".repeat(201) }, "titleTooLong", 200],
      [{ ...ok, summary: "x".repeat(1001) }, "summaryTooLong", 1000],
      [{ ...ok, steps: Array(61).fill({ title: "a" }) }, "tooManySteps", 60],
      [{ ...ok, steps: [{ title: "a" }, { title: "x".repeat(301) }] }, "stepTooLong", 2],
      [{ ...ok, steps: [{ title: "a", description: "x".repeat(3001) }] }, "stepTooLong", 1],
      [{ ...ok, steps: [{ title: "a", tip: "x".repeat(1001) }] }, "stepTooLong", 1],
    ] as const;
    for (const [guide, code, n] of cases) {
      const res = await post(guide);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ code, n });
    }
    expect(saveGuide).not.toHaveBeenCalled();
  });

  it("rejects empty guides, bad JSON and oversized bodies", async () => {
    expect((await post({ title: "T", steps: [] })).status).toBe(400);
    expect((await post("{not json")).status).toBe(400);
    expect((await post({ title: "T", steps: [{ title: "a" }], transcript: "x".repeat(4_300_000) })).status).toBe(413);
    expect(saveGuide).not.toHaveBeenCalled();
  });

  it("tells a problem only the site's owner can fix from one that passes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    saveGuide.mockRejectedValueOnce(new AppError("storageSetup", { detail: "Supabase: table 'guides' not found." }));
    let res = await post({ title: "T", steps: [{ title: "a" }] });
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ code: "storageSetup", error: expect.stringMatching(/not found/) });
    for (const e of [new AppError("server", { n: 503, detail: "Supabase 503" }), new TypeError("fetch failed")]) {
      saveGuide.mockRejectedValueOnce(e);
      res = await post({ title: "T", steps: [{ title: "a" }] });
      expect(res.status).toBe(503);
      expect((await res.json()).code).toBe("cantSave");
    }
  });
});
