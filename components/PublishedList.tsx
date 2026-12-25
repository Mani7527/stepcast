"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { send } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { focusNext } from "@/lib/focus";
import { plainText } from "@/lib/format";
import {
  editLink,
  forgetDeleted,
  forgetPublished,
  parsePublished,
  type PublishedEntry,
  publishedSnapshot,
  subscribePublished,
} from "@/lib/history";
import { localPath } from "@/lib/i18n/config";
import { date, fill } from "@/lib/i18n/format";
import { KEYS_AT_ONCE } from "@/lib/limits";
import { shareBase } from "@/lib/site";
import type { GuideStats } from "@/lib/types";
import Forgets from "./Forgets";
import { useI18n } from "./I18n";
import Stats from "./Stats";
import { useStatus } from "./useStatus";

/**
 * The guides this browser knows, last used first: those published here, and those opened with a private edit link. With
 * `only`, just the ones with these ids.
 */
export default function PublishedList({ only }: { only?: string[] }) {
  const { lang, t, explain } = useI18n();
  const raw = useSyncExternalStore(subscribePublished, publishedSnapshot, () => null);
  const wanted = only?.join(" "); // as text, because the array is a new one every time
  const list = useMemo(() => {
    const ids = wanted?.split(" ");
    return parsePublished(raw).filter((e) => !ids || ids.includes(e.id));
  }, [raw, wanted]);
  const [busy, setBusy] = useState<string | null>(null);
  const { status, say } = useStatus();
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const [stats, setStats] = useState<Record<string, GuideStats>>({});
  useEffect(() => {
    let live = true;
    const guides = list.flatMap((e) => (e.deleteToken ? [{ id: e.id, token: e.deleteToken }] : []));
    for (let i = 0; i < guides.length; i += KEYS_AT_ONCE) {
      send("POST", "/api/stats", { guides: guides.slice(i, i + KEYS_AT_ONCE) })
        .then((res) => res.json())
        .then((json) => live && setStats((all) => ({ ...all, ...json.stats })))
        .catch(() => {}); // the list is just as useful without
    }
    return () => {
      live = false;
    };
  }, [list]);
  // With a message, the section stays when its last guide is gone.
  if (list.length === 0 && !status) return null;

  const named = (e: PublishedEntry) => ({ title: plainText(e.title) || t.common.untitled });

  /** Take row `i` off the list and say why. The keyboard goes on from the next one. */
  function drop(e: PublishedEntry, i: number, why: string, forget = forgetPublished) {
    flushSync(() => {
      forget(e.id);
      say(fill(why, named(e)));
    });
    focusNext(rows.current, i, heading.current);
  }

  async function remove(e: PublishedEntry, i: number) {
    if (busy || !confirm(fill(t.common.confirmDelete, named(e)))) return;
    setBusy(e.id);
    say(null);
    try {
      await send("DELETE", `/api/guides/${e.id}`, { token: e.deleteToken });
      drop(e, i, t.published.deleted, forgetDeleted);
    } catch (err) {
      say(explain(err));
    } finally {
      setBusy(null);
    }
  }

  function hide(e: PublishedEntry, i: number) {
    if (busy || (e.deleteToken && !confirm(fill(t.published.confirmRemove, named(e))))) return;
    drop(e, i, t.published.removed);
  }

  async function share(e: PublishedEntry) {
    const link = editLink(shareBase(), lang, e.id, e.deleteToken!);
    say((await copyText(link)) ? t.common.editLinkCopied : `${t.common.editLinkNotCopied} ${link}`);
  }

  return (
    <section>
      <h2 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">
        {t.published.title}
      </h2>
      <p role="status" className="status text-sm">
        {status}
      </p>
      {list.length > 0 && (
        <ul ref={rows} className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
          {list.map((e, i) => (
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
                      onClick={() => remove(e, i)}
                      aria-disabled={busy !== null}
                    >
                      {busy === e.id ? t.published.deleting : t.common.delete}
                    </button>
                  </>
                )}
                <button
                  onClick={() => hide(e, i)}
                  aria-disabled={busy !== null}
                  title={t.published.remove}
                  aria-label={fill(t.published.removeNamed, named(e))}
                  className="shrink-0 rounded px-1.5 text-faint hover:bg-sunken hover:text-ink aria-disabled:opacity-50"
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
