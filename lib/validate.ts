// Input cleaning shared by the API routes and the renderers.
// Anything that ends up in HTML or CSS must pass through here first.

import type { Highlight } from "./types";

/** A finite number clamped to 0–100 (a percentage), or null for anything else. */
export function pct(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : null;
}

/** Keep a highlight only if both coordinates are real percentages (blocks CSS injection via style). */
export function cleanHighlight(h: unknown): Highlight | null {
  if (!h || typeof h !== "object") return null;
  const x = pct((h as Record<string, unknown>).x);
  const y = pct((h as Record<string, unknown>).y);
  return x === null || y === null ? null : { x, y };
}

/** Screenshots are JPEG data URLs made in the browser; PNG/WebP are accepted too. */
const IMAGE_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
/** ~1.1 MB of image data — far above a 1280px JPEG screenshot. */
const MAX_IMAGE_CHARS = 1_500_000;

export function cleanImage(v: unknown): string | null {
  return typeof v === "string" && v.length <= MAX_IMAGE_CHARS && IMAGE_RE.test(v) ? v : null;
}

/** Coerce to a string that the database can store, and cap its length if a limit is given. */
export function text(v: unknown, max = Infinity): string {
  if (v === undefined || typeof v === "object") return ""; // null as well
  // Postgres takes neither a NUL character nor half an emoji, which is what cutting can leave.
  return String(v).slice(0, max).replaceAll("\0", "").toWellFormed();
}

/**
 * Validate a Gemini bounding box: [ymin, xmin, ymax, xmax] normalised to 0-1000.
 * Returns null for anything malformed, inverted, or so large it can't point at one element.
 */
export function cleanBox(v: unknown): [number, number, number, number] | null {
  if (!Array.isArray(v) || v.length !== 4) return null;
  if (!v.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const [ymin, xmin, ymax, xmax] = v.map((n) => Math.min(1000, Math.max(0, n))) as number[];
  if (ymax <= ymin || xmax <= xmin) return null;
  // A "box" covering most of the screen is not a useful highlight.
  if ((ymax - ymin) * (xmax - xmin) > 0.25 * 1000 * 1000) return null;
  return [ymin, xmin, ymax, xmax];
}

/** Centre of a 0-1000 box as percentage coordinates for the highlight ring. */
export function boxToHighlight(box: unknown): Highlight | null {
  const b = cleanBox(box);
  if (!b) return null;
  const [ymin, xmin, ymax, xmax] = b;
  const round = (n: number) => Math.round(n * 100) / 100;
  return { x: round((xmin + xmax) / 20), y: round((ymin + ymax) / 20) };
}
