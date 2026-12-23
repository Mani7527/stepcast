"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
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
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null);
  /** Each message is a new node, so screen readers announce it even when it repeats the last one. */
  const say = (text: string | null) => setMsg((m) => (text === null ? null : { text, n: (m?.n ?? 0) + 1 }));
  const heading = useRef<HTMLHeadingElement>(null);
  if (list.length === 0 && !msg) return null;

  const name = (e: PublishedEntry) => `"${e.title || "Untitled guide"}"`;

  async function remove(e: PublishedEntry) {
    if (!confirm(`Delete ${name(e)}? The public link will stop working for everyone.`)) return;
    setBusy(e.id);
    say(null);
    try {
      const res = await fetch(`/api/guides/${e.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: e.deleteToken }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Delete failed (${res.status})`);
      forgetPublished(e.id);
      say(
        `Deleted ${name(e)}. Its link no longer works. Copies of its screenshots can stay cached for up to 5 minutes, and in the browsers of people who already opened it.`,
      );
    } catch (err) {
      say((err as Error).message);
    } finally {
      setBusy(null);
      // The clicked row may be gone: keep keyboard focus somewhere sensible.
      heading.current?.focus();
    }
  }

  function hide(e: PublishedEntry) {
    if (
      e.deleteToken &&
      !confirm(
        `Remove ${name(e)} from this list? This doesn't take its link down, and this browser forgets its delete key, so you won't be able to change or delete it later.`,
      )
    )
      return;
    forgetPublished(e.id);
    // The message also keeps this section (and the heading that gets focus) on screen when the list is now empty.
    say(`Removed ${name(e)} from this list. This doesn't take its link down.`);
    heading.current?.focus();
  }

  return (
    <section>
      <h2 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">
        Published from this browser
      </h2>
      <p role="status" className="mt-2 text-sm text-ink empty:mt-0">
        {msg && <span key={msg.n}>{msg.text}</span>}
      </p>
      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
          {list.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <a href={e.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">
                {e.title || "Untitled guide"}
              </a>
              <time className="shrink-0 text-faint" dateTime={e.at}>
                {new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </time>
              {e.deleteToken && (
                <a href={`/studio?edit=${e.id}`} aria-label={`Edit ${name(e)}`} className="shrink-0 rounded px-2 py-0.5 font-bold text-brand hover:bg-sunken">
                  Edit
                </a>
              )}
              {e.deleteToken && (
                <button
                  aria-label={`Delete ${name(e)}`}
                  onClick={() => remove(e)}
                  disabled={busy !== null}
                  className="shrink-0 rounded px-2 py-0.5 font-bold text-mark hover:bg-mark-soft disabled:opacity-50"
                >
                  {busy === e.id ? "Deleting…" : "Delete"}
                </button>
              )}
              <button
                onClick={() => hide(e)}
                disabled={busy !== null}
                title="Remove from this list (doesn't take the link down)"
                aria-label={`Remove ${name(e)} from this list`}
                className="shrink-0 rounded px-1.5 text-faint hover:bg-sunken hover:text-ink disabled:opacity-50"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-sm text-faint">
        Saved in this browser only, including the keys that let you edit or delete each link, so clearing this site&apos;s
        data means you lose that control. &ldquo;Delete&rdquo; takes a link down; ✕ only removes it from this list.
      </p>
    </section>
  );
}
