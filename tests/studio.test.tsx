// @vitest-environment happy-dom
// The Studio with its editor, used the way people use it, with a real (small) database in place of the browser's own.

import "fake-indexeddb/auto";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Link from "@/components/Link";
import Studio from "@/components/Studio";
import { draftKey, editKey, listDrafts, loadDraft, newWriter, removeDraft, saveDraft } from "@/lib/drafts";
import { findPublished, forgetPublished, rememberPublished } from "@/lib/history";
import { count } from "@/lib/i18n/format";
import type { Editing, Flag, Guide } from "@/lib/types";
import { answer, button, type Call, calls, close, fields, ID, KEY, later, pause, press, says, server, show, type, ui, until } from "./page";

vi.mock("next/link", () => ({
  default: ({ href, onNavigate, children }: { href: string; onNavigate?: () => void; children: React.ReactNode }) => (
    <button data-href={href} onClick={onNavigate}>
      {children}
    </button>
  ),
}));
/** Covering a screenshot, and looking through a video, need a browser that can draw. */
const drawing = vi.hoisted(() => ({ ready: Promise.resolve() as Promise<void> }));
vi.mock("@/lib/redact", async (real) => ({
  ...(await real<object>()),
  redactImage: async (url: string, areas: { x: number }[]) => (await drawing.ready, `${url}-${areas.map((a) => Math.round(a.x))}`),
}));
vi.mock("@/lib/capture", async (real) => ({
  ...(await real<object>()),
  sampleVideoFile: async () => [{ t: 0, dataUrl: "data:shot" }],
  shrink: async (url: string) => url,
  startTicker: () => () => {},
  FrameSampler: class {
    frames = [{ t: 0, dataUrl: "data:shot" }];
    sample = () => true;
  },
}));

const t = ui.editor;
const guide = (title: string, more: Partial<Guide> = {}): Guide => ({
  title,
  summary: "Summary",
  transcript: "",
  createdAt: "2026-12-01T10:00:00.000Z",
  steps: [{ id: "a", title: "Step", description: "Text", image: "data:shot" }],
  ...more,
});
const email: Flag = { image: "data:shot", area: { x: 10, y: 10, w: 10, h: 10 }, what: "email" };
const published = { id: ID, title: "Public", url: "u", at: "2026-12-01", deleteToken: KEY };
const stored = { id: ID, deleteToken: KEY, updatedAt: null };

const App = ({ shown = true }: { shown?: boolean }) => (
  <>
    <Link href="/studio">New</Link>
    <Activity mode={shown ? "visible" : "hidden"}>
      <Studio languages={{}} />
    </Activity>
  </>
);
const visit = (address: string) => {
  history.replaceState(null, "", address);
  return show(<App />);
};
const save = (g: Guide, editing: Editing | null = null, flags: Flag[] = []) =>
  saveDraft(draftKey(g, editing), { guide: g, frames: [], flags, editing, sending: null }, newWriter(null));
/** Opens a guide the way people get back to one: as a draft, on the start page. */
async function open(g: Guide, editing: Editing | null = null, flags: Flag[] = []) {
  await save(g, editing, flags);
  const render = visit("/studio");
  await press(ui.studio.resume);
  await until(() => fields().length > 0);
  return render;
}
const drafts = async () => (await listDrafts()).map((d) => d.title);
const title = () => fields()[0]?.value;
const sent = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);
const realOpen = indexedDB.open.bind(indexedDB);
/** Every attempt to use the browser's database fails, or works again. */
const breakStorage = (error: string | null) => {
  indexedDB.open = error
    ? () => {
        throw new DOMException("no", error);
      }
    : realOpen;
};
const leave = () => {
  const e = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented ? "asks" : "goes";
};

let questions: string[];
let agree: boolean;
beforeEach(async () => {
  questions = [];
  agree = true;
  drawing.ready = Promise.resolve();
  breakStorage(null);
  localStorage.clear();
  forgetPublished(ID);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("confirm", (q: string) => (questions.push(q), agree));
  server(() => answer({}, 500));
  await new Promise((r) => (indexedDB.deleteDatabase("stepcast").onsuccess = r));
});
afterEach(async () => {
  close();
  calls.length = 0;
  await pause();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("publishing", () => {
  it("makes one link, however often it is tried while no answer comes", async () => {
    await open(guide("T", { transcript: "What was said, also what wasn't meant for others" }));
    server(() => Promise.reject(new TypeError("Failed to fetch")));
    await press(t.publish);
    await says(ui.errors.offline);
    // The key is in the draft, so it is the same one after the page was closed and opened again.
    close();
    visit("/studio");
    await press(ui.studio.resume);
    server((c) => answer({ ...stored, deleteToken: c.key }));
    const { key } = calls[0];
    await press(t.publish);
    await until(() => button(t.update));
    expect(calls.map((c) => c.key)).toEqual([key, key]);
    expect(calls.map((c) => c.body.transcript)).toEqual(["", ""]);
    expect(key).toMatch(/^[a-z0-9]{24}$/);
    expect(findPublished(ID)?.deleteToken).toBe(key);
    await until(async () => (await drafts()).length === 0);
  });

  it("uses the same key again as long as the first try can have worked", async () => {
    await open(guide("T"));
    const answers = [() => answer({}, 503), () => answer({ code: "badRequest" }, 400), () => answer({ code: "waitMinutes", n: 5 }, 429)];
    server(() => answers.shift()!());
    for (let n = 1; n <= 3; n++) {
      await press(t.publish);
      await until(() => calls.length === n);
    }
    const keys = calls.map((c) => c.key);
    expect(keys[1]).toBe(keys[0]); // the server failed: the guide can be there
    expect(keys[2]).toBe(keys[0]); // refused now, but the first one still can be
    server(({ key }) => answer({ ...stored, deleteToken: key }));
    await press(t.publish);
    await until(() => button(t.update));
    expect(calls.at(-1)!.key).toBe(keys[0]);
  });

  it("takes back a link that nobody got to know, when its guide is dropped", async () => {
    await open(guide("T"));
    server(() => Promise.reject(new TypeError("Failed to fetch")));
    await press(t.publish);
    await says(ui.errors.offline);
    const { key } = calls[0];
    // Without a connection, the guide stays where it is: otherwise the link would be there for ever.
    await press(t.startOver);
    await until(() => sent("DELETE", "/api/guides").length === 1);
    await pause();
    expect(title()).toBe("T");
    // The same in the list of drafts.
    await press("New");
    await press(ui.studio.discard);
    await until(() => sent("DELETE", "/api/guides").length === 2);
    await pause();
    expect(await drafts()).toEqual(["T"]);
    server(() => answer({ ok: true }));
    await press(ui.studio.discard);
    await until(async () => (await drafts()).length === 0);
    expect(sent("DELETE", "/api/guides").map((c) => c.key)).toEqual([key, key, key]);
  });

  it("also takes back the link when the guide is dropped in the editor", async () => {
    await open(guide("T"));
    server(({ method }) => (method === "POST" ? answer({}, 503) : answer({ ok: true })));
    await press(t.publish);
    await says("503");
    await press(t.startOver);
    await until(() => !title());
    expect(sent("DELETE", "/api/guides").map((c) => c.key)).toEqual([calls[0].key]);
    await until(async () => (await drafts()).length === 0);
  });

  it("has nothing to take back after a clear no", async () => {
    await open(guide("T"));
    server(() => answer({ code: "stepTooLong", n: 1 }, 400));
    await press(t.publish);
    await until(async () => calls.length === 1 && (await listDrafts())[0].sending === null);
    await press(t.startOver);
    await until(() => !title());
    expect(calls).toHaveLength(1);
  });

  it("keeps what was typed in the meantime as a draft", async () => {
    await open(guide("T"));
    const wait = later();
    server(() => wait.reply);
    await press(t.publish);
    await until(() => calls.length);
    type(fields()[0], "Typed meanwhile");
    wait.give(answer(stored));
    await until(() => button(t.update));
    await until(async () => (await drafts())[0] === "Typed meanwhile");
    expect((await listDrafts()).map((d) => d.key)).toEqual([editKey(ID)]);
    expect((await loadDraft(editKey(ID)))?.editing).toEqual({ id: ID, base: null });
  });

  it("goes on after the guide was closed", async () => {
    for (const typed of [null, "Typed meanwhile"]) {
      await open(guide("T"));
      const wait = later();
      server(() => wait.reply);
      await press(t.publish);
      await until(() => calls.length);
      if (typed) type(fields()[0], typed);
      await press("New");
      await says(ui.studio.continue);
      wait.give(answer(stored));
      // What is public needs no draft. What isn't is a change to the link now.
      await until(async () => JSON.stringify((await listDrafts()).map((d) => [d.key, d.title])) === JSON.stringify(typed ? [[editKey(ID), typed]] : []));
      expect(findPublished(ID)?.title).toBe("T");
      close();
      calls.length = 0;
    }
  });

  it("says so when this browser didn't store the key", async () => {
    await open(guide("T"));
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem() {
        throw new DOMException("full", "QuotaExceededError");
      },
    });
    server(() => answer(stored));
    await press(t.publish);
    await says(t.keyNotSaved);
    expect(document.body.textContent).not.toContain(t.canChange);
  });

  it("asks first while private details can be seen", async () => {
    agree = false;
    await open(guide("T"), null, [email]);
    await press(t.publish);
    expect(questions).toEqual([count("en", t.confirmFlags, 1)]);
    expect(calls).toEqual([]);
  });
});

describe("updating", () => {
  const theirs = "2026-12-23T10:00:00.000Z";
  beforeEach(() => void rememberPublished(published));

  it("names the version it started from, and replaces another one only when told to", async () => {
    await open(guide("Mine"), { id: ID, base: "2026-12-20T00:00:00.000Z" });
    server(() => answer({ code: "changedElsewhere", version: theirs }, 409));
    await press(t.update);
    await says(ui.errors.changedElsewhere);
    expect(calls.at(-1)).toMatchObject({ method: "PUT", path: `/api/guides/${ID}`, key: KEY, version: "2026-12-20T00:00:00.000Z" });
    server(() => answer({ id: ID, updatedAt: "2026-12-24T00:00:00.000Z" }));
    await press(t.replace);
    await until(() => calls.length === 2);
    // Not "whatever is there": it can have changed once more since the author was asked.
    expect(calls[1]).toMatchObject({ method: "PUT", version: theirs });
    await says(t.updatedCopied);
    // From now on, this is the version that changes are made to.
    type(fields()[0], "Mine again");
    await press(t.update);
    await until(() => calls.length === 3);
    expect(calls.at(-1)!.version).toBe("2026-12-24T00:00:00.000Z");
  });

  it("can take the public version instead, and Undo brings the changes back", async () => {
    await open(guide("Mine"), { id: ID, base: null });
    server(({ method }) => (method === "GET" ? answer(guide("Theirs", { updatedAt: theirs })) : answer({ code: "changedElsewhere", version: theirs }, 409)));
    await press(t.update);
    await press(t.usePublic);
    await until(() => title() === "Theirs");
    await until(async () => (await drafts()).length === 0);
    await press(t.undo);
    await until(() => title() === "Mine");
    server(() => answer({ id: ID, updatedAt: theirs }));
    await press(t.update);
    await until(() => calls.at(-1)!.method === "PUT" && calls.at(-1)!.version === theirs);
  });

  it("points out what is hidden here and can be seen in the public version", async () => {
    await open(guide("Mine"), { id: ID, base: null }, [email]);
    await press(t.hideAll);
    await says(t.hidden);
    server(({ method }) => (method === "GET" ? answer(guide("Theirs", { updatedAt: theirs })) : answer({ code: "changedElsewhere", version: theirs }, 409)));
    await press(t.update);
    await press(t.usePublic);
    await until(() => title() === "Theirs");
    await press(t.update);
    await until(() => questions.length);
    expect(questions).toEqual([count("en", t.confirmFlags, 1)]);
  });
});

describe("the AI and private details", () => {
  it("lets what was typed in the meantime win", async () => {
    await open(guide("T"));
    const wait = later();
    server(() => wait.reply);
    await press(t.simplify);
    await until(() => calls.length);
    type(fields()[0], "Typed meanwhile");
    await press(t.addBelow);
    wait.give(answer({ title: "AI title", summary: "AI sum", steps: [{ title: "AI one", description: "AI text", tip: "" }] }));
    await until(() => fields()[1].value === "AI sum");
    expect(fields().map((f) => f.value)).toEqual(["Typed meanwhile", "AI sum", "AI one", "AI text", "", t.newStep, "", ""]);
  });

  it("translates when the button is pressed, not when a language is chosen", async () => {
    await open(guide("T", { lang: "en-US" }));
    server(() => answer({ title: "Titel", summary: "S", steps: [{ title: "Eins", description: "Text" }] }));
    const languages = await until(() => document.querySelector("form select") as HTMLSelectElement | null);
    type(languages, "de-DE");
    await pause();
    expect(calls).toEqual([]);
    await press(t.translateNow);
    await until(() => title() === "Titel");
    expect(calls[0].body).toMatchObject({ mode: "translate", language: "de-DE" });
    await until(async () => (await loadDraft(draftKey(guide("T"), null)))!.guide.lang === "de-DE");
  });

  it("doesn't put an answer into another guide than the one it was asked for", async () => {
    await save(guide("Other", { createdAt: "2026-12-02T10:00:00.000Z" }));
    await open(guide("First"));
    expect(title()).toBe("First");
    const wait = later();
    server(() => wait.reply);
    await press(t.simplify);
    await until(() => calls.length);
    await press("New");
    await until(() => button(ui.studio.resume, 1));
    const other = [...document.querySelectorAll("li")].findIndex((li) => li.textContent!.includes("Other"));
    await press(ui.studio.resume, other);
    await until(() => title() === "Other");
    wait.give(answer({ title: "AI title", summary: "", steps: [{ title: "AI", description: "" }] }));
    await pause(60);
    expect(title()).toBe("Other");
    expect((await drafts()).sort()).toEqual(["First", "Other"]);
  });

  it("points out again what Undo brings back into view", async () => {
    await open(guide("T"), null, [email]);
    await press(t.hideAll);
    await says(t.hidden);
    expect(button(t.hideAll)).toBeUndefined();
    await press(t.undo);
    await until(() => button(t.hideAll));
  });

  it("does the same for what was hidden by hand, also when something else was hidden after that", async () => {
    await open(guide("T"));
    await press(t.hide);
    const shot = await until(() => document.querySelector<HTMLElement>("[role=group]"));
    shot.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
    shot.setPointerCapture = () => {};
    const cover = async (x: number) => {
      for (const [type, clientX, clientY] of [["pointerdown", x, 10], ["pointerup", x + 20, 30]] as const) {
        shot.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId: 1, bubbles: true }));
      }
      await says(t.hidden);
    };
    await cover(10);
    await press(t.undo);
    await until(() => button(t.hideAll));
    await cover(60);
    await press(t.undo);
    await until(() => document.querySelectorAll("[role=group] .border-dashed").length === 2);
  });

  it("leaves alone what was typed while it was hiding", async () => {
    await open(guide("T"), null, [email]);
    let done!: () => void;
    drawing.ready = new Promise((r) => (done = r));
    await press(t.hideAll);
    await pause();
    type(fields()[0], "Typed meanwhile");
    done();
    await says(t.hidden);
    expect(title()).toBe("Typed meanwhile");
  });
});

describe("drafts", () => {
  it("says when the browser refuses to save, asks before the page is closed, and tries again", async () => {
    await open(guide("T"));
    expect(leave()).toBe("goes");
    breakStorage("QuotaExceededError");
    type(fields()[0], "Mine");
    expect(leave()).toBe("asks"); // from the first letter until it is saved
    await says(ui.studio.notKept);
    breakStorage(null);
    type(fields()[0], "Mine!");
    await until(() => !document.body.textContent!.includes(ui.studio.notKept));
    expect(await drafts()).toEqual(["Mine!"]);
    expect(leave()).toBe("goes");
  });

  it("puts the open guide among them for 'New guide', but not when it can't be saved", async () => {
    await open(guide("T"));
    breakStorage("QuotaExceededError");
    type(fields()[0], "Mine");
    await press("New");
    await says(ui.studio.notKept);
    expect(title()).toBe("Mine");
    breakStorage(null);
    await press("New");
    await says(ui.studio.continue);
    expect(await drafts()).toEqual(["Mine"]);
  });

  it("never lets one tab write over what another one saved", async () => {
    await open(guide("T"));
    await saveDraft(draftKey(guide("T"), null), { guide: guide("Other tab"), frames: [], flags: [], editing: null, sending: null }, newWriter((await listDrafts())[0].savedAt));
    type(fields()[0], "This tab");
    await says(ui.errors.changedElsewhere);
    expect(await drafts()).toEqual(["Other tab"]);
    // Nothing is published from a guide that isn't the newest.
    await press(t.publish);
    await pause(60);
    expect(calls).toEqual([]);
    await press(t.replace);
    await until(async () => (await drafts())[0] === "This tab");
    expect(document.body.textContent).not.toContain(ui.errors.changedElsewhere);
  });

  it("looks for a newer one before an update is sent, too", async () => {
    const editing = { id: ID, base: null };
    await open(guide("T"), editing);
    await saveDraft(editKey(ID), { guide: guide("Other tab"), frames: [], flags: [], editing, sending: null }, newWriter((await listDrafts())[0].savedAt));
    await press(t.update);
    await says(ui.errors.changedElsewhere);
    expect(calls).toEqual([]);
  });

  it("is saved every few seconds while somebody types without a pause", async () => {
    await open(guide("T"));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      for (let n = 1; n <= 40; n++) {
        type(fields()[0], "x".repeat(n));
        vi.advanceTimersByTime(100);
      }
    } finally {
      vi.useRealTimers();
    }
    await until(async () => (await drafts())[0].length >= 30);
  });

  it("goes on with the newer one, by itself when nothing here would be lost", async () => {
    await open(guide("T"));
    const other = async (name: string) =>
      saveDraft(draftKey(guide("T"), null), { guide: guide(name), frames: [], flags: [], editing: null, sending: null }, newWriter((await listDrafts())[0].savedAt));
    await other("Other tab");
    window.dispatchEvent(new Event("focus"));
    await until(() => title() === "Other tab");
    // With something here that isn't saved yet, or while the AI is at work, the author chooses.
    await other("Other tab again");
    type(fields()[0], "This tab");
    window.dispatchEvent(new Event("focus"));
    await says(ui.errors.changedElsewhere);
    expect(title()).toBe("This tab");
    await press(t.useNewer);
    await until(() => title() === "Other tab again");
    const wait = later();
    server(() => wait.reply);
    await press(t.simplify);
    await other("Third");
    window.dispatchEvent(new Event("focus"));
    await says(ui.errors.changedElsewhere);
    expect(title()).toBe("Other tab again");
    wait.give(answer({}, 500));
  });

  it("doesn't open the public version in place of a draft that can't be read just now", async () => {
    await save(guide("Two hours of work"), { id: ID, base: null });
    server(() => answer(guide("Public")));
    breakStorage("UnknownError");
    visit(`/studio?edit=${ID}`);
    await until(() => document.querySelector("[role=alert]")!.textContent);
    expect(calls).toEqual([]);
    expect(location.search).toBe(`?edit=${ID}`); // for a reload
    breakStorage(null);
    close();
    visit(`/studio?edit=${ID}`);
    await until(() => title() === "Two hours of work");
    expect(location.search).toBe("");
  });
});

describe("a guide from a link", () => {
  const keysThatWork = (...keys: string[]) => (c: Call) =>
    c.path === "/api/stats" ? answer({ stats: keys.includes(c.body.guides[0].token) ? { [ID]: { views: 1 } } : {} }) : answer(guide("Public"));
  const theirs = KEY.replace("a", "b");

  it("brings its key along, and leaves no trace of it in the address", async () => {
    server(keysThatWork(theirs));
    visit(`/studio?edit=${ID}#key=${theirs}`);
    await until(() => title() === "Public");
    expect(findPublished(ID)?.deleteToken).toBe(theirs);
    expect(location.search + location.hash).toBe("");
  });

  it("never loses a key that works for one that doesn't", async () => {
    rememberPublished(published);
    server(keysThatWork(KEY));
    visit(`/studio?edit=${ID}#key=${theirs}`);
    await until(() => title() === "Public");
    expect(findPublished(ID)?.deleteToken).toBe(KEY);
  });

  it("doesn't come back when 'New guide' was pressed while it was loading", async () => {
    const wait = later();
    server(() => wait.reply);
    visit(`/studio?edit=${ID}`);
    await says(ui.studio.opening);
    await press("New");
    await says(ui.studio.intro);
    wait.give(answer(guide("Public")));
    await pause(60);
    expect(title()).toBeUndefined();
  });
});

describe("a new recording", () => {
  const made = { guide: { title: "Fresh", summary: "", transcript: "", steps: [{ title: "s", description: "", frameIndex: 0 }], sensitive: [] } };
  const upload = async () => {
    const input = await until(() => document.querySelector<HTMLInputElement>("input[type=file]"));
    Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], "a.mp4")] });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  it("is saved as soon as it is a guide, and until then the browser asks before it closes the page", async () => {
    visit("/studio");
    const wait = later();
    server(() => wait.reply);
    await upload();
    await until(() => calls.length);
    expect(leave()).toBe("asks");
    wait.give(answer(made));
    await until(() => title() === "Fresh");
    await until(async () => (await drafts())[0] === "Fresh");
    expect(leave()).toBe("goes");
  });

  it("isn't lost when the AI can't take it", async () => {
    visit("/studio");
    server(() => answer({ code: "aiBusy" }, 503));
    await upload();
    await says(ui.errors.aiBusy);
    expect(leave()).toBe("asks");
    server(() => answer(made));
    await press(ui.common.tryAgain);
    await until(() => title() === "Fresh");
    expect(leave()).toBe("goes");
  });

  it("says so when the computer doesn't let the browser record, but not when the picker is closed", async () => {
    // What Chrome says
    const picker = vi.fn().mockRejectedValueOnce(new DOMException("Permission denied by system", "NotAllowedError"));
    vi.stubGlobal("navigator", { languages: ["en"], mediaDevices: { getDisplayMedia: picker } });
    visit("/studio");
    await press(ui.studio.start);
    await says(ui.errors.screenBlocked);
    picker.mockRejectedValueOnce(new DOMException("Permission denied by user", "NotAllowedError"));
    await press(ui.studio.start);
    await until(() => picker.mock.calls.length === 2);
    await pause();
    expect(document.body.textContent).not.toContain(ui.errors.screenBlocked);
  });

  it("is finished, not thrown away, when the page is left", async () => {
    const track = { readyState: "live", stop: vi.fn(), addEventListener() {} };
    const stream = Object.assign(new MediaStream(), { getTracks: () => [track], getVideoTracks: () => [track] });
    vi.stubGlobal("navigator", {
      languages: ["en"],
      mediaDevices: { getDisplayMedia: async () => stream, getUserMedia: () => Promise.reject(new Error("no microphone")) },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    server(() => answer(made));
    const render = visit("/studio");
    await press(ui.studio.start);
    await until(() => button(ui.studio.stop));
    expect(leave()).toBe("asks");
    render(<App shown={false} />);
    await until(() => calls.length);
    expect(track.stop).toHaveBeenCalled();
    render(<App />);
    await until(() => title() === "Fresh");
    expect(await drafts()).toEqual(["Fresh"]);
  });
});

describe("choosing another screenshot", () => {
  it("names them by number when there is no recording to give them a time, and lets go of the ring", async () => {
    const steps = ["data:shot", "data:other"].map((image, i) => ({ id: String(i), title: "", description: "", image, highlight: { x: 1, y: 2 } }));
    server(() => answer(guide("Public", { steps })));
    visit(`/studio?edit=${ID}`);
    await press(t.changeScreenshot);
    const choices = () => [...document.querySelectorAll<HTMLElement>("button[title] > img[alt='']")].map((img) => img.parentElement!);
    await until(() => choices().length > 0);
    expect(choices().map((b) => b.title)).toEqual(["1", "2"]);
    choices()[1].click();
    const draft = await until(() => loadDraft(editKey(ID)));
    expect(draft.guide.steps.map((s) => [s.image, s.highlight])).toEqual([["data:other", null], ["data:other", { x: 1, y: 2 }]]);
  });
});

describe("Undo on the keyboard", () => {
  const key = (k: string, more = {}) => {
    const e = new KeyboardEvent("keydown", { key: k, code: "KeyZ", ctrlKey: true, cancelable: true, ...more });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  };

  it("goes back and forward, on any keyboard, and only while the editor is shown", async () => {
    const render = await open(guide("T"));
    type(fields()[0], "T1");
    type(fields()[1], "Sum");
    await until(() => button(t.undo)?.getAttribute("aria-disabled") === "false");
    expect(key("z")).toBe(true);
    await until(() => fields()[1].value === "Summary" && title() === "T1");
    key("ز"); // the same key on an Arabic keyboard
    await until(() => title() === "T");
    key("Z", { shiftKey: true });
    await until(() => title() === "T1");
    render(<App shown={false} />);
    await pause();
    expect(key("z")).toBe(false);
  });

  it("does nothing behind the dialog for videos", async () => {
    await open(guide("T"));
    type(fields()[0], "T1");
    await press(t.exportVideo);
    await until(() => document.querySelector("dialog")?.open);
    expect(key("z")).toBe(false);
    await pause();
    expect(title()).toBe("T1");
  });
});

it("forgets a draft that was discarded, and only that one", async () => {
  await save(guide("Other", { createdAt: "2026-12-02T10:00:00.000Z" }));
  await save(guide("T"));
  visit("/studio");
  const nth = await until(() => [...document.querySelectorAll("li")].findIndex((li) => li.textContent!.includes("Other")) + 1);
  await press(ui.studio.discard, nth - 1);
  await until(async () => (await drafts()).join() === "T");
  expect(questions).toHaveLength(1);
  await removeDraft(draftKey(guide("T"), null), newWriter((await listDrafts())[0].savedAt));
});
