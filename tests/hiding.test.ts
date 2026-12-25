import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyCoverings, byPicture, fingerprint, flagExposed, forget, type Made, recall, remember, type Target, withPublic } from "@/lib/hiding";
import { type Area, covers, sameSpot } from "@/lib/redact";
import type { Flag, Work } from "@/lib/types";

const box = (x: number, y: number, w = 10, h = 10) => ({ x, y, w, h });
const at = (image: string, ...areas: Area[]): Target[] => areas.map((area) => ({ image, area, what: "" }));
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
/** As the editor does it, with "A" becoming "A*", or whatever `name` says. */
function hide(w: Work, targets: Target[], name = "*") {
  const made: Made = new Map([...byPicture(targets)].map(([image, items]) => [image, { to: `${image}${name}`, items }]));
  remember(made, w.flags);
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
    expect(covers([box(9, 9, 12, 12)], box(10, 10))).toBe(true);
    expect(covers([box(10.5, 10)], box(10, 10))).toBe(true); // a drag that starts a little late
    expect(covers([box(15, 10)], box(10, 10))).toBe(false);
    expect(covers([box(50, 50)], box(10, 10))).toBe(false);
    expect(covers([], box(10, 10))).toBe(false);
  });
  it("aren't covered while a line of text can be left over at a side", () => {
    const list = box(10, 10, 40, 80);
    const less = (x: number, y: number, right: number, below: number) => box(10 + x, 10 + y, 40 - x - right, 80 - y - below);
    for (const n of [0, 1, 2, 3]) {
      const at = (by: number) => [0, 1, 2, 3].map((i) => (i === n ? by : 0)) as [number, number, number, number];
      expect([covers([less(...at(1))], list), covers([less(...at(1.5))], list)]).toEqual([true, false]);
    }
  });
  it("are covered by several boxes together, unless there is room for a line of text between them", () => {
    const list = box(10, 10, 40, 80);
    const upTo = (y: number) => box(9, 9, 42, y - 9);
    const from = (y: number, x = 9) => box(x, y, 51 - x, 91 - y);
    expect(covers([upTo(80), from(80)], list)).toBe(true);
    expect(covers([from(79), upTo(80)], list)).toBe(true); // they overlap
    expect(covers([upTo(80), from(80.2)], list)).toBe(true);
    // Less than a strip along the edge may show, but small print could be read in it.
    expect(covers([upTo(80), from(80.8)], list)).toBe(false);
    expect(covers([box(9, 9, 21, 82), box(30.8, 9, 20.2, 82)], list)).toBe(false);
    expect(covers([upTo(89.2)], list)).toBe(true);
    expect(covers([upTo(80), from(82)], list)).toBe(false);
    expect(covers([upTo(80), from(80, 20)], list)).toBe(false); // the beginning of the last lines
    // Small boxes at the side of what is left don't make strips of it.
    const small = Array.from({ length: 18 }, (_, i) => box(9, 83.1 + i * 0.4, 3, 0.2));
    expect(covers([upTo(83), ...small, from(83, 30)], list)).toBe(false);
    expect(covers([upTo(83), ...small, from(83, 30), box(12, 83, 18, 7)], list)).toBe(true);
  });
  it("can be tiny, and still have to be covered", () => {
    const tiny = box(99.3, 50, 0.7, 0.7);
    expect([covers([], tiny), covers([box(99.3, 50.2, 0.7, 5)], tiny), covers([box(99, 49, 1, 2)], tiny)]).toEqual([false, false, true]);
    // The beginning of a line in very small print, also when that runs from top to bottom
    expect(covers([box(13, 50, 40, 0.9)], box(10, 50, 43, 0.9))).toBe(false);
    expect(covers([box(50, 13, 0.9, 40)], box(50, 10, 0.9, 43))).toBe(false);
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

  it("deals with a mark in several goes, too, and has nothing to point out after that", () => {
    const list = box(10, 10, 40, 80);
    const third = (n: number, image: string): Target => ({ image, area: box(9, 9 + n * 27.3, 42, 27.3), what: "" });
    for (const mark of [flag("A", list), { ...flag("A", list), undone: true }]) {
      stored.clear();
      hide(work([mark]), [mark], "1"); // all of it at once, and taken back
      const first = hide(work([mark]), [third(0, "A")]);
      const second = hide(first, [third(1, "A*")]);
      expect([first.flags.length, second.flags.length]).toEqual([1, 1]);
      const last = hide(second, [third(2, "A**")]);
      expect(last.flags).toEqual([]);
      expect(flagExposed(last)).toBe(last);
      expect(shown("A")).toEqual([9, 9, 9]); // the three boxes, and not the whole area any more
    }
  });

  it("isn't a change to the guide when no step uses the picture", () => {
    const before = work([flag("C")]);
    expect(hide(before, [flag("C")]).guide).toBe(before.guide);
    expect(hide(before, [flag("A")]).guide).not.toBe(before.guide);
  });
});

/** What is pointed out in a guide with this picture. */
const marked = (image: string) => flagExposed({ ...work([]), guide: { ...work([]).guide, steps: [] }, frames: [{ dataUrl: image }] });
/** The same, by where it is. */
const shown = (image: string) => marked(image).flags.map((f) => f.area.x);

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
    hide(start, [{ image: "A", area: box(10, 10), what: "" }], "1");
    hide(start, [{ image: "A", area: box(60, 60), what: "" }], "2");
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

  it("goes by the last attempt at a spot, not by the ones before it", () => {
    // Too much was hidden, so the author takes that back, sees the mark, and hides less.
    hide(work([]), [{ image: "A", area: box(10, 10, 20, 10), what: "" }], "1");
    const second = hide(flagExposed(work([])), [{ image: "A", area: box(12, 10, 12, 10), what: "" }], "2");
    expect(flagExposed(second)).toBe(second);
    expect([shown("A"), shown("A1"), shown("A2")]).toEqual([[12], [], []]);
    // The other way round, the picture from the first attempt still shows some of it.
    hide(work([]), [{ image: "B", area: box(10, 10, 5, 10), what: "" }], "1");
    hide(flagExposed(work([])), [{ image: "B", area: box(10, 10, 12, 10), what: "" }], "2");
    expect([shown("B1"), shown("B2")]).toEqual([[10], []]);
  });
});

describe("'They're fine', taken back", () => {
  it("makes the browser remember again what that was said of, and nothing else", () => {
    hide(work([]), [flag("A"), { image: "A", area: box(60, 60), what: "phone" }]);
    const [first, second] = flagExposed(work([])).flags;
    recall([first, second]); // nobody had said it
    forget([first]);
    expect(shown("A")).toEqual([60]);
    recall([first, second]);
    recall([first, second]);
    expect(shown("A").sort()).toEqual([10, 60]);
    // Said in another tab this time, where the marks are others. Here, only something else is undone.
    forget(flagExposed(work([])).flags);
    recall([first, second]);
    expect(shown("A")).toEqual([]);
  });

  it("does the same for the AI's marks, as far as something had been hidden there", () => {
    const own = [flag("A"), flag("A", box(60, 60))];
    hide(work(own), [own[0]]);
    forget(own);
    recall(own);
    expect(shown("A")).toEqual([10]);
  });

  it("isn't meant when a smaller box has taken the place of the one that was marked", () => {
    hide(work([]), [{ image: "A", area: box(10, 10, 20, 10), what: "" }], "1");
    const marked = flagExposed(work([]));
    const second = hide(marked, [{ image: "A", area: box(12, 10, 12, 10), what: "" }], "2");
    recall(marked.flags); // Undo
    expect(flagExposed(second)).toBe(second); // and Redo
  });
});

describe("the same screenshot in two tabs", () => {
  // Tab 1 hides something at 10 in picture A, and tab 2 something at 60. Neither has seen what the other did.
  const both = () => {
    hide(work([]), [flag("A")], "1");
    hide(work([]), [{ image: "A", area: box(60, 60), what: "phone" }], "2");
  };

  it("points out to each what only the other one has hidden", () => {
    both();
    expect([shown("A1"), shown("A2"), shown("A")]).toEqual([[60], [10], [10, 60]]);
    hide({ ...work([]), frames: [{ dataUrl: "A1" }] }, [{ image: "A1", area: box(60, 60), what: "" }]);
    expect([shown("A1*"), shown("A2")]).toEqual([[], [10]]);
  });

  it("doesn't take what is hidden in one for another attempt at what is hidden in the other", () => {
    const wide = { image: "A", area: box(10, 10, 20, 10), what: "email and phone" };
    hide(work([]), [wide], "1");
    // A mark that is in view here, but in another screenshot.
    hide(work([{ ...wide, image: "B", undone: true }]), [{ image: "A", area: box(10, 10, 12, 10), what: "email" }], "2");
    expect(shown("A2")).toEqual([10]);
    expect(flagExposed({ ...work([]), frames: [{ dataUrl: "A2" }] }).flags[0].what).toBe("email and phone");
  });

  it("doesn't lose a small detail at the edge of a big one", () => {
    hide(work([]), [{ image: "A", area: box(10, 10, 2, 10), what: "" }], "1");
    hide(work([]), [{ image: "A", area: box(10, 10, 40, 10), what: "" }], "2");
    hide(work([]), [{ image: "A", area: box(10.9, 10, 39.1, 10), what: "" }], "3"); // nearly all of the big one
    expect([shown("A2"), shown("A3")]).toEqual([[], [10]]);
  });

  it("doesn't forget the first part of a detail when the rest of it is hidden as well", () => {
    // The rest is less than two fifths of it, so that together they cover it; or more, as another go at the same spot.
    for (const end of [35, 30]) {
      stored.clear();
      const number = box(10, 10, 40, 10);
      const first = box(10, 10, end - 10, 10); // ends too early
      const rest = box(end, 10, 50 - end, 10);
      hide(work([]), at("A", first, box(60, 60)), "1");
      forget(marked("A").flags.filter((f) => f.area.x === 60)); // that one can stay
      hide(marked("A"), at("A", number), "2"); // takes the place of the first one
      expect(marked("A1").flags.map((f) => f.area)).toEqual([number]);
      expect(hide(marked("A1"), at("A1", rest), "3").flags).toEqual([]);
      expect(shown("A13")).toEqual([]);
      expect(marked("A").flags.map((f) => f.area)).toEqual([first, rest]);
    }
  });

  it("doesn't bring back what the author let go of when something around it is hidden", () => {
    hide(work([]), [flag("A")], "1");
    forget(marked("A").flags);
    hide(marked("A"), at("A", box(12, 10, 38, 10)), "2");
    hide(marked("A1"), at("A1", box(12, 10, 38, 10)));
    expect([shown("A"), shown("A1"), shown("A1*")]).toEqual([[12], [12], []]);
  });

  it("nor its edge when the same spot is hidden once more", () => {
    hide(work([]), at("A", box(10, 10, 3, 10)), "1");
    forget(marked("A").flags);
    hide(marked("A"), at("A", box(11, 10, 39, 10)), "2");
    hide(marked("A1"), at("A1", box(12, 10, 38, 10)), "3");
    expect(shown("A")).toEqual([12]);
  });

  it("nor when something beside it is hidden, and a strip of it", () => {
    hide(work([]), at("A", box(0, 0, 50, 80)), "1");
    forget(marked("A").flags);
    hide(marked("A1"), at("A1", box(49, 10, 21, 5)), "2"); // taken back
    hide(marked("A1"), at("A1", box(52, 10, 18, 5)), "3");
    expect(shown("A")).toEqual([52]);
    // More than a strip counts, but not all of the big box.
    hide(marked("A1"), at("A1", box(40, 30, 30, 5)), "4");
    hide(marked("A1"), at("A1", box(52, 30, 18, 5)), "5");
    expect(marked("A").flags.map((f) => f.area).slice(0, 1)).toEqual([box(40, 30, 10, 5)]);
  });

  it("remembers no part that lies inside another one", () => {
    const [first, bigger] = [box(10, 10, 40, 20), box(10, 10, 40, 40)];
    hide(hide(work([]), at("A", first), "1"), at("A1", bigger), "2");
    hide(marked("A"), at("A", box(10, 10, 40, 80)), "3");
    forget(marked("A12").flags);
    expect(marked("A").flags.map((f) => f.area)).toEqual([bigger]);
  });

  it("remembers the first part once when the second is tried again", () => {
    hide(work([]), at("A", box(10, 10, 18, 10)), "1");
    hide(marked("A1"), at("A1", box(10, 10, 40, 10)), "2"); // taken back
    expect(hide(marked("A1"), at("A1", box(32, 10, 18, 10)), "3").flags).toEqual([]);
    expect(JSON.parse(stored.get("stepcast:hidden")!)[0].hidden.map((d: Target) => d.area.x)).toEqual([10, 32]);
  });

  it("knows that a big one is covered by two together", () => {
    hide(work([]), [{ image: "A", area: box(10, 10, 40, 80), what: "a list" }], "1");
    const upper = hide(work([]), [{ image: "A", area: box(9, 9, 42, 41), what: "" }], "2");
    hide(upper, [{ image: "A2", area: box(9, 50, 42, 41), what: "" }], "3");
    expect([shown("A2"), shown("A23")]).toEqual([[10], []]);
  });

  it("knows two big ones apart when each of them leaves something in view", () => {
    // Columns 1 to 19 of a table, and then 2 to 20.
    hide(work([]), [{ image: "A", area: box(12, 20, 76, 40), what: "" }], "1");
    hide({ ...work([]), frames: [{ t: 0, dataUrl: "A1" }] }, [{ image: "A1", area: box(16, 20, 76, 40), what: "" }], "2");
    expect([shown("A12"), shown("A1"), shown("A").sort()]).toEqual([[], [16], [12, 16]]);
  });

  it("takes the author's word only for what was pointed out", () => {
    both();
    forget([{ image: "A", area: box(59, 59, 12, 12), what: "phone" }]);
    expect([shown("A"), shown("A1"), shown("A2")]).toEqual([[10], [], [10]]);
    // What lies under a cover isn't visible, so nobody was asked about it.
    forget([{ image: "A1", area: box(5, 5, 60, 60), what: "a big mark" }]);
    expect(shown("A")).toEqual([10]);
  });

  it("takes the author's word for a list only where it could be seen", () => {
    const list = { image: "A", area: box(10, 10, 40, 80), what: "customers" };
    const halves = [box(10, 10, 40, 40), box(10, 51, 40, 39)]; // with a line between them
    const both = () => {
      stored.clear();
      hide(hide(work([]), at("A", halves[0]), "1"), at("A1", halves[1]), "2");
      hide(marked("A"), [list], "3"); // takes their place
      return [...marked("A12").flags, ...marked("A").flags];
    };
    const [between, all] = both();
    expect([between.area, all.area]).toEqual([list.area, list.area]);
    forget([between]);
    expect(shown("A12")).toEqual([]);
    expect(marked("A").flags).toEqual(halves.map((area) => ({ ...list, area, undone: true })));
    recall([between]); // Undo
    expect([marked("A12").flags, marked("A").flags]).toEqual([[between], [all]]);
    forget(both()); // all of it can be seen in the second one
    expect(shown("A")).toEqual([]);
  });

  it("knows a picture that was made smaller for its link as the same screenshot", () => {
    const smaller = (image: string) => remember(new Map([[image, { to: `small ${image}`, items: [] }]]), []);
    smaller("A");
    expect([shown("A"), shown("small A")]).toEqual([[], []]);
    const after = hide(work([]), [flag("A")]);
    expect([shown("A"), shown("small A")]).toEqual([[10], [10]]);
    smaller("A*");
    expect(shown("small A*")).toEqual([]);
    // Hidden in the smaller one, somewhere else.
    hide(after, [{ image: "small A*", area: box(60, 60), what: "" }]);
    expect([shown("A*"), shown("small A*"), shown("small A**")]).toEqual([[60], [60], []]);
  });

  it("puts together what it knew of two pictures before it knew that they are one screenshot", () => {
    hide(work([]), [flag("small A")]);
    hide(work([]), [{ image: "A", area: box(60, 60), what: "" }]);
    expect([shown("small A"), shown("A")]).toEqual([[10], [60]]);
    remember(new Map([["A", { to: "small A", items: [] }]]), []);
    expect([shown("small A").sort(), shown("A").sort(), shown("A*"), shown("small A*")]).toEqual([[10, 60], [10, 60], [10], [60]]);
  });
});

describe("what this browser remembers of it", () => {
  const known = () => JSON.parse(stored.get("stepcast:hidden") ?? "[]") as { pictures: Record<string, object[]>; hidden: object[] }[];
  const pointed = (w: Work) => flagExposed(w).flags.map((f) => f.image);

  it("is never the picture, only enough to know it by", () => {
    hide(work([]), [{ image: "A", area: box(10, 10), what: "email" }]);
    expect(known()).toEqual([{ pictures: { [fingerprint("A")]: [], [fingerprint("A*")]: [box(10, 10)] }, hidden: [{ area: box(10, 10), what: "email" }] }]);
    const picture = `data:image/jpeg;base64,${"abcd".repeat(1000)}`;
    expect(fingerprint(picture).length).toBeLessThan(25);
    // One letter anywhere makes it another one, and so do two that change places.
    const others = [0, 30, 2000, picture.length - 1].map((i) => `${picture.slice(0, i)}X${picture.slice(i + 1)}`);
    const swapped = `${picture.slice(0, -2)}dc`;
    expect(new Set([picture, swapped, ...others].map(fingerprint)).size).toBe(6);
  });

  it("ends for what the author says can stay visible", () => {
    hide(work([]), [flag("A"), flag("B")]);
    forget([flag("A"), flag("C"), flag("B", box(60, 60))]);
    expect(pointed(work([]))).toEqual(["B"]);
  });

  it("doesn't grow when the same spot is hidden and taken back again and again", () => {
    for (let n = 0; n < 5; n++) hide(work([]), [flag("A", box(10 + n / 10, 10))], String(n));
    expect(known().map((s) => s.hidden.length)).toEqual([1]);
  });

  it("doesn't grow either when 'They're fine' is said and taken back again and again", () => {
    hide(work([]), [flag("A")]);
    const marks = [flag("A"), flag("A", box(9, 9, 12, 12))]; // both are about the same spot
    for (let n = 0; n < 5; n++) {
      forget(marks);
      recall(marks);
    }
    expect(known().map((s) => s.hidden.length)).toEqual([1]);
  });

  it("is nothing new when a picture stayed as it was", () => {
    remember(new Map([["A", { to: "A", items: [flag("A")] }]]), []);
    expect(known()).toEqual([]);
  });

  it("is about the last 1000 screenshots", () => {
    hide(work([]), [flag("A")]);
    hide(work([]), [flag("B")]);
    hide(work([]), [flag("A")]); // so it is newer than B
    remember(new Map(Array.from({ length: 999 }, (_, i) => [`${i}`, { to: `${i}*`, items: [flag(`${i}`)] }])), []);
    expect(known()).toHaveLength(1000);
    expect(pointed(work([]))).toEqual(["A"]);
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
    for (const odd of ["{", "null", "{}", '["x", null, ["A"], ["A", {"to": "B"}], {"pictures": {}}, {"hidden": []}]']) {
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
