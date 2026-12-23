"use client";

import { createContext, useContext, useMemo } from "react";
import { errorText } from "@/lib/errors";
import { direction, type Locale } from "@/lib/i18n/config";
import type { English } from "@/lib/i18n/en";

/** The language of the site, and its texts. The language of the guide on the page can be another one. */
export interface I18n {
  lang: Locale;
  dir: "ltr" | "rtl";
  t: English["ui"];
  /** What to tell people about a failure. */
  explain: (e: unknown) => string;
}

const Context = createContext<I18n | null>(null);

export function I18nProvider({ lang, texts, children }: { lang: Locale; texts: English["ui"]; children: React.ReactNode }) {
  const value = useMemo(
    () => ({ lang, dir: direction(lang), t: texts, explain: (e: unknown) => errorText(lang, texts.errors, e) }),
    [lang, texts],
  );
  return <Context value={value}>{children}</Context>;
}

export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error("useI18n needs an I18nProvider around it");
  return value;
}
