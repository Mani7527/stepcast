"use client";
// Who is signed in, shared by every component on the page and fetched once.

import { useSyncExternalStore } from "react";

export interface Account {
  user: { name: string; picture: string | null } | null;
  providers: { id: string; label: string }[];
}

let current: Account | null = null;
let started = false;
const listeners = new Set<() => void>();

function set(a: Account) {
  current = a;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!started) {
    started = true;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(set)
      // Accounts are optional: without an answer, the site works as it does signed out.
      .catch(() => set({ user: null, providers: [] }));
  }
  return () => listeners.delete(l);
}

/** Null until known. */
export const useAccount = () => useSyncExternalStore(subscribe, () => current, () => null);

export async function signOut() {
  await fetch("/api/auth/signout", { method: "POST" });
  location.reload(); // everything on the page may depend on who is signed in
}
