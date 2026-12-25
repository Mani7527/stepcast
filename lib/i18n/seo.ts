import type { Metadata } from "next";
import { type Locale, LOCALES, localPath } from "./config";

/** One page's address in every language, for search engines. English also serves everyone whose language we don't have. */
export const versions = (path: string): Record<string, string> => ({
  ...Object.fromEntries(LOCALES.map((l) => [l, localPath(l, path)])),
  "x-default": path,
});

export const languageVersions = (lang: Locale, path: string): NonNullable<Metadata["alternates"]> => ({
  canonical: localPath(lang, path),
  languages: versions(path),
});
