import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  draftKey,
  editKey,
  listDrafts,
  loadDraft,
  newerDraft,
  newWriter,
  removeDraft,
  saveDraft,
  subscribeDrafts,
  successor,
} from "@/lib/drafts";
import type { Editing } from "@/lib/types";

const contents = (title: string, createdAt = "2026-12-20T10:00:00.000Z", editing: Editing | null = null) => ({
  guide: { title, summary: "", transcript: "", createdAt, steps: [{ id: "a", title: "s", description: "", image: "data:screenshot" }] },
  frames: [{ t: 0, dataUrl: "data:screenshot" }],
  flags: [{ image: "data:screenshot", area: { x: 1, y: 1, w: 1, h: 1 }, what: "email" }],
  editing,
  sending: null as string | null,
});
const keyOf = (c: ReturnType<typeof contents>) => draftKey(c.guide, c.editing);
const titles = async () => (await listDrafts()).map((d) => d.title);

/** Straight into the store, the way another version of StepCast would have left it. */
const put = (key: string, value: unknown) =>
  new Promise<void>((resolve, reject) => {
    const open = indexedDB.open("stepcast", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("drafts");
    open.onsuccess = () => {
      const tx = open.result.transaction("drafts", "readwrite");
      tx.objectStore("drafts").put(value, key);
      tx.oncomplete = () => (open.result.close(), resolve());
      tx.onerror = reject;
    };
  });
const refuse = (name: string) =>
  vi.stubGlobal("indexedDB", {
    open() {
      throw new DOMException("no", name);
    },
  });

beforeEach(async () => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  await new Promise((r) => (indexedDB.deleteDatabase("stepcast").onsuccess = r));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("drafts", () => {
  it("keeps one per guide, so that editing one never touches another", async () => {
    const mine = contents("Unfinished");
    const other = contents("Published", "2026-12-01T10:00:00.000Z", { id: "abc123def0", base: null });
    const me = newWriter(null);
    expect(await saveDraft(keyOf(mine), mine, me)).toBeNull();
    expect(await saveDraft(keyOf(other), other, me)).toBeNull();
    expect(await loadDraft(keyOf(mine))).toEqual({ ...mine, savedAt: expect.any(String) });
    expect(await loadDraft(editKey("abc123def0"))).toEqual({ ...other, savedAt: expect.any(String) });
    expect(await removeDraft(editKey("abc123def0"), me)).toBeNull();
    expect(await loadDraft(editKey("abc123def0"))).toBeNull();
    expect(await titles()).toEqual(["Unfinished"]);
  });

  it("lists the last edited first, without reading a screenshot", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T10:00:00Z") });
    const a = contents("A");
    const b = { ...contents("B", "2026-12-20T11:00:00.000Z", { id: "abc123def0", base: null }), sending: "a key" };
    const me = { name: "me", from: null };
    await saveDraft(keyOf(a), a, me);
    vi.setSystemTime(new Date("2026-12-21T11:00:00Z"));
    await saveDraft(keyOf(b), b, me);
    const read: unknown[] = [];
    for (const name of ["get", "getAll"] as const) {
      const real = IDBObjectStore.prototype[name] as (...args: unknown[]) => IDBRequest;
      vi.spyOn(IDBObjectStore.prototype, name).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
        const req = real.apply(this, args);
        req.addEventListener("success", () => read.push(req.result));
        return req;
      });
    }
    expect(await listDrafts()).toEqual([
      { key: "edit:abc123def0", title: "B", steps: 1, savedAt: "2026-12-21T11:00:00.000Z", published: true, by: "me", sending: "a key" },
      { key: "new:2026-12-20T10:00:00.000Z", title: "A", steps: 1, savedAt: "2026-12-21T10:00:00.000Z", published: false, by: "me", sending: null },
    ]);
    expect(JSON.stringify(read)).toContain('"title":"A"');
    expect(JSON.stringify(read)).not.toContain("data:screenshot");
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    await saveDraft(keyOf(a), contents("A2"), me);
    expect(await titles()).toEqual(["A2", "B"]);
  });

  it("never writes over, or removes, what another editor has saved since", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T10:00:00Z") });
    const key = keyOf(contents(""));
    const [first, second] = [newWriter(null), newWriter(null)];
    await saveDraft(key, contents("First tab"), first);
    vi.setSystemTime(new Date("2026-12-21T11:00:00Z"));
    // The second tab has never seen that draft.
    expect(await saveDraft(key, contents("Second tab"), second)).toBe("2026-12-21T10:00:00.000Z");
    expect(await removeDraft(key, second)).toBe("2026-12-21T10:00:00.000Z");
    expect(await newerDraft(key, second)).toBe("2026-12-21T10:00:00.000Z");
    expect(await titles()).toEqual(["First tab"]);
    // One that was opened from it has. Then it is the first tab's turn to be told.
    const third = newWriter("2026-12-21T10:00:00.000Z");
    expect(await newerDraft(key, third)).toBeNull();
    expect(await saveDraft(key, contents("Third tab"), third)).toBeNull();
    expect(await saveDraft(key, contents("Third tab again"), third)).toBeNull();
    expect(await saveDraft(key, contents("First tab"), first)).toBe("2026-12-21T11:00:00.000Z");
    expect(await titles()).toEqual(["Third tab again"]);
    // An editor that goes on in the place of the third one has seen the same, and nothing else.
    const next = successor(third);
    expect(await newerDraft(key, next)).toBeNull();
    expect(await newerDraft(key, successor(first))).toBe("2026-12-21T11:00:00.000Z");
    // Gone is gone: nothing is newer than that.
    await removeDraft(key, third);
    expect(await saveDraft(key, contents("First tab"), first)).toBeNull();
  });

  it("brings along the draft from when there was only one", async () => {
    const { guide, frames } = contents("From before");
    await put("current", { guide, frames, savedAt: "2026-12-19T10:00:00.000Z" });
    const [d, ...rest] = await listDrafts();
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ title: "From before", savedAt: "2026-12-19T10:00:00.000Z", published: false });
    expect(await loadDraft(d.key)).toEqual({ guide, frames, flags: [], savedAt: "2026-12-19T10:00:00.000Z", editing: null, sending: null });
    expect(await loadDraft("current")).toBeNull();
    // Once: saving it again and listing again doesn't bring back a second one.
    const me = newWriter(d.savedAt);
    await saveDraft(d.key, contents("Edited", guide.createdAt), me);
    expect(await titles()).toEqual(["Edited"]);
    // A tab with the old version still open saved once more: both stay.
    await put("current", { guide: { ...guide, title: "Old tab" }, frames, savedAt: "2026-12-19T11:00:00.000Z" });
    expect((await titles()).sort()).toEqual(["Edited", "Old tab"]);
    expect((await titles()).sort()).toEqual(["Edited", "Old tab"]);
  });

  it("drops an old draft that can't be opened", async () => {
    await put("current", { nothing: "useful" });
    expect(await listDrafts()).toEqual([]);
    expect(await loadDraft("current")).toBeNull();
  });

  it("shows an old draft where it is when there is no room for a second copy", async () => {
    const { guide, frames } = contents("From before");
    await put("current", { guide, frames, savedAt: "2026-12-19T10:00:00.000Z" });
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(await listDrafts()).toMatchObject([{ key: "current", title: "From before" }]);
    expect((await loadDraft("current"))?.guide.title).toBe("From before");
  });

  it("works as if there were no drafts where storage is switched off, and says that nothing can be saved", async () => {
    refuse("SecurityError");
    const c = contents("A");
    await expect(saveDraft(keyOf(c), c, newWriter(null))).rejects.toThrow();
    expect(await listDrafts()).toEqual([]);
    expect(await loadDraft(keyOf(c))).toBeNull();
    expect(await removeDraft(keyOf(c), newWriter(null))).toBeNull();
    expect(await newerDraft(keyOf(c), newWriter(null))).toBeNull();
  });

  it("doesn't take a draft that can't be read for one that isn't there", async () => {
    refuse("UnknownError");
    await expect(loadDraft(keyOf(contents("A")))).rejects.toThrow();
  });

  it("notices a disk that turns out to be full only at the end", async () => {
    const real = IDBObjectStore.prototype.put;
    let n = 0;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args: [unknown, IDBValidKey?]) {
      const req = real.apply(this, args);
      if (++n === 2) req.addEventListener("success", () => this.transaction.abort());
      return req;
    });
    const c = contents("A");
    await expect(saveDraft(keyOf(c), c, newWriter(null))).rejects.toThrow();
    vi.restoreAllMocks();
    expect(await listDrafts()).toEqual([]);
  });

  it("tells the start page when the list changes, here or in another tab", async () => {
    const seen = vi.fn();
    const stop = subscribeDrafts(seen);
    const [c, me] = [contents("A"), newWriter(null)];
    await saveDraft(keyOf(c), c, me);
    await removeDraft(keyOf(c), me);
    expect(seen).toHaveBeenCalledTimes(2);
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus")); // another window of the same size: this one was visible all the time
    window.dispatchEvent(new Event("pageshow")); // the Back button
    expect(seen).toHaveBeenCalledTimes(5);
    stop();
    await saveDraft(keyOf(c), c, me);
    for (const e of ["focus", "pageshow"]) window.dispatchEvent(new Event(e));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toHaveBeenCalledTimes(5);
  });
});
