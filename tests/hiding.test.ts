import { describe, expect, it } from "vitest";
import { applyCoverings, byPicture, type Coverings, flagExposed, remember, type Target } from "@/lib/hiding";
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
function hide(w: Work, targets: Target[], done: Coverings = new Map()) {
  const made: Coverings = new Map([...byPicture(targets)].map(([image, items]) => [image, { to: `${image}*`, items }]));
  remember(made, done);
  return applyCoverings(w, made);
}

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
    const done: Coverings = new Map();
    const start = work([flag("A")]);
    const once = hide(start, [flag("A")], done);
    hide(once, [{ image: "A*", area: box(60, 60), what: "" }], done); // "A**"
    expect(flagExposed(once, done).flags).toEqual([{ image: "A*", area: box(60, 60), what: "", undone: true }]);
    // Back to the very start: the AI's own mark is there again, and isn't doubled.
    expect(flagExposed(start, done).flags).toEqual([flag("A"), { image: "A", area: box(60, 60), what: "", undone: true }]);
  });

  it("also points out what was hidden and taken back before something else was hidden there", () => {
    const done: Coverings = new Map();
    const start = work([]);
    hide(start, [{ image: "A", area: box(10, 10), what: "" }], done);
    hide(start, [{ image: "A", area: box(60, 60), what: "" }], done);
    expect(flagExposed(start, done).flags.map((f) => f.area.x)).toEqual([10, 60]);
  });

  it("also points out a big area with one of the AI's marks in it", () => {
    const done: Coverings = new Map();
    const start = work([flag("A", box(30, 30, 5, 5))]);
    hide(start, [{ image: "A", area: box(10, 10, 60, 60), what: "" }], done);
    expect(flagExposed(start, done).flags).toHaveLength(2);
  });

  it("also points out an area that one of the AI's marks covers only half of", () => {
    const done: Coverings = new Map();
    const start = work([flag("A", box(10, 10, 10, 6))]);
    hide(start, [{ image: "A", area: box(10, 10), what: "" }], done);
    expect(flagExposed(start, done).flags).toEqual([...start.flags, { image: "A", area: box(10, 10), what: "", undone: true }]);
  });

  it("ends when covering a picture gave back an earlier one", () => {
    const items = [{ image: "A", area: box(10, 10), what: "" }];
    const done: Coverings = new Map([
      ["A", { to: "B", items }],
      ["B", { to: "A", items }],
    ]);
    expect(flagExposed(work([]), done).flags.map((f) => f.image)).toEqual(["A", "B"]);
  });

  it("changes nothing when everything is still hidden", () => {
    const done: Coverings = new Map();
    const after = hide(work([flag("A")]), [flag("A")], done);
    expect(flagExposed(after, done)).toBe(after);
  });

  it("lets go of the mark once the spot is covered again, even if not to the last pixel", () => {
    const again = work([{ image: "A", area: box(10, 10), what: "", undone: true }]);
    expect(hide(again, [{ image: "A", area: box(13, 13, 7, 7), what: "" }]).flags).toEqual([]);
    // The AI's own mark stays until it really is covered.
    expect(hide(work([flag("A")]), [{ image: "A", area: box(13, 13, 7, 7), what: "" }]).flags).toHaveLength(1);
  });
});
