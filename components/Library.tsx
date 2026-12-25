"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import { call, send } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { forgetPublished, parsePublished, publishedSnapshot, subscribePublished } from "@/lib/history";
import { localPath } from "@/lib/i18n/config";
import { count, date, fill, number, percent } from "@/lib/i18n/format";
import type { GuideListItem } from "@/lib/types";
import { useI18n } from "./I18n";
import Link from "./Link";
import PublishedList from "./PublishedList";

const never = () => () => {};

export default function Library() {
  const { lang, t, explain } = useI18n();
  const account = useAccount();
  const [guides, setGuides] = useState<GuideListItem[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const raw = useSyncExternalStore(subscribePublished, publishedSnapshot, () => null);
  const local = parsePublished(raw);
  const signin = useSyncExternalStore(never, () => new URLSearchParams(location.search).get("signin"), () => null);
  const signinNote = signin === "failed" ? t.library.signInFailed : signin === "cancelled" ? t.library.signInCancelled : null;
  const signedIn = Boolean(account?.user);

  const load = useCallback(async () => {
    try {
      setGuides((await (await call("/api/library")).json()).guides);
    } catch (e) {
      setMsg(explain(e));
    }
  }, [explain]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server, then sets state
    if (signedIn) load();
  }, [signedIn, load]);

  // Published from this browser, not (yet) in the account.
  const claimable = signedIn && guides ? local.filter((e) => e.deleteToken && !guides.some((g) => g.id === e.id)) : [];

  async function claim() {
    setBusy(true);
    const some = claimable.slice(0, 50);
    try {
      const res = await send("POST", "/api/library", { guides: some.map((e) => ({ id: e.id, token: e.deleteToken })) });
      const added: string[] = (await res.json()).claimed;
      // The rest were deleted from another device (then drop them from this browser too) or are in another account.
      for (const e of some.filter((g) => !added.includes(g.id))) {
        const gone = await call(`/api/guides/${e.id}`).then(() => false, (err) => err instanceof AppError && err.status === 404);
        if (gone) forgetPublished(e.id);
      }
      setMsg(added.length > 0 ? count(lang, t.library.added, added.length) : t.library.nothingToAdd);
    } catch (e) {
      setMsg(explain(e));
    }
    await load();
    setBusy(false);
  }

  async function remove(g: GuideListItem) {
    const title = g.title || t.common.untitled;
    if (!confirm(fill(t.common.confirmDelete, { title }))) return;
    setBusy(true);
    try {
      await send("DELETE", `/api/guides/${g.id}`, {});
      forgetPublished(g.id);
      setGuides((all) => all?.filter((x) => x.id !== g.id) ?? null);
      setMsg(fill(t.library.deleted, { title }));
    } catch (e) {
      setMsg(explain(e));
    }
    setBusy(false);
  }

  const empty = (
    <div className="rounded-xl border border-line bg-surface p-8">
      <p className="font-bold">{t.library.emptyTitle}</p>
      <p className="mt-1 text-muted">{t.library.emptyText}</p>
      <Link href="/studio" className="btn-primary mt-5">
        {t.common.newGuide}
      </Link>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t.common.myGuides}</h1>
      <p role="status" className="mt-3 empty:mt-0">
        {msg ?? signinNote}
      </p>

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
          <button className="btn" disabled={busy} onClick={claim}>
            {t.library.add}
          </button>
        </div>
      )}

      <div className="mt-8">
        {signedIn ? (
          guides === null ? (
            !msg && <p className="text-muted">{t.library.loading}</p>
          ) : guides.length === 0 ? (
            empty
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {guides.map((g) => {
                const title = g.title || t.common.untitled;
                const day = date(lang, g.updatedAt ?? g.createdAt, "medium");
                const answers = g.helpful + g.unhelpful;
                return (
                  <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                    <div className="min-w-60 flex-1">
                      <a href={`/g/${g.id}`} className="font-bold wrap-anywhere hover:underline">
                        <bdi>{title}</bdi>
                      </a>
                      <p className="text-sm text-faint">
                        {fill(g.updatedAt ? t.library.updated : t.library.published, { date: day })}
                      </p>
                    </div>
                    <dl className="flex gap-5 text-sm tabular-nums">
                      <div>
                        <dt className="text-faint">{t.library.views}</dt>
                        <dd className="font-bold">{number(lang, g.views)}</dd>
                      </div>
                      <div>
                        <dt className="text-faint">{t.library.helpful}</dt>
                        <dd className="font-bold">
                          {answers === 0
                            ? t.library.noAnswers
                            : fill(t.library.share, { percent: percent(lang, g.helpful / answers), n: number(lang, answers) })}
                        </dd>
                      </div>
                    </dl>
                    <div className="flex gap-2">
                      <a className="btn" href={localPath(lang, `/studio?edit=${g.id}`)} aria-label={fill(t.common.editNamed, { title })}>
                        {t.common.edit}
                      </a>
                      <button className="btn text-mark" disabled={busy} onClick={() => remove(g)} aria-label={fill(t.common.deleteNamed, { title })}>
                        {t.common.delete}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <>
            {local.length === 0 && empty}
            {/* Always mounted: it still has to say "Deleted" after the last guide is gone. */}
            <PublishedList />
          </>
        )}
      </div>
    </div>
  );
}
