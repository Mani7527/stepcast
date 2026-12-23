"use client";
// Turns a guide into an MP4 in the browser: a title card, then each screenshot with a slow zoom to its
// highlight, captions, and an optional AI voice-over. Rendered frame by frame with WebCodecs, so it runs faster
// than real time, doesn't need the tab to stay in front, and the video never leaves the computer.

import { send } from "./api";
import { AppError } from "./errors";
import { plainText, segments } from "./format";
import { langProps } from "./languages";
import type { Guide, Step } from "./types";
import { cleanHighlight } from "./validate";

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 30;
const PANEL = 168;
const FONT = '"Atkinson Hyperlegible Next", "Noto Sans", system-ui, sans-serif';

/** What the voice reads for a step. */
export const narration = (s: Pick<Step, "title" | "description" | "tip">) =>
  [s.title, s.description, s.tip ?? ""].map((t) => plainText(t).trim()).filter(Boolean).map((t) => (/[.!?。।؟]$/.test(t) ? t : `${t}.`)).join(" ");

/** Seconds a step stays on screen: its voice-over plus a breath, or a comfortable reading time. */
export function sceneSeconds(text: string, voiceSeconds: number | null): number {
  if (voiceSeconds !== null) return Math.max(2.5, voiceSeconds + 0.7);
  return Math.max(3.5, 1.5 + speechLength(text) / 15);
}

/** Most text to read in one request, about 35 seconds. More takes the AI too long, and outgrows Vercel's 4.5 MB answers. */
const MAX_SPEECH = 600;
/** Text length for the ear and the eye: a Japanese, Chinese or Korean character takes about three times as long as a letter. */
const speechLength = (s: string) =>
  s.length + 2 * (s.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0);

/** More seconds than any voice needs. Digits and signs take it much longer than letters: "4242" is four words. */
export const longestSpeech = (text: string) =>
  10 + (2 * speechLength(text)) / 15 + (text.match(/[^\p{L}\p{M}\s]/gu)?.length ?? 0);

/** What the voice reads, in pieces it can manage: split between sentences, or between words in an endless one. */
export function speechPieces(text: string): string[] {
  const pieces: string[] = [];
  let piece = "";
  for (const s of segments(text, "sentence")) {
    for (const part of speechLength(s) > MAX_SPEECH ? segments(s, "word") : [s]) {
      if (piece && speechLength(piece + part) > MAX_SPEECH) {
        pieces.push(piece.trim());
        piece = "";
      }
      piece += part;
    }
  }
  return [...pieces, piece.trim()].filter(Boolean);
}

/** Break text into lines no wider than `max`: between words, and inside one that is wider than a line, like a file name. */
export function wrapLines(text: string, max: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of segments(text, "word").flatMap((w) => (measure(w) > max ? segments(w, "grapheme") : [w]))) {
    // A comma or a space may stick out a little.
    if (line.trim() && measure(line + w) > (/^[\s\p{P}]+$/u.test(w) ? 1.04 : 1) * max) {
      lines.push(line.trim());
      line = w;
    } else line += w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

interface Scene {
  n: number | null;
  title: string[];
  body: string[];
  image: HTMLImageElement | null;
  at: { x: number; y: number } | null;
  seconds: number;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function draw(ctx: Ctx, s: Scene, t: number, rtl: boolean) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
  const edge = rtl ? WIDTH - 56 : 56;
  ctx.fillStyle = "#0a2a25";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (s.n === null) {
    ctx.fillStyle = "#fff";
    ctx.font = `700 60px ${FONT}`;
    const top = HEIGHT / 2 - s.title.length * 36 - s.body.length * 20;
    s.title.forEach((l, i) => ctx.fillText(l, edge + (rtl ? -40 : 40), top + 60 + i * 72));
    ctx.fillStyle = "#b9d3cb";
    ctx.font = `400 30px ${FONT}`;
    s.body.forEach((l, i) => ctx.fillText(l, edge + (rtl ? -40 : 40), top + 90 + s.title.length * 72 + i * 42));
    return;
  }

  // Screenshot, fitted above the caption panel; zooms towards the highlight, clipped to its own frame.
  const areaH = HEIGHT - PANEL - 24;
  if (s.image) {
    const k = Math.min((WIDTH - 80) / s.image.naturalWidth, (areaH - 16) / s.image.naturalHeight);
    const w = s.image.naturalWidth * k;
    const h = s.image.naturalHeight * k;
    const x = (WIDTH - w) / 2;
    const y = 24 + (areaH - 16 - h) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.clip();
    if (s.at) {
      const z = 1 + 0.45 * ease((t - 0.7) / 1.2);
      const px = x + (s.at.x / 100) * w;
      const py = y + (s.at.y / 100) * h;
      // Scaling around the highlight itself keeps the image covering its frame at every zoom level.
      ctx.translate(px, py);
      ctx.scale(z, z);
      ctx.translate(-px, -py);
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(s.image, x, y, w, h);
    if (s.at && t > 0.5) {
      const px = x + (s.at.x / 100) * w;
      const py = y + (s.at.y / 100) * h;
      const r = 26 + 34 * (1 - ease((t - 0.5) / 0.5));
      ctx.globalAlpha = ease((t - 0.5) / 0.3);
      ctx.lineWidth = 11;
      ctx.strokeStyle = "rgba(232,65,47,.28)";
      ctx.beginPath();
      ctx.arc(px, py, r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#e8412f";
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Captions: the title stays; a long description is shown two lines at a time.
  const top = HEIGHT - PANEL;
  const cx = rtl ? edge - 24 : edge + 24;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx, top + 28, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0a2a25";
  ctx.font = `700 24px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(String(s.n), cx, top + 36.5);
  ctx.textAlign = "start";
  const tx = rtl ? edge - 70 : edge + 70;
  ctx.fillStyle = "#fff";
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(s.title[0] ?? "", tx, top + 38);
  const pages = Math.max(1, Math.ceil(s.body.length / 2));
  const page = Math.min(pages - 1, Math.floor((t / s.seconds) * pages));
  ctx.fillStyle = "#c9dfd8";
  ctx.font = `400 24px ${FONT}`;
  s.body.slice(page * 2, page * 2 + 2).forEach((l, i) => ctx.fillText(l, tx, top + 80 + i * 34));
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img, () => null);
}

/** Whether this browser can encode video at all (Chrome, Edge, Safari 16.4+, Firefox 130+ on desktop). */
export const canMakeVideo = () => typeof VideoEncoder !== "undefined" && typeof OffscreenCanvas !== "undefined";

/** What it is doing now: names in the "video" part of the dictionaries. */
export type VideoStage = "starting" | "recording" | "making";

export interface VideoOptions {
  guide: Guide;
  /** AI voice name, or null for captions only. */
  voice: string | null;
  onProgress: (stage: VideoStage, fraction: number) => void;
  signal: AbortSignal;
}

/** Voice-overs made so far, so trying again, or exporting after a small edit, only records what is new. */
const recorded = new Map<string, Blob>();

async function voiceOver(text: string, { voice, signal }: VideoOptions, decoder: BaseAudioContext): Promise<AudioBuffer> {
  const key = `${voice}\n${text}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const wav = recorded.get(key) ?? (await (await send("POST", "/api/voice", { text, voice }, { signal })).blob());
      const sound = await decoder.decodeAudioData(await wav.arrayBuffer());
      recorded.set(key, wav); // only now, because an answer that isn't sound mustn't come back at every new try
      return sound;
    } catch (e) {
      // 502: the voice models are overloaded, which usually passes. Anything else won't change by asking again.
      if (!(e instanceof AppError) || e.status !== 502 || attempt === 3) throw e;
    }
    await new Promise((r) => {
      setTimeout(r, attempt * 2500);
      signal.addEventListener("abort", r, { once: true }); // then the next request fails at once
    });
  }
}

/** Pieces of speech as one recording, with a short pause in between. */
function joinAudio(parts: AudioBuffer[]): AudioBuffer | undefined {
  if (parts.length < 2) return parts[0];
  const pause = 0.15 * 48000;
  const length = parts.reduce((n, p) => n + p.length + pause, -pause);
  const all = new AudioBuffer({ length, sampleRate: 48000, numberOfChannels: 1 });
  let at = 0;
  for (const p of parts) {
    all.copyToChannel(p.getChannelData(0), 0, at);
    at += p.length + pause;
  }
  return all;
}

/** Every step's voice-over, fetched a few at a time. A step without words has none. */
async function fetchVoices(o: VideoOptions): Promise<(AudioBuffer | undefined)[]> {
  const decoder = new OfflineAudioContext(1, 1, 48000);
  const steps = o.guide.steps.map((s) => speechPieces(narration(s)));
  const parts: AudioBuffer[][] = steps.map(() => []);
  const jobs = steps.flatMap((pieces, step) => pieces.map((text, i) => ({ step, i, text })));
  let next = 0;
  let done = 0;
  let ended = false; // one failed, or Cancel: start nothing new, and report nothing more
  const worker = async () => {
    while (!ended && next < jobs.length) {
      const { step, i, text } = jobs[next++];
      parts[step][i] = await voiceOver(text, o, decoder);
      if (!ended) o.onProgress("recording", ++done / jobs.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]).finally(() => (ended = true));
  return parts.map(joinAudio);
}

export async function makeVideo(o: VideoOptions): Promise<Blob> {
  const mb = await import("mediabunny");
  const { guide, signal } = o;
  const voices = o.voice ? await fetchVoices(o) : [];
  const rtl = langProps(guide.lang).dir === "rtl";
  await document.fonts.ready;

  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const wrap = (text: string, font: string, max: number) => {
    ctx.font = `${font} ${FONT}`;
    return wrapLines(plainText(text), max, (s) => ctx.measureText(s).width);
  };
  const scenes: Scene[] = [
    {
      n: null,
      title: wrap(guide.title, "700 60px", WIDTH - 200).slice(0, 4),
      body: wrap(guide.summary, "400 30px", WIDTH - 200).slice(0, 4),
      image: null,
      at: null,
      seconds: 3.5,
    },
  ];
  for (const [i, s] of guide.steps.entries()) {
    const title = wrap(s.title, "700 30px", WIDTH - 200);
    scenes.push({
      n: i + 1,
      title: [title.length > 1 ? `${title[0]}…` : (title[0] ?? "")],
      body: [s.description, s.tip && `💡 ${s.tip}`].flatMap((text) => (text ? wrap(text, "400 24px", WIDTH - 200) : [])),
      image: s.image ? await loadImage(s.image) : null,
      at: cleanHighlight(s.highlight),
      seconds: sceneSeconds(narration(s), voices[i]?.duration ?? null),
    });
  }

  const format = new mb.Mp4OutputFormat({ fastStart: "in-memory" });
  const size = { width: WIDTH, height: HEIGHT };
  const videoCodec = await mb.getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), size);
  if (!videoCodec) throw new AppError("cantMakeVideo");
  const audioCodec = o.voice
    ? await mb.getFirstEncodableAudioCodec(format.getSupportedAudioCodecs(), { numberOfChannels: 1, sampleRate: 48000 })
    : null;
  if (o.voice && !audioCodec) throw new AppError("cantAddSound");

  const target = new mb.BufferTarget();
  const output = new mb.Output({ format, target });
  const video = new mb.CanvasSource(canvas, { codec: videoCodec, bitrate: 3_000_000 });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio = audioCodec ? new mb.AudioBufferSource({ codec: audioCodec, bitrate: 96_000 }) : null;
  if (audio) output.addAudioTrack(audio);

  try {
    await output.start();
    const counts = scenes.map((s) => Math.round(s.seconds * FPS));
    const total = counts.reduce((a, b) => a + b, 0);
    let frame = 0;
    for (const [i, s] of scenes.entries()) {
      if (audio) {
        // One buffer per scene, padded with silence to exactly the scene's length, so sound and picture can't drift.
        const buf = new AudioBuffer({ length: (counts[i] / FPS) * 48000, sampleRate: 48000, numberOfChannels: 1 });
        const voice = i > 0 ? voices[i - 1] : undefined;
        if (voice) buf.copyToChannel(voice.getChannelData(0).slice(0, buf.length - 4800), 0, 4800);
        await audio.add(buf);
      }
      for (let f = 0; f < counts[i]; f++, frame++) {
        if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
        draw(ctx, s, f / FPS, rtl);
        await video.add(frame / FPS, 1 / FPS);
        if (frame % 15 === 0) o.onProgress("making", frame / total);
      }
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  return new Blob([target.buffer!], { type: "video/mp4" });
}
