"use client";

import { useEffect, useRef } from "react";
import { LANG_AGE_S, LANG_COOKIE, type Locale, LOCALE_NAMES, LOCALES, localPath, splitPath } from "@/lib/i18n/config";
import { useI18n } from "./I18n";

/** Remember the choice, then open the same page in that language. */
function choose(lang: Locale, now: Locale) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LANG_COOKIE}=${lang}; Path=/; Max-Age=${LANG_AGE_S}; SameSite=Lax${secure}`;
  if (lang === now) return;
  const to = localPath(lang, splitPath(location.pathname).path);
  // A published guide has the same address in every language.
  if (to === location.pathname) location.reload();
  else location.assign(to + location.search + location.hash);
}

/** The language of the site. A guide keeps the language it was written in. */
export default function LanguageMenu() {
  const { lang, t } = useI18n();
  const menu = useRef<HTMLDetailsElement>(null);

  // The list covers half of a phone's screen, so a tap next to it closes it. So does Escape.
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !menu.current?.open) return;
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    // On a phone the list hangs from the header's edge: its button can be anywhere, because the header wraps.
    <details ref={menu} className="sm:relative">
      <summary className="btn list-none px-2 sm:px-3">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M2.5 12h19M12 2.5c3.2 3 4.6 6.2 4.6 9.5s-1.4 6.5-4.6 9.5c-3.2-3-4.6-6.2-4.6-9.5s1.4-6.5 4.6-9.5Z" />
        </svg>
        <span className="sr-only">{t.common.language}: </span>
        <span className="sr-only sm:not-sr-only">{LOCALE_NAMES[lang]}</span>
      </summary>
      <ul className="absolute end-4 z-20 mt-2 w-56 sm:end-0 rounded-lg border border-line bg-surface p-1 shadow-lg">
        {LOCALES.map((l) => (
          <li key={l}>
            <button
              lang={l}
              aria-current={l === lang || undefined}
              onClick={() => {
                menu.current!.open = false;
                choose(l, lang);
              }}
              className="w-full rounded px-3 py-2 text-start hover:bg-sunken aria-[current]:font-bold"
            >
              {LOCALE_NAMES[l]}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
