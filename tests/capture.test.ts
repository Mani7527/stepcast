import { describe, expect, it } from "vitest";
import { pickFrames, screenChanged, shouldKeep } from "@/lib/capture";

const W = 160;
const H = 90;
const blank = () => new Uint8ClampedArray(W * H).fill(255);
/** Paint a dark rectangle (in thumbnail pixels) onto a copy of `sig`. */
function paint(sig: Uint8ClampedArray, x: number, y: number, w: number, h: number, grey = 150) {
  const out = sig.slice();
  for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) out[r * W + c] = grey;
  return out;
}

describe("screenChanged", () => {
  it("ignores identical screens and compression noise", () => {
    const a = blank();
    const noisy = a.map((v, i) => v - (i % 4));
    expect(screenChanged(a, a.slice())).toBe(false);
    expect(screenChanged(a, noisy)).toBe(false);
  });
  it("ignores the mouse cursor moving (a few pixels)", () => {
    expect(screenChanged(blank(), paint(blank(), 80, 40, 2, 3, 120))).toBe(false);
  });
  it("detects a word typed into a field on a white page (the case the old average missed)", () => {
    // ~120x16 px of text at 1280x720 is ~15x2 px in the thumbnail.
    expect(screenChanged(blank(), paint(blank(), 10, 30, 15, 2, 180))).toBe(true);
  });
  it("detects a whole-screen shift such as a fade or dark mode", () => {
    const a = blank();
    expect(screenChanged(a, a.map((v) => v - 10))).toBe(true);
  });
});

describe("shouldKeep", () => {
  const base = { force: false, changedVsKept: true, changedVsPrev: false, sinceKept: 1 };
  it("keeps forced frames", () => expect(shouldKeep({ ...base, force: true, changedVsKept: false })).toBe(true));
  it("skips unchanged screens", () => expect(shouldKeep({ ...base, changedVsKept: false })).toBe(false));
  it("keeps a new screen once it has settled", () => expect(shouldKeep(base)).toBe(true));
  it("waits while the screen is still changing", () => expect(shouldKeep({ ...base, changedVsPrev: true })).toBe(false));
  it("still keeps a constantly moving screen every few seconds", () =>
    expect(shouldKeep({ ...base, changedVsPrev: true, sinceKept: 9 })).toBe(true));
});

describe("pickFrames", () => {
  const frames = Array.from({ length: 50 }, (_, i) => ({ t: i, dataUrl: `f${i}` }));
  it("returns everything when under the limit", () => {
    expect(pickFrames(frames.slice(0, 5), 24)).toHaveLength(5);
  });
  it("spreads picks evenly and keeps the first and last frame", () => {
    const picked = pickFrames(frames, 10);
    expect(picked).toHaveLength(10);
    expect(picked[0].t).toBe(0);
    expect(picked.at(-1)!.t).toBe(49);
    const ts = picked.map((f) => f.t);
    expect([...ts].sort((a, b) => a - b)).toEqual(ts);
  });
});
