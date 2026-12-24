import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyCoverings, byPicture, fingerprint, flagExposed, forget, type Made, remember, type Target, withPublic } from "@/lib/hiding";
import { covers, sameSpot } from "@/lib/redact";
import type { Flag, Work } from "@/lib/types";

const box = (x: number, y: number, w = 10, h = 10) => ({ x, y, w, h });
const flag = (image: string, area = box(10, 10), what = "email"): Flag => ({ image, area, what });
/** Two steps with picture A, one with B; C is only among the screenshots to choose from. */
const work = (flags: Flag[]): Work => ({
  guide: {
    title: "T",
    summary: "",
    transcript: "",
    createdAt: "",
    steps: ["A", "A", "B", null].map((image, i) => ({ id: String(i), title: "", description: "", image })),
  },
  frames: ["A", "B", "C"].map((dataUrl, t) => ({ t, dataUrl })),
  flags,
});
const images = (w: Work) => [w.guide.steps.map((s) => s.image), w.frames.map((f) => f.dataUrl)];
/** As the editor does it, with "A" becoming "A*". */
function hide(w: Work, targets: Target[]) {
  const made: Made = new Map([...byPicture(targets)].map(([image, items]) => [image, { to: `${image}*`, items }]));
  remember(made);
  return applyCoverings(w, made);
}

let stored: Map<string, string>;
let full: boolean;
beforeEach(() => {
  stored = new Map();
  full = false;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem(k: string, v: string) {
      if (full) throw new DOMException("quota", "QuotaExceededError");
      stored.set(k, v);
    },
  });
});

describe("areas", () => {
  it("count as covered when nearly all of them is", () => {
    expect(covers(box(9, 9, 12, 12), box(10, 10))).toBe(true);
    expect(covers(box(10.5, 10), box(10, 10))).toBe(true); // a drag that starts a little late
    expect(covers(box(15, 10), box(10, 10))).toBe(false);
    expect(covers(box(50, 50), box(10, 10))).toBe(false);
  });
  it("are the same spot when about half of the second is in the first", () => {
    expect(sameSpot(box(12, 12), box(10, 10))).toBe(true);
    expect(sameSpot(box(10, 10), box(19, 10))).toBe(false);
    expect(sameSpot(box(10, 10, 4, 4), box(9, 9))).toBe(false); // the rest of it can still be seen
  });
});

describe("hiding", () => {
  it("reaches every step that uses the picture, and the screenshots to choose from", () => {
    const after = hide(work([flag("A"), flag("C")]), [flag("A"), flag("C")]);
    expect(images(after)).toEqual([["A*", "A*", "B", null], ["A*", "B", "C*"]]);
    expect(after.flags).toEqual([]);
  });

  it("leaves what wasn't covered marked, on the new picture", () => {
    const phone = flag("A", box(60, 60), "phone");
    const after = hide(work([flag("A"), phone, flag("B")]), [{ image: "A", area: box(9, 9, 12, 12), what: "" }]);
    expect(after.flags).toEqual([{ ...phone, image: "A*" }, flag("B")]);
  });

  it("isn't a change to the guide when no step uses the picture", () => {
    const before = work([flag("C")]);
    expect(hide(before, [flag("C")]).guide).toBe(before.guide);
    expect(hide(before, [flag("A")]).guide).not.toBe(before.guide);
  });
});

describe("taking it back", () => {
  it("points out what can be seen again, also what was hidden in two goes", () => {
    const start = work([flag("A")]);
    const once = hide(start, [flag("A")]);
    hide(once, [{ image: "A*", area: box(60, 60), what: "" }]); // "A**"
    expect(flagExposed(once).flags).toEqual([{ image: "A*", area: box(60, 60), what: "", undone: true }]);
    // Back to the very start: the AI's own mark is there again, and isn't doubled.
    expect(flagExposed(start).flags).toEqual([flag("A"), { image: "A", area: box(60, 60), what: "", undone: true }]);
  });

  it("also points out what was hidden and taken back before something else was hidden there", () => {
    const start = work([]);
    hide(start, [{ image: "A", area: box(10, 10), what: "" }]);
    hide(start, [{ image: "A", area: box(60, 60), what: "" }]);
    expect(flagExposed(start).flags.map((f) => f.area.x)).toEqual([10, 60]);
  });

  it("also points out a big area with one of the AI's marks in it", () => {
    const start = work([flag("A", box(30, 30, 5, 5))]);
    hide(start, [{ image: "A", area: box(10, 10, 60, 60), what: "" }]);
    expect(flagExposed(start).flags).toHaveLength(2);
  });

  it("also points out an area that one of the AI's marks covers only half of", () => {
    const start = work([flag("A", box(10, 10, 10, 6))]);
    hide(start, [{ image: "A", area: box(10, 10), what: "" }]);
    expect(flagExposed(start).flags).toEqual([...start.flags, { image: "A", area: box(10, 10), what: "", undone: true }]);
  });

  it("ends when covering a picture gave back an earlier one", () => {
    const items = [{ image: "", area: box(10, 10), what: "" }];
    remember(new Map([["A", { to: "B", items }], ["B", { to: "A", items }]]));
    expect(flagExposed(work([])).flags.map((f) => f.image)).toEqual(["A", "B"]);
  });

  it("changes nothing when everything is still hidden", () => {
    const after = hide(work([flag("A")]), [flag("A")]);
    expect(flagExposed(after)).toBe(after);
  });

  it("lets go of the mark once the spot is covered again, even if not to the last pixel", () => {
    const again = work([{ image: "A", area: box(10, 10), what: "", undone: true }]);
    expect(hide(again, [{ image: "A", area: box(13, 13, 7, 7), what: "" }]).flags).toEqual([]);
    // The AI's own mark stays until it really is covered.
    expect(hide(work([flag("A")]), [{ image: "A", area: box(13, 13, 7, 7), what: "" }]).flags).toHaveLength(1);
  });
});

describe("what this browser remembers of it", () => {
  const known = () => JSON.parse(stored.get("stepcast:hidden") ?? "[]") as [string, { to: string; items: object[] }][];
  const pointed = (w: Work) => flagExposed(w).flags.map((f) => f.image);

  it("is never the picture, only enough to know it by", () => {
    hide(work([]), [{ image: "A", area: box(10, 10), what: "email" }]);
    expect(known()).toEqual([[fingerprint("A"), { to: fingerprint("A*"), items: [{ area: box(10, 10), what: "email" }] }]]);
    const picture = `data:image/jpeg;base64,${"abcd".repeat(1000)}`;
    expect(fingerprint(picture).length).toBeLessThan(25);
    // One letter anywhere makes it another one, and so do two that change places.
    const others = [0, 30, 2000, picture.length - 1].map((i) => `${picture.slice(0, i)}X${picture.slice(i + 1)}`);
    const swapped = `${picture.slice(0, -2)}dc`;
    expect(new Set([picture, swapped, ...others].map(fingerprint)).size).toBe(6);
  });

  it("ends for a picture that the author says can stay visible", () => {
    hide(work([]), [flag("A"), flag("B")]);
    forget(["A", "C"]);
    expect(pointed(work([]))).toEqual(["B"]);
  });

  it("doesn't grow when the same spot is hidden and taken back again and again", () => {
    for (let n = 0; n < 5; n++) hide(work([]), [flag("A")]);
    expect(known()[0][1].items).toHaveLength(1);
  });

  it("is about the last 500 pictures", () => {
    remember(new Map(Array.from({ length: 510 }, (_, i) => [`${i}`, { to: `${i}*`, items: [flag(`${i}`)] }])));
    hide(work([]), [flag("A")]);
    expect(known()).toHaveLength(500);
    expect(known().at(-1)![0]).toBe(fingerprint("A"));
  });

  it("lasts until the page is closed when the browser refuses to store it", () => {
    full = true;
    hide(work([]), [flag("A")]);
    expect(stored.size).toBe(0);
    expect(pointed(work([]))).toEqual(["A"]);
    full = false;
    hide(work([]), [flag("B")]);
    expect(known()).toHaveLength(2);
  });

  it("is nothing when something else was stored there", () => {
    for (const odd of ["{", "null", "{}", '["x", null, ["A"], ["A", {"to": "B"}]]']) {
      stored.set("stepcast:hidden", odd);
      expect(pointed(work([]))).toEqual([]);
    }
  });
});

it("puts the public version in place of the one here, and points out what was hidden here and shows there", () => {
  const here = hide(work([flag("B")]), [flag("A")]);
  const theirs = work([]);
  const both = withPublic(here, { ...theirs, frames: [{ t: 0, dataUrl: "A" }, { t: 1, dataUrl: "D" }, { t: 2, dataUrl: "B" }] });
  expect(both.guide).toBe(theirs.guide);
  expect(both.frames.map((f) => f.dataUrl)).toEqual(["A*", "B", "C", "A", "D"]);
  expect(both.flags).toEqual([flag("B"), { ...flag("A"), undone: true }]);
});
