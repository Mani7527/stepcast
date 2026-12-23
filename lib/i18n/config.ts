// Languages of the site itself: its buttons, pages and messages. The language of a guide is separate (lib/languages.ts).
// Each one has its own addresses: English at /studio, the others at /hi/studio, /ar/studio and so on (see proxy.ts).

/** Also the start of the address, the `lang` attribute and the hreflang value. */
export const LOCALES = ["en", "hi", "es", "pt-BR", "fr", "de", "id", "ar", "ja"] as const;
export type Locale = (typeof LOCALES)[number];

/** Each language's own name, for the language menu. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  es: "Español",
  "pt-BR": "Português (Brasil)",
  fr: "Français",
  de: "Deutsch",
  id: "Bahasa Indonesia",
  ar: "العربية",
  ja: "日本語",
};

/** Remembers the language someone picked for a year. Without it, the browser's language decides. */
export const LANG_COOKIE = "stepcast_lang";
export const LANG_AGE_S = 60 * 60 * 24 * 365;

export const isLocale = (v: unknown): v is Locale => (LOCALES as readonly unknown[]).includes(v);

export const direction = (lang: Locale): "ltr" | "rtl" => (lang === "ar" ? "rtl" : "ltr");

/** The site's language for a browser's one, by its first part: "pt-PT" → pt-BR, "de-AT" → de. */
export function toLocale(tag: string): Locale | null {
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  // "in" is the old code for Indonesian, which some Android browsers still send.
  const wanted = base === "in" ? "id" : base;
  return LOCALES.find((l) => l.toLowerCase().split("-")[0] === wanted) ?? null;
}

/** Best language for an Accept-Language header such as "pt-PT,pt;q=0.9,en;q=0.8". */
export function preferredLocale(header: string | null | undefined): Locale {
  const wanted = (header ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.split(";");
      const q = Number(params.map((p) => /^\s*q\s*=\s*([\d.]+)/.exec(p)?.[1]).find(Boolean) ?? 1);
      return { lang: toLocale(tag), q };
    })
    .filter((w) => w.lang && w.q > 0)
    .sort((a, b) => b.q - a.q);
  return wanted[0]?.lang ?? "en";
}

/** What someone picked, else what their browser asks for. */
export const chooseLocale = (picked: string | undefined, header: string | null | undefined): Locale =>
  isLocale(picked) ? picked : preferredLocale(header);

/** Published guides have one address for every reader, so a link never carries the sharer's language. */
export const isShared = (path: string) => /^\/(?:g|embed)\//.test(path);

/** The address of one of our pages ("/studio?edit=…") in a language. */
export function localPath(lang: Locale, path: string): string {
  return lang === "en" || isShared(path) ? path : `/${lang}${path.replace(/^\/(?=$|[?#])/, "")}`;
}

/** Splits "/hi/studio" into Hindi and "/studio". Also reads other spellings, such as "/pt/studio" and "/de-AT". */
export function splitPath(pathname: string): { lang: Locale | null; path: string } {
  const [, first = "", rest = ""] = /^\/([^/]*)(.*)$/.exec(pathname) ?? [];
  const lang = /^[a-z]{2}(?:-(?:[a-z]{2}|[a-z]{4}|\d{3}))?$/i.test(first) ? toLocale(first) : null;
  return lang ? { lang, path: rest || "/" } : { lang: null, path: pathname };
}
