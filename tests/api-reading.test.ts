import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  guideStats: vi.fn(),
  getScreenshot: vi.fn(),
  claimGuide: vi.fn(),
  listGuides: vi.fn(),
  sharedRateHit: vi.fn(async () => null),
  pingStorage: vi.fn(async () => ({ storage: "supabase", ok: true, status: 200 })),
}));
vi.mock("@/lib/store", () => store);
vi.mock("next/server", () => ({ connection: async () => {} }));

import { GET as keepalive } from "@/app/api/keepalive/route";
import { GET as library, POST as claim } from "@/app/api/library/route";
import { POST as stats } from "@/app/api/stats/route";
import { GET as picture } from "@/app/g/[id]/img/[n]/route";
import { seal } from "@/lib/auth";
import { KEYS_AT_ONCE } from "@/lib/limits";

const token = "abcdefghijkmnpqrstuvwxyz";
beforeEach(() => {
  store.guideStats.mockReset();
  store.getScreenshot.mockReset();
});

describe("POST /api/stats", () => {
  const ask = (body: unknown) => stats(new Request("http://localhost/api/stats", { method: "POST", body: JSON.stringify(body) }));

  it("answers for the guides whose keys were sent, 50 at most", async () => {
    store.guideStats.mockResolvedValue({ abc123def0: { views: 1, helpful: 0, unhelpful: 0 } });
    const guides = Array.from({ length: 60 }, (_, i) => ({ id: `guide${i}xyz`, token }));
    const res = await ask({ guides: [null, { id: 1, token }, { id: "abc123def0" }, ...guides] });
    expect(await res.json()).toEqual({ stats: { abc123def0: { views: 1, helpful: 0, unhelpful: 0 } } });
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(store.guideStats).toHaveBeenCalledWith(guides.slice(0, 47));
  });

  it("refuses anything else, and says when the database is down", async () => {
    expect((await ask({ guides: "all" })).status).toBe(400);
    expect((await ask(null)).status).toBe(400);
    vi.spyOn(console, "error").mockImplementation(() => {});
    store.guideStats.mockRejectedValue(new Error("down"));
    expect((await ask({ guides: [] })).status).toBe(503);
  });
});

describe("GET /api/keepalive", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("answers only to who knows the secret, when there is one", async () => {
    const ask = async (authorization?: string) =>
      (await keepalive(new Request("http://localhost/api/keepalive", { headers: authorization ? { authorization } : {} }))).status;
    expect(await ask()).toBe(200);
    vi.stubEnv("CRON_SECRET", "s");
    expect([await ask(), await ask("Bearer x"), await ask("Bearer s")]).toEqual([401, 401, 200]);
    expect(store.pingStorage).toHaveBeenCalledTimes(2);
  });
});

describe("/api/library", () => {
  const as = (id: string | null, body?: unknown) =>
    new Request("http://localhost/api/library", {
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      headers: id ? { cookie: `stepcast_session=${seal("session", { id, name: "A", picture: null }, 60)}` } : {},
    });
  beforeEach(() => vi.stubEnv("SESSION_SECRET", "s"));
  afterEach(() => vi.unstubAllEnvs());

  it("answers with the signed-in person's own guides, and to nobody else", async () => {
    store.listGuides.mockResolvedValue([{ id: "abc123def0" }]);
    const res = await library(as("google:7"));
    expect(await res.json()).toEqual({ guides: [{ id: "abc123def0" }] });
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(store.listGuides).toHaveBeenCalledWith("google:7");
    expect((await library(as(null))).status).toBe(401);
    expect((await claim(as(null, { guides: [] }))).status).toBe(401);
  });

  it("moves the guides whose keys are right into the account, as many at once as My guides sends", async () => {
    store.claimGuide.mockImplementation(async (id: string) => id !== "guide1xyz");
    const guides = Array.from({ length: KEYS_AT_ONCE + 5 }, (_, i) => ({ id: `guide${i}xyz`, token }));
    const { claimed } = await (await claim(as("google:7", { guides }))).json();
    expect(claimed).toHaveLength(KEYS_AT_ONCE - 1);
    expect(claimed).not.toContain("guide1xyz");
    expect(store.claimGuide).toHaveBeenCalledWith("guide0xyz", token, "google:7");
    expect(await (await claim(as("google:7", { guides: [null, { id: 1, token }, { id: "abc123def0" }] }))).json()).toEqual({ claimed: [] });
  });
});

describe("GET /g/[id]/img/[n]", () => {
  const get = (n: string, query = "") =>
    picture(new Request(`http://localhost/g/abc123def0/img/${n}${query}`), { params: Promise.resolve({ id: "abc123def0", n }) });

  it("serves the screenshot of the step in the address", async () => {
    store.getScreenshot.mockResolvedValue("data:image/jpeg;base64,/9j/4AAQ");
    const res = await get("3", "?v=0&s=a%26b");
    expect(store.getScreenshot).toHaveBeenCalledWith("abc123def0", 3, "a&b");
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    // Browsers can keep it. The CDN lets go of it soon, because a deleted guide has to disappear.
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, s-maxage=300, immutable");
    expect(Buffer.from(await res.arrayBuffer()).toString("base64")).toBe("/9j/4AAQ");
    await get("3"); // an address from before steps were in it
    expect(store.getScreenshot).toHaveBeenLastCalledWith("abc123def0", 3, null);
  });

  it("answers 404 for what isn't a picture, and lets nobody keep a failure", async () => {
    expect((await get("x")).status).toBe(404);
    expect(store.getScreenshot).not.toHaveBeenCalled();
    store.getScreenshot.mockResolvedValueOnce(null);
    expect((await get("0")).status).toBe(404);
    store.getScreenshot.mockResolvedValueOnce("data:image/svg+xml;base64,PHN2Zz4=");
    expect((await get("0")).status).toBe(404);
    vi.spyOn(console, "error").mockImplementation(() => {});
    store.getScreenshot.mockRejectedValueOnce(new Error("down"));
    const res = await get("0");
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBeNull();
  });
});
