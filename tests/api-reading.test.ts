import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ guideStats: vi.fn(), getScreenshot: vi.fn(), sharedRateHit: vi.fn(async () => null) }));
vi.mock("@/lib/store", () => store);

import { POST as stats } from "@/app/api/stats/route";
import { GET as picture } from "@/app/g/[id]/img/[n]/route";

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

describe("GET /g/[id]/img/[n]", () => {
  const get = (n: string, query = "") =>
    picture(new Request(`http://localhost/g/abc123def0/img/${n}${query}`), { params: Promise.resolve({ id: "abc123def0", n }) });

  it("serves the screenshot of the step in the address", async () => {
    store.getScreenshot.mockResolvedValue("data:image/jpeg;base64,/9j/4AAQ");
    const res = await get("3", "?v=0&s=a%26b");
    expect(store.getScreenshot).toHaveBeenCalledWith("abc123def0", 3, "a&b");
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toContain("immutable");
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
