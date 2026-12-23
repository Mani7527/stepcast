import { createHash, createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }));
vi.mock("next/cache", () => ({ cacheTag: vi.fn(), revalidateTag }));

import {
  claimGuide,
  countEvent,
  deleteGuide,
  getGuide,
  getScreenshot,
  guideStats,
  keyProblem,
  listGuides,
  normalizeSupabaseUrl,
  pingStorage,
  saveGuide,
  sharedRateHit,
  updateGuide,
} from "@/lib/store";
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
    expect(await deleteGuide("abc123def0", { token: "short" })).toBe(false);
    expect(await deleteGuide("../etc", { token })).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes by id + token hash and expires the cached copy at once", async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: "abc123def0" }]));
    expect(await deleteGuide("abc123def0", { token })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("DELETE");
    expect(url).toContain("id=eq.abc123def0");
    expect(url).toContain(`delete_hash=eq.${createHash("sha256").update(token).digest("hex")}`);
    expect(revalidateTag).toHaveBeenCalledWith("guide:abc123def0", { expire: 0 });
  });

  it("returns false for a wrong token (no rows deleted)", async () => {
    fetchMock.mockResolvedValueOnce(json([]));
    expect(await deleteGuide("abc123def0", { token })).toBe(false);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("says how to enable deleting on an old schema", async () => {
    fetchMock.mockResolvedValueOnce(json({ code: "42703", message: "column guides.delete_hash does not exist" }, 400));
    await expect(deleteGuide("abc123def0", { token })).rejects.toThrow(/isn't enabled.*supabase\.sql/);
  });
});

describe("owners and updates", () => {
  const token = "abcdefghijkmnpqrstuvwxyz";
  const hash = createHash("sha256").update(token).digest("hex");
  const id = "abc123def0";

  it("only sends owner_id when signed in, so older databases keep working", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 201 }));
    await saveGuide(guide);
    await saveGuide(guide, "github:42");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("owner_id");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).owner_id).toBe("github:42");
  });

  /** The database: answers with each version in turn (the last one from then on), and changes `changed` rows. */
  const database = (versions: ({ createdAt: string; updatedAt: string | null } | undefined)[], changed = 1) =>
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      if (init.method === "PATCH") return json(Array(changed).fill({ id }));
      const v = versions.length > 1 ? versions.shift() : versions[0];
      return json(v ? [v] : []);
    });
  const patches = () => fetchMock.mock.calls.filter(([, init]) => init.method === "PATCH").map(([u]) => decodeURIComponent(u));
  const first = { createdAt: "2026-12-01T00:00:00.000Z", updatedAt: null };
  const second = { ...first, updatedAt: "2026-12-02T00:00:00.000Z" };

  it("updates in place, matching the token or the owner, keeps the first date, and expires the cache", async () => {
    database([first]);
    expect(await updateGuide(id, { token }, { ...guide, createdAt: "now", updatedAt: "now" })).toBe("done");
    expect(await updateGuide(id, { owner: "google:7" }, guide)).toBe("done");
    expect(await updateGuide(id, { token, owner: "google:7" }, guide)).toBe("done");
    expect(patches()[0]).toContain(`?id=eq.${id}&delete_hash=eq.${hash}&`);
    expect(patches()[1]).toContain(`?id=eq.${id}&owner_id=eq.google:7&`);
    expect(patches()[2]).toContain(`&or=(delete_hash.eq.${hash},owner_id.eq."google:7")&`);
    const row = JSON.parse(fetchMock.mock.calls.find(([, init]) => init.method === "PATCH")![1].body);
    expect(row).toEqual({ data: { ...guide, createdAt: first.createdAt, updatedAt: "now" }, updated_at: "now" });
    expect(revalidateTag).toHaveBeenCalledTimes(3);
  });

  it("only replaces the version the changes were made to", async () => {
    database([first]);
    expect(await updateGuide(id, { token }, guide, null)).toBe("done");
    expect(patches()[0]).toContain("&data->>updatedAt=is.null&");
    database([second]);
    expect(await updateGuide(id, { token }, guide, second.updatedAt)).toBe("done");
    expect(patches()[1]).toContain(`&data->>updatedAt=eq.${second.updatedAt}&`);
    expect(await updateGuide(id, { token }, guide, null)).toBe("changed");
    expect(await updateGuide(id, { token }, guide, "2026-11-30T00:00:00.000Z")).toBe("changed");
    expect(patches()).toHaveLength(2);
    // Without a version, whatever is there is replaced.
    expect(await updateGuide(id, { token }, guide)).toBe("done");
    expect(patches()[2]).not.toContain("updatedAt");
  });

  it("notices a change made at the same moment, and tells it from a wrong key", async () => {
    database([first, second], 0);
    expect(await updateGuide(id, { token }, guide, null)).toBe("changed");
    database([first], 0);
    expect(await updateGuide(id, { token }, guide, null)).toBe("denied");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("never touches the database without a usable proof", async () => {
    expect(await updateGuide(id, {}, guide)).toBe("denied");
    expect(await updateGuide(id, { owner: 'x:1"),id.neq.("' }, guide)).toBe("denied");
    expect(await updateGuide("a&id=neq.x", { token }, guide)).toBe("denied");
    expect(await deleteGuide(id, { owner: null })).toBe(false);
    expect(await claimGuide(id, token, "bad owner")).toBe(false);
    expect(await listGuides("github:1&select=*")).toEqual([]);
    expect(await guideStats([{ id: "a),id.neq.(x", token }, { id, token: "short" }])).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("doesn't say more than 'denied' for a guide that is gone or a wrong key", async () => {
    database([undefined]);
    expect(await updateGuide(id, { token }, guide, null)).toBe("denied");
    database([first], 0);
    expect(await updateGuide(id, { token }, guide)).toBe("denied");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("gives statistics only for the right key", async () => {
    const counts = { views: 12, helpful: 5, unhelpful: 1 };
    fetchMock.mockResolvedValueOnce(
      json([
        { id, ...counts, delete_hash: hash },
        { id: "zzz999zzz9", ...counts, delete_hash: "another" },
        { id: "yyy888yyy8", ...counts, delete_hash: null },
      ]),
    );
    const asked = [id, "zzz999zzz9", "yyy888yyy8", "gone777777"].map((x) => ({ id: x, token }));
    expect(await guideStats(asked)).toEqual({ [id]: counts });
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain(`id=in.(${asked.map((g) => g.id).join(",")})&select=`);
    expect(url).not.toContain(token);
  });

  it("claims only guides nobody owns", async () => {
    fetchMock.mockResolvedValueOnce(json([{ id }]));
    expect(await claimGuide(id, token, "github:42")).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toContain("owner_id=is.null");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ owner_id: "github:42" });
  });

  it("explains an old schema", async () => {
    fetchMock.mockImplementation(async () => json({ code: "42703", message: "column guides.owner_id does not exist" }, 400));
    await expect(listGuides("github:42")).rejects.toThrow(/supabase\.sql/);
    await expect(updateGuide(id, { token }, guide)).rejects.toThrow(/supabase\.sql/);
    await expect(guideStats([{ id, token }])).rejects.toThrow(/supabase\.sql/);
  });

  it("counts events through the database function", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await countEvent(id, "helpful");
    expect(fetchMock.mock.calls[0][0]).toBe("https://demo.supabase.co/rest/v1/rpc/count_guide_event");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ p_id: id, p_event: "helpful" });
  });

  it("sends only a keyed hash of the client address, and shrugs off a missing function", async () => {
    fetchMock.mockResolvedValueOnce(json(37));
    expect(await sharedRateHit("publish:203.0.113.9", 20, 600)).toBe(37);
    // A plain hash could be undone by trying every address there is.
    const key = createHmac("sha256", "sb_secret_test").update("publish:203.0.113.9").digest("hex");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ p_key: key, p_limit: 20, p_window: 600 });
    fetchMock.mockResolvedValueOnce(json({ code: "PGRST202" }, 404));
    expect(await sharedRateHit("x", 1, 1)).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await sharedRateHit("x", 1, 1)).toBeNull();
  });
});

describe("getGuide", () => {
  it("returns the stored guide", async () => {
    fetchMock.mockResolvedValueOnce(json([{ data: guide }]));
    expect(await getGuide("abc123def0")).toEqual(guide);
  });
  it("leaves out the narration that the first version of StepCast stored", async () => {
    fetchMock.mockResolvedValueOnce(json([{ data: { ...guide, transcript: "my code is 482913" } }]));
    expect((await getGuide("abc123def0"))?.transcript).toBe("");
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

describe("getScreenshot", () => {
  const id = "abc123def0";
  const steps = ["a", "b"].map((s) => ({ id: s, title: "", description: "", image: `picture ${s}` }));

  it("reads one picture, not the whole guide", async () => {
    fetchMock.mockImplementation(async () => json([{ image: "picture b", step: "b" }]));
    expect(await getScreenshot(id, 1, "b")).toBe("picture b");
    expect(await getScreenshot(id, 1, null)).toBe("picture b"); // an address from before steps were in it
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(decodeURIComponent(fetchMock.mock.calls[0][0])).toContain("select=image:data->steps->1->>image,step:data->steps->1->>id");
  });

  it("finds a step that was moved since the page was opened", async () => {
    fetchMock.mockResolvedValueOnce(json([{ image: "picture a", step: "a" }]));
    fetchMock.mockResolvedValueOnce(json([{ data: { ...guide, steps } }]));
    expect(await getScreenshot(id, 0, "b")).toBe("picture b");
  });

  it("has nothing for a step, a guide or an id that isn't there, and throws when the database is down", async () => {
    fetchMock.mockResolvedValueOnce(json([{ image: "picture a", step: "a" }]));
    fetchMock.mockResolvedValueOnce(json([{ data: { ...guide, steps } }]));
    expect(await getScreenshot(id, 0, "gone")).toBeNull();
    fetchMock.mockResolvedValueOnce(json([]));
    expect(await getScreenshot(id, 0, "a")).toBeNull();
    expect(await getScreenshot("NOT VALID", 0, "a")).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 503 }));
    await expect(getScreenshot(id, 0, "a")).rejects.toThrow(/Supabase 503/);
  });
});

describe("pingStorage", () => {
  it("runs one tiny query, and deletes the rate-limit counts that have run out", async () => {
    fetchMock.mockResolvedValueOnce(json([])).mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await pingStorage()).toEqual({ storage: "supabase", ok: true, status: 200 });
    expect(fetchMock.mock.calls[0][0]).toBe("https://demo.supabase.co/rest/v1/guides?select=id&limit=1");
    const [url, init] = fetchMock.mock.calls[1];
    expect(init.method).toBe("DELETE");
    const [, before] = /^https:\/\/demo\.supabase\.co\/rest\/v1\/rate_limits\?reset_at=lt\.(.+)$/.exec(decodeURIComponent(url))!;
    expect(Math.abs(Date.parse(before) - Date.now())).toBeLessThan(10_000);
  });

  it("is still fine when there is no such table, or no answer", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(json([])).mockResolvedValueOnce(json({ code: "PGRST205" }, 404));
    expect((await pingStorage()).ok).toBe(true);
    fetchMock.mockResolvedValueOnce(json([])).mockRejectedValueOnce(new Error("offline"));
    expect((await pingStorage()).ok).toBe(true);
  });
});
