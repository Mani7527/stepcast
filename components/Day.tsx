"use client";

import type { Locale } from "@/lib/i18n/config";
import { date } from "@/lib/i18n/format";
import { useBrowserValue } from "./useBrowserValue";

/** The day something happened, where the reader is. The server can't know that place, so its HTML has the day in UTC. */
export default function Day({ at, lang }: { at: string; lang: Locale }) {
  // Without a zone, Intl takes the browser's own. Naming that one instead can fail: Chrome says "Etc/Unknown" when it
  // can't find out, and Intl throws on that.
  const zone = useBrowserValue<string | undefined>(() => undefined, "UTC");
  return <time dateTime={at}>{date(lang, at, "long", zone)}</time>;
}
