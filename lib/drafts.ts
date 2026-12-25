"use client";
// Guides in progress, saved as you work in IndexedDB (screenshots are too big for localStorage). Every guide has a
// draft of its own, so opening one guide never touches another. The same guide can be open twice, though: in two tabs, or
// on a page that the Back button brings out again. So an editor only writes over what it has seen (see Writer), and
// otherwise learns that there is something newer.

import { uid } from "./keys";
import type { Editing, Guide, Work } from "./types";

/** An editor, as the drafts know it. It has seen the drafts that it saved itself, and the one that it started from. */
export interface Writer {
  name: string;
  /** When the draft it started from was saved. */
  from: string | null;
  /** When it saved last itself. */
  last?: string;
}
export const newWriter = (from: string | null): Writer => ({ name: uid(), from });
/** An editor that goes on in the place of another one, and has seen the same. */
export const successor = ({ from, last }: Writer): Writer => newWriter(last ?? from);

interface Contents extends Work {
  /** For changes to a published guide: which one. */
  editing: Editing | null;
  /** The key of a new link, from just before it is sent until the answer is here. Sent again, it makes the same link. */
  sending: string | null;
}

export interface Draft extends Contents {
  savedAt: string;
}

/** What the list of drafts shows. Saved apart from the drafts, which are many megabytes each. */
export interface DraftInfo {
  key: string;
  title: string;
  steps: number;
  savedAt: string;
  /** These are changes to a published guide. */
  published: boolean;
  /** The name of the writer. */
  by: string;
  sending: string | null;
}

const DB_NAME = "stepcast";
const STORE = "drafts";
const EVENT = "stepcast:drafts-changed";
const INFO = "info:";
/** The one slot that all guides shared until December 2026. */
const OLD_KEY = "current";
/** A tab that still has that version open. */
const OLD_VERSION: Writer = { name: OLD_KEY, from: null };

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

/** One transaction: all of what `fn` does happens, or none of it. `fn` returns a function that gives the result at the end. */
async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => () => T): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result());
      tx.onabort = () => reject(tx.error ?? new Error("The browser gave up on the drafts"));
    });
  } finally {
    db.close();
  }
}

const read = <T>(fn: (store: IDBObjectStore) => IDBRequest<T>) =>
  run("readonly", (store) => {
    const req = fn(store);
    return () => req.result;
  });

/** What an older version of StepCast saved can lack something. Null when it can't be opened at all. */
const complete = (d: Partial<Draft> | undefined): Draft | null =>
  d?.guide && Array.isArray(d.guide.steps)
    ? { guide: d.guide, frames: d.frames ?? [], flags: d.flags ?? [], editing: d.editing ?? null, sending: d.sending ?? null, savedAt: d.savedAt ?? "" }
    : null;

const infoOf = (key: string, { guide, savedAt, editing, sending }: Draft, by: string): DraftInfo => ({
  key,
  title: guide.title,
  steps: guide.steps.length,
  savedAt,
  published: editing !== null,
  by,
  sending,
});

function put(store: IDBObjectStore, key: string, draft: Draft, by: string) {
  store.put(draft, key);
  store.put(infoOf(key, draft, by), INFO + key);
}

/** Calls `next` with when the draft at `key` was saved, if `me` hasn't seen it, and otherwise with null. */
function unseen(store: IDBObjectStore, key: string, me: Writer, next: (savedAt: string | null) => void) {
  const info = store.get(INFO + key) as IDBRequest<DraftInfo | undefined>;
  info.onsuccess = () => {
    const there = info.result;
    next(there && there.by !== me.name && there.savedAt !== me.from ? there.savedAt : null);
  };
}

/** Changes the draft at `key`, unless there is one that `me` hasn't seen. Then nothing changes, and this says when that one was saved. */
const unlessUnseen = (key: string, me: Writer, write: (store: IDBObjectStore) => void) =>
  run("readwrite", (store) => {
    let newer: string | null = null;
    unseen(store, key, me, (savedAt) => {
      newer = savedAt;
      if (!newer) write(store);
    });
    return () => newer;
  });

const oneLater = (iso: string) => new Date((Date.parse(iso) || Date.now()) + 1).toISOString();

/** Give the guide in the shared slot a place of its own. */
const moveOldDraft = () =>
  run("readwrite", (store) => {
    const old = store.get(OLD_KEY);
    old.onsuccess = () => {
      if (old.result === undefined) return;
      const draft = complete(old.result);
      const move = (guide: Guide) =>
        unseen(store, draftKey(guide, null), OLD_VERSION, (newer) => {
          // Moved before and changed since, while the old version was still open in a tab: keep both.
          if (newer) return move({ ...guide, createdAt: oneLater(guide.createdAt) });
          put(store, draftKey(guide, null), { ...draft!, guide }, OLD_VERSION.name);
          store.delete(OLD_KEY);
        });
      if (draft) move(draft.guide);
      else store.delete(OLD_KEY);
    };
    return () => {};
  });

const changed = () => window.dispatchEvent(new Event(EVENT));

/**
 * Null when it is saved. When another editor has saved this guide since, nothing changes, and this says when that was.
 * Throws when the browser refuses: its storage is full, or switched off for this site.
 */
export async function saveDraft(key: string, contents: Contents, me: Writer): Promise<string | null> {
  const savedAt = new Date().toISOString();
  const newer = await unlessUnseen(key, me, (store) => put(store, key, { ...contents, savedAt }, me.name));
  if (newer) return newer;
  me.last = savedAt;
  changed();
  return null;
}

/** Null when it is gone. When another editor has saved this guide since, the draft stays, and this says when that was. */
export async function removeDraft(key: string, me: Writer): Promise<string | null> {
  try {
    const newer = await unlessUnseen(key, me, (store) => {
      store.delete(key);
      store.delete(INFO + key);
    });
    changed();
    return newer;
  } catch {
    return null;
  }
}

/** When another editor saved this guide, if `me` hasn't seen that yet. */
export async function newerDraft(key: string, me: Writer): Promise<string | null> {
  try {
    return await run("readonly", (store) => {
      let newer: string | null = null;
      unseen(store, key, me, (savedAt) => (newer = savedAt));
      return () => newer;
    });
  } catch {
    return null;
  }
}

/** All drafts, the last edited first. */
export async function listDrafts(): Promise<DraftInfo[]> {
  try {
    const moved = await moveOldDraft().then(() => true, () => false);
    const infos: DraftInfo[] = await read((store) => store.getAll(IDBKeyRange.bound(INFO, `${INFO}\uffff`)));
    // Moving takes room for a second copy. Without that, it can still be opened where it is.
    const old = moved ? null : await loadDraft(OLD_KEY);
    if (old) infos.push(infoOf(OLD_KEY, old, OLD_VERSION.name));
    return infos.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

/** Null when there is none. Throws when it can't be read, so that nobody starts afresh and writes over it. */
export async function loadDraft(key: string): Promise<Draft | null> {
  try {
    return complete(await read((store) => store.get(key)));
  } catch (e) {
    if ((e as Error).name === "SecurityError") return null; // storage is switched off for this site: there are none
    throw e;
  }
}

/** Calls `look` when someone is back at this page: they chose its tab or window, or the Back button brought it out again. */
export function onReturn(look: () => void): () => void {
  const onShow = () => document.visibilityState === "visible" && look();
  document.addEventListener("visibilitychange", onShow);
  window.addEventListener("focus", look);
  window.addEventListener("pageshow", look);
  return () => {
    document.removeEventListener("visibilitychange", onShow);
    window.removeEventListener("focus", look);
    window.removeEventListener("pageshow", look);
  };
}

/** Calls `onChange` when the list may have changed: here, or in another tab in the meantime. */
export function subscribeDrafts(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  const stop = onReturn(onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    stop();
  };
}
