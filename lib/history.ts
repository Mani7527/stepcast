"use client";
// "My published guides": a small list kept in this browser's localStorage.

import { type Locale, localPath } from "./i18n/config";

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
/** What the browser refused to store, so that the links published just now can still be changed until this page is closed. */
const unsaved = new Map<string, PublishedEntry>();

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
  let stored = true;
  try {
    const list = capList([entry, ...parse(localStorage.getItem(KEY)).filter((e) => e.id !== entry.id)]);
    localStorage.setItem(KEY, JSON.stringify(list));
    unsaved.delete(entry.id);
  } catch {
    unsaved.set(entry.id, entry);
    stored = false;
  }
  window.dispatchEvent(new Event(EVENT));
  return stored;
}

/** This browser's entry for a published guide, if it has one. */
export const findPublished = (id: string): PublishedEntry | null =>
  parse(publishedSnapshot()).find((e) => e.id === id) ?? null;

export function forgetPublished(id: string) {
  unsaved.delete(id);
  try {
    localStorage.setItem(KEY, JSON.stringify(parse(localStorage.getItem(KEY)).filter((e) => e.id !== id)));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

/**
 * The private link that opens a guide for editing in any browser. The key comes after the #, a part of the address
 * that browsers don't send to a server.
 */
export const editLink = (site: string, lang: Locale, id: string, token: string) =>
  `${site}${localPath(lang, `/studio?edit=${id}`)}#key=${token}`;

/** Which guide an address opens for editing, and the key it brings along when it is a private edit link. */
export function readEditLink({ search, hash }: Pick<Location, "search" | "hash">): { id: string; token: string | null } | null {
  const id = new URLSearchParams(search).get("edit");
  if (!id || !/^[a-z0-9]{6,32}$/.test(id)) return null;
  return { id, token: /^#key=([a-z0-9]{24})$/.exec(hash)?.[1] ?? null };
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
export function publishedSnapshot(): string | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (unsaved.size === 0) return raw;
  return JSON.stringify([...unsaved.values(), ...parse(raw).filter((e) => !unsaved.has(e.id))]);
}
export const parsePublished = parse;
