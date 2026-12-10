import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }));
vi.mock("next/cache", () => ({ cacheTag: vi.fn(), revalidateTag }));

import { deleteGuide, getGuide, keyProblem, normalizeSupabaseUrl, pingStorage, saveGuide } from "@/lib/store";
import type { Guide } from "@/lib/types";

const guide: Guide = { title: "T", summary: "S", transcript: "", createdAt: "", steps: [] };
const jwt = (payload: object) =>
  `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", " https://demo.supabase.co/rest/v1/ ");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  revalidateTag.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("config helpers", () => {
  it("normalizes both forms of the project URL", () => {
    expect(normalizeSupabaseUrl(" https://demo.supabase.co/rest/v1/ ")).toBe("https://demo.supabase.co");
    expect(normalizeSupabaseUrl("https://demo.supabase.co/")).toBe("https://demo.supabase.co");
  });
  it("flags the public key pasted as the secret key", () => {
    expect(keyProblem("sb_publishable_abc")).toMatch(/publishable/);
    expect(keyProblem(jwt({ role: "anon" }))).toMatch(/"anon"/);
    expect(keyProblem("eyJ.not-json.x")).toMatch(/valid/);
    expect(keyProblem(jwt({ role: "service_role" }))).toBeNull();
    expect(keyProblem("sb_secret_abc")).toBeNull();
  });
});

describe("saveGuide", () => {
  it("stores only the hash of the delete token", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 201 }));
    const { id, deleteToken } = await saveGuide(guide);
    expect(id).toMatch(/^[a-z0-9]{10}$/);
    expect(deleteToken).toMatch(/^[a-z0-9]{24}$/);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://demo.supabase.co/rest/v1/guides");
    const body = JSON.parse(init.body);
    expect(body.delete_hash).toBe(createHash("sha256").update(deleteToken!).digest("hex"));
    expect(init.body).not.toContain(deleteToken);
    expect(init.headers.apikey).toBe("sb_secret_test");
    expect(init.headers.Authorization).toBeUndefined(); // only legacy JWT keys go in Authorization
  });

  it("still publishes on databases without the delete_hash column", async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ code: "PGRST204", message: "Could not find the 'delete_hash' column of 'guides' in the schema cache" }, 400),
      )
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const { deleteToken } = await saveGuide(guide);
    expect(deleteToken).toBeNull();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty("delete_hash");
  });

  it("explains a missing GRANT", async () => {
    fetchMock.mockResolvedValueOnce(json({ code: "42501", message: "permission denied for table guides" }, 403));
    await expect(saveGuide(guide)).rejects.toThrow(/permission denied.*supabase\.sql/);
  });

  it("refuses to run with the publishable key", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_publishable_oops");
    await expect(saveGuide(guide)).rejects.toThrow(/publishable/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("deleteGuide", () => {
  const token = "abcdefghijkmnpqrstuvwxyz";

  it("rejects malformed ids and tokens without touching the database", async () => {
    expect(await deleteGuide("abc123def0", "short")).toBe(false);
    expect(await deleteGuide("../etc", token)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes by id + token hash and expires the cached copy at once", async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: "abc123def0" }]));
    expect(await deleteGuide("abc123def0", token)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("DELETE");
    expect(url).toContain("id=eq.abc123def0");
    expect(url).toContain(`delete_hash=eq.${createHash("sha256").update(token).digest("hex")}`);
    expect(revalidateTag).toHaveBeenCalledWith("guide:abc123def0", { expire: 0 });
  });

  it("returns false for a wrong token (no rows deleted)", async () => {
    fetchMock.mockResolvedValueOnce(json([]));
    expect(await deleteGuide("abc123def0", token)).toBe(false);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("says how to enable deleting on an old schema", async () => {
    fetchMock.mockResolvedValueOnce(json({ code: "42703", message: "column guides.delete_hash does not exist" }, 400));
    await expect(deleteGuide("abc123def0", token)).rejects.toThrow(/isn't enabled.*supabase\.sql/);
  });
});

describe("getGuide", () => {
  it("returns the stored guide", async () => {
    fetchMock.mockResolvedValueOnce(json([{ data: guide }]));
    expect(await getGuide("abc123def0")).toEqual(guide);
  });
  it("returns null for unknown or invalid ids", async () => {
    fetchMock.mockResolvedValueOnce(json([]));
    expect(await getGuide("abc123def0")).toBeNull();
    expect(await getGuide("NOT VALID")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("throws on outages so they are never cached as 'not found'", async () => {
    fetchMock.mockResolvedValueOnce(new Response("upstream down", { status: 503 }));
    await expect(getGuide("abc123def0")).rejects.toThrow(/Supabase 503/);
  });
});

describe("pingStorage", () => {
  it("runs one tiny query", async () => {
    fetchMock.mockResolvedValueOnce(json([]));
    expect(await pingStorage()).toEqual({ storage: "supabase", ok: true, status: 200 });
    expect(fetchMock.mock.calls[0][0]).toBe("https://demo.supabase.co/rest/v1/guides?select=id&limit=1");
  });
});
