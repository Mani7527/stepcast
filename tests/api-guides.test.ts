import { beforeEach, describe, expect, it, vi } from "vitest";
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

  it("caps lengths and step count, and omits empty tips", async () => {
    await post({
      title: "x".repeat(500),
      steps: Array.from({ length: 70 }, (_, i) => ({ id: "i".repeat(100), title: `s${i}`, tip: "" })),
    });
    const g = saved();
    expect(g.title).toHaveLength(200);
    expect(g.steps).toHaveLength(60);
    expect(g.steps[0].id).toHaveLength(40);
    expect(g.steps[0]).not.toHaveProperty("tip");
  });

  it("rejects empty guides, bad JSON and oversized bodies", async () => {
    expect((await post({ title: "T", steps: [] })).status).toBe(400);
    expect((await post("{not json")).status).toBe(400);
    expect((await post({ title: "T", steps: [{ title: "a" }], transcript: "x".repeat(4_300_000) })).status).toBe(413);
    expect(saveGuide).not.toHaveBeenCalled();
  });

  it("reports storage errors", async () => {
    saveGuide.mockRejectedValueOnce(new Error("Supabase: table 'guides' not found."));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ title: "T", steps: [{ title: "a" }] });
    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/not found/);
  });
});
