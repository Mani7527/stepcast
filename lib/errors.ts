import type { Locale } from "./i18n/config";
import type { English } from "./i18n/en";
import { count, fill } from "./i18n/format";

type Texts = English["ui"]["errors"];
export type ErrorCode = keyof Texts;

interface Details {
  /** The number in the text, such as the minutes to wait. */
  n?: number;
  /** HTTP status, when an API call failed. */
  status?: number;
  /** What exactly happened, in English: for the log and for developers. */
  detail?: string;
  /** Which version of a guide is public now, when it isn't the one that was changed. See PUT /api/guides/[id]. */
  version?: string;
}

/** A failure we have words for. They are in the dictionaries under this code, so it can be shown in any language. */
export class AppError extends Error {
  readonly n?: number;
  readonly status?: number;
  readonly version?: string;
  constructor(
    readonly code: ErrorCode,
    { n, status, detail, version }: Details = {},
  ) {
    super(detail ?? code);
    this.n = n;
    this.status = status;
    this.version = version;
  }
}

/** What to tell people about a failure, in the language of `texts`. */
export function errorText(lang: Locale, texts: Texts, e: unknown): string {
  if (!(e instanceof AppError)) return texts.unknown;
  const text = texts[e.code] ?? texts.unknown;
  return typeof text === "string" ? fill(text, {}) : count(lang, text, e.n ?? 0);
}
