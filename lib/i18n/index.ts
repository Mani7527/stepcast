// Loads the site's texts in one language, on the server. Browsers get theirs from the page (components/I18n.tsx).

import type { Locale } from "./config";
import type { Dictionary, English } from "./en";

/** Separate files, so nothing loads the other eight languages. */
const FILES: Record<Locale, () => Promise<{ default: Dictionary }>> = {
  en: () => import("./en"),
  hi: () => import("./hi"),
  es: () => import("./es"),
  "pt-BR": () => import("./pt-BR"),
  fr: () => import("./fr"),
  de: () => import("./de"),
  id: () => import("./id"),
  ar: () => import("./ar"),
  ja: () => import("./ja"),
};

/**
 * Typed as the English texts, so the compiler knows which {placeholders} each one has.
 * tests/i18n.test.tsx checks that the other languages have the same ones.
 */
export const dictionary = async (lang: Locale) => (await FILES[lang]()).default as unknown as English;
