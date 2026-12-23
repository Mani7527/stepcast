"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import { forgetPublished, parsePublished, publishedSnapshot, subscribePublished } from "@/lib/history";
import type { GuideListItem } from "@/lib/types";
import PublishedList from "./PublishedList";

const never = () => () => {};
const SIGNIN_NOTES: Record<string, string> = {
  failed: "Signing in didn't work. Try again.",
  cancelled: "Sign-in was cancelled.",
};

export default function Library() {
  const account = useAccount();
  const [guides, setGuides] = useState<GuideListItem[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const raw = useSyncExternalStore(subscribePublished, publishedSnapshot, () => null);
  const local = parsePublished(raw);
  const signinNote = useSyncExternalStore(
    never,
    () => SIGNIN_NOTES[new URLSearchParams(location.search).get("signin") ?? ""] ?? null,
    () => null,
  );
  const signedIn = Boolean(account?.user);

  const load = useCallback(async () => {
    const res = await fetch("/api/library").catch(() => null);
    const json = await res?.json().catch(() => null);
    if (res?.ok) setGuides(json.guides);
    else setMsg(json?.error || "Couldn't load your guides. Check your connection and reload the page.");
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server, then sets state
    if (signedIn) load();
  }, [signedIn, load]);

  // Published from this browser, not (yet) in the account.
  const claimable = signedIn && guides ? local.filter((e) => e.deleteToken && !guides.some((g) => g.id === e.id)) : [];

  async function claim() {
    setBusy(true);
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guides: claimable.slice(0, 50).map((e) => ({ id: e.id, token: e.deleteToken })) }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (res?.ok) {
      const added: string[] = json.claimed;
      // The rest were deleted from another device (then drop them from this browser too) or are in another account.
      for (const e of claimable.slice(0, 50).filter((g) => !added.includes(g.id))) {
        if ((await fetch(`/api/guides/${e.id}`).catch(() => null))?.status === 404) forgetPublished(e.id);
      }
      setMsg(
        added.length > 0
          ? `Added ${added.length} ${added.length === 1 ? "guide" : "guides"} to your account.`
          : "Nothing to add: those guides were deleted, or they are in another account.",
      );
    } else setMsg(json?.error || "Couldn't add them. Try again.");
    await load();
    setBusy(false);
  }

  async function remove(g: GuideListItem) {
    if (!confirm(`Delete "${g.title}"? The public link will stop working for everyone.`)) return;
    setBusy(true);
    const res = await fetch(`/api/guides/${g.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => null);
    if (res?.ok) {
      forgetPublished(g.id);
      setGuides((all) => all?.filter((x) => x.id !== g.id) ?? null);
      setMsg(`Deleted "${g.title}". Its link no longer works.`);
    } else setMsg((await res?.json().catch(() => null))?.error || "Couldn't delete it. Try again.");
    setBusy(false);
  }

  const empty = (
    <div className="rounded-xl border border-line bg-surface p-8">
      <p className="font-bold">No guides yet</p>
      <p className="mt-1 text-muted">Guides you publish are listed here, so you can edit them or take them down.</p>
      <Link href="/studio" className="btn-primary mt-5">
        New guide
      </Link>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">My guides</h1>
      <p role="status" className="mt-3 empty:mt-0">
        {msg ?? signinNote}
      </p>

      {account && !signedIn && account.providers.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft px-5 py-4">
          <p className="min-w-60 flex-1">
            Sign in to keep your guides on every device and see how many people read them. You don&apos;t need an account to
            publish.
          </p>
          {account.providers.map((p) => (
            <a key={p.id} href={`/api/auth/${p.id}?next=/library`} className="btn">
              Continue with {p.label}
            </a>
          ))}
        </div>
      )}

      {claimable.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft px-5 py-4">
          <p className="min-w-60 flex-1">
            This browser has {claimable.length} {claimable.length === 1 ? "guide that isn't" : "guides that aren't"} in your
            account yet.
          </p>
          <button className="btn" disabled={busy} onClick={claim}>
            Add to my account
          </button>
        </div>
      )}

      <div className="mt-8">
        {signedIn ? (
          guides === null ? (
            !msg && <p className="text-muted">Loading your guides…</p>
          ) : guides.length === 0 ? (
            empty
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {guides.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                  <div className="min-w-60 flex-1">
                    <a href={`/g/${g.id}`} className="font-bold wrap-anywhere hover:underline">
                      {g.title || "Untitled guide"}
                    </a>
                    <p className="text-sm text-faint">
                      {g.updatedAt ? "Updated" : "Published"}{" "}
                      {new Date(g.updatedAt ?? g.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                    </p>
                  </div>
                  <dl className="flex gap-5 text-sm tabular-nums">
                    <div>
                      <dt className="text-faint">Views</dt>
                      <dd className="font-bold">{g.views.toLocaleString()}</dd>
                    </div>
                    <div>
                      <dt className="text-faint">Helpful</dt>
                      <dd className="font-bold">
                        {g.helpful + g.unhelpful === 0
                          ? "No answers"
                          : `${Math.round((g.helpful / (g.helpful + g.unhelpful)) * 100)}% of ${(g.helpful + g.unhelpful).toLocaleString()}`}
                      </dd>
                    </div>
                  </dl>
                  <div className="flex gap-2">
                    <a className="btn" href={`/studio?edit=${g.id}`} aria-label={`Edit "${g.title}"`}>
                      Edit
                    </a>
                    <button className="btn text-mark" disabled={busy} onClick={() => remove(g)} aria-label={`Delete "${g.title}"`}>
                      Delete
                    </button>
                  </div>
                </li>
              ))}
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
