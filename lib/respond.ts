// Failed answers of our API routes: a code, which the browser shows in the reader's language (lib/api.ts), and an
// English sentence for developers reading the JSON.

import { AppError, type ErrorCode, errorText } from "./errors";
import { en } from "./i18n/en";

/** The answer for something that was thrown. */
export function failWith(e: unknown, status: number, headers?: HeadersInit): Response {
  const known = e instanceof AppError ? e : new AppError("server", { n: status, detail: (e as Error).message });
  const { code, n, version, message } = known;
  // Without details of its own, an AppError's message is only its code.
  const error = message === code ? errorText("en", en.ui.errors, known) : message;
  return Response.json({ error, code, n, version }, { status, headers });
}

export const fail = (code: ErrorCode, status: number) => failWith(new AppError(code), status);

/** Saving a guide failed. Unless the site's owner has to do something about it, it will most likely work in a moment. */
export function failSaving(e: unknown): Response {
  console.error(e);
  return e instanceof AppError && e.code !== "server" ? failWith(e, 500) : fail("cantSave", 503);
}
