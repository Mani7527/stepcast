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
export function common(a: Area, b: Area): Area {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
}

/** How big that is. */
function shared(a: Area, b: Area): number {
  const { w, h } = common(a, b);
  return w * h;
}

/** What is left of `area` around `by`, in up to four pieces. */
export function around(area: Area, by: Area): Area[] {
  if (shared(area, by) === 0) return [area];
  const y = Math.max(area.y, by.y);
  const h = Math.min(area.y + area.h, by.y + by.h) - y;
  return [
    { ...area, h: y - area.y },
    { ...area, y: y + h, h: area.y + area.h - y - h },
    { ...area, y, h, w: by.x - area.x },
    { x: by.x + by.w, y, h, w: area.x + area.w - by.x - by.w },
  ].filter((a) => a.w > 0 && a.h > 0);
}

/** A strip this wide (percent of the image) along the edge of a detail doesn't show a line of text. */
const MAX_STRIP = 1;
/** In the middle of it, small print can be read in a gap like that between two boxes. In this one it can't. */
const MAX_GAP = 0.25;

/**
 * Whether `area` is hidden when all of `by` are. A drag seldom reaches every last pixel of the AI's box, so nearly all of it
 * will do. But a tenth of a long list is a line or two, so what is left over may only be narrow strips.
 */
export function covers(by: Area[], area: Area): boolean {
  const left = (of: Area) => by.reduce((rest, b) => rest.flatMap((a) => around(a, b)), [of]);
  if (left(area).reduce((sum, a) => sum + a.w * a.h, 0) > 0.1 * area.w * area.h) return false;
  // So far in from the edges that a strip there is as good as covered when no more than a gap of it is left.
  const [dx, dy] = [area.w, area.h].map((side) => (side > 2 * MAX_STRIP ? MAX_STRIP - MAX_GAP : 0));
  const middle = left({ x: area.x + dx, y: area.y + dy, w: area.w - 2 * dx, h: area.h - 2 * dy });
  // Is there a spot in it that is wider than a gap both ways? Then there is also one that begins where two of the pieces do.
  const size = 1.01 * MAX_GAP;
  const open = (spot: Area) => middle.reduce((sum, a) => sum + shared(a, spot), 0) > 0.999999 * size * size;
  return !middle.some(({ x }) => middle.some(({ y }) => open({ x, y, w: size, h: size })));
}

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
