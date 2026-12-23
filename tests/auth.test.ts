import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));

import { GET as callback } from "@/app/api/auth/[provider]/callback/route";
import { GET as start } from "@/app/api/auth/[provider]/route";
import { GET as me } from "@/app/api/me/route";
import { currentUser, safeNext, seal, unseal } from "@/lib/auth";

const ctx = (provider: string) => ({ params: Promise.resolve({ provider }) });
const cookieOf = (res: Response, name: string) =>
  res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`) && !c.startsWith(`${name}=;`))?.split(";")[0] ?? "";

beforeEach(() => {
  vi.stubEnv("GITHUB_CLIENT_ID", "gh-id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "gh-secret");
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("SESSION_SECRET", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://stepcast.test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sealed cookies", () => {
  it("round-trips, expires, and rejects tampering or another purpose", () => {
    const v = seal("session", { id: "github:1" }, 60, 1000);
    expect(unseal("session", v, 2000)).toEqual({ id: "github:1" });
    expect(unseal("session", v, 62_000)).toBeNull();
    expect(unseal("flow", v, 2000)).toBeNull();
    const [body, mac] = v.split(".");
    const forged = Buffer.from(JSON.stringify({ d: { id: "github:2" }, e: 9e15 })).toString("base64url");
    expect(unseal("session", `${forged}.${mac}`, 2000)).toBeNull();
    expect(unseal("session", body, 2000)).toBeNull();
    expect(unseal("session", undefined)).toBeNull();
  });
  it("accepts nothing when accounts are not configured", () => {
    const v = seal("session", { id: "github:1" }, 60);
    vi.stubEnv("GITHUB_CLIENT_SECRET", "");
    expect(unseal("session", v)).toBeNull();
  });
});

it("only returns to paths on this site", () => {
  expect(safeNext("/library?x=1")).toBe("/library?x=1");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", null]) expect(safeNext(bad)).toBe("/library");
});

describe("sign-in", () => {
  it("hides providers without credentials", async () => {
    expect((await start(new Request("https://stepcast.test/api/auth/google"), ctx("google"))).status).toBe(404);
    expect((await start(new Request("https://stepcast.test/api/auth/x"), ctx("constructor"))).status).toBe(404);
    expect((await (await me(new Request("https://stepcast.test/api/me"))).json())).toEqual({
      user: null,
      providers: [{ id: "github", label: "GitHub" }],
    });
  });

  it("completes the round trip and sets a session", async () => {
    const res = await start(new Request("https://stepcast.test/api/auth/github?next=/library"), ctx("github"));
    const to = new URL(res.headers.get("Location")!);
    expect(to.origin).toBe("https://github.com");
    expect(to.searchParams.get("redirect_uri")).toBe("https://stepcast.test/api/auth/github/callback");
    expect(to.searchParams.get("code_challenge_method")).toBe("S256");
    expect(to.href).not.toContain("gh-secret");
    expect(res.headers.get("Set-Cookie")).toMatch(/HttpOnly; SameSite=Lax; Max-Age=600; Secure/);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: "tok" }))
      .mockResolvedValueOnce(Response.json({ id: 42, login: "mk", name: "M K", avatar_url: "http://insecure/x.png" }));
    vi.stubGlobal("fetch", fetchMock);
    const back = await callback(
      new Request(`https://stepcast.test/api/auth/github/callback?code=c&state=${to.searchParams.get("state")}`, {
        headers: { cookie: cookieOf(res, "stepcast_signin") },
      }),
      ctx("github"),
    );
    expect(back.headers.get("Location")).toBe("https://stepcast.test/library");
    const user = currentUser(new Request("https://stepcast.test/", { headers: { cookie: cookieOf(back, "stepcast_session") } }));
    expect(user).toEqual({ id: "github:42", name: "M K", picture: null });
  });

  it("refuses a wrong state, a missing cookie, or another provider's flow", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await start(new Request("https://stepcast.test/api/auth/github"), ctx("github"));
    const cookie = cookieOf(res, "stepcast_signin");
    const state = new URL(res.headers.get("Location")!).searchParams.get("state");
    const tries: [string, string, string][] = [
      ["github", "wrong", cookie],
      ["github", state!, ""],
      ["google", state!, cookie],
    ];
    for (const [provider, st, ck] of tries) {
      const back = await callback(
        new Request(`https://stepcast.test/api/auth/${provider}/callback?code=c&state=${st}`, { headers: { cookie: ck } }),
        ctx(provider),
      );
      expect(back.headers.get("Location")).toBe("https://stepcast.test/library?signin=failed");
      expect(cookieOf(back, "stepcast_session")).toBe("");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
