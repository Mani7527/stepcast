// Hiding private details in screenshots. The covered pixels are replaced in the image itself, not
// overlaid, so nothing can be recovered from a published guide or an export.

/** A rectangle in percent of the image (0–100). */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Smaller than this (percent of width/height) is a click or a slip, not a drag. */
const MIN_SIDE = 0.6;

/** The rectangle between two drag points, clamped to the image; null when it's too small to be meant. */
export function areaFrom(a: { x: number; y: number }, b: { x: number; y: number }): Area | null {
  const c = (n: number) => Math.min(100, Math.max(0, n));
  const [x1, x2] = [c(Math.min(a.x, b.x)), c(Math.max(a.x, b.x))];
  const [y1, y2] = [c(Math.min(a.y, b.y)), c(Math.max(a.y, b.y))];
  return x2 - x1 < MIN_SIDE || y2 - y1 < MIN_SIDE ? null : { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** The part two areas have in common. */
const shared = (a: Area, b: Area) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** A strip this wide (percent of the image) is too narrow for a line of text. */
const MAX_STRIP = 1;

/**
 * Whether hiding `by` also hides `area`. A drag seldom reaches every last pixel of the AI's box, so nearly all of it will do.
 * But a tenth of a long list is a line or two, so what is left over at a side may only be a narrow strip.
 */
export const covers = (by: Area, area: Area) =>
  shared(by, area) >= 0.9 * area.w * area.h &&
  Math.max(by.x - area.x, by.y - area.y, area.x + area.w - by.x - by.w, area.y + area.h - by.y - by.h) <= MAX_STRIP;

/** Whether `by` is another go at `area`: around the same thing, but nobody draws the same box twice. */
export const sameSpot = (by: Area, area: Area) => shared(by, area) >= 0.4 * area.w * area.h;

/** Whole-pixel bounds for an area, always covering at least the area asked for. */
export function toPixels(area: Area, width: number, height: number) {
  const x = Math.floor((area.x / 100) * width);
  const y = Math.floor((area.y / 100) * height);
  return {
    x,
    y,
    w: Math.min(width - x, Math.ceil(((area.x + area.w) / 100) * width) - x),
    h: Math.min(height - y, Math.ceil(((area.y + area.h) / 100) * height) - y),
  };
}

/**
 * Cover the areas with a flat block of their own average colour. A blur or mosaic would look softer, but text
 * under those can be worked out again; one flat colour keeps nothing of it.
 */
export async function redactImage(dataUrl: string, areas: Area[]): Promise<string> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  for (const area of areas) {
    const { x, y, w, h } = toPixels(area, c.width, c.height);
    if (w < 1 || h < 1) continue;
    const { data } = ctx.getImageData(x, y, w, h);
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    const n = data.length / 4;
    // Slightly towards mid-grey, so the block is visible on a plain background too.
    const mix = (v: number) => Math.round((v / n) * 0.82 + 128 * 0.18);
    ctx.fillStyle = `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
    ctx.fillRect(x, y, w, h);
  }
  return c.toDataURL("image/jpeg", 0.85);
}
