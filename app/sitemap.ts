import type { MetadataRoute } from "next";
import { LOCALES } from "@/lib/i18n/config";
import { versions } from "@/lib/i18n/seo";
import { siteUrl } from "@/lib/site";

/** Our own pages in every language, each entry naming its versions in the others. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl() ?? "http://localhost:3000";
  return ["/", "/studio", "/example", "/privacy", "/terms"].flatMap((page) => {
    const languages = Object.fromEntries(Object.entries(versions(page)).map(([lang, path]) => [lang, base + path.replace(/^\/$/, "")]));
    return LOCALES.map((lang) => ({ url: languages[lang], alternates: { languages } }));
  });
}
