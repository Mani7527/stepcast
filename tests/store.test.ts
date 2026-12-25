import { createHash, createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

import { cacheLife } from "next/cache";
import {
  claimGuide,
  countEvent,
  deleteGuide,
  deletePublished,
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
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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

const KEY = "abcdefghijkmnpqrstuvwxyz";
const hash = createHash("sha256").update(KEY).digest("hex");

type Row = { id: string; delete_hash: string | null; owner_id: string | null; data: Guide };
/**
 * A table of guides, for the filters that we send. `beforeChange` runs just before a change is made: somebody else's.
 * Without `room`, it takes no new guide, and says so before it looks at the id, as the trigger in supabase.sql does.
 */
function database(rows: Row[] = [], beforeChange = () => {}, room = () => true) {
  const holds = (row: Row, column: string, is: string) => {
    const value = column === "data->>updatedAt" ? (row.data.updatedAt ?? null) : row[column as "id"];
    return is === "is.null" ? value === null : is === `eq.${value}`;
  };
  fetchMock.mockImplementation(async (url: string, { method, body }: { method: string; body?: string }) => {
    const query = new URL(url).searchParams;
    if (method === "POST") {
      if (!room()) return json({ code: "P0001", message: "StepCast storage is full" }, 400);
      const row = { delete_hash: null, owner_id: null, ...JSON.parse(body!) } as Row;
      if (rows.some((r) => r.id === row.id)) return json({ code: "23505", message: "duplicate key" }, 409);
      rows.push(row);
      return new Response(null, { status: 201 });
    }
    if (method === "PATCH") beforeChange();
    const found = rows.filter((r) =>
      [...query].every(([k, v]) => {
        if (k === "select") return true;
        if (k !== "or") return holds(r, k, v);
        return [...v.matchAll(/(\w+)\.eq\."?([^",)]+)/g)].some((m) => holds(r, m[1], `eq.${m[2]}`));
      }),
    );
    if (method === "PATCH") for (const r of found) Object.assign(r, JSON.parse(body!));
    if (method === "DELETE") for (const r of found) rows.splice(rows.indexOf(r), 1);
    if (query.get("select") === "data") return json(found.map(({ data }) => ({ data })));
    return json(found.map(({ id, data }) => ({ id, createdAt: data.createdAt, updatedAt: data.updatedAt ?? null })));
  });
  return rows;
}
const sent = (method: string) => fetchMock.mock.calls.filter(([, init]) => init.method === method);

describe("saveGuide", () => {
  it("stores only the hash of the delete token", async () => {
    const rows = database();
    const { id, deleteToken } = await saveGuide(guide);
    expect(id).toMatch(/^[a-z0-9]{10}$/);
    expect(deleteToken).toMatch(/^[a-z0-9]{24}$/);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://demo.supabase.co/rest/v1/guides");
    expect(rows[0].delete_hash).toBe(createHash("sha256").update(deleteToken!).digest("hex"));
    expect(init.body).not.toContain(deleteToken);
    expect(init.headers.apikey).toBe("sb_secret_test");
    expect(init.headers.Authorization).toBeUndefined(); // only legacy JWT keys go in Authorization
  });

  it("gives a key one link, however often the guide is sent with it", async () => {
    const rows = database();
    const first = await saveGuide(guide, null, KEY);
    expect(first).toEqual({ id: expect.any(String), deleteToken: KEY, updatedAt: null });
    expect(await saveGuide({ ...guide, createdAt: "later" }, null, KEY)).toEqual(first); // the first answer got lost
    expect(sent("PATCH")).toHaveLength(0);
    // Changed in the meantime: the link shows what was sent last, and keeps its first date.
    expect(await saveGuide({ ...guide, title: "New", createdAt: "later" }, null, KEY)).toEqual({ ...first, updatedAt: "later" });
    expect(rows.map((r) => r.data)).toEqual([{ ...guide, title: "New", updatedAt: "later" }]);
    expect((await saveGuide(guide, null, KEY.replace("a", "b"))).id).not.toBe(first.id);
  });

  it("still finds the link of a guide whose answer got lost when there is no room for new ones any more", async () => {
    let room = true;
    const rows = database([], undefined, () => room);
    const first = await saveGuide(guide, null, KEY);
    room = false;
    expect(await saveGuide(guide, null, KEY)).toEqual(first);
    expect(await saveGuide({ ...guide, title: "New", createdAt: "later" }, null, KEY)).toEqual({ ...first, updatedAt: "later" });
    await expect(saveGuide(guide, null, KEY.replace("a", "b"))).rejects.toMatchObject({ code: "storageFull" });
    expect(rows.map((r) => r.data.title)).toEqual(["New"]);
  });

  it("makes ids that nobody can work out from a key without knowing our secret", async () => {
    database();
    const { id } = await saveGuide(guide, null, KEY);
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_other");
    expect((await saveGuide(guide, null, KEY)).id).not.toBe(id);
  });

  it("doesn't change somebody else's guide that has the same id", async () => {
    const rows = database();
    await saveGuide(guide, null, KEY);
    rows[0].delete_hash = "another key";
    await expect(saveGuide({ ...guide, title: "New" }, null, KEY)).rejects.toThrow(/there already/);
    expect(rows[0].data).toEqual(guide);
  });

  it("still publishes on databases without the delete_hash column", async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ code: "PGRST204", message: "Could not find the 'delete_hash' column of 'guides' in the schema cache" }, 400),
      )
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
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
  const token = KEY;

  it("rejects malformed ids and tokens without touching the database", async () => {
    expect(await deleteGuide("abc123def0", { token: "short" })).toBe(false);
    expect(await deleteGuide("../etc", { token })).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes by id + token hash", async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: "abc123def0" }]));
    expect(await deleteGuide("abc123def0", { token })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("DELETE");
    expect(url).toContain("id=eq.abc123def0");
    expect(url).toContain(`delete_hash=eq.${hash}`);
  });

  it("deletes by the key alone, for a browser that never learned the id", async () => {
    const rows = database();
    await saveGuide(guide, null, KEY);
    expect(await deletePublished(KEY.replace("a", "b"))).toBe(false);
    expect(await deletePublished("")).toBe(false);
    expect(rows).toHaveLength(1);
    expect(await deletePublished(KEY)).toBe(true);
    expect(rows).toHaveLength(0);
  });

  it("returns false for a wrong token (no rows deleted)", async () => {
    fetchMock.mockResolvedValueOnce(json([]));
    expect(await deleteGuide("abc123def0", { token })).toBe(false);
  });

  it("says how to enable deleting on an old schema", async () => {
    fetchMock.mockResolvedValueOnce(json({ code: "42703", message: "column guides.delete_hash does not exist" }, 400));
    await expect(deleteGuide("abc123def0", { token })).rejects.toThrow(/isn't enabled.*supabase\.sql/);
  });
});

describe("owners and updates", () => {
  const token = KEY;
  const id = "abc123def0";

  it("only sends owner_id when signed in, so older databases keep working", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 201 }));
    await saveGuide(guide);
    await saveGuide(guide, "github:42");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("owner_id");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).owner_id).toBe("github:42");
  });

  const firstDate = "2026-12-01T00:00:00.000Z";
  const day = (n: number) => `2026-12-0${n}T00:00:00.000Z`;
  const row = (updatedAt?: string): Row => ({
    id,
    delete_hash: hash,
    owner_id: "google:7",
    data: { ...guide, createdAt: firstDate, ...(updatedAt && { updatedAt }) },
  });
  /** What an editor sends: a guide that carries the present time. */
  const change = (title: string, updatedAt: string): Guide => ({ ...guide, title, createdAt: updatedAt, updatedAt });

  it("updates in place, matching the token or the owner, and keeps the first date", async () => {
    const [stored] = database([row()]);
    expect(await updateGuide(id, { token }, change("A", day(2)), null)).toEqual({ done: true, updatedAt: day(2) });
    expect(stored.data).toEqual({ ...guide, title: "A", createdAt: firstDate, updatedAt: day(2) });
    expect(await updateGuide(id, { owner: "google:7" }, change("B", day(3)), day(2))).toEqual({ done: true, updatedAt: day(3) });
    expect(await updateGuide(id, { token, owner: "google:7" }, change("C", day(4)), day(3))).toEqual({ done: true, updatedAt: day(4) });
    // One proof is enough when both are sent.
    expect(await updateGuide(id, { token, owner: "google:8" }, change("D", day(5)), day(4))).toEqual({ done: true, updatedAt: day(5) });
    expect(stored).toMatchObject({ updated_at: day(5), data: { title: "D" } });
    const filters = sent("PATCH").map(([url]) => decodeURIComponent(url));
    expect(filters[0]).toContain(`?id=eq.${id}&delete_hash=eq.${hash}&data->>updatedAt=is.null&`);
    expect(filters[1]).toContain(`?id=eq.${id}&owner_id=eq.google:7&data->>updatedAt=eq.${day(2)}&`);
    expect(filters[2]).toContain(`&or=(delete_hash.eq.${hash},owner_id.eq."google:7")&`);
  });

  it("only replaces the version the changes were made to, and says which one is public", async () => {
    const [stored] = database([row(day(2))]);
    for (const base of [null, day(1), day(3)]) {
      expect(await updateGuide(id, { token }, change("Mine", day(4)), base)).toEqual({ done: false, updatedAt: day(2) });
    }
    expect(stored.data.title).toBe("T");
    expect(sent("PATCH")).toHaveLength(0);
  });

  it("notices a change made at the same moment", async () => {
    const [stored] = database([row()], () => Object.assign(stored.data, { title: "Theirs", updatedAt: day(2) }));
    expect(await updateGuide(id, { token }, change("Mine", day(3)), null)).toEqual({ done: false, updatedAt: day(2) });
    expect(stored.data.title).toBe("Theirs");
  });

  it("takes the same change for done when its answer got lost", async () => {
    database([row()]);
    expect(await updateGuide(id, { token }, change("Mine", day(2)), null)).toEqual({ done: true, updatedAt: day(2) });
    expect(await updateGuide(id, { token }, change("Mine", day(3)), null)).toEqual({ done: true, updatedAt: day(2) });
    expect(sent("PATCH")).toHaveLength(1);
  });

  it("never touches the database without a usable proof", async () => {
    expect(await updateGuide(id, {}, guide, null)).toBeNull();
    expect(await updateGuide(id, { owner: 'x:1"),id.neq.("' }, guide, null)).toBeNull();
    expect(await updateGuide("a&id=neq.x", { token }, guide, null)).toBeNull();
    expect(await deleteGuide(id, { owner: null })).toBe(false);
    expect(await claimGuide(id, token, "bad owner")).toBe(false);
    expect(await listGuides("github:1&select=*")).toEqual([]);
    expect(await guideStats([{ id: "a),id.neq.(x", token }, { id, token: "short" }])).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says nothing about a guide to somebody without its key, not even that it is there", async () => {
    const [stored] = database([row(day(2))]);
    const wrong = { token: KEY.replace("a", "b"), owner: "google:8" };
    expect(await updateGuide(id, wrong, change("Mine", day(3)), day(2))).toBeNull();
    expect(await updateGuide("gone777777", { token }, change("Mine", day(3)), null)).toBeNull();
    expect(stored.data.title).toBe("T");
    expect(sent("PATCH")).toHaveLength(0);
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
    await expect(updateGuide(id, { token }, guide, null)).rejects.toThrow(/supabase\.sql/);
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

  it("doesn't wait for ever for an answer, and longer for a change than for a page", async () => {
    const limits = vi.spyOn(AbortSignal, "timeout");
    database([row()]);
    await getScreenshot(id, 0, null);
    await saveGuide(guide);
    await sharedRateHit("x", 1, 1);
    expect(limits.mock.calls.flat()).toEqual([10_000, 25_000, 1500]);
    expect(fetchMock.mock.calls.every(([, init]) => init.signal instanceof AbortSignal)).toBe(true);
  });
});

describe("getGuide", () => {
  const id = "abc123def0";
  it("reads the guide without its screenshots, and again for every visit", async () => {
    fetchMock.mockResolvedValueOnce(json(guide));
    expect(await getGuide(id)).toEqual(guide);
    expect(cacheLife).toHaveBeenLastCalledWith({ stale: 0, revalidate: 0, expire: 0 });
    expect(fetchMock.mock.calls[0][0]).toBe(`https://demo.supabase.co/rest/v1/rpc/guide_outline?p_id=${id}`);
  });
  it("reads all of it on a database without that function, and says how to change that", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(json({ code: "PGRST202" }, 404)).mockResolvedValueOnce(json([{ data: guide }]));
    expect(await getGuide(id)).toEqual(guide);
    expect(warn.mock.calls.flat().join(" ")).toMatch(/guide_outline.*supabase\.sql/);
  });
  it("leaves out the narration that the first version of StepCast stored", async () => {
    fetchMock.mockResolvedValueOnce(json({ ...guide, transcript: "my code is 482913" }));
    expect((await getGuide(id))?.transcript).toBe("");
  });
  it("returns null for unknown or invalid ids", async () => {
    fetchMock.mockResolvedValueOnce(json(null));
    expect(await getGuide(id)).toBeNull();
    expect(await getGuide("NOT VALID")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("throws on outages so they are never cached as 'not found'", async () => {
    fetchMock.mockResolvedValueOnce(new Response("upstream down", { status: 503 }));
    await expect(getGuide(id)).rejects.toThrow(/Supabase 503/);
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

  it("finds a step that was moved since the page was opened, still without reading all pictures", async () => {
    fetchMock.mockResolvedValueOnce(json([{ image: "picture a", step: "a" }]));
    fetchMock.mockResolvedValueOnce(json({ ...guide, steps }));
    fetchMock.mockResolvedValueOnce(json([{ image: "picture b", step: "b" }]));
    expect(await getScreenshot(id, 0, "b")).toBe("picture b");
    expect(fetchMock.mock.calls[1][0]).toContain("/rpc/guide_outline?");
    expect(decodeURIComponent(fetchMock.mock.calls[2][0])).toContain("steps->1->>image");
  });

  it("has nothing for a step, a guide or an id that isn't there, and throws when the database is down", async () => {
    fetchMock.mockResolvedValueOnce(json([{ image: "picture a", step: "a" }]));
    fetchMock.mockResolvedValueOnce(json({ ...guide, steps }));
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

describe("on your own computer, without a database", () => {
  it("keeps guides in a folder, with the same rules", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    const folder = mkdtempSync(path.join(tmpdir(), "stepcast-"));
    vi.spyOn(process, "cwd").mockReturnValue(folder);
    vi.resetModules();
    const store = await import("@/lib/store");
    const { id } = await store.saveGuide(guide, "github:42", KEY);
    expect(await store.saveGuide(guide, "github:42", KEY)).toEqual({ id, deleteToken: KEY, updatedAt: null });
    const steps = ["a", "b"].map((s) => ({ id: s, title: "", description: "", image: `picture ${s}` }));
    const change = { ...guide, title: "New", steps, updatedAt: "2026-12-02" };
    expect(await store.updateGuide(id, { token: KEY.replace("a", "b") }, change, null)).toBeNull();
    expect(await store.updateGuide(id, { token: KEY }, change, "2026-12-01")).toEqual({ done: false, updatedAt: null });
    expect(await store.updateGuide(id, { owner: "github:42" }, change, null)).toEqual({ done: true, updatedAt: "2026-12-02" });
    expect(await store.getGuide(id)).toEqual(change);
    expect(await store.getScreenshot(id, 0, "b")).toBe("picture b");
    expect(await store.getScreenshot(id, 0, null)).toBe("picture a");
    expect(await store.getScreenshot(id, 0, "gone")).toBeNull();
    await store.countEvent(id, "view");
    expect(await store.listGuides("github:42")).toMatchObject([{ id, title: "New", views: 1 }]);
    expect(await store.deletePublished(KEY)).toBe(true);
    expect(await store.loadGuide(id)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    rmSync(folder, { recursive: true });
  });
});
