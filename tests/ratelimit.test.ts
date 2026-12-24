import { afterEach, describe, expect, it, vi } from "vitest";
import { seal } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";

const req = (ip: string, headers = {}) =>
  new Request("http://localhost/api/x", { headers: { "x-forwarded-for": `${ip}, 10.0.0.1`, ...headers } });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("rateLimit", () => {
  it("allows `limit` calls per window, then answers 429 with Retry-After", async () => {
    for (let i = 0; i < 3; i++) expect(rateLimit(req("1.1.1.1"), "t1", 3, 60_000)).toBeNull();
    const res = rateLimit(req("1.1.1.1"), "t1", 3, 60_000)!;
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await res.json()).error).toMatch(/Too many requests/);
  });

  it("counts one IPv6 network as one client, and keeps other clients apart", () => {
    const allowed = (ip: string) => rateLimit(req(ip), "t6", 1, 60_000) === null;
    expect(allowed("2001:db8:1:2:aaaa::1")).toBe(true);
    expect(allowed("2001:db8:1:2::9")).toBe(false); // same /64
    expect(allowed("2001:db8:1:3::9")).toBe(true);
    expect(allowed("2001:db8::9")).toBe(true); // 2001:db8:0:0
    expect(allowed("2001:db8:0:0:5::1")).toBe(false);
    expect(allowed("::ffff:9.9.9.9")).toBe(true);
    expect(allowed("::ffff:8.8.8.8")).toBe(true); // IPv4 clients never share a count
    expect(allowed("9.9.9.9")).toBe(false);
  });

  it("counts each client IP and each route separately", () => {
    expect(rateLimit(req("2.2.2.2"), "t2", 1, 60_000)).toBeNull();
    expect(rateLimit(req("3.3.3.3"), "t2", 1, 60_000)).toBeNull();
    expect(rateLimit(req("2.2.2.2"), "t2-other", 1, 60_000)).toBeNull();
    expect(rateLimit(req("2.2.2.2"), "t2", 1, 60_000)?.status).toBe(429);
  });

  it("counts signed-in people each on their own: a class or an office often shares one address", () => {
    vi.stubEnv("SESSION_SECRET", "s");
    const as = (id: string) => ({ cookie: `stepcast_session=${seal("session", { id, name: "A", picture: null }, 60)}` });
    const allowed = (ip: string, headers = {}) => rateLimit(req(ip, headers), "t7", 1, 60_000) === null;
    expect(allowed("5.5.5.5")).toBe(true);
    expect(allowed("5.5.5.5", as("google:1"))).toBe(true);
    expect(allowed("5.5.5.5", as("google:2"))).toBe(true);
    expect(allowed("6.6.6.6", as("google:1"))).toBe(false); // and no second count from another address
    expect(allowed("5.5.5.5", { cookie: "stepcast_session=made-up" })).toBe(false);
  });

  it("keeps no addresses in the server's memory", () => {
    const kept = vi.spyOn(Map.prototype, "set");
    rateLimit(req("7.7.7.7"), "t8", 1, 60_000);
    const keys = kept.mock.calls.map(([key]) => String(key));
    kept.mockRestore();
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.join()).not.toMatch(/7\.7|t8:/);
  });

  it("resets after the window", () => {
    vi.useFakeTimers();
    expect(rateLimit(req("4.4.4.4"), "t3", 1, 1_000)).toBeNull();
    expect(rateLimit(req("4.4.4.4"), "t3", 1, 1_000)?.status).toBe(429);
    vi.advanceTimersByTime(1_001);
    expect(rateLimit(req("4.4.4.4"), "t3", 1, 1_000)).toBeNull();
  });
});
