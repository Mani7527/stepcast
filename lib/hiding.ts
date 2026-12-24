// What hiding private details does to a guide in progress. Pictures are told apart by their data URL, so hiding
// something in one reaches every step that uses it, and the screenshots there are to choose from.

import { covers, sameSpot } from "./redact";
import type { Flag, Work } from "./types";

/** Something to hide, in one picture. */
export type Target = Pick<Flag, "image" | "area" | "what">;

/** For each picture that something is hidden in: the picture that takes its place, and what is gone from it. */
export type Made = Map<string, { to: string; items: Target[] }>;

/** Targets per picture. */
export function byPicture(targets: Target[]): Map<string, Target[]> {
  const out = new Map<string, Target[]>();
  for (const t of targets) out.set(t.image, [...(out.get(t.image) ?? []), t]);
  return out;
}

/** The work with new pictures in place of the ones that something was hidden in. */
export function applyCoverings(work: Work, made: Made): Work {
  const swap = (image: string) => made.get(image)?.to ?? image;
  const touched = work.guide.steps.some((s) => s.image !== null && made.has(s.image));
  return {
    // The same object when no step changed: a published guide then has nothing new to publish.
    guide: touched
      ? { ...work.guide, steps: work.guide.steps.map((s) => (s.image && made.has(s.image) ? { ...s, image: swap(s.image) } : s)) }
      : work.guide,
    frames: work.frames.map((f) => (made.has(f.dataUrl) ? { ...f, dataUrl: swap(f.dataUrl) } : f)),
    // What is hidden now is dealt with. For something hidden before and taken back, a new attempt at the same spot will do.
    flags: work.flags.flatMap((f) => {
      const m = made.get(f.image);
      if (!m) return [f];
      const done = m.items.some((i) => (f.undone ? sameSpot : covers)(i.area, f.area));
      return done ? [] : [{ ...f, image: m.to }];
    }),
  };
}

// What was hidden in this browser, in any tab. The picture from before can come back: with Undo, with the public version,
// or in another tab that still has it open. It is known by its fingerprint only. The picture itself would keep in this
// browser what somebody wanted to get rid of.

type Coverings = Map<string, { to: string; items: Pick<Flag, "area" | "what">[] }>;

const STORED = "stepcast:hidden";
/** The last pictures that something was hidden in. Each takes up about 150 bytes. */
const MAX_COVERED = 500;
/** What this browser refused to store. Then only this page knows. */
let unsaved: Coverings | null = null;

function readCoverings(): Coverings {
  if (unsaved) return unsaved;
  try {
    const v = JSON.parse(localStorage.getItem(STORED) || "[]");
    return new Map(v.filter((e: [string, { items?: unknown }]) => Array.isArray(e?.[1]?.items)));
  } catch {
    return new Map();
  }
}

function saveCoverings(coverings: Coverings) {
  try {
    localStorage.setItem(STORED, JSON.stringify([...coverings].slice(-MAX_COVERED)));
    unsaved = null;
  } catch {
    unsaved = coverings;
  }
}

/** Its length and two numbers that every character changes. That two pictures share all three is as good as impossible. */
export function fingerprint(image: string): string {
  let a = 1;
  let b = 2;
  for (let i = 0; i < image.length; i++) {
    const c = image.charCodeAt(i);
    a = Math.imul(a ^ c, 0x9e3779b1);
    b = Math.imul(b ^ c, 0x5f356495);
  }
  return [image.length, a >>> 0, b >>> 0].map((n) => n.toString(36)).join("-");
}

/** What can be seen in a picture that was hidden in the ones made from it. */
function exposed(print: string, coverings: Coverings) {
  const out: Pick<Flag, "area" | "what">[] = [];
  // The limit is for the day when covering a picture gives back exactly an earlier one: this would go round for ever.
  for (let m = coverings.get(print); m && out.length < 1000; m = coverings.get(m.to)) out.push(...m.items);
  return out;
}

/** Keep what was hidden just now, next to what was hidden from the same picture before and taken back. */
export function remember(made: Made) {
  const coverings = readCoverings();
  for (const [image, { to, items }] of made) {
    if (to === image) continue;
    const print = fingerprint(image);
    const all = [...exposed(print, coverings), ...items.map(({ area, what }) => ({ area, what }))];
    const once = new Map(all.map((i) => [JSON.stringify(i.area), i])); // hidden, taken back, and hidden again
    coverings.delete(print); // so that it is among the last ones again
    coverings.set(print, { to: fingerprint(to), items: [...once.values()] });
  }
  saveCoverings(coverings);
}

/** The author says that what was hidden in these pictures can stay visible. */
export function forget(images: string[]) {
  const coverings = readCoverings();
  const known = images.filter((image) => coverings.delete(fingerprint(image)));
  if (known.length > 0) saveCoverings(coverings);
}

/** Points out what was hidden and can be seen here. The same object when there is nothing new to point out. */
export function flagExposed(work: Work): Work {
  const coverings = readCoverings();
  if (coverings.size === 0) return work;
  const images = new Set([...work.guide.steps.flatMap((s) => s.image ?? []), ...work.frames.map((f) => f.dataUrl)]);
  const missing: Flag[] = [];
  for (const image of images) {
    for (const { area, what } of exposed(fingerprint(image), coverings)) {
      // A smaller mark inside it isn't enough: hiding that one would leave the rest in view.
      const known = [...work.flags, ...missing].some((f) => f.image === image && covers(f.area, area));
      if (!known) missing.push({ image, area, what, undone: true });
    }
  }
  return missing.length > 0 ? { ...work, flags: [...work.flags, ...missing] } : work;
}

/** The public version of a guide in place of the one in `work`, with the screenshots of both to choose from. */
export function withPublic(work: Work, { guide, frames }: Work): Work {
  const have = new Set(work.frames.map((f) => f.dataUrl));
  return flagExposed({ ...work, guide, frames: [...work.frames, ...frames.filter((f) => !have.has(f.dataUrl))] });
}
