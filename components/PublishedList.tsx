"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { send } from "@/lib/api";
import {
  forgetPublished,
  parsePublished,
  type PublishedEntry,
  publishedSnapshot,
  subscribePublished,
} from "@/lib/history";
import { localPath } from "@/lib/i18n/config";
import { date, fill } from "@/lib/i18n/format";
import { useI18n } from "./I18n";

/** "Your published guides": links this browser has published, newest first. */
export default function PublishedList() {
  const { lang, t, explain } = useI18n();
  const raw = useSyncExternalStore(subscribePublished, publishedSnapshot, () => null);
  const list = useMemo(() => parsePublished(raw), [raw]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null);
  /** Each message is a new node, so screen readers announce it even when it repeats the last one. */
  const say = (text: string | null) => setMsg((m) => (text === null ? null : { text, n: (m?.n ?? 0) + 1 }));
  const heading = useRef<HTMLHeadingElement>(null);
  if (list.length === 0 && !msg) return null;

  const named = (e: PublishedEntry) => ({ title: e.title || t.common.untitled });

  async function remove(e: PublishedEntry) {
    if (!confirm(fill(t.common.confirmDelete, named(e)))) return;
    setBusy(e.id);
    say(null);
    try {
      await send("DELETE", `/api/guides/${e.id}`, { token: e.deleteToken });
      forgetPublished(e.id);
      say(fill(t.published.deleted, named(e)));
    } catch (err) {
      say(explain(err));
    } finally {
      setBusy(null);
      // The clicked row may be gone: keep keyboard focus somewhere sensible.
      heading.current?.focus();
    }
  }

  function hide(e: PublishedEntry) {
    if (e.deleteToken && !confirm(fill(t.published.confirmRemove, named(e)))) return;
    forgetPublished(e.id);
    // The message also keeps this section (and the heading that gets focus) on screen when the list is now empty.
    say(fill(t.published.removed, named(e)));
    heading.current?.focus();
  }

  return (
    <section>
      <h2 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">
        {t.published.title}
      </h2>
      <p role="status" className="mt-2 text-sm text-ink empty:mt-0">
        {msg && <span key={msg.n}>{msg.text}</span>}
      </p>
      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
          {list.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <a href={e.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">
                <bdi>{named(e).title}</bdi>
              </a>
              <time className="shrink-0 text-faint" dateTime={e.at}>
                {date(lang, e.at, "short")}
              </time>
              {e.deleteToken && (
                <a
                  href={localPath(lang, `/studio?edit=${e.id}`)}
                  aria-label={fill(t.common.editNamed, named(e))}
                  className="shrink-0 rounded px-2 py-0.5 font-bold text-brand hover:bg-sunken"
                >
                  {t.common.edit}
                </a>
              )}
              {e.deleteToken && (
                <button
                  aria-label={fill(t.common.deleteNamed, named(e))}
                  onClick={() => remove(e)}
                  disabled={busy !== null}
                  className="shrink-0 rounded px-2 py-0.5 font-bold text-mark hover:bg-mark-soft disabled:opacity-50"
                >
                  {busy === e.id ? t.published.deleting : t.common.delete}
                </button>
              )}
              <button
                onClick={() => hide(e)}
                disabled={busy !== null}
                title={t.published.remove}
                aria-label={fill(t.published.removeNamed, named(e))}
                className="shrink-0 rounded px-1.5 text-faint hover:bg-sunken hover:text-ink disabled:opacity-50"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-sm text-faint">{t.published.note}</p>
    </section>
  );
}
