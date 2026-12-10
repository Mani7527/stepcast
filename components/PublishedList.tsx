"use client";

import { useMemo, useSyncExternalStore } from "react";
import { forgetPublished, parsePublished, publishedSnapshot, subscribePublished } from "@/lib/history";

/** "Your published guides": links this browser has published, newest first. */
export default function PublishedList() {
  const raw = useSyncExternalStore(subscribePublished, publishedSnapshot, () => null);
  const list = useMemo(() => parsePublished(raw), [raw]);
  if (list.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">Your published guides</h2>
      <ul className="mt-3 divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white">
        {list.map((e) => (
          <li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <a href={e.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">
              {e.title || "Untitled guide"}
            </a>
            <time className="shrink-0 text-zinc-500" dateTime={e.at}>
              {new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
            </time>
            <button
              onClick={() => forgetPublished(e.id)}
              title="Remove from this list (the link keeps working)"
              className="shrink-0 rounded px-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-zinc-500">Saved in this browser only. Removing an item doesn&apos;t delete the link.</p>
    </section>
  );
}
