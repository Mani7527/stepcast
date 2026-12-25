import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import { LIMITS } from "@/lib/limits";
import type { Guide } from "@/lib/types";

const { saveGuide, deletePublished } = vi.hoisted(() => ({ saveGuide: vi.fn(), deletePublished: vi.fn() }));
vi.mock("@/lib/store", () => ({ saveGuide, deletePublished, sharedRateHit: async () => null }));

import { DELETE, POST } from "@/app/api/guides/route";
import { seal } from "@/lib/auth";

let ip = 0;
const KEY = "abcdefghijkmnpqrstuvwxyz";
const post = (body: unknown, headers = {}) =>
  POST(
    new Request("http://localhost/api/guides", {
      method: "POST",
      // A fresh client IP per request keeps the per-IP rate limit out of these tests.
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${++ip}`, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const JPEG = "data:image/jpeg;base64,/9j/4AAQ";
const saved = () => saveGuide.mock.calls.at(-1)![0] as Guide;

beforeEach(() => {
  saveGuide.mockReset();
  saveGuide.mockResolvedValue({ id: "abc123def0", deleteToken: KEY, updatedAt: null });
});

it("lets nobody publish or delete without end", async () => {
  const from = (address: string) => ({ "x-forwarded-for": address });
  const guide = { title: "T", steps: [{ title: "s" }] };
  const publish = async (address: string) => (await post(guide, from(address))).status;
  const statuses: number[] = [];
  for (let n = 0; n < 21; n++) statuses.push(await publish("10.9.0.1"));
  expect(statuses).toEqual([...Array(20).fill(200), 429]);
  expect(await publish("10.9.0.2")).toBe(200);

  deletePublished.mockReset().mockResolvedValue(true);
  const withdraw = async (address: string) =>
    (await DELETE(new Request("http://localhost/api/guides", { method: "DELETE", headers: { "x-guide-token": KEY, ...from(address) } }))).status;
  statuses.length = 0;
  for (let n = 0; n < 31; n++) statuses.push(await withdraw("10.9.0.3"));
  expect(statuses).toEqual([...Array(30).fill(200), 429]);
});

describe("POST /api/guides", () => {
  it("returns the id and the delete token", async () => {
    const res = await post({ title: "T", steps: [{ title: "s" }] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "abc123def0", deleteToken: KEY, updatedAt: null });
  });

  it("publishes with the key that the browser made up, and with no other text", async () => {
    const guide = { title: "T", steps: [{ title: "s" }] };
    await post(guide, { "x-guide-token": KEY });
    expect(saveGuide).toHaveBeenLastCalledWith(expect.objectContaining({ title: "T" }), undefined, KEY);
    await post(guide); // a page from before keys were made in the browser
    expect(saveGuide).toHaveBeenLastCalledWith(expect.anything(), undefined, undefined);
    for (const bad of ["", "short", `${KEY}&id=neq.x`]) expect((await post(guide, { "x-guide-token": bad })).status).toBe(400);
    expect(saveGuide).toHaveBeenCalledTimes(2);
  });

  it("puts it into the account of whoever is signed in", async () => {
    vi.stubEnv("SESSION_SECRET", "s");
    const cookie = `stepcast_session=${seal("session", { id: "google:7", name: "A", picture: null }, 60)}`;
    for (const [sent, owner] of [[cookie, "google:7"], [`${cookie}x`, undefined]]) {
      await post({ title: "T", steps: [{ title: "s" }] }, { cookie: sent });
      expect(saveGuide).toHaveBeenLastCalledWith(expect.anything(), owner, undefined);
    }
    vi.unstubAllEnvs();
  });

  it("refuses a title that nobody could see", async () => {
    for (const title of ["", " \n ", 5]) expect((await post({ title, steps: [{ title: "s" }] })).status).toBe(400);
    expect(saveGuide).not.toHaveBeenCalled();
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

  it("takes a tip without letters for no tip, and the spaces around one off", async () => {
    await post({ title: "T", steps: [{ title: "a", tip: " \n " }, { title: "b", tip: " Two words " }] });
    expect(saved().steps.map((s) => s.tip)).toEqual([undefined, "Two words"]);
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

describe("DELETE /api/guides", () => {
  const take = (key?: string) =>
    DELETE(new Request("http://localhost/api/guides", { method: "DELETE", headers: key ? { "x-guide-token": key } : {} }));

  it("takes back what a key published, and is also fine with nothing", async () => {
    for (const there of [true, false]) {
      deletePublished.mockResolvedValueOnce(there);
      expect(await (await take(KEY)).json()).toEqual({ ok: true });
    }
    expect(deletePublished).toHaveBeenLastCalledWith(KEY);
    vi.spyOn(console, "error").mockImplementation(() => {});
    deletePublished.mockRejectedValueOnce(new Error("down"));
    expect((await take(KEY)).status).toBe(500);
  });
});
