"use client";
// Autosave of the guide being edited, in IndexedDB (screenshots are too big for localStorage).

import type { Frame, Guide } from "./types";

export interface Draft {
  guide: Guide;
  frames: Frame[];
  savedAt: string;
  /** Set when editing an already published guide: saving updates that link. */
  editing?: string | null;
}

const DB_NAME = "stepcast";
const STORE = "drafts";
const KEY = "current";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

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

export async function saveDraft(guide: Guide, frames: Frame[], editing: string | null = null) {
  try {
    await run("readwrite", (s) => s.put({ guide, frames, editing, savedAt: new Date().toISOString() } satisfies Draft, KEY));
  } catch (e) {
    console.warn("Couldn't save draft", e);
  }
}

export async function loadDraft(): Promise<Draft | null> {
  try {
    const d = (await run("readonly", (s) => s.get(KEY))) as Draft | undefined;
    return d && d.guide && Array.isArray(d.guide.steps) ? d : null;
  } catch {
    return null;
  }
}

export async function clearDraft() {
  try {
    await run("readwrite", (s) => s.delete(KEY));
  } catch {}
}
