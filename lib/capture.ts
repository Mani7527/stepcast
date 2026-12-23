"use client";
// Browser-side capture helpers: turn a live screen stream or an uploaded video
// into a small set of "key" screenshots (only when the screen visibly changes).

import { AppError } from "./errors";
import type { Frame } from "./types";

/** Frames are compared as grey thumbnails ("signatures") of this size. */
export const SIG_W = 320;
export const SIG_H = 180;
const SIG_N = SIG_W * SIG_H;
/** Screenshots are stored at most this wide. */
const MAX_W = 1280;

/** A signature pixel whose grey level moved more than this counts as changed. */
const PIXEL_DELTA = 28;
/**
 * A changed region that fits in this box (signature pixels) is ignored: the mouse pointer at its old
 * and new position, a blinking text caret. Measured in Chrome at 1280-2560 px wide screens (1x-2x), a
 * pointer moved or nudged spans at most 6x5 px, while a typed 8-letter word spans 6-12, a toggle 6-11
 * and a tooltip or menu 20+. A checkbox or radio button (2-4 px) or a short entry is pointer-sized: about 4
 * characters at 1280 px wide or 2x, 5 at 1920 px and up to 8 at 2560 px (1x). It gets no screenshot of its
 * own, and appears only if a later one of the same screen is kept (not if the next action opens a new page
 * or ends the recording).
 */
const POINTER_W = 6;
const POINTER_H = 8;
/** ...and a region needs at least this many changed pixels to count at all. */
const MIN_REGION_PIXELS = 6;
/** A change covering this many pixels is a new screen (a page, a dialog), not an edit within the screen. */
const BIG_PIXELS = Math.round(SIG_N * 0.01);
/** A whole-screen grey shift of this much on average (a fade, dark mode) is a change even without sharp edges. */
const MEAN_SHIFT = 6;
/**
 * A pixel that changed in at least this many of the last 16 samples (8 s) is "moving" (a playing video,
 * a webcam bubble, a spinner, a blinking caret) and is left out of comparisons, so the rest of the screen
 * can still settle. A typed character or a page load changes a pixel only once or twice.
 */
const MOVING_HITS = 4;
/**
 * When this share of the screen is moving, compare everything instead; back to masking once it drops
 * under the second share. Scrolling a page, or even a text column a fifth of the screen wide, gets here,
 * so the scrolled-to view is compared (and kept) as soon as the scrolling stops. Masked, it would stay
 * hidden for up to 6.5 s. What was already moving before (a webcam bubble, a small video) stays masked.
 */
const MOVING_SCREEN_ON = 0.15;
const MOVING_SCREEN_OFF = 0.1;
/**
 * ...if it covers less than this, or most of it has been moving for MOVING_AREA_OLD seconds or more (a
 * playing video). A bigger area that only just started moving is the scrolling itself.
 */
const MOVING_AREA_MAX = Math.round(SIG_N * 0.1);
const MOVING_AREA_OLD = 5;
/**
 * Motion that never covers MOVING_SCREEN_MOST of the screen and goes on for more than SCROLL_MAX seconds
 * is a playing video or an animation, not scrolling: it is masked again, so the rest of the screen still
 * gets its screenshots. Motion that has covered MOVING_SCREEN_MOST (a page scroll, a full-screen video)
 * keeps being compared until it covers less than MOVING_SCREEN_MOST_OFF, with a screenshot every MAX_GAP,
 * but for at most MAX_GAP seconds after it last covered MOVING_SCREEN_MOST: a big video that started
 * during the scroll would otherwise keep everything compared (and unsettled) for as long as it plays.
 */
const MOVING_SCREEN_MOST = 0.4;
const MOVING_SCREEN_MOST_OFF = 0.25;
const SCROLL_MAX = 10;
/** A screen that never stops changing is still kept after this many seconds of continuous change. */
const MAX_GAP = 8;

/** Grey-level thumbnail of a frame. */
export type Signature = Uint8ClampedArray;

export interface Change {
  /** Changed pixels (outside moving areas). */
  pixels: number;
  /** Worth a screenshot: something bigger than a mouse pointer changed, or the whole screen shifted. */
  significant: boolean;
  /** A new screen (page, dialog) rather than an edit within one. */
  big: boolean;
  /** For an edit within the screen: where it is (regions bigger than a pointer). */
  regions: Region[];
}

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
  pixels: number;
}

const changed = new Uint8Array(SIG_N);
const stack = new Int32Array(SIG_N);

function markChanges(a: Signature, b: Signature, ignore?: Uint8Array) {
  changed.fill(0);
  let pixels = 0;
  let total = 0;
  let counted = 0;
  for (let i = 0; i < SIG_N; i++) {
    if (ignore && ignore[i]) continue;
    const d = Math.abs(a[i] - b[i]);
    counted++;
    total += d;
    if (d > PIXEL_DELTA) {
      changed[i] = 1;
      pixels++;
    }
  }
  return { pixels, mean: counted >= SIG_N / 4 ? total / counted : 0 };
}

/**
 * Group the marked pixels into regions. Pixels up to 2 apart sideways (the letters of a word) or 1 apart
 * vertically belong to the same region.
 */
function groupRegions(): Region[] {
  const out: Region[] = [];
  for (let seed = 0; seed < SIG_N; seed++) {
    if (changed[seed] !== 1) continue;
    changed[seed] = 2;
    stack[0] = seed;
    let top = 1;
    let minX = SIG_W;
    let maxX = -1;
    let minY = SIG_H;
    let maxY = -1;
    let n = 0;
    while (top > 0) {
      const p = stack[--top];
      const x = p % SIG_W;
      const y = (p - x) / SIG_W;
      n++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(SIG_H - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 2); xx <= Math.min(SIG_W - 1, x + 2); xx++) {
          const q = yy * SIG_W + xx;
          if (changed[q] === 1) {
            changed[q] = 2;
            stack[top++] = q;
          }
        }
      }
    }
    out.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, pixels: n });
  }
  return out;
}

/** The regions that differ between two signatures (for tests and tuning). */
export function changedRegions(a: Signature, b: Signature, ignore?: Uint8Array): Region[] {
  markChanges(a, b, ignore);
  return groupRegions();
}

/**
 * How two signatures differ. Counts *locally* changed pixels rather than averaging the whole frame (on
 * mostly-white app UIs an average hides text typed into a field), then ignores changes no bigger than a
 * mouse pointer.
 */
export function compareSignatures(a: Signature, b: Signature, ignore?: Uint8Array): Change {
  const { pixels, mean } = markChanges(a, b, ignore);
  if (pixels >= BIG_PIXELS || mean >= MEAN_SHIFT) return { pixels, significant: true, big: true, regions: [] };
  if (pixels < MIN_REGION_PIXELS) return { pixels, significant: false, big: false, regions: [] };
  const regions = groupRegions().filter((r) => r.pixels >= MIN_REGION_PIXELS && (r.w > POINTER_W || r.h > POINTER_H));
  return { pixels, significant: regions.length > 0, big: false, regions };
}

/** Did anything change between two signatures in or right next to these regions? */
function changedNear(a: Signature, b: Signature, regions: Region[], ignore?: Uint8Array): boolean {
  let n = 0;
  for (const r of regions) {
    for (let y = Math.max(0, r.y - 2); y <= Math.min(SIG_H - 1, r.y + r.h + 1); y++) {
      for (let x = Math.max(0, r.x - 3); x <= Math.min(SIG_W - 1, r.x + r.w + 2); x++) {
        const i = y * SIG_W + x;
        if (!(ignore && ignore[i]) && Math.abs(a[i] - b[i]) > PIXEL_DELTA && ++n >= 2) return true;
      }
    }
  }
  return false;
}

const queue = new Int32Array(SIG_N);

/**
 * Keep only the background motion in a mask (a webcam bubble, a playing video), not the start of a scroll:
 * clear every connected area that covers MOVING_AREA_MAX pixels or more, unless most of it had been moving
 * for MOVING_AREA_OLD seconds at time `t`. With `onlyOld`, small areas must pass that test too. Returns the
 * pixels left.
 */
function keepBackgroundMotion(mask: Uint8Array, movingFrom: Float64Array, t: number, onlyOld = false): number {
  let left = 0;
  let tail = 0;
  const visit = (q: number) => {
    if (mask[q] === 1) {
      mask[q] = 2;
      queue[tail++] = q;
    }
  };
  for (let seed = 0; seed < SIG_N; seed++) {
    if (mask[seed] !== 1) continue;
    tail = 0;
    visit(seed);
    for (let head = 0; head < tail; head++) {
      const p = queue[head];
      const x = p % SIG_W;
      if (x > 0) visit(p - 1);
      if (x < SIG_W - 1) visit(p + 1);
      if (p >= SIG_W) visit(p - SIG_W);
      if (p < SIG_N - SIG_W) visit(p + SIG_W);
    }
    let old = 0;
    const small = tail < MOVING_AREA_MAX && !onlyOld;
    if (!small) for (let i = 0; i < tail; i++) if (t - movingFrom[queue[i]] >= MOVING_AREA_OLD) old++;
    const keep = small || old * 2 >= tail;
    for (let i = 0; i < tail; i++) mask[queue[i]] = keep ? 3 : 0;
    if (keep) left += tail;
  }
  for (let i = 0; i < SIG_N; i++) if (mask[i] === 3) mask[i] = 1;
  return left;
}

const POPCOUNT = Uint8Array.from({ length: 256 }, (_, v) => {
  let n = 0;
  for (let b = v; b; b >>= 1) n += b & 1;
  return n;
});

export interface Decision {
  /** Keep the frame just sampled. */
  keep: boolean;
  /** First keep the previous sample: the final state of a screen that is being left. */
  keepPrevious: boolean;
  /** How much each kept frame changed from the one before it (bigger = more important). */
  score: number;
  previousScore: number;
}

/**
 * Decides which sampled frames are key screenshots. Pure logic on signatures, so it is unit-tested.
 * - The first frame is kept.
 * - A screen that differs from the last kept frame is kept once it has *settled*, which skips
 *   half-loaded pages and every-keystroke duplicates. A new screen has settled when nothing bigger than
 *   the pointer changed since the previous sample; an edit (typing) when nothing changed next to it.
 * - When a new screen starts appearing, the previous sample is kept first if it held edits that never
 *   settled on their own (text typed, then Enter): the final state of the screen being left.
 * - Areas that keep moving (a video, a webcam bubble, a spinner) are ignored so the rest can settle.
 * - A screen that changes continuously (scrolling, a full-screen video) is still kept every MAX_GAP
 *   seconds of continuous change.
 */
export class KeyFrameDetector {
  private kept: Signature | null = null;
  private prev: Signature | null = null;
  private prevKept = false;
  private prevVsKept: Change | null = null;
  private changingSince: number | null = null;
  private wholeScreenMoving = false;
  private wholeScreenSince = 0;
  /** This whole-screen motion has covered MOVING_SCREEN_MOST at some point, last at mostT. */
  private wholeScreenMost = false;
  private mostT = 0;
  /** The mask of the last masked sample, then (once everything is compared) only its background motion. */
  private before = new Uint8Array(SIG_N);
  private beforeCount = -1;
  private beforeT = 0;
  private history = new Uint16Array(SIG_N);
  private raw = new Uint8Array(SIG_N);
  private tmp = new Uint8Array(SIG_N);
  private moving = new Uint8Array(SIG_N);
  /** When each moving pixel started moving (Infinity when it isn't). */
  private movingFrom = new Float64Array(SIG_N).fill(Infinity);
  private live = new Uint8Array(SIG_N);

  /** `flush` (end of recording) keeps any unsaved change without waiting for it to settle. */
  push(sig: Signature, t: number, flush = false): Decision {
    const out: Decision = { keep: false, keepPrevious: false, score: 0, previousScore: 0 };
    if (!this.kept || !this.prev) {
      this.kept = this.prev = sig;
      this.prevKept = true;
      return { ...out, keep: true, score: SIG_N };
    }

    const ignore = this.updateMoving(this.prev, sig, t);
    const vsPrev = compareSignatures(this.prev, sig, ignore);
    let vsKept = compareSignatures(this.kept, sig, ignore);

    if (vsPrev.big && !this.prevKept && this.prevVsKept?.significant && !this.prevVsKept.big) {
      out.keepPrevious = true;
      out.previousScore = this.prevVsKept.pixels;
      this.kept = this.prev;
      vsKept = vsPrev;
      this.changingSince = null; // the new screen's change starts now, not when the typing began
    }

    if (!vsKept.significant) this.changingSince = null;
    else this.changingSince ??= t;

    const settled = vsKept.big ? !vsPrev.significant : !changedNear(this.prev, sig, vsKept.regions, ignore);
    const keep =
      vsKept.significant &&
      (settled || flush || (this.changingSince !== null && t - this.changingSince >= MAX_GAP));
    if (keep) {
      out.keep = true;
      out.score = vsKept.pixels;
      this.kept = sig;
      this.changingSince = null;
    }
    this.prevVsKept = keep ? null : vsKept;
    this.prevKept = keep;
    this.prev = sig;
    return out;
  }

  /**
   * Track which pixels keep changing. Returns the mask of pixels to leave out of comparisons (grown by a
   * pixel so their flickering edges are left out too). While much of the screen is moving (scrolling),
   * only what was already moving before is left out, and wherever that has moved to (a video that is
   * part of the page) once the scrolling itself has stopped moving there.
   */
  private updateMoving(prev: Signature, cur: Signature, t: number): Uint8Array | undefined {
    const { history, raw, tmp, moving } = this;
    for (let i = 0; i < SIG_N; i++) {
      const h = ((history[i] << 1) | (Math.abs(prev[i] - cur[i]) > PIXEL_DELTA ? 1 : 0)) & 0xffff;
      history[i] = h;
      raw[i] = POPCOUNT[h & 0xff] + POPCOUNT[h >> 8] >= MOVING_HITS ? 1 : 0;
    }
    for (let i = 0; i < SIG_N; i++) {
      const x = i % SIG_W;
      tmp[i] = raw[i] | (x > 0 ? raw[i - 1] : 0) | (x < SIG_W - 1 ? raw[i + 1] : 0);
    }
    const { movingFrom } = this;
    let count = 0;
    for (let i = 0; i < SIG_N; i++) {
      moving[i] = tmp[i] | (i >= SIG_W ? tmp[i - SIG_W] : 0) | (i < SIG_N - SIG_W ? tmp[i + SIG_W] : 0);
      if (!moving[i]) movingFrom[i] = Infinity;
      else if (movingFrom[i] === Infinity) movingFrom[i] = t;
      count += moving[i];
    }
    const share = count / SIG_N;
    if (!this.wholeScreenMoving && share >= MOVING_SCREEN_ON) {
      this.wholeScreenMoving = true;
      this.wholeScreenSince = t;
      this.wholeScreenMost = false;
    } else if (this.wholeScreenMoving && share < MOVING_SCREEN_OFF) this.wholeScreenMoving = false;
    if (this.wholeScreenMoving && share >= MOVING_SCREEN_MOST) {
      this.wholeScreenMost = true;
      this.mostT = t;
    }
    const compareAll =
      this.wholeScreenMoving &&
      (this.wholeScreenMost && t - this.mostT <= MAX_GAP
        ? share >= MOVING_SCREEN_MOST_OFF
        : t - this.wholeScreenSince <= SCROLL_MAX);
    if (!compareAll) {
      this.before.set(moving);
      this.beforeCount = -1;
      this.beforeT = t;
      return count === 0 ? undefined : moving;
    }
    if (this.beforeCount < 0) this.beforeCount = keepBackgroundMotion(this.before, movingFrom, this.beforeT);
    // Moving areas now that are mostly old background motion: a video where the page scrolled it to.
    const live = this.live;
    live.set(moving);
    if (keepBackgroundMotion(live, movingFrom, this.beforeT, true) === 0) return this.beforeCount > 0 ? this.before : undefined;
    // ...but not what only started moving with the scroll and has stopped changing (a list right next to
    // the video), so it is compared as soon as it stops.
    for (let i = 0; i < SIG_N; i++) raw[i] = history[i] & 3 ? 1 : 0;
    for (let i = 0; i < SIG_N; i++) {
      const x = i % SIG_W;
      tmp[i] = raw[i] | (x > 0 ? raw[i - 1] : 0) | (x < SIG_W - 1 ? raw[i + 1] : 0);
    }
    for (let i = 0; i < SIG_N; i++) {
      if (!live[i] || this.beforeT - movingFrom[i] >= MOVING_AREA_OLD) continue;
      if (!(tmp[i] | (i >= SIG_W ? tmp[i - SIG_W] : 0) | (i < SIG_N - SIG_W ? tmp[i + SIG_W] : 0))) live[i] = 0;
    }
    for (let i = 0; i < SIG_N; i++) live[i] |= this.before[i];
    return live;
  }
}

type Source = HTMLVideoElement | HTMLCanvasElement;
const sizeOf = (s: Source) => (s instanceof HTMLVideoElement ? [s.videoWidth, s.videoHeight] : [s.width, s.height]);

export class FrameSampler {
  private sigCanvas = document.createElement("canvas");
  /** The current sample at screenshot size, and the previous one (kept when it was the final state of a screen). */
  private cur = document.createElement("canvas");
  private prev = document.createElement("canvas");
  private prevT = 0;
  private detector = new KeyFrameDetector();
  frames: Frame[] = [];

  constructor() {
    this.sigCanvas.width = SIG_W;
    this.sigCanvas.height = SIG_H;
  }

  private signature(): Signature {
    const sctx = this.sigCanvas.getContext("2d", { willReadFrequently: true })!;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(this.cur, 0, 0, SIG_W, SIG_H);
    const px = sctx.getImageData(0, 0, SIG_W, SIG_H).data;
    const sig = new Uint8ClampedArray(SIG_N);
    for (let i = 0; i < SIG_N; i++) sig[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) | 0;
    return sig;
  }

  /**
   * Look at the current frame of `source` and keep it if it shows a new, settled screen. `flush` (end of
   * recording) keeps any unsaved change without waiting for it to settle. Returns true if a frame was kept.
   */
  sample(source: Source, t: number, flush = false): boolean {
    const [vw, vh] = sizeOf(source);
    if (!vw || !vh) return false;

    const scale = Math.min(1, MAX_W / vw);
    const w = Math.round(vw * scale);
    const h = Math.round(vh * scale);
    if (this.cur.width !== w || this.cur.height !== h) {
      this.cur.width = w;
      this.cur.height = h;
    }
    const ctx = this.cur.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, w, h);

    const d = this.detector.push(this.signature(), t, flush);
    if (d.keepPrevious) this.frames.push({ t: this.prevT, dataUrl: this.prev.toDataURL("image/jpeg", 0.72), score: d.previousScore });
    if (d.keep) this.frames.push({ t, dataUrl: this.cur.toDataURL("image/jpeg", 0.72), score: d.score });

    [this.cur, this.prev] = [this.prev, this.cur];
    this.prevT = t;
    return d.keep || d.keepPrevious;
  }
}

/**
 * Pick at most `max` frames: always the first and the last, then the ones that changed the screen most
 * (new pages and dialogs before small edits), returned in time order. Frames without scores are spread
 * evenly instead.
 */
export function pickFrames(frames: Frame[], max = 24): Frame[] {
  if (frames.length <= max) return frames;
  const inner = frames.slice(1, -1);
  let chosen: Frame[];
  if (inner.some((f) => f.score !== undefined)) {
    chosen = inner
      .map((f, i) => ({ f, i }))
      .sort((a, b) => (b.f.score ?? 0) - (a.f.score ?? 0) || a.i - b.i)
      .slice(0, max - 2)
      .sort((a, b) => a.i - b.i)
      .map(({ f }) => f);
  } else {
    chosen = [];
    for (let k = 1; k < max - 1; k++) chosen.push(frames[Math.round((k * (frames.length - 1)) / (max - 1))]);
  }
  return [frames[0], ...chosen, frames[frames.length - 1]];
}

/** Re-encode a frame smaller, to keep the AI request under serverless body limits. */
export async function shrinkFrame(f: Frame, maxW: number, quality: number): Promise<Frame> {
  const img = new Image();
  img.src = f.dataUrl;
  await img.decode();
  const scale = Math.min(1, maxW / img.naturalWidth);
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return { t: f.t, dataUrl: c.toDataURL("image/jpeg", quality) };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * A steady tick for sampling a live recording. While you record another tab, this one is in the
 * background, where Chrome slows main-thread timers to once a second; a Worker's timer keeps its pace.
 * Falls back to a normal timer if a Worker can't start. Returns a function that stops the ticks.
 */
export function startTicker(ms: number, onTick: () => void): () => void {
  let fallback: ReturnType<typeof setInterval> | undefined;
  const fallBackToTimer = () => {
    if (fallback === undefined) fallback = setInterval(onTick, ms);
  };
  let worker: Worker | null = null;
  let url = "";
  try {
    url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms});`], { type: "text/javascript" }));
    worker = new Worker(url);
    worker.onmessage = () => onTick();
    worker.onerror = () => {
      worker?.terminate();
      fallBackToTimer();
    };
  } catch {
    fallBackToTimer();
  }
  return () => {
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
    clearInterval(fallback);
  };
}

/** Sample key frames from an uploaded video file by seeking through it. */
export async function sampleVideoFile(file: File, onProgress: (p: number) => void): Promise<Frame[]> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  try {
    await new Promise<void>((res, rej) => {
      video.onloadeddata = () => res();
      video.onerror = () => rej(new AppError("videoFormat"));
    });
    // Some recorders (e.g. MediaRecorder webm) report Infinity until we seek to the end.
    if (!isFinite(video.duration)) {
      video.currentTime = 1e9;
      await new Promise((r) => (video.onseeked = r));
    }
    const duration = isFinite(video.duration) ? video.duration : 60;
    // Same pace as a live recording: often enough to see a screen settle (two similar samples in a row)
    // and to catch a menu that is open for only a second.
    const step = 0.5;
    const sampler = new FrameSampler();
    const seek = async (t: number) => {
      video.currentTime = Math.min(t, Math.max(0, duration - 0.05));
      await new Promise((r) => (video.onseeked = r));
    };

    for (let t = Math.min(0.2, duration); t <= duration; t += step) {
      await seek(t);
      sampler.sample(video, t);
      onProgress(Math.min(1, t / duration));
    }
    // Always end on the final screen.
    await seek(duration);
    sampler.sample(video, duration, true);
    return sampler.frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}
