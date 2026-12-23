import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Guide } from "@/lib/types";

const store = vi.hoisted(() => ({
  getGuide: vi.fn(),
  updateGuide: vi.fn(),
  deleteGuide: vi.fn(),
  countEvent: vi.fn(),
  sharedRateHit: vi.fn(async () => null as number | null),
  GUIDE_EVENTS: ["view", "helpful", "unhelpful"],
}));
vi.mock("@/lib/store", () => store);

import { POST as event } from "@/app/api/guides/[id]/event/route";
import { DELETE, PUT } from "@/app/api/guides/[id]/route";
import { seal } from "@/lib/auth";

const ctx = { params: Promise.resolve({ id: "abc123def0" }) };
let ip = 0;
const req = (method: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/x", {
    method,
    body: JSON.stringify(body),
    headers: { "x-forwarded-for": `10.2.0.${++ip}`, ...headers },
  });
const body = { title: "New", steps: [{ title: "s" }], lang: "fr-FR", flags: [{ what: "email" }], transcript: "secret" };

beforeEach(() => {
  vi.unstubAllEnvs();
  Object.values(store).forEach((f) => typeof f === "function" && f.mockReset());
  store.getGuide.mockResolvedValue({ createdAt: "2026-01-01T00:00:00.000Z" });
  store.updateGuide.mockResolvedValue(true);
});

describe("PUT /api/guides/[id]", () => {
  it("keeps the publish date, stamps the update, and drops private fields", async () => {
    const res = await PUT(req("PUT", body, { "x-guide-token": "tok" }), ctx);
    expect(res.status).toBe(200);
    const [id, access, saved] = store.updateGuide.mock.calls[0] as [string, { token?: string }, Guide];
    expect(id).toBe("abc123def0");
    expect(access.token).toBe("tok");
    expect(saved).toMatchObject({ createdAt: "2026-01-01T00:00:00.000Z", lang: "fr-FR", transcript: "" });
    expect(Date.parse(saved.updatedAt!)).toBeGreaterThan(Date.parse(saved.createdAt));
    expect(saved).not.toHaveProperty("flags");
  });

  it("answers 404 without a token or session, or when access is denied", async () => {
    expect((await PUT(req("PUT", body), ctx)).status).toBe(404);
    expect(store.updateGuide).not.toHaveBeenCalled();
    store.updateGuide.mockResolvedValue(false);
    expect((await PUT(req("PUT", body, { "x-guide-token": "wrong" }), ctx)).status).toBe(404);
  });

  it("accepts the owner's session", async () => {
    vi.stubEnv("SESSION_SECRET", "s");
    const cookie = `stepcast_session=${seal("session", { id: "google:7", name: "A", picture: null }, 60)}`;
    expect((await PUT(req("PUT", body, { cookie }), ctx)).status).toBe(200);
    expect(store.updateGuide.mock.calls[0][1]).toEqual({ token: undefined, owner: "google:7" });
    store.deleteGuide.mockResolvedValue(true);
    expect((await DELETE(req("DELETE", {}, { cookie }), ctx)).status).toBe(200);
  });

  it("honours the shared rate limit", async () => {
    store.sharedRateHit.mockResolvedValue(120);
    const res = await PUT(req("PUT", body, { "x-guide-token": "tok" }), ctx);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(store.updateGuide).not.toHaveBeenCalled();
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
