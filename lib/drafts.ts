"use client";
// Guides in progress, saved as you work in IndexedDB (screenshots are too big for localStorage). Every guide has a
// draft of its own, so opening one guide never touches another.

import type { Editing, Guide, Work } from "./types";

export interface Draft extends Work {
  savedAt: string;
  /** For changes to a published guide: which one. */
  editing: Editing | null;
}

/** What the list of drafts shows. Saved apart from the drafts, which are many megabytes each. */
export interface DraftInfo {
  key: string;
  title: string;
  steps: number;
  savedAt: string;
  /** These are changes to a published guide. */
  published: boolean;
}

const DB_NAME = "stepcast";
const STORE = "drafts";
const EVENT = "stepcast:drafts-changed";
/** The one slot that all guides shared until December 2026. */
const OLD_KEY = "current";
const INFO = "info:";

export const editKey = (id: string) => `edit:${id}`;
/** Where a guide's draft is kept: under its link once it has one, and before that under the moment it was made. */
export const draftKey = (guide: Pick<Guide, "createdAt">, editing: Editing | null) =>
  editing ? editKey(editing.id) : `new:${guide.createdAt}`;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** One transaction: all of what `fn` does happens, or none of it. */
async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const usable = (d: Draft | undefined): d is Draft => Boolean(d?.guide && Array.isArray(d.guide.steps));

function put(store: IDBObjectStore, key: string, draft: Draft) {
  const { guide, savedAt, editing } = draft;
  store.put(draft, key);
  return store.put(
    { key, title: guide.title, steps: guide.steps.length, savedAt, published: editing !== null } satisfies DraftInfo,
    INFO + key,
  );
}

/** Give a draft from the shared slot a place of its own. */
const moveOldDraft = () =>
  run("readwrite", (store) => {
    const old = store.get(OLD_KEY) as IDBRequest<Draft | undefined>;
    old.onsuccess = () => {
      if (old.result === undefined) return;
      if (usable(old.result)) {
        const { guide, frames, savedAt } = old.result;
        put(store, draftKey(guide, null), { guide, frames: frames ?? [], flags: [], savedAt, editing: null });
      }
      store.delete(OLD_KEY);
    };
    return old;
  });

const changed = () => window.dispatchEvent(new Event(EVENT));

/** False when the browser refused: its storage is full, or switched off for this site. */
export async function saveDraft(key: string, work: Work, editing: Editing | null): Promise<boolean> {
  try {
    await run("readwrite", (store) => put(store, key, { ...work, editing, savedAt: new Date().toISOString() }));
    changed();
    return true;
  } catch (e) {
    console.warn("Couldn't save the draft", e);
    return false;
  }
}

/** All drafts, the last edited first. */
export async function listDrafts(): Promise<DraftInfo[]> {
  try {
    await moveOldDraft();
    const infos = (await run("readonly", (store) => store.getAll(IDBKeyRange.bound(INFO, `${INFO}\uffff`)))) as DraftInfo[];
    return infos.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

export async function loadDraft(key: string): Promise<Draft | null> {
  try {
    const draft = (await run("readonly", (store) => store.get(key))) as Draft | undefined;
    return usable(draft) ? draft : null;
  } catch {
    return null;
  }
}

export async function removeDraft(key: string): Promise<void> {
  try {
    await run("readwrite", (store) => {
      store.delete(key);
      return store.delete(INFO + key);
    });
    changed();
  } catch {}
}

/** Calls `onChange` when the list may have changed: here, or in another tab while this one was in the background. */
export function subscribeDrafts(onChange: () => void): () => void {
  const onShow = () => document.visibilityState === "visible" && onChange();
  window.addEventListener(EVENT, onChange);
  document.addEventListener("visibilitychange", onShow);
  return () => {
    window.removeEventListener(EVENT, onChange);
    document.removeEventListener("visibilitychange", onShow);
  };
}
