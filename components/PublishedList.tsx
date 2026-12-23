"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { send } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import {
  editLink,
  forgetPublished,
  parsePublished,
  type PublishedEntry,
  publishedSnapshot,
  subscribePublished,
} from "@/lib/history";
import { localPath } from "@/lib/i18n/config";
import { date, fill } from "@/lib/i18n/format";
import { shareBase } from "@/lib/site";
import type { GuideStats } from "@/lib/types";
import Forgets from "./Forgets";
import { useI18n } from "./I18n";
import Stats from "./Stats";

/** How many guides /api/stats answers for at a time. */
const STATS_AT_ONCE = 50;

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
  const [stats, setStats] = useState<Record<string, GuideStats>>({});
  useEffect(() => {
    let live = true;
    const guides = list.flatMap((e) => (e.deleteToken ? { id: e.id, token: e.deleteToken } : []));
    for (let i = 0; i < guides.length; i += STATS_AT_ONCE) {
      send("POST", "/api/stats", { guides: guides.slice(i, i + STATS_AT_ONCE) })
        .then((res) => res.json())
        .then((json) => live && setStats((all) => ({ ...all, ...json.stats })))
        .catch(() => {}); // the list is just as useful without
    }
    return () => {
      live = false;
    };
  }, [list]);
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

  async function share(e: PublishedEntry) {
    const link = editLink(shareBase(), lang, e.id, e.deleteToken!);
    say((await copyText(link)) ? t.common.editLinkCopied : link);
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
            <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
              <div className="min-w-60 flex-1">
                <a href={e.url} target="_blank" rel="noreferrer" className="font-bold wrap-anywhere hover:underline">
                  <bdi>{named(e).title}</bdi>
                </a>
                <p className="flex flex-wrap gap-x-3 text-sm text-faint">
                  <span>{fill(t.library.published, { date: date(lang, e.at, "medium") })}</span>
                  {e.deleteToken && (
                    <button
                      aria-label={fill(t.published.copyEditNamed, named(e))}
                      onClick={() => share(e)}
                      className="font-medium text-brand hover:underline"
                    >
                      {t.common.copyEditLink}
                    </button>
                  )}
                </p>
              </div>
              {stats[e.id] && <Stats {...stats[e.id]} />}
              <div className="flex items-center gap-2">
                {e.deleteToken && (
                  <>
                    <a className="btn" href={localPath(lang, `/studio?edit=${e.id}`)} aria-label={fill(t.common.editNamed, named(e))}>
                      {t.common.edit}
                    </a>
                    <button
                      className="btn text-mark"
                      aria-label={fill(t.common.deleteNamed, named(e))}
                      onClick={() => remove(e)}
                      disabled={busy !== null}
                    >
                      {busy === e.id ? t.published.deleting : t.common.delete}
                    </button>
                  </>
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
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-sm text-faint">
        {t.published.note}
        <Forgets />
      </p>
    </section>
  );
}
