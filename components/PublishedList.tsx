"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  forgetPublished,
  parsePublished,
  type PublishedEntry,
  publishedSnapshot,
  subscribePublished,
} from "@/lib/history";

/** "Your published guides": links this browser has published, newest first. */
export default function PublishedList() {
  const raw = useSyncExternalStore(subscribePublished, publishedSnapshot, () => null);
  const list = useMemo(() => parsePublished(raw), [raw]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (list.length === 0 && !msg) return null;

  async function remove(e: PublishedEntry) {
    if (!confirm(`Delete "${e.title || "Untitled guide"}"? The public link will stop working for everyone.`)) return;
    setBusy(e.id);
    setMsg(null);
    try {
      const res = await fetch(`/api/guides/${e.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: e.deleteToken }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Delete failed (${res.status})`);
      forgetPublished(e.id);
      setMsg(`Deleted "${e.title || "Untitled guide"}". Its link no longer works.`);
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-10">
      <h2 className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">Your published guides</h2>
      {msg && <p className="mt-2 text-sm text-zinc-700">{msg}</p>}
      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white">
          {list.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <a href={e.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">
                {e.title || "Untitled guide"}
              </a>
              <time className="shrink-0 text-zinc-500" dateTime={e.at}>
                {new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </time>
              {e.deleteToken && (
                <button
                  onClick={() => remove(e)}
                  disabled={busy !== null}
                  className="shrink-0 rounded px-2 py-0.5 font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  {busy === e.id ? "Deleting…" : "Delete"}
                </button>
              )}
              <button
                onClick={() => forgetPublished(e.id)}
                title="Remove from this list (the link keeps working)"
                aria-label="Remove from this list"
                className="shrink-0 rounded px-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-zinc-500">
        Saved in this browser only. &ldquo;Delete&rdquo; takes the link down; ✕ just hides it from this list.
      </p>
    </section>
  );
}
