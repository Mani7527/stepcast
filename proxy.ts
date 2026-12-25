// Picks the language of the site. Every page lives under app/[lang]; readers see /studio in English and /hi/studio,
// /ar/studio and so on in the other languages. Published guides (/g/…, /embed/…) have one address for everyone and
// follow the reader's own language.

import { type NextRequest, NextResponse } from "next/server";
import { chooseLocale, isShared, LANG_AGE_S, LANG_COOKIE, localPath, splitPath } from "@/lib/i18n/config";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const { lang: named, path } = splitPath(pathname);
  /** The same address (with its query) at another path. */
  const at = (to: string) => {
    const url = req.nextUrl.clone();
    url.pathname = to;
    return url;
  };

  if (named) {
    const proper = localPath(named, path);
    if (proper === pathname) return NextResponse.next();
    // "/pt" and "/de-AT" move to "/pt-BR" and "/de". "/en/studio" becomes "/studio", an address that doesn't say
    // which language was asked for, so remember it: this is also how to get English in a browser set to Hindi.
    const res = NextResponse.redirect(at(proper));
    if (!splitPath(proper).lang) {
      const secure = req.nextUrl.protocol === "https:";
      res.cookies.set(LANG_COOKIE, named, { path: "/", maxAge: LANG_AGE_S, sameSite: "lax", secure });
    }
    return res;
  }

  const lang = chooseLocale(req.cookies.get(LANG_COOKIE)?.value, req.headers.get("accept-language"));
  return lang === "en" || isShared(pathname)
    ? NextResponse.rewrite(at(`/${lang}${pathname}`))
    : NextResponse.redirect(at(localPath(lang, pathname)));
}

export const config = {
  // Everything but the API and files. Anything else has to pass here, because app/[lang] would take "/foo.png" for a
  // language.
  matcher:
    "/((?!api/|_next/|_vercel/|sample/|g/[^/]+/img/|(?:g/)?[^/]+/opengraph-image$|(?:icon\\.svg|favicon\\.ico|apple-icon\\.png|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest)$).*)",
};
