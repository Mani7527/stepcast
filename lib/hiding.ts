// What hiding private details does to a guide in progress. Pictures are told apart by their data URL, so hiding
// something in one reaches every step that uses it, and the screenshots there are to choose from.

import { type Area, covers, sameSpot, shared } from "./redact";
import type { Flag, Work } from "./types";

/** Something to hide, in one picture. */
export type Target = Pick<Flag, "image" | "area" | "what">;

/** For each picture that something is hidden in: the picture that takes its place, and what is gone from it. */
export type Made = Map<string, { to: string; items: Target[] }>;

/** Targets per picture. */
export function byPicture<T extends Target>(targets: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const t of targets) out.set(t.image, [...(out.get(t.image) ?? []), t]);
  return out;
}

/**
 * Whether a mark is dealt with, when `items` are hidden and `before` was already. For something hidden before and taken back,
 * a new attempt at the same spot will do.
 */
const settles = (flag: Flag, items: Target[], before: Area[]) =>
  covers([...before, ...items.map((i) => i.area)], flag.area) || (flag.undone && items.some((i) => sameSpot(i.area, flag.area)));

/** The work with new pictures in place of the ones that something was hidden in. */
export function applyCoverings(work: Work, made: Made): Work {
  const swap = (image: string) => made.get(image)?.to ?? image;
  const shots = readShots();
  const before = new Map([...made.keys()].map((image) => [image, coveredIn(image, shots)]));
  const touched = work.guide.steps.some((s) => s.image !== null && made.has(s.image));
  return {
    // The same object when no step changed: a published guide then has nothing new to publish.
    guide: touched
      ? { ...work.guide, steps: work.guide.steps.map((s) => (s.image && made.has(s.image) ? { ...s, image: swap(s.image) } : s)) }
      : work.guide,
    frames: work.frames.map((f) => (made.has(f.dataUrl) ? { ...f, dataUrl: swap(f.dataUrl) } : f)),
    flags: work.flags.flatMap((f) => {
      const m = made.get(f.image);
      if (!m) return [f];
      return settles(f, m.items, before.get(f.image)!) ? [] : [{ ...f, image: m.to }];
    }),
  };
}

// What was hidden in this browser, in any tab. A picture that still shows it can come back: with Undo, with the public
// version, or in another tab. So the browser remembers, for each screenshot, which pictures there have been of it, what is
// covered in each, and what should be. It knows a picture by its fingerprint only. The picture itself would keep in this
// browser what somebody wanted to get rid of.

type Detail = Pick<Flag, "area" | "what">;

/** One screenshot: as it was recorded, with something hidden, or made smaller for its link. */
interface Shot {
  /** Its pictures by fingerprint, with the areas that are covered in each. */
  pictures: Record<string, Area[]>;
  /** What the author wants to be covered in all of them. */
  hidden: Detail[];
}

const STORED = "stepcast:hidden";
/** The last screenshots that something was hidden in, or that were made smaller. Each takes up about 300 bytes. */
const MAX_SHOTS = 1000;
/** What this browser refused to store. Then only this page knows. */
let unsaved: Shot[] | null = null;

function readShots(): Shot[] {
  if (unsaved) return unsaved;
  try {
    const v = JSON.parse(localStorage.getItem(STORED) || "[]");
    return v.filter((s: Partial<Shot> | null) => s?.pictures && Array.isArray(s.hidden));
  } catch {
    return [];
  }
}

function saveShots(shots: Shot[]) {
  try {
    localStorage.setItem(STORED, JSON.stringify(shots.slice(-MAX_SHOTS)));
    unsaved = null;
  } catch {
    unsaved = shots;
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

/** What is covered in a picture, as far as this browser knows. */
function coveredIn(image: string, shots: Shot[]): Area[] {
  const print = fingerprint(image);
  return shots.find((s) => s.pictures[print])?.pictures[print] ?? [];
}

/** What should be covered in a picture, and can be seen there. */
function exposed(image: string, shots: Shot[]): Detail[] {
  const print = fingerprint(image);
  const shot = shots.find((s) => s.pictures[print]);
  return shot ? shot.hidden.filter((d) => !covers(shot.pictures[print], d.area)) : [];
}

/**
 * Keep what was hidden just now. `flags` are the marks that the author had in view: a new attempt takes the place of the
 * one before it. With no `items`, `to` is only one more picture of the same screenshot.
 */
export function remember(made: Made, flags: Flag[]) {
  let shots = readShots();
  const alike = (a: Area, b: Area) => covers([a], b) && covers([b], a);
  for (const [image, { to, items }] of made) {
    if (to === image) continue;
    const [before, after] = [fingerprint(image), fingerprint(to)];
    const known = shots.filter(({ pictures }) => pictures[before] || pictures[after]);
    const pictures: Shot["pictures"] = Object.assign({ [before]: [] }, ...known.map((s) => s.pictures));
    pictures[after] = [...pictures[before], ...items.map((i) => i.area)];
    const done = flags.filter((f) => f.image === image && settles(f, items, pictures[before]));
    const all = known.flatMap((s) => s.hidden);
    const gone = all.filter((d) => [...items, ...done].some((r) => alike(r.area, d.area)));
    const hidden = [...all.filter((d) => !gone.includes(d)), ...items.map(({ area, what }) => ({ area, what }))];
    // A part of what goes can be covered here already, and be known only with the whole: that is how another tab hid it.
    const lost = gone.filter((d) => !covers(hidden.map((h) => h.area), d.area));
    const part = (area: Area) => lost.some((d) => shared(area, d.area) > 0) && !hidden.some((d) => covers([d.area], area));
    hidden.unshift(...pictures[before].filter(part).map((area) => ({ area, what: "" })));
    shots = [...shots.filter((s) => !known.includes(s)), { pictures, hidden }]; // the last one again
  }
  saveShots(shots);
}

/** What "They're fine" made this browser forget, for each mark it was said of. Undo can take that back. */
const letGo = new WeakMap<Flag, Detail[]>();

/** The author looked at these marks and says that what is there can stay visible. */
export function forget(flags: Flag[]) {
  const shots = readShots();
  const fine = flags.flatMap((f) => {
    const there = exposed(f.image, shots).filter((d) => covers([f.area], d.area));
    letGo.set(f, there);
    return there;
  });
  if (fine.length > 0) saveShots(shots.map((s) => ({ ...s, hidden: s.hidden.filter((d) => !fine.includes(d)) })));
}

/** These marks are there again after Undo. If the author had said that they are fine, that isn't so any more. */
export function recall(flags: Flag[]) {
  const again = flags.filter((f) => letGo.get(f)?.length);
  if (again.length === 0) return;
  const shots = readShots();
  for (const f of again) {
    const hidden = shots.find((s) => s.pictures[fingerprint(f.image)])?.hidden;
    hidden?.push(...letGo.get(f)!.filter((d) => !hidden.includes(d)));
    letGo.delete(f);
  }
  saveShots(shots);
}

/** Points out what was hidden and can be seen here. The same object when there is nothing new to point out. */
export function flagExposed(work: Work): Work {
  const shots = readShots();
  if (shots.length === 0) return work;
  const images = new Set([...work.guide.steps.flatMap((s) => s.image ?? []), ...work.frames.map((f) => f.dataUrl)]);
  const missing: Flag[] = [];
  for (const image of images) {
    for (const { area, what } of exposed(image, shots)) {
      // A smaller mark inside it isn't enough: hiding that one would leave the rest in view.
      const known = [...work.flags, ...missing].some((f) => f.image === image && covers([f.area], area));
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
