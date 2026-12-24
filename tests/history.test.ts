import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  capList,
  editLink,
  findLink,
  findPublished,
  forgetDeleted,
  forgetPublished,
  publishedSnapshot,
  readEditLink,
  rememberPublished,
  type PublishedEntry,
  wasDeleted,
} from "@/lib/history";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const entry = (id: string, deleteToken: string | null = null): PublishedEntry => ({
  id,
  title: `Guide ${id}`,
  url: `https://example.test/g/${id}`,
  at: "2026-12-11T00:00:00.000Z",
  deleteToken,
});

const stored = () => JSON.parse(localStorage.getItem("stepcast:published") ?? "[]") as PublishedEntry[];

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("window", new EventTarget());
});
afterEach(() => vi.unstubAllGlobals());

describe("capList", () => {
  it("keeps every entry that holds a delete key, and only the newest 50 without one", () => {
    const list = [
      ...Array.from({ length: 60 }, (_, i) => entry(`n${i}`)),
      ...Array.from({ length: 5 }, (_, i) => entry(`t${i}`, "x".repeat(24))),
    ];
    const kept = capList(list);
    expect(kept.filter((e) => e.deleteToken)).toHaveLength(5);
    expect(kept.filter((e) => !e.deleteToken).map((e) => e.id)).toEqual(list.slice(0, 50).map((e) => e.id));
  });
});

describe("rememberPublished", () => {
  it("never evicts the delete key of an old guide, however many are published after it", () => {
    expect(rememberPublished(entry("first", "k".repeat(24)))).toBe(true);
    for (let i = 0; i < 80; i++) rememberPublished(entry(`later${i}`));
    expect(stored().find((e) => e.id === "first")?.deleteToken).toBe("k".repeat(24));
  });

  it("puts the newest first and replaces an entry with the same id", () => {
    rememberPublished(entry("a"));
    rememberPublished(entry("b"));
    rememberPublished({ ...entry("a"), title: "Renamed" });
    expect(stored().map((e) => [e.id, e.title])).toEqual([
      ["a", "Renamed"],
      ["b", "Guide b"],
    ]);
  });

  it("reports failure instead of throwing when the browser refuses to store", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("quota", "QuotaExceededError");
      },
    });
    expect(rememberPublished(entry("a", "k".repeat(24)))).toBe(false);
    // Until the page is closed, the guide can still be changed.
    expect(findPublished("a")?.deleteToken).toBe("k".repeat(24));
    expect(JSON.parse(publishedSnapshot()!)).toHaveLength(1);
    forgetPublished("a");
    expect(findPublished("a")).toBeNull();
    expect(publishedSnapshot()).toBeNull();
  });

  it("notifies subscribers in this tab", () => {
    const seen = vi.fn();
    window.addEventListener("stepcast:published-changed", seen);
    rememberPublished(entry("a"));
    forgetPublished("a");
    expect(seen).toHaveBeenCalledTimes(2);
    expect(stored()).toEqual([]);
  });
});

describe("findLink", () => {
  it("knows the link by its key, or by where its draft was", () => {
    rememberPublished({ ...entry("a", "ka"), from: "new:1" });
    rememberPublished(entry("b", "kb"));
    rememberPublished(entry("c")); // from before there were keys
    expect(findLink({ key: "kb" })?.id).toBe("b");
    expect(findLink({ from: "new:1" })?.id).toBe("a");
    expect(findLink({ key: "other", from: "new:1" })?.id).toBe("a");
    for (const nothing of [{}, { key: null, from: null }, { key: "" }, { key: "other", from: "new:2" }]) expect(findLink(nothing)).toBeNull();
    forgetPublished("b");
    expect(findLink({ key: "kb" })).toBeNull();
  });
});

describe("a deleted guide", () => {
  it("is known as deleted, other than one that was only taken off the list", () => {
    rememberPublished(entry("a"));
    rememberPublished(entry("b"));
    forgetPublished("a");
    forgetDeleted("b");
    forgetDeleted("c"); // one of the account, which was never in this browser's list
    expect(stored()).toEqual([]);
    expect(["a", "b", "c"].map(wasDeleted)).toEqual([false, true, true]);
  });

  it("is also known by where its draft was, until another link is made from that", () => {
    rememberPublished({ ...entry("a"), from: "new:1" });
    forgetDeleted("a");
    expect(["a", "new:1", "new:2"].map(wasDeleted)).toEqual([true, true, false]);
    rememberPublished({ ...entry("b"), from: "new:1" });
    expect(["a", "new:1"].map(wasDeleted)).toEqual([true, false]);
  });

  it("isn't any more once it is published again with its key", () => {
    forgetDeleted("a");
    rememberPublished(entry("a"));
    expect(wasDeleted("a")).toBe(false);
  });

  it("doesn't make a list without end, and is no error where nothing can be stored", () => {
    for (let i = 0; i < 150; i++) forgetDeleted(`g${i}`);
    expect(JSON.parse(localStorage.getItem("stepcast:deleted")!)).toHaveLength(100);
    expect(["g149", "g50", "g49"].map(wasDeleted)).toEqual([true, true, false]);
    localStorage.setItem("stepcast:deleted", '{"g149":1}');
    expect(wasDeleted("g149")).toBe(false);
    const refuse = () => {
      throw new DOMException("no", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
    forgetDeleted("a");
    expect(wasDeleted("a")).toBe(false);
  });

  it("goes off the list first, which makes room to note it", () => {
    rememberPublished(entry("a", "k".repeat(24)));
    const { getItem, setItem } = localStorage;
    vi.stubGlobal("localStorage", {
      getItem,
      setItem(k: string, v: string) {
        // Full: only what takes up less than before.
        const used = (without: string) => ["stepcast:published", "stepcast:deleted"].reduce((n, x) => n + (x === without ? 0 : (getItem(x) ?? "").length), 0);
        if (used(k) + v.length > 180) throw new DOMException("quota", "QuotaExceededError");
        setItem(k, v);
      },
    });
    forgetDeleted("a");
    expect(wasDeleted("a")).toBe(true);
  });
});

describe("private edit links", () => {
  const token = "abcdefghijkmnpqrstuvwxyz";
  const read = (url: string) => readEditLink(new URL(url));

  it("open the Studio in the author's language, with the key where no server sees it", () => {
    const link = editLink("https://example.test", "fr", "abc123def0", token);
    expect(link).toBe(`https://example.test/fr/studio?edit=abc123def0#key=${token}`);
    expect(new URL(link).search).not.toContain(token);
    expect(read(link)).toEqual({ id: "abc123def0", token });
    expect(editLink("https://example.test", "en", "abc123def0", token)).toContain("https://example.test/studio?");
  });

  it("are read carefully", () => {
    expect(read("https://example.test/studio?edit=abc123def0")).toEqual({ id: "abc123def0", token: null });
    expect(read("https://example.test/studio?edit=abc123def0#key=short")).toEqual({ id: "abc123def0", token: null });
    expect(read(`https://example.test/studio#key=${token}`)).toBeNull();
    expect(read("https://example.test/studio?edit=../../x")).toBeNull();
  });
});

describe("publishedSnapshot", () => {
  it("returns null instead of throwing when site data is blocked (so the Studio page still renders)", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("Access is denied for this document.", "SecurityError");
      },
    });
    expect(publishedSnapshot()).toBeNull();
  });
});
