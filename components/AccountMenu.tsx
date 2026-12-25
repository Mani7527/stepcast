"use client";

import { signOut, useAccount } from "@/lib/account";
import { localPath } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/format";
import { useI18n } from "./I18n";
import { useMenu } from "./useMenu";

export default function AccountMenu() {
  const { lang, t } = useI18n();
  const account = useAccount();
  const { menu } = useMenu();
  if (!account?.user) {
    // Signing in happens on the library page, which explains what it is for.
    return account?.providers.length ? (
      <a href={localPath(lang, "/library")} className="text-muted hover:text-ink hover:underline">
        {t.account.signIn}
      </a>
    ) : null;
  }
  const { name, picture } = account.user;
  return (
    <details ref={menu} className="sm:relative">
      <summary className="flex list-none items-center gap-2 rounded-full" aria-label={fill(t.account.menu, { name })}>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full" />
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft font-bold">{name.slice(0, 1)}</span>
        )}
      </summary>
      <div className="absolute end-4 z-30 mt-2 w-52 sm:end-0 rounded-lg border border-line bg-surface p-2 shadow-lg">
        <p className="truncate px-2 py-1 text-muted">
          <bdi>{name}</bdi>
        </p>
        <button onClick={signOut} className="w-full rounded px-2 py-1.5 text-start hover:bg-sunken">
          {t.account.signOut}
        </button>
      </div>
    </details>
  );
}
