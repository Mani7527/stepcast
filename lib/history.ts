"use client";
// "My published guides": a small list kept in this browser's localStorage.

export interface PublishedEntry {
  id: string;
  title: string;
  url: string;
  at: string;
  /** Secret that lets this browser delete the guide (null if the server couldn't issue one). */
  deleteToken?: string | null;
}

const KEY = "stepcast:published";
const EVENT = "stepcast:published-changed";
/** Entries without a delete key are only a convenience, so keep just the newest ones. */
const MAX_WITHOUT_TOKEN = 50;

function parse(raw: string | null): PublishedEntry[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v)
      ? v.filter((e) => e && typeof e.id === "string" && typeof e.url === "string" && typeof e.title === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * Entries that hold a delete key are never evicted: the key is the only way to take the link down
 * (the server keeps just its hash), and each entry is ~200 bytes.
 */
export function capList(list: PublishedEntry[]): PublishedEntry[] {
  let withoutToken = 0;
  return list.filter((e) => Boolean(e.deleteToken) || ++withoutToken <= MAX_WITHOUT_TOKEN);
}

/** Returns false when the browser refused to store it (storage disabled or full). */
export function rememberPublished(entry: PublishedEntry): boolean {
  try {
    const list = capList([entry, ...parse(localStorage.getItem(KEY)).filter((e) => e.id !== entry.id)]);
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}

/** This browser's entry for a published guide, if it has one. */
export function findPublished(id: string): PublishedEntry | null {
  try {
    return parse(localStorage.getItem(KEY)).find((e) => e.id === id) ?? null;
  } catch {
    return null;
  }
}

export function forgetPublished(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(parse(localStorage.getItem(KEY)).filter((e) => e.id !== id)));
    window.dispatchEvent(new Event(EVENT));
  } catch {}
}

// useSyncExternalStore helpers: the snapshot is the raw string, which is stable between renders.
export function subscribePublished(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
/** Browsers that block site data throw on any localStorage access: treat that as an empty list. */
export const publishedSnapshot = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
export const parsePublished = parse;
