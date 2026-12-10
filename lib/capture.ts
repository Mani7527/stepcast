"use client";
// Browser-side capture helpers: turn a live screen stream or an uploaded video
// into a small set of "key" screenshots (only when the screen visibly changes).

import type { Frame } from "./types";

const SIG_W = 48;
const SIG_H = 27;
const MAX_W = 1280;

/** Mean absolute grey-level difference that counts as "the screen changed". */
const CHANGE_THRESHOLD = 6;
/** Even if nothing changes, keep a frame at least this often (seconds). */
const MAX_GAP = 8;

export class FrameSampler {
  private sigCanvas = document.createElement("canvas");
  private bigCanvas = document.createElement("canvas");
  private lastSig: Uint8ClampedArray | null = null;
  private lastKeptAt = -Infinity;
  frames: Frame[] = [];

  constructor() {
    this.sigCanvas.width = SIG_W;
    this.sigCanvas.height = SIG_H;
  }

  /** Look at the current video frame; keep it if the screen changed. Returns true if kept. */
  sample(video: HTMLVideoElement, t: number, force = false): boolean {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return false;

    const sctx = this.sigCanvas.getContext("2d", { willReadFrequently: true })!;
    sctx.drawImage(video, 0, 0, SIG_W, SIG_H);
    const px = sctx.getImageData(0, 0, SIG_W, SIG_H).data;
    const sig = new Uint8ClampedArray(SIG_W * SIG_H);
    for (let i = 0; i < sig.length; i++) {
      sig[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) | 0;
    }

    let diff = Infinity;
    if (this.lastSig) {
      let sum = 0;
      for (let i = 0; i < sig.length; i++) sum += Math.abs(sig[i] - this.lastSig[i]);
      diff = sum / sig.length;
    }

    const keep = force || diff >= CHANGE_THRESHOLD || t - this.lastKeptAt >= MAX_GAP;
    if (!keep) return false;

    const scale = Math.min(1, MAX_W / vw);
    this.bigCanvas.width = Math.round(vw * scale);
    this.bigCanvas.height = Math.round(vh * scale);
    const bctx = this.bigCanvas.getContext("2d")!;
    bctx.drawImage(video, 0, 0, this.bigCanvas.width, this.bigCanvas.height);
    this.frames.push({ t, dataUrl: this.bigCanvas.toDataURL("image/jpeg", 0.72) });
    this.lastSig = sig;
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
    const step = duration > 300 ? 2 : 1;
    const sampler = new FrameSampler();

    for (let t = Math.min(0.2, duration); t <= duration; t += step) {
      video.currentTime = Math.min(t, Math.max(0, duration - 0.05));
      await new Promise((r) => (video.onseeked = r));
      sampler.sample(video, t, sampler.frames.length === 0);
      onProgress(Math.min(1, t / duration));
    }
    return sampler.frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}
