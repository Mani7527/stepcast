import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Guide } from "@/lib/types";

const store = vi.hoisted(() => ({
  loadGuide: vi.fn(),
  updateGuide: vi.fn(),
  deleteGuide: vi.fn(),
  countEvent: vi.fn(),
  sharedRateHit: vi.fn(async () => null as number | null),
  GUIDE_EVENTS: ["view", "helpful", "unhelpful"],
}));
vi.mock("@/lib/store", () => store);

import { POST as event } from "@/app/api/guides/[id]/event/route";
import { DELETE, GET, PUT } from "@/app/api/guides/[id]/route";
import { seal } from "@/lib/auth";

const ctx = { params: Promise.resolve({ id: "abc123def0" }) };
let ip = 0;
const req = (method: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/x", {
    method,
    body: JSON.stringify(body),
    headers: { "x-forwarded-for": `10.2.0.${++ip}`, ...headers },
  });
/** The key of the guide, and the version that was changed: here the first. */
const mine = { "x-guide-token": "tok", "x-guide-version": "first" };
const body = { title: "New", steps: [{ title: "s" }], lang: "fr-FR", flags: [{ what: "email" }], transcript: "secret" };

beforeEach(() => {
  vi.unstubAllEnvs();
  Object.values(store).forEach((f) => typeof f === "function" && f.mockReset());
  store.updateGuide.mockImplementation(async (_id, _access, guide: Guide) => ({ done: true, updatedAt: guide.updatedAt }));
});

describe("PUT /api/guides/[id]", () => {
  it("stamps the update, says which version that made, and drops private fields", async () => {
    const res = await PUT(req("PUT", body, mine), ctx);
    expect(res.status).toBe(200);
    const [id, access, saved] = store.updateGuide.mock.calls[0] as [string, { token?: string }, Guide];
    expect(id).toBe("abc123def0");
    expect(access.token).toBe("tok");
    expect(saved).toMatchObject({ lang: "fr-FR", transcript: "" });
    expect(Math.abs(Date.parse(saved.updatedAt!) - Date.now())).toBeLessThan(10_000);
    expect(await res.json()).toEqual({ id, updatedAt: saved.updatedAt });
    expect(saved).not.toHaveProperty("flags");
  });

  it("passes on which version was changed, and says when that isn't the public one any more", async () => {
    const base = () => store.updateGuide.mock.calls.at(-1)![3];
    const [then, now] = ["2026-12-23T10:00:00.000Z", "2026-12-23T11:00:00.000Z"];
    await PUT(req("PUT", body, mine), ctx);
    expect(base()).toBeNull();
    store.updateGuide.mockResolvedValue({ done: false, updatedAt: now });
    const res = await PUT(req("PUT", body, { ...mine, "x-guide-version": then }), ctx);
    expect(base()).toBe(then);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "changedElsewhere", version: now });
    store.updateGuide.mockResolvedValue({ done: false, updatedAt: null });
    expect(await (await PUT(req("PUT", body, { ...mine, "x-guide-version": then }), ctx)).json()).toMatchObject({ version: "first" });
  });

  it("changes nothing for a page that doesn't say which version it had", async () => {
    const res = await PUT(req("PUT", body, { "x-guide-token": "tok" }), ctx);
    expect(res.status).toBe(400);
    expect(store.updateGuide).not.toHaveBeenCalled();
  });

  it("asks to try again when the database doesn't answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    store.updateGuide.mockRejectedValue(new TypeError("fetch failed"));
    const res = await PUT(req("PUT", body, mine), ctx);
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("cantSave");
  });

  it("answers 404 without a token or session, or when access is denied", async () => {
    expect((await PUT(req("PUT", body), ctx)).status).toBe(404);
    expect(store.updateGuide).not.toHaveBeenCalled();
    store.updateGuide.mockResolvedValue(null);
    expect((await PUT(req("PUT", body, { ...mine, "x-guide-token": "wrong" }), ctx)).status).toBe(404);
  });

  it("accepts the owner's session", async () => {
    vi.stubEnv("SESSION_SECRET", "s");
    const cookie = `stepcast_session=${seal("session", { id: "google:7", name: "A", picture: null }, 60)}`;
    expect((await PUT(req("PUT", body, { cookie, "x-guide-version": "first" }), ctx)).status).toBe(200);
    expect(store.updateGuide.mock.calls[0][1]).toEqual({ token: undefined, owner: "google:7" });
    store.deleteGuide.mockResolvedValue(true);
    expect((await DELETE(req("DELETE", {}, { cookie }), ctx)).status).toBe(200);
  });

  it("honours the shared rate limit", async () => {
    store.sharedRateHit.mockResolvedValue(120);
    const res = await PUT(req("PUT", body, mine), ctx);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(store.updateGuide).not.toHaveBeenCalled();
  });
});

describe("GET /api/guides/[id]", () => {
  it("reads the guide as it is now, never a stored copy", async () => {
    store.loadGuide.mockResolvedValueOnce({ title: "T" });
    const res = await GET(new Request("http://localhost/x", { headers: { "x-forwarded-for": "10.2.1.1" } }), ctx);
    expect(await res.json()).toEqual({ title: "T" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    store.loadGuide.mockResolvedValueOnce(null);
    expect((await GET(new Request("http://localhost/x", { headers: { "x-forwarded-for": "10.2.1.1" } }), ctx)).status).toBe(404);
  });
});

describe("POST /api/guides/[id]/event", () => {
  it("counts known events only, and never fails the reader's page", async () => {
    expect((await event(req("POST", { event: "views" }), ctx)).status).toBe(400);
    expect(store.countEvent).not.toHaveBeenCalled();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    store.countEvent.mockRejectedValue(new Error("db"));
    expect((await event(req("POST", { event: "view" }), ctx)).status).toBe(204);
  });
});
