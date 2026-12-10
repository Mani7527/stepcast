"use client";
// Browser-side capture helpers: turn a live screen stream or an uploaded video
// into a small set of "key" screenshots (only when the screen visibly changes).

import type { Frame } from "./types";

const SIG_W = 160;
const SIG_H = 90;
const MAX_W = 1280;

/** A thumbnail pixel whose grey level moved more than this counts as changed. */
const PIXEL_DELTA = 28;
/**
 * The screen "changed" when at least this many thumbnail pixels changed. At 160x90 a typed word or a
 * new button is ~20-80 pixels, while the mouse cursor or a blinking caret is under ~8.
 */
const MIN_CHANGED_PIXELS = 16;
/** Keep a changed screen after this long even if it never settles (e.g. a video playing). */
const MAX_GAP = 8;

/** Grey-level thumbnail of the current video frame. */
export type Signature = Uint8ClampedArray;

/**
 * Did the screen change between two thumbnails? Counts *locally* changed pixels instead of
 * averaging over the whole frame: on mostly-white app UIs an average hides real changes such as
 * text typed into a field or a new button appearing.
 */
export function screenChanged(a: Signature, b: Signature): boolean {
  let changed = 0;
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    total += d;
    if (d > PIXEL_DELTA && ++changed >= MIN_CHANGED_PIXELS) return true;
  }
  return total / a.length >= 6; // global shifts (fades, dark mode) with no sharp pixels
}

/**
 * Decide whether to keep a sampled frame.
 * - The first frame and forced frames are always kept.
 * - A screen that differs from the last kept frame is kept once it has *settled* (looks the same
 *   as the previous sample), so we skip half-loaded pages and every-keystroke duplicates.
 * - A screen that keeps moving (video, animation) is still kept every MAX_GAP seconds.
 */
export function shouldKeep(opts: {
  force: boolean;
  changedVsKept: boolean;
  changedVsPrev: boolean;
  sinceKept: number;
}): boolean {
  if (opts.force) return true;
  if (!opts.changedVsKept) return false;
  return !opts.changedVsPrev || opts.sinceKept >= MAX_GAP;
}

export class FrameSampler {
  private sigCanvas = document.createElement("canvas");
  private bigCanvas = document.createElement("canvas");
  private keptSig: Signature | null = null;
  private prevSig: Signature | null = null;
  private lastKeptAt = -Infinity;
  frames: Frame[] = [];

  constructor() {
    this.sigCanvas.width = SIG_W;
    this.sigCanvas.height = SIG_H;
  }

  private signature(video: HTMLVideoElement): Signature {
    const sctx = this.sigCanvas.getContext("2d", { willReadFrequently: true })!;
    sctx.drawImage(video, 0, 0, SIG_W, SIG_H);
    const px = sctx.getImageData(0, 0, SIG_W, SIG_H).data;
    const sig = new Uint8ClampedArray(SIG_W * SIG_H);
    for (let i = 0; i < sig.length; i++) {
      sig[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) | 0;
    }
    return sig;
  }

  /**
   * Look at the current video frame and keep it if it shows a new, settled screen.
   * `flush` (end of recording) keeps any unsaved change without waiting for it to settle.
   * Returns true if the frame was kept.
   */
  sample(video: HTMLVideoElement, t: number, force = false, flush = false): boolean {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return false;

    const sig = this.signature(video);
    const changedVsKept = !this.keptSig || screenChanged(sig, this.keptSig);
    const changedVsPrev = !this.prevSig || screenChanged(sig, this.prevSig);
    this.prevSig = sig;

    const keep =
      shouldKeep({ force: force || this.frames.length === 0, changedVsKept, changedVsPrev, sinceKept: t - this.lastKeptAt }) ||
      (flush && changedVsKept);
    if (!keep) return false;

    const scale = Math.min(1, MAX_W / vw);
    this.bigCanvas.width = Math.round(vw * scale);
    this.bigCanvas.height = Math.round(vh * scale);
    const bctx = this.bigCanvas.getContext("2d")!;
    bctx.drawImage(video, 0, 0, this.bigCanvas.width, this.bigCanvas.height);
    this.frames.push({ t, dataUrl: this.bigCanvas.toDataURL("image/jpeg", 0.72) });
    this.keptSig = sig;
    this.lastKeptAt = t;
    return true;
  }
}

/** Pick at most `max` frames, spread evenly, always keeping the first and last. */
export function pickFrames(frames: Frame[], max = 24): Frame[] {
  if (frames.length <= max) return frames;
  const out: Frame[] = [];
  for (let i = 0; i < max; i++) out.push(frames[Math.round((i * (frames.length - 1)) / (max - 1))]);
  return out;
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
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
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
      video.onerror = () => rej(new Error("This video format can't be read by your browser."));
    });
    // Some recorders (e.g. MediaRecorder webm) report Infinity until we seek to the end.
    if (!isFinite(video.duration)) {
      video.currentTime = 1e9;
      await new Promise((r) => (video.onseeked = r));
    }
    const duration = isFinite(video.duration) ? video.duration : 60;
    // Sample often enough to see a screen settle (two similar samples in a row).
    const step = duration <= 120 ? 0.5 : duration <= 300 ? 1 : 2;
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
    sampler.sample(video, duration, false, true);
    return sampler.frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}
