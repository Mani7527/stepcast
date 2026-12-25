"use client";
// "My published guides": a small list kept in this browser's localStorage.

import { type Locale, localPath } from "./i18n/config";
import { ID, KEY } from "./keys";

export interface PublishedEntry {
  id: string;
  title: string;
  url: string;
  at: string;
  /** The guide's key: it lets this browser change it, delete it and see its numbers. Null when the server has none for it. */
  deleteToken?: string | null;
  /** Where its draft was before it had a link: a page that still has that draft open finds its way to the link with this. */
  from?: string;
  /** The `updatedAt` of the version that this browser published last. A page that has an older one open is behind. */
  version?: string | null;
}

const STORED = "stepcast:published";
const DELETED = "stepcast:deleted";
const EVENT = "stepcast:published-changed";
/** Entries without a delete key are only a convenience, so keep just the newest ones. */
const MAX_WITHOUT_TOKEN = 50;
const MAX_DELETED = 100;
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
    const list = capList([entry, ...parse(localStorage.getItem(STORED)).filter((e) => e.id !== entry.id)]);
    localStorage.setItem(STORED, JSON.stringify(list));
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

/** The link that a key, or a draft without a link of its own, has led to by now. Null when this browser knows of none. */
export const findLink = ({ key, from }: { key?: string | null; from?: string | null }): PublishedEntry | null =>
  parse(publishedSnapshot()).find((e) => (key && e.deleteToken === key) || (from && e.from === from)) ?? null;

export function forgetPublished(id: string) {
  unsaved.delete(id);
  try {
    localStorage.setItem(STORED, JSON.stringify(parse(localStorage.getItem(STORED)).filter((e) => e.id !== id)));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

function deletedIds(): unknown[] {
  try {
    const v = JSON.parse(localStorage.getItem(DELETED) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/**
 * The guide itself is gone, not only its entry here. An editor can still have it open, on this page or in another tab,
 * and one that never learned of the link knows only where the draft was.
 */
export function forgetDeleted(id: string) {
  const from = findPublished(id)?.from;
  forgetPublished(id); // first, because that makes room
  try {
    localStorage.setItem(DELETED, JSON.stringify([id, ...(from ? [from] : []), ...deletedIds()].slice(0, MAX_DELETED)));
  } catch {}
}

/** Tells whether a guide has been deleted since this was called. One that is published again has its old id again. */
export function watchDeleted() {
  const times = (list: unknown[], id: string) => list.filter((d) => d === id).length;
  const before = deletedIds();
  return (id: string) => times(deletedIds(), id) > times(before, id);
}

/** Whether somebody deleted this guide in this browser. `id` can also be where its draft was before it had a link. */
export const wasDeleted = (id: string) => deletedIds().includes(id) && !findPublished(id) && !findLink({ from: id });

/**
 * The private link that opens a guide for editing in any browser. The key comes after the #, a part of the address
 * that browsers don't send to a server.
 */
export const editLink = (site: string, lang: Locale, id: string, token: string) =>
  `${site}${localPath(lang, `/studio?edit=${id}`)}#key=${token}`;

/** Which guide an address opens for editing, and the key it brings along when it is a private edit link. */
export function readEditLink({ search, hash }: Pick<Location, "search" | "hash">): { id: string; token: string | null } | null {
  const id = new URLSearchParams(search).get("edit");
  if (!id || !ID.test(id)) return null;
  const token = /^#key=(.*)$/.exec(hash)?.[1] ?? "";
  return { id, token: KEY.test(token) ? token : null };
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
    raw = localStorage.getItem(STORED);
  } catch {}
  if (unsaved.size === 0) return raw;
  return JSON.stringify([...unsaved.values(), ...parse(raw).filter((e) => !unsaved.has(e.id))]);
}
export const parsePublished = parse;
