// What hiding private details does to a guide in progress. Pictures are told apart by their data URL, so hiding
// something in one reaches every step that uses it, and the screenshots there are to choose from.

import { covers, sameSpot } from "./redact";
import type { Flag, Work } from "./types";

/** Something to hide, in one picture. */
export type Target = Pick<Flag, "image" | "area" | "what">;

/** For each picture something was hidden in: the picture that took its place, and what is gone from it. */
export type Coverings = Map<string, { to: string; items: Target[] }>;

/** Targets per picture. */
export function byPicture(targets: Target[]): Map<string, Target[]> {
  const out = new Map<string, Target[]>();
  for (const t of targets) out.set(t.image, [...(out.get(t.image) ?? []), t]);
  return out;
}

/** The work with new pictures in place of the ones that something was hidden in. */
export function applyCoverings(work: Work, made: Coverings): Work {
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

/** What can be seen in a picture that was hidden in the ones made from it. */
function exposed(image: string, coverings: Coverings): Target[] {
  const out: Target[] = [];
  // The limit is for the day when covering a picture gives back exactly an earlier one: this would go round for ever.
  for (let m = coverings.get(image); m && out.length < 1000; m = coverings.get(m.to)) out.push(...m.items);
  return out;
}

/** Keep what was hidden just now, next to what was hidden from the same picture before and taken back. */
export function remember(made: Coverings, coverings: Coverings) {
  for (const [image, { to, items }] of made) {
    if (to !== image) coverings.set(image, { to, items: [...exposed(image, coverings), ...items] });
  }
}

/** After Undo or Redo: point out again what was hidden and can now be seen. */
export function flagExposed(work: Work, coverings: Coverings): Work {
  const images = new Set([...work.guide.steps.flatMap((s) => s.image ?? []), ...work.frames.map((f) => f.dataUrl)]);
  const missing: Flag[] = [];
  for (const image of images) {
    for (const { area, what } of exposed(image, coverings)) {
      // A smaller mark inside it isn't enough: hiding that one would leave the rest in view.
      const known = [...work.flags, ...missing].some((f) => f.image === image && covers(f.area, area));
      if (!known) missing.push({ image, area, what, undone: true });
    }
  }
  return missing.length > 0 ? { ...work, flags: [...work.flags, ...missing] } : work;
}
