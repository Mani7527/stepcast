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

export function rememberPublished(entry: PublishedEntry) {
  try {
    const list = [entry, ...parse(localStorage.getItem(KEY)).filter((e) => e.id !== entry.id)].slice(0, 50);
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Storage full or disabled: the list is a convenience, so ignore.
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
export const publishedSnapshot = () => localStorage.getItem(KEY);
export const parsePublished = parse;
