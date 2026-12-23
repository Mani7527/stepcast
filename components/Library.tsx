"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useAccount } from "@/lib/account";
import { call, send } from "@/lib/api";
import { listDrafts, subscribeDrafts } from "@/lib/drafts";
import { focusNext } from "@/lib/focus";
import { plainText } from "@/lib/format";
import { forgetPublished, parsePublished, publishedSnapshot, subscribePublished } from "@/lib/history";
import { localPath } from "@/lib/i18n/config";
import { count, date, fill } from "@/lib/i18n/format";
import { KEYS_AT_ONCE } from "@/lib/limits";
import type { GuideListItem } from "@/lib/types";
import { useI18n } from "./I18n";
import Link from "./Link";
import PublishedList from "./PublishedList";
import Stats from "./Stats";
import { useBrowserValue } from "./useBrowserValue";
import { useStatus } from "./useStatus";

export default function Library() {
  const { lang, t, explain } = useI18n();
  const account = useAccount();
  const signedIn = Boolean(account?.user);
  const [guides, setGuides] = useState<GuideListItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { status, say } = useStatus();
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const signin = useBrowserValue(() => new URLSearchParams(location.search).get("signin"), null);
  const signinNote = signin === "failed" ? t.library.signInFailed : signin === "cancelled" ? t.library.signInCancelled : null;

  const load = useCallback(async () => {
    try {
      setGuides((await (await call("/api/library")).json()).guides);
    } catch (e) {
      say(explain(e));
    }
  }, [explain, say]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server, then sets state
    if (signedIn) load();
  }, [signedIn, load]);

  /** Whether there is work in this browser that isn't published yet. The list of it is on the page for new guides. */
  const [unfinished, setUnfinished] = useState(false);
  useEffect(() => {
    let alive = true;
    const look = () => void listDrafts().then((all) => alive && setUnfinished(all.length > 0));
    look();
    const stop = subscribeDrafts(look);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const raw = useSyncExternalStore(subscribePublished, publishedSnapshot, () => null);
  /** What this browser knows and the account doesn't have. */
  const others = signedIn && !guides ? [] : parsePublished(raw).filter((e) => !guides?.some((g) => g.id === e.id));
  /** Guides that are in another account. They can't be added, so they aren't offered again. */
  const [taken, setTaken] = useState<string[]>([]);
  const claimable = signedIn ? others.filter((e) => e.deleteToken && !taken.includes(e.id)) : [];

  async function claim() {
    if (busy) return;
    setBusy(true);
    try {
      let added = 0;
      for (let i = 0; i < claimable.length; i += KEYS_AT_ONCE) {
        const keys = claimable.slice(i, i + KEYS_AT_ONCE).map((e) => ({ id: e.id, token: e.deleteToken }));
        const { claimed } = (await (await send("POST", "/api/library", { guides: keys })).json()) as { claimed: string[] };
        added += claimed.length;
        const refused = keys.filter((k) => !claimed.includes(k.id));
        if (refused.length === 0) continue;
        // The server has numbers for every guide that still exists. One that was deleted elsewhere can go from here, too.
        const { stats } = await (await send("POST", "/api/stats", { guides: refused })).json();
        for (const { id } of refused) if (!Object.hasOwn(stats, id)) forgetPublished(id);
        setTaken((ids) => [...ids, ...refused.map((k) => k.id)]);
      }
      say(added > 0 ? count(lang, t.library.added, added) : t.library.nothingToAdd);
    } catch (e) {
      say(explain(e));
    }
    await load();
    flushSync(() => setBusy(false));
    if (document.activeElement === document.body) heading.current?.focus(); // the button is gone with the offer
  }

  async function remove(g: GuideListItem, i: number) {
    const title = plainText(g.title) || t.common.untitled;
    if (busy || !confirm(fill(t.common.confirmDelete, { title }))) return;
    setBusy(true);
    try {
      await send("DELETE", `/api/guides/${g.id}`, {});
      flushSync(() => {
        forgetPublished(g.id);
        setGuides((all) => all?.filter((x) => x.id !== g.id) ?? null);
        say(fill(t.library.deleted, { title }));
      });
      focusNext(rows.current, i, heading.current);
    } catch (e) {
      say(explain(e));
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">
        {t.common.myGuides}
      </h1>
      <p role="status" className="status">
        {status ?? signinNote}
      </p>
      {unfinished && (
        <Link href="/studio" className="btn mt-6">
          {t.studio.continue}
        </Link>
      )}

      {account && !signedIn && account.providers.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft px-5 py-4">
          <p className="min-w-60 flex-1">{t.library.signInWhy}</p>
          {account.providers.map((p) => (
            <a key={p.id} href={`/api/auth/${p.id}?next=${localPath(lang, "/library")}`} className="btn">
              {fill(t.library.continueWith, { provider: p.label })}
            </a>
          ))}
        </div>
      )}

      {claimable.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft px-5 py-4">
          <p className="min-w-60 flex-1">{count(lang, t.library.toAdd, claimable.length)}</p>
          <button className="btn" aria-disabled={busy} onClick={claim}>
            {t.library.add}
          </button>
        </div>
      )}

      <div className="mt-8 space-y-8">
        {signedIn && !guides ? (
          !status && <p className="text-muted">{t.library.loading}</p>
        ) : guides?.length ? (
          <ul ref={rows} className="divide-y divide-line rounded-xl border border-line bg-surface">
            {guides.map((g, i) => {
              const title = plainText(g.title) || t.common.untitled;
              const day = date(lang, g.updatedAt ?? g.createdAt, "medium");
              return (
                <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                  <div className="min-w-60 flex-1">
                    <a href={`/g/${g.id}`} className="font-bold wrap-anywhere hover:underline">
                      <bdi>{title}</bdi>
                    </a>
                    <p className="text-sm text-faint">{fill(g.updatedAt ? t.library.updated : t.library.published, { date: day })}</p>
                  </div>
                  <Stats {...g} />
                  <div className="flex gap-2">
                    <a className="btn" href={localPath(lang, `/studio?edit=${g.id}`)} aria-label={fill(t.common.editNamed, { title })}>
                      {t.common.edit}
                    </a>
                    <button
                      className="btn text-mark"
                      aria-disabled={busy}
                      onClick={() => remove(g, i)}
                      aria-label={fill(t.common.deleteNamed, { title })}
                    >
                      {t.common.delete}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          others.length === 0 && (
            <div className="rounded-xl border border-line bg-surface p-8">
              <p className="font-bold">{t.library.emptyTitle}</p>
              <p className="mt-1 text-muted">{t.library.emptyText}</p>
              <Link href="/studio" className="btn-primary mt-5">
                {t.common.newGuide}
              </Link>
            </div>
          )
        )}
        {/* Always mounted: it still has to say "Deleted" after its last guide is gone. */}
        <PublishedList only={signedIn ? others.map((e) => e.id) : undefined} />
      </div>
    </div>
  );
}
