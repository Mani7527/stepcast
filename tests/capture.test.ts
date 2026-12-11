import { describe, expect, it } from "vitest";
import { compareSignatures, KeyFrameDetector, pickFrames, SIG_H, SIG_W, type Signature } from "@/lib/capture";

// Signatures are 320x180 grey thumbnails. At that size one pixel is ~4-6 CSS px of a 1280-1920 px wide
// screen: a mouse pointer is ~3x4 px, a typed 8-letter word ~10x2, a 40 px toggle ~7x4, a menu ~40x40.
const blank = (grey = 255) => new Uint8ClampedArray(SIG_W * SIG_H).fill(grey);
function paint(sig: Signature, x: number, y: number, w: number, h: number, grey = 120): Signature {
  const out = sig.slice();
  for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) out[r * SIG_W + c] = grey;
  return out;
}
/** A word of text: a run of 2 px "letters" with 1 px gaps (letters don't always touch at this size). */
function word(sig: Signature, x: number, y: number, letters: number): Signature {
  let out = sig;
  for (let i = 0; i < letters; i++) out = paint(out, x + i * 3, y, 2, 3, 90);
  return out;
}
const POINTER = (sig: Signature, x: number, y: number) => paint(paint(sig, x, y, 2, 4, 0), x, y + 1, 3, 2, 0);

const PAGE = paint(blank(), 0, 0, SIG_W, 12, 40); // a page with a dark header bar
const MENU = [0, 1, 2, 3, 4, 5].reduce((s, i) => word(s, 262, 16 + i * 6, 12), paint(PAGE, 258, 13, 44, 38, 235));
const FORM = word(paint(PAGE, 60, 40, 140, 8, 225), 64, 42, 0);
const OTHER = paint(paint(blank(), 0, 0, SIG_W, 12, 40), 20, 30, 280, 120, 200); // a different page

/** A repeatable pseudo-random number in [0, 1). */
const hash = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
/**
 * Lines of words of random length in a column `w` px wide at `x0`, starting `from` px below the header bar
 * and scrolled up by `offset` (every 9th line is blank, between paragraphs).
 */
function textColumn(sig: Signature, offset: number, x0: number, w: number, from = 0): Signature {
  const out = sig.slice();
  for (let y = 13; y < SIG_H; y++) {
    const dy = y - 13 + offset - from;
    const line = Math.floor(dy / 5);
    if (dy < 0 || dy - line * 5 >= 3 || line % 9 === 8) continue;
    for (let x = 0, n = 0; x < w; n++) {
      const letters = 2 + Math.floor(hash(line * 131 + n * 7) * 6);
      for (let i = 0; i < letters && x < w; i++, x += 3) out[y * SIG_W + x0 + x] = out[y * SIG_W + x0 + x + 1] = 70;
      x += 3 + 3 * Math.floor(hash(line * 17 + n * 3) * 2);
    }
  }
  return out;
}

describe("compareSignatures", () => {
  it("ignores identical screens and compression noise", () => {
    expect(compareSignatures(PAGE, PAGE.slice()).significant).toBe(false);
    expect(compareSignatures(PAGE, PAGE.map((v, i) => v - (i % 5))).significant).toBe(false);
  });

  it("ignores the mouse pointer moving, nudged a few pixels, or a blinking caret", () => {
    expect(compareSignatures(POINTER(PAGE, 100, 60), POINTER(PAGE, 200, 120)).significant).toBe(false);
    expect(compareSignatures(POINTER(PAGE, 100, 60), POINTER(PAGE, 103, 62)).significant).toBe(false);
    expect(compareSignatures(PAGE, paint(PAGE, 150, 80, 1, 5, 0)).significant).toBe(false);
  });

  it("detects a typed word, a flipped toggle and a new button, without calling them a new screen", () => {
    for (const after of [word(FORM, 64, 42, 6), paint(FORM, 230, 70, 7, 4, 90), paint(FORM, 60, 120, 28, 6, 60)]) {
      const c = compareSignatures(FORM, after);
      expect(c).toMatchObject({ significant: true, big: false });
    }
  });

  it("does not treat a checkbox tick on its own as a new screenshot (it is pointer-sized)", () => {
    expect(compareSignatures(FORM, paint(FORM, 60, 60, 4, 4, 60)).significant).toBe(false);
  });

  it("calls a page change or a whole-screen shift (fade, dark mode) a new screen", () => {
    expect(compareSignatures(PAGE, OTHER)).toMatchObject({ significant: true, big: true });
    expect(compareSignatures(PAGE, PAGE.map((v) => v - 10))).toMatchObject({ significant: true, big: true });
  });

  it("leaves out masked (moving) pixels", () => {
    const ignore = new Uint8Array(SIG_W * SIG_H);
    for (let r = 100; r < 160; r++) for (let c = 250; c < 310; c++) ignore[r * SIG_W + c] = 1;
    expect(compareSignatures(PAGE, paint(PAGE, 255, 105, 50, 50, 0), ignore).significant).toBe(false);
  });
});

type Screen = [label: string, sig: Signature];
/** Feed a timeline of screens to the detector every `step` seconds; returns "label@t" for each kept frame. */
function run(screenAt: (t: number, k: number) => Screen, end: number, step = 0.5, flush = true) {
  const d = new KeyFrameDetector();
  const kept: string[] = [];
  let prev: [string, number] | null = null;
  const times: number[] = [];
  for (let t = 0; t <= end + 1e-9; t += step) times.push(+t.toFixed(2));
  times.forEach((t, k) => {
    const [label, sig] = screenAt(t, k);
    const r = d.push(sig, t, flush && k === times.length - 1);
    if (r.keepPrevious && prev) kept.push(`${prev[0]}@${prev[1]}`);
    if (r.keep) kept.push(`${label}@${t}`);
    prev = [label, t];
  });
  return kept;
}

describe("KeyFrameDetector", () => {
  it("keeps the first frame and nothing more while the screen stays the same", () => {
    expect(run(() => ["page", PAGE], 10)).toEqual(["page@0"]);
  });

  it("waits for a new screen to settle, skipping the half-loaded state", () => {
    const half = paint(OTHER, 20, 30, 280, 60, 255);
    const kept = run((t) => (t < 3 ? ["page", PAGE] : t < 3.5 ? ["half", half] : ["other", OTHER]), 8);
    expect(kept).toEqual(["page@0", "other@4"]);
  });

  it("ignores the mouse pointer wandering over a still screen", () => {
    const kept = run((t, k) => ["page", POINTER(PAGE, 20 + ((k * 37) % 280), 20 + ((k * 23) % 150))], 20);
    expect(kept).toEqual(["page@0"]);
  });

  it("measures the long-change fallback from when the change began, not from the last screenshot", () => {
    // 12 s on one screen, then one unsettled sample: still half-loaded, so not a screenshot.
    const half = paint(OTHER, 20, 30, 280, 60, 255);
    const kept = run((t) => (t < 12 ? ["page", PAGE] : t < 12.5 ? ["half", half] : ["other", OTHER]), 16);
    expect(kept).toEqual(["page@0", "other@13"]);
  });

  it("still keeps a screen that never stops changing (scrolling) every 8 seconds of change", () => {
    // A page of text lines scrolling up 3 px per sample, all the way through.
    const scrolled = (offset: number) => {
      let out = PAGE;
      for (let line = 0; line < 120; line++) {
        const y = 14 + line * 5 - offset;
        if (y >= 13 && y <= SIG_H - 3) out = word(out, 8 + (line % 3) * 4, y, 90 + (line % 4) * 5);
      }
      return out;
    };
    const kept = run((t, k) => (t < 2 ? ["page", PAGE] : [`scroll${k}`, scrolled(k * 3)]), 20, 0.5, false);
    const times = kept.map((s) => +s.split("@")[1]);
    expect(times[0]).toBe(0);
    expect(times.slice(1)).toEqual([10, 18.5]);
  });

  /** A column of text lines about a quarter of the screen wide (x 112-200). */
  const column = (offset: number) => {
    const out = PAGE.slice();
    for (let line = 0; line < 80; line++) {
      const y = 14 + line * 5 - offset;
      if (y < 13 || y > SIG_H - 3) continue;
      const x0 = 112 + (line % 3) * 4;
      for (let i = 0; i < 22 + (line % 4) * 2; i++)
        for (let r = y; r < y + 3; r++) for (let c = 0; c < 2; c++) out[r * SIG_W + x0 + i * 3 + c] = 90;
    }
    return out;
  };

  it("keeps the scrolled-to view of a text column as soon as the scrolling stops", () => {
    // The column scrolls 3 px per sample for 5 s, is read for 2 s, then a link in it opens another page.
    const kept = run((t, k) => {
      if (t < 2) return ["top", column(0)];
      if (t <= 7) return [`scroll${k}`, column((k - 3) * 3)];
      return t < 9 ? ["view", column(33)] : ["linked", OTHER];
    }, 12);
    expect(kept).toEqual(["top@0", "view@7.5", "linked@9.5"]);
  });

  it("keeps ignoring a webcam bubble while a scrolled column is compared", () => {
    // The same scroll with a webcam bubble playing, and a menu open from 9 to 10 s.
    const bubble = (sig: Signature, k: number) => paint(sig, 270, 130, 40, 40, (k * 53) % 256);
    const kept = run((t, k) => {
      let screen: Screen;
      if (t < 2) screen = ["top", column(0)];
      else if (t <= 7) screen = [`scroll${k}`, column((k - 3) * 3)];
      else if (t >= 9 && t < 10) screen = ["menu", paint(column(33), 20, 13, 60, 50, 150)];
      else screen = t < 12 ? ["view", column(33)] : ["linked", OTHER];
      return [screen[0], bubble(screen[1], k)];
    }, 14);
    expect(kept).toEqual(["top@0", "view@7.5", "menu@9.5", "view@10.5", "linked@12.5"]);
  });

  it("keeps the scrolled-to view of a narrow column whose motion builds up slowly", () => {
    // A column 16% of the screen wide scrolls 3 px per sample for 9 s, is read for 1.5 s, then a menu opens.
    const col = (offset: number) => textColumn(PAGE, offset, 30, 51);
    const view = col(54);
    const kept = run((t) => {
      if (t < 3) return ["top", col(0)];
      if (t < 12) return ["scroll", col(Math.round((t - 3) * 6))];
      if (t < 13.5) return ["view", view];
      if (t < 15) return ["menu", paint(view, 91, 14, 60, 50, 150)];
      return t < 17 ? ["view2", view] : ["linked", OTHER];
    }, 20);
    expect(kept).toEqual(["top@0", "view@12.5", "menu@14", "view2@15.5", "linked@17.5"]);
  });

  it("keeps comparing a long page scroll after a picture at its top has scrolled by", () => {
    // A picture across the page, then a text column 35% of the screen wide; scrolled 4 px per sample for
    // 16 s; a link in the scrolled-to view is clicked 1.5 s after the scrolling stops.
    const picture = (sig: Signature, offset: number) => {
      const out = sig.slice();
      for (let y = 13; y < SIG_H && y - 13 + offset < 60; y++)
        for (let x = 0; x < SIG_W; x++) {
          const dy = y - 13 + offset;
          out[y * SIG_W + x] = 128 + Math.round(60 * Math.sin(x * 0.11 + dy * 0.07) + 40 * Math.sin(x * 0.37 - dy * 0.23));
        }
      return out;
    };
    const article = (offset: number) => textColumn(picture(PAGE, offset), offset, 104, 112, 66);
    const kept = run((t) => {
      if (t < 2) return ["top", article(0)];
      if (t < 18) return ["scroll", article(Math.round((t - 2) * 8))];
      return t < 19.5 ? ["view", article(128)] : ["linked", OTHER];
    }, 22);
    // One screenshot after 8 s of scrolling, then the view it stopped at.
    expect(kept).toEqual(["top@0", "scroll@10.5", "view@18.5", "linked@20"]);
  });

  it("treats a medium-sized area that keeps moving for over 10 s as a video, so later steps still get screenshots", () => {
    // A video covering 30% of the screen plays throughout; a menu is open from 16 to 18 s; a new page at 22 s.
    const video = (sig: Signature, k: number) => {
      const out = sig.slice();
      let seed = k * 7919;
      for (let r = SIG_H - 99; r < SIG_H; r++)
        for (let c = SIG_W - 176; c < SIG_W; c++) {
          seed = (seed * 1103515245 + 12345) >>> 0;
          out[r * SIG_W + c] = ((seed >>> 16) & 255) > 128 ? 30 + ((k * 37) % 60) : 200 - ((k * 53) % 80);
        }
      return out;
    };
    const menu = paint(PAGE, 20, 13, 60, 50, 150);
    const kept = run((t, k) => {
      const [label, sig] = t < 16 ? ["page", PAGE] : t < 18 ? ["menu", menu] : t < 22 ? ["page", PAGE] : ["other", OTHER];
      return [label, video(sig, k)];
    }, 30);
    // One fallback screenshot while it could still have been scrolling, then the steps as usual.
    expect(kept).toEqual(["page@0", "page@8.5", "menu@16.5", "page@18.5", "other@22.5"]);
  });

  it("keeps a playing video masked while the page around it scrolls", () => {
    // A video covering 12% of the screen plays throughout; the page scrolls under it from 12 to 14 s; a
    // menu is open from 17 to 18.5 s; a new page at 22 s.
    const video = (sig: Signature, k: number) => {
      const out = sig.slice();
      for (let r = 40; r < 102; r++)
        for (let c = 189; c < 300; c++) out[r * SIG_W + c] = Math.floor(hash(k * 7919 + r * 331 + c) * 255);
      return out;
    };
    const page = (offset: number) => textColumn(PAGE, offset, 10, 290);
    const kept = run((t, k) => {
      if (t >= 22) return ["other", OTHER];
      const offset = t < 12 ? 0 : t < 14 ? Math.round((t - 12) * 20) : 40;
      const label = t < 12 ? "page" : t < 14 ? "scroll" : t < 17 ? "view" : t < 18.5 ? "menu" : "view2";
      return [label, video(label === "menu" ? paint(page(offset), 20, 14, 60, 50, 150) : page(offset), k)];
    }, 26);
    expect(kept).toEqual(["page@0", "view@14.5", "menu@17.5", "view2@19", "other@22.5"]);
  });

  // A noise video covering 30% of the screen, with its top edge at `top`.
  const bigVideo = (sig: Signature, k: number, top: number) => {
    const out = sig.slice();
    for (let r = Math.max(13, top); r < Math.min(SIG_H, top + 108); r++)
      for (let c = 150; c < 310; c++) out[r * SIG_W + c] = Math.floor(hash(k * 7919 + r * 331 + c) * 255);
    return out;
  };

  it("masks a big playing video again once it has scrolled with the page", () => {
    // The video is part of the page and plays throughout. The page scrolls by 32 px from 14 to 18 s; menus
    // are open from 24 to 25.5 s and from 32 to 33.5 s; a new page at 40 s.
    const kept = run((t, k) => {
      if (t >= 40) return ["other", OTHER];
      const offset = t < 14 ? 0 : t < 18 ? Math.round((t - 14) * 8) : 32;
      const menu = (t >= 24 && t < 25.5) || (t >= 32 && t < 33.5);
      const label = t < 14 ? "page" : t < 18 ? "scroll" : menu ? "menu" : "view";
      const page = textColumn(PAGE, offset, 4, 140);
      return [label, bigVideo(menu ? paint(page, 20, 14, 60, 50, 150) : page, k, 60 - offset)];
    }, 44);
    expect(kept).toEqual(["page@0", "page@8.5", "view@19.5", "menu@24.5", "view@26", "menu@32.5", "view@34", "other@40.5"]);
  });

  it("compares a list right next to a playing video as soon as its scrolling stops", () => {
    // A video (13% of the screen) plays throughout; a list touching it scrolls from 20 to 26 s; a menu
    // opens in the list at 27 s for 1.5 s; a new page at 31 s.
    const video = (sig: Signature, k: number) => {
      const out = sig.slice();
      for (let r = 40; r < 110; r++)
        for (let c = 206; c < 316; c++) out[r * SIG_W + c] = Math.floor(hash(k * 7919 + r * 331 + c) * 255);
      return out;
    };
    const kept = run((t, k) => {
      if (t >= 31) return ["other", OTHER];
      const offset = t < 20 ? 0 : t < 26 ? Math.round((t - 20) * 6) : 36;
      const menu = t >= 27 && t < 28.5;
      const label = t < 20 ? "page" : t < 26 ? "scroll" : menu ? "menu" : "view";
      const list = textColumn(PAGE, offset, 166, 40);
      return [label, video(menu ? paint(list, 168, 50, 34, 40, 150) : list, k)];
    }, 34);
    expect(kept).toEqual(["page@0", "scroll@25.5", "menu@27", "view@29.5", "other@31.5"]);
  });

  it("stops comparing a big video that started just before a scroll, so later steps get screenshots", () => {
    // The video (fixed, not part of the page) starts at 8 s; the text beside it scrolls by 40 px from 13 to
    // 16 s; menus are open for 1.5 s at 28 and 36 s; a new page at 44 s.
    const kept = run((t, k) => {
      if (t >= 44) return ["other", OTHER];
      const offset = t < 13 ? 0 : t < 16 ? Math.round((t - 13) * 40 / 3) : 40;
      const menu = (t >= 28 && t < 29.5) || (t >= 36 && t < 37.5);
      const label = t < 13 ? "page" : t < 16 ? "scroll" : menu ? "menu" : "view";
      const page = textColumn(PAGE, offset, 10, 130);
      const shown = menu ? paint(page, 20, 14, 60, 50, 150) : page;
      return [label, t < 8 ? shown : bigVideo(shown, k, 40)];
    }, 48);
    // The menu at 28 s is missed: until 8 s after the scroll stops covering 40% of the screen, the video
    // can't be told apart from a long scroll. The one at 36 s and the new page are kept.
    expect(kept).toEqual(["page@0", "view@16", "view@24.5", "menu@36.5", "view@38", "other@44.5"]);
  });

  it("lets the rest of the screen settle while a webcam bubble keeps moving (a 1 s menu is kept)", () => {
    const bubble = (sig: Signature, k: number) => paint(sig, 270, 130, 40, 40, (k * 53) % 256);
    const kept = run((t, k) => {
      const [label, sig] = t < 5 ? ["page", PAGE] : t < 6 ? ["menu", MENU] : ["page2", OTHER];
      return [label, bubble(sig, k)];
    }, 10);
    expect(kept.map((s) => s.split("@")[0])).toEqual(["page", "menu", "page2"]);
  });

  it("stops making duplicates within a few seconds when a bubble moves only now and then", () => {
    // The bubble changes on every third sample, with still moments in between.
    const kept = run((t, k) => {
      const [label, sig] = t < 15 ? ["page", PAGE] : ["page2", OTHER];
      return [label, paint(sig, 270, 130, 40, 40, Math.floor(k / 3) % 2 ? 60 : 200)];
    }, 30);
    expect(kept.filter((s) => s.startsWith("page@")).length).toBeLessThanOrEqual(4);
    expect(kept.filter((s) => s.startsWith("page@") && +s.split("@")[1] > 8)).toEqual([]);
    expect(kept.filter((s) => s.startsWith("page2@"))).toHaveLength(1);
  });

  it("keeps the typed-in form when Enter is pressed before the typing ever settled", () => {
    // One more letter every 0.5 s until 6 s, then the next page appears.
    const kept = run((t) => {
      if (t < 2) return ["form", FORM];
      if (t <= 6) return [`typed${t}`, word(FORM, 64, 42, Math.round((t - 1.5) * 2))];
      return ["next", OTHER];
    }, 9);
    expect(kept).toEqual(["form@0", "typed6@6", "next@7"]);
  });

  it("restarts the long-change clock at the new screen, so a slow page after Enter isn't kept half-loaded", () => {
    // Typing from 2 s to 6 s, Enter at 6.5 s, then a page that fills in over 6 s (10 more rows each sample).
    const loading = (rows: number) => paint(paint(blank(), 0, 0, SIG_W, 12, 40), 20, 30, 280, rows, 200);
    const kept = run((t, k) => {
      if (t < 2) return ["form", FORM];
      if (t <= 6) return [`typed${t}`, word(FORM, 64, 42, Math.round((t - 1.5) * 2))];
      return k <= 24 ? [`loading${t}`, loading((k - 12) * 10)] : ["other", OTHER];
    }, 16);
    expect(kept).toEqual(["form@0", "typed6@6", "other@12.5"]);
  });

  it("keeps a menu that was open for under a second when an item in it is clicked", () => {
    const kept = run((t) => (t < 4 ? ["page", PAGE] : t < 4.5 ? ["menu", MENU] : ["next", OTHER]), 8);
    expect(kept).toEqual(["page@0", "menu@4", "next@5"]);
  });

  it("keeps an unsettled final change at the end of the recording", () => {
    expect(run((t) => (t < 4 ? ["page", PAGE] : ["other", OTHER]), 4)).toEqual(["page@0", "other@4"]);
  });
});

describe("pickFrames", () => {
  const frames = Array.from({ length: 50 }, (_, i) => ({ t: i, dataUrl: `f${i}` }));

  it("returns everything when under the limit", () => {
    expect(pickFrames(frames.slice(0, 5), 24)).toHaveLength(5);
  });

  it("keeps the first and last frame and the biggest changes, in time order", () => {
    const scored = frames.map((f, i) => ({ ...f, score: i % 10 === 5 ? 9000 : i }));
    const picked = pickFrames(scored, 8).map((f) => f.t);
    expect(picked).toEqual([0, 5, 15, 25, 35, 45, 48, 49]);
  });

  it("spreads frames evenly when they carry no scores", () => {
    const picked = pickFrames(frames, 10).map((f) => f.t);
    expect(picked).toHaveLength(10);
    expect(picked[0]).toBe(0);
    expect(picked.at(-1)).toBe(49);
    expect([...picked].sort((a, b) => a - b)).toEqual(picked);
  });
});
