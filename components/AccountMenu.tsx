"use client";

import { signOut, useAccount } from "@/lib/account";

export default function AccountMenu() {
  const account = useAccount();
  if (!account?.user) {
    // Signing in happens on the library page, which explains what it is for.
    return account?.providers.length ? (
      <a href="/library" className="text-muted hover:text-ink hover:underline">
        Sign in
      </a>
    ) : null;
  }
  const { name, picture } = account.user;
  return (
    <details className="relative">
      <summary className="flex list-none items-center gap-2 rounded-full" aria-label={`Account: ${name}`}>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full" />
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft font-bold">{name.slice(0, 1)}</span>
        )}
      </summary>
      <div className="absolute end-0 z-20 mt-2 w-52 rounded-lg border border-line bg-surface p-2 shadow-lg">
        <p className="truncate px-2 py-1 text-muted">{name}</p>
        <button onClick={signOut} className="w-full rounded px-2 py-1.5 text-start hover:bg-sunken">
          Sign out
        </button>
      </div>
    </details>
  );
}
