import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { draftKey, editKey, listDrafts, loadDraft, removeDraft, saveDraft, subscribeDrafts } from "@/lib/drafts";
import type { Work } from "@/lib/types";

const work = (title: string, createdAt = "2026-12-20T10:00:00.000Z"): Work => ({
  guide: { title, summary: "", transcript: "", createdAt, steps: [{ id: "a", title: "s", description: "", image: "data:x" }] },
  frames: [{ t: 0, dataUrl: "data:x" }],
  flags: [{ image: "data:x", area: { x: 1, y: 1, w: 1, h: 1 }, what: "email" }],
});
const keyOf = (w: Work, id?: string) => draftKey(w.guide, id ? { id } : null);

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

beforeEach(async () => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  await new Promise((r) => (indexedDB.deleteDatabase("stepcast").onsuccess = r));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("drafts", () => {
  it("keeps one per guide, so that editing one never touches another", async () => {
    const mine = work("Unfinished");
    const other = work("Published", "2026-12-01T10:00:00.000Z");
    expect(await saveDraft(keyOf(mine), mine, null)).toBe(true);
    expect(await saveDraft(keyOf(other, "abc123def0"), other, { id: "abc123def0", base: null })).toBe(true);
    expect(await loadDraft(keyOf(mine))).toMatchObject({ ...mine, editing: null });
    expect(await loadDraft(editKey("abc123def0"))).toMatchObject({ ...other, editing: { id: "abc123def0", base: null } });
    await removeDraft(editKey("abc123def0"));
    expect(await loadDraft(editKey("abc123def0"))).toBeNull();
    expect((await listDrafts()).map((d) => d.title)).toEqual(["Unfinished"]);
  });

  it("lists the last edited first, without reading the screenshots", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T10:00:00Z") });
    const [a, b] = [work("A", "2026-12-20T10:00:00.000Z"), work("B", "2026-12-20T11:00:00.000Z")];
    await saveDraft(keyOf(a), a, null);
    vi.setSystemTime(new Date("2026-12-21T11:00:00Z"));
    await saveDraft(keyOf(b, "abc123def0"), b, { id: "abc123def0" });
    expect(await listDrafts()).toEqual([
      { key: "edit:abc123def0", title: "B", steps: 1, savedAt: "2026-12-21T11:00:00.000Z", published: true },
      { key: "new:2026-12-20T10:00:00.000Z", title: "A", steps: 1, savedAt: "2026-12-21T10:00:00.000Z", published: false },
    ]);
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    await saveDraft(keyOf(a), work("A2", a.guide.createdAt), null);
    expect((await listDrafts()).map((d) => d.title)).toEqual(["A2", "B"]);
    vi.useRealTimers();
  });

  it("brings along the draft from when there was only one", async () => {
    const { guide, frames } = work("From before");
    await put("current", { guide, frames, savedAt: "2026-12-19T10:00:00.000Z" });
    const [d, ...rest] = await listDrafts();
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ title: "From before", savedAt: "2026-12-19T10:00:00.000Z", published: false });
    expect(await loadDraft(d.key)).toEqual({ guide, frames, flags: [], savedAt: "2026-12-19T10:00:00.000Z", editing: null });
    expect(await loadDraft("current")).toBeNull();
    // Once: saving it again and listing again doesn't bring back a second one.
    await saveDraft(d.key, work("Edited", guide.createdAt), null);
    expect((await listDrafts()).map((x) => x.title)).toEqual(["Edited"]);
  });

  it("drops an old draft that can't be opened", async () => {
    await put("current", { nothing: "useful" });
    expect(await listDrafts()).toEqual([]);
    expect(await loadDraft("current")).toBeNull();
  });

  it("says so when the browser refuses to save, and works as if there were no drafts", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("indexedDB", {
      open() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    const w = work("A");
    expect(await saveDraft(keyOf(w), w, null)).toBe(false);
    expect(await listDrafts()).toEqual([]);
    expect(await loadDraft(keyOf(w))).toBeNull();
    await removeDraft(keyOf(w));
  });

  it("tells the start page when the list changes, here or in another tab", async () => {
    const seen = vi.fn();
    const stop = subscribeDrafts(seen);
    const w = work("A");
    await saveDraft(keyOf(w), w, null);
    await removeDraft(keyOf(w));
    expect(seen).toHaveBeenCalledTimes(2);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toHaveBeenCalledTimes(3);
    stop();
    await saveDraft(keyOf(w), w, null);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toHaveBeenCalledTimes(3);
  });
});
