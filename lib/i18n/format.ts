// Puts names, numbers and dates into the texts of lib/i18n/en.ts and its translations.

import type { Locale } from "./config";

/** One wording per plural category. Languages differ in which ones they have: English "one" and "other", Arabic all six. */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** The names of the {placeholders} in a text. */
export type Vars<S> = S extends `${string}{${infer N}}${infer Rest}` ? N | Vars<Rest> : never;

type Value = string | number;

/** British English, for dates such as "23 December 2026". Western digits everywhere, because step numbers use them too. */
const intl = (lang: Locale) => (lang === "en" ? "en-GB" : `${lang}-u-nu-latn`);

const RTL = /[\u0591-\u08ff\ufb1d-\ufdfd\ufe70-\ufefc]/;

/** Keeps an English title inside an Arabic sentence (or the other way round) from changing the order of the words around it. */
const isolate = (value: string, text: string) =>
  !/\p{L}/u.test(value) || RTL.test(value) === RTL.test(text) ? value : `\u2068${value}\u2069`;

/** `Delete "{title}"?` with the title filled in. The compiler checks the names against the English text. */
export function fill<S extends string>(text: S, values: Record<Vars<S>, Value>): string {
  return text.replace(/\{(\w+)\}/g, (_, name) => {
    const v = (values as Record<string, Value>)[name];
    return typeof v === "number" ? String(v) : isolate(v, text);
  });
}

/** The right wording for a number, with {n} and any other values filled in. */
export function count<P extends Plural>(
  lang: Locale,
  forms: P,
  n: number,
  ...[more]: [Exclude<Vars<P["other"]>, "n">] extends [never] ? [] : [Record<Exclude<Vars<P["other"]>, "n">, Value>]
): string {
  return fill<string>(plural(lang, forms, n), { ...more, n: number(lang, n) } as Record<string, Value>);
}

/** The same with nothing filled in yet, for rich(). */
export const plural = <P extends Plural>(lang: Locale, forms: P, n: number): P["other"] =>
  forms[new Intl.PluralRules(lang).select(n)] ?? forms.other;

export const number = (lang: Locale, n: number) => new Intl.NumberFormat(intl(lang)).format(n);

/** 0.45 → "45%", or "45 %" where that is the custom. */
export const percent = (lang: Locale, fraction: number) =>
  new Intl.NumberFormat(intl(lang), { style: "percent", maximumFractionDigits: 0 }).format(fraction);

/** 3.14 → "3.1s". */
export const seconds = (lang: Locale, s: number) =>
  new Intl.NumberFormat(intl(lang), { style: "unit", unit: "second", unitDisplay: "narrow", maximumFractionDigits: 1 }).format(s);

/** "email and phone number" */
export const list = (lang: Locale, items: string[]) => new Intl.ListFormat(intl(lang), { type: "conjunction" }).format(items);

const DATES = {
  /** 23 December 2026 */
  long: { day: "numeric", month: "long", year: "numeric" },
  /** 23 Dec 2026 */
  medium: { dateStyle: "medium" },
  /** 23 Dec */
  short: { day: "numeric", month: "short" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * The day at that moment, where this runs, unless a time zone is given: on the server, that would be anywhere. Empty when
 * there is no such date: this browser's saved list can hold anything, and Intl throws on it.
 */
export const date = (lang: Locale, iso: string, style: keyof typeof DATES, timeZone?: string) =>
  Number.isNaN(Date.parse(iso)) ? "" : new Intl.DateTimeFormat(intl(lang), { ...DATES[style], timeZone }).format(new Date(iso));
