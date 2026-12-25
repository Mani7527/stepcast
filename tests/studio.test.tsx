// @vitest-environment happy-dom
// The Studio with its editor, used the way people use it, with a real (small) database in place of the browser's own.

import "fake-indexeddb/auto";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Link from "@/components/Link";
import Studio from "@/components/Studio";
import { draftKey, editKey, listDrafts, loadDraft, newWriter, removeDraft, saveDraft } from "@/lib/drafts";
import { flagExposed, remember } from "@/lib/hiding";
import { findPublished, forgetDeleted, forgetPublished, rememberPublished } from "@/lib/history";
import { type Locale, LOCALES } from "@/lib/i18n/config";
import { count, fill } from "@/lib/i18n/format";
import type { Editing, Flag, Frame, Guide } from "@/lib/types";
import { answer, arrive, button, type Call, calls, close, fields, ID, KEY, later, pause, press, says, server, show, type, ui, until } from "./page";

vi.mock("next/link", () => ({
  default: ({ href, onNavigate, children }: { href: string; onNavigate?: () => void; children: React.ReactNode }) => (
    <button data-href={href} onClick={onNavigate}>
      {children}
    </button>
  ),
}));
/** Covering a screenshot, looking through a video and making one need a browser that can draw. */
const drawing = vi.hoisted(() => ({
  ready: Promise.resolve() as Promise<void>,
  covered: [] as number[],
  frames: [] as Frame[],
  tick: () => {},
  video: Promise.resolve(new Blob(["x"])),
}));
vi.mock("@/lib/redact", async (real) => ({
  ...(await real<object>()),
  redactImage: async (url: string, areas: { x: number }[]) => {
    const starts = areas.map((a) => Math.round(a.x));
    drawing.covered.push(...starts);
    await drawing.ready;
    return `${url}-${starts}`;
  },
}));
vi.mock("@/lib/video", () => ({
  canMakeVideo: () => true,
  makeVideo: ({ signal }: { signal: AbortSignal }) =>
    Promise.race([drawing.video, new Promise((_, no) => signal.addEventListener("abort", () => no(signal.reason)))]),
}));
vi.mock("@/lib/capture", async (real) => ({
  ...(await real<object>()),
  sampleVideoFile: async () => drawing.frames,
  shrink: async (url: string, width: number) =>
    url.length < 1000 ? url : url.startsWith("data:detailed") && width > 640 ? url.slice(0, 3_100_000) : `data:${width}`,
  startTicker: (_ms: number, tick: () => void) => ((drawing.tick = tick), () => {}),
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
/** What a field for a file has when a video was chosen. */
const video = [new File(["x"], "a.mp4")] as unknown as FileList;
const email: Flag = { image: "data:shot", area: { x: 10, y: 10, w: 10, h: 10 }, what: "email" };
const phone: Flag = { image: "data:shot", area: { x: 60, y: 60, w: 10, h: 10 }, what: "phone" };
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
const visit = (address: string, lang: Locale = "en") => {
  history.replaceState(null, "", address);
  return show(<App />, lang);
};
const save = (g: Guide, editing: Editing | null = null, flags: Flag[] = [], more: { sending?: string; frames?: Frame[] } = {}) =>
  saveDraft(draftKey(g, editing), { guide: g, frames: [], flags, editing, sending: null, ...more }, newWriter(null));
/** Opens a guide the way people get back to one: as a draft, on the start page. */
async function open(...draft: Parameters<typeof save>) {
  await save(...draft);
  const render = visit("/studio");
  await press(ui.studio.resume);
  await until(() => fields().length > 0);
  return render;
}
const drafts = async () => (await listDrafts()).map((d) => d.title);
const places = async () => (await listDrafts()).map((d) => d.key);
/** Somebody comes back to this tab from another one. */
const back = () => window.dispatchEvent(new Event("focus"));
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
/** The database has no more room for a draft at a place that starts like this. */
const noRoomAt = (start: string) => {
  const put = IDBObjectStore.prototype.put;
  return vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
    if (String(key).startsWith(start)) throw new DOMException("full", "QuotaExceededError");
    return put.call(this, value, key);
  });
};
/** Counts the files that are made, and leaves the page where it is: a click on a link to a file would open it here. */
const files = () => {
  const make = vi.fn(() => "blob:x");
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: make }));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  return make;
};
/** The dialog is closed, for example with Escape. */
const shut = () => {
  const dialog = document.querySelector("dialog")!;
  dialog.close();
  dialog.dispatchEvent(new Event("close"));
};
/** The AI, or whatever else took a while, is done. */
const idle = () => until(() => button(t.startOver)!.getAttribute("aria-disabled") === "false");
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
  drawing.covered = [];
  drawing.frames = [{ t: 0, dataUrl: "data:shot" }];
  drawing.video = Promise.resolve(new Blob(["x"]));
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
    // Another tab with the same draft finds its way to the link with what is in the list.
    expect(findPublished(ID)).toMatchObject({ deleteToken: key, from: draftKey(guide("T"), null) });
    await until(async () => (await drafts()).length === 0);
  });

  it("asks before the page is closed while there is no answer", async () => {
    await open(guide("T"));
    const wait = later();
    server(() => wait.reply);
    await press(t.publish);
    await until(() => calls.length);
    expect(leave()).toBe("asks");
    wait.give(answer(stored));
    await until(() => button(t.update));
    await until(() => leave() === "goes");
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
      forgetPublished(ID);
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
    // They are public then, with the author's word for it: no need to point at them any more.
    agree = true;
    server(() => answer(stored));
    await press(t.publish);
    await until(() => button(t.update));
    expect(button(t.hideAll)).toBeUndefined();
  });
});

describe("the same guide in two tabs", () => {
  const own = draftKey(guide("T"), null);
  const other = { id: "xyz789abc0", base: null };
  const newVersion = "2026-12-24T00:00:00.000Z";

  it("becomes a change to the link that the other tab made, and asks before it replaces what is public", async () => {
    await open(guide("T"));
    await removeDraft(own, newWriter((await listDrafts())[0].savedAt));
    rememberPublished({ ...published, from: own });
    back(); // what is at the link can't be read now
    await until(() => button(t.update));
    await pause();
    expect(await places()).toEqual([]); // the link has all of it
    type(fields()[0], "Mine");
    await until(async () => (await places())[0] === editKey(ID));
    server(() => answer({ code: "changedElsewhere", version: "2" }, 409));
    await press(t.update);
    await says(ui.errors.changedElsewhere);
    expect(calls.filter((c) => c.method !== "GET")).toMatchObject([{ method: "PUT", path: `/api/guides/${ID}`, key: KEY, version: "unknown" }]);
  });

  it("goes on with what the other tab has published, once, and keeps its own screenshots to choose from", async () => {
    const frames = [{ t: 0, dataUrl: "data:unused" }];
    await open(guide("T"), null, [], { frames });
    await removeDraft(own, newWriter((await listDrafts())[0].savedAt));
    rememberPublished({ ...published, from: own });
    const step = guide("").steps[0];
    server(() => answer(guide("Theirs", { steps: [{ ...step, image: "data:theirs" }] })));
    back();
    await until(() => title() === "Theirs");
    // The other tab changes the link once more.
    rememberPublished({ ...published, version: newVersion });
    server(({ method }) => answer(method === "GET" ? guide("Theirs again", { updatedAt: newVersion }) : { id: ID, updatedAt: newVersion }));
    back();
    await until(() => title() === "Theirs again");
    const { length } = calls;
    back();
    await pause();
    expect(calls).toHaveLength(length);
    expect(await places()).toEqual([]);
    type(fields()[0], "Mine");
    const draft = await until(() => loadDraft(editKey(ID)));
    expect(draft.frames.map((f) => f.dataUrl)).toEqual(["data:unused", "data:theirs", "data:shot"]);
    await press(t.update);
    await until(() => calls.at(-1)!.version === newVersion);
  });

  it("leaves what isn't published here alone, whatever the other tab publishes", async () => {
    await open(guide("Mine"), { id: ID, base: null });
    rememberPublished({ ...published, version: newVersion });
    server(() => answer(guide("Theirs", { updatedAt: newVersion })));
    back();
    await pause(60);
    expect([title(), calls.length]).toEqual(["Mine", 0]);
    close();
    // The same for what is typed while the public version is on its way, and while the AI is at work.
    await removeDraft(editKey(ID), newWriter((await listDrafts())[0].savedAt));
    rememberPublished(published);
    server(() => answer(guide("Public")));
    visit(`/studio?edit=${ID}`);
    await until(() => title() === "Public");
    rememberPublished({ ...published, version: newVersion });
    const wait = later();
    server(() => wait.reply);
    calls.length = 0;
    back();
    await until(() => calls.length);
    type(fields()[0], "Typed meanwhile");
    wait.give(answer(guide("Theirs", { updatedAt: newVersion })));
    await until(async () => (await drafts())[0] === "Typed meanwhile");
    expect(title()).toBe("Typed meanwhile");
  });

  it("doesn't take the public version while the AI is at work on this one", async () => {
    server(() => answer(guide("Public")));
    visit(`/studio?edit=${ID}`);
    await until(() => title() === "Public");
    const wait = later();
    server(({ method }) => (method === "GET" ? answer(guide("Theirs", { updatedAt: newVersion })) : wait.reply));
    await press(t.simplify);
    rememberPublished({ ...published, version: newVersion });
    back();
    await pause(60);
    expect(title()).toBe("Public");
    wait.give(answer({}, 500));
    await idle();
  });

  it("keeps the draft where it is when it can't be saved as a change to the link", async () => {
    await open(guide("T"));
    type(fields()[0], "Mine");
    await until(async () => (await drafts())[0] === "Mine");
    const full = noRoomAt(editKey(ID));
    rememberPublished({ ...published, from: own });
    back();
    await says(ui.studio.notKept);
    await pause();
    expect(await places()).toEqual([own]);
    full.mockRestore();
    type(fields()[0], "Mine!");
    await until(async () => (await places()).includes(editKey(ID)));
  });

  it("makes no second link when the other tab has published it just now", async () => {
    await open(guide("T"));
    rememberPublished({ ...published, from: own });
    await press(t.publish); // before this tab had a look
    await until(() => button(t.update));
    expect(sent("POST", "/api/guides")).toEqual([]);
  });

  it("brings along the draft that was left behind", async () => {
    await open(guide("T"));
    type(fields()[0], "Mine");
    await until(async () => (await drafts())[0] === "Mine");
    rememberPublished({ ...published, from: own });
    back();
    await until(async () => (await places()).join() === editKey(ID));
    expect(await drafts()).toEqual(["Mine"]);
    close();
    // The same when it is opened from the list.
    await removeDraft(editKey(ID), newWriter((await listDrafts())[0].savedAt));
    await open(guide("T"));
    await until(() => button(t.update));
    await until(async () => (await places()).join() === editKey(ID));
  });

  it("finds the link by its key as well, which is all that an entry from before had", async () => {
    await open(guide("T"), null, [], { sending: KEY });
    rememberPublished(published);
    back();
    await until(() => button(t.update));
  });

  it("waits with that while something is on its way", async () => {
    await open(guide("T"));
    const wait = later();
    server(() => wait.reply);
    await press(t.simplify);
    await until(() => calls.length);
    rememberPublished({ ...published, from: own });
    back();
    await pause();
    expect(button(t.update)).toBeUndefined();
    wait.give(answer({}, 500));
    await until(() => button(t.update));
  });

  it("never takes back a link that the other tab got the answer for", async () => {
    server(({ method }) => answer(method === "PUT" ? { id: other.id, updatedAt: null } : { ok: true }));
    const unanswered = { sending: KEY };
    await open(guide("T"), null, [], unanswered);
    rememberPublished(published);
    await press(t.startOver);
    await until(() => !title());
    await save(guide("T"), null, [], unanswered);
    await press(ui.studio.discard);
    await until(async () => (await drafts()).length === 0);
    close();
    forgetPublished(ID);
    // It was "Publish as new link" there, and it is "Update link" here.
    await open(guide("T"), other, [], unanswered);
    rememberPublished(published);
    await press(t.update);
    await until(() => sent("PUT", `/api/guides/${other.id}`).length);
    expect(sent("DELETE", "/api/guides")).toEqual([]);
  });

  it("takes back a new link that went unanswered when the author goes on with the old one", async () => {
    server(({ method }) => answer(method === "GET" ? guide("Public") : { id: other.id, ok: true, updatedAt: null }));
    for (const choice of [t.update, t.usePublic]) {
      await open(guide("T"), other, [], { sending: KEY });
      await press(choice);
      await until(async () => (await drafts()).length === 0);
      expect(sent("DELETE", "/api/guides").map((c) => c.key)).toEqual([KEY]);
      expect(calls.filter((c) => c.method !== "GET")[0].method).toBe("DELETE"); // first of all
      close();
      calls.length = 0;
    }
  });

  it("keeps the key of a link that went unanswered in the other tab, when its draft is replaced", async () => {
    for (const tried of [false, true]) {
      await open(guide("T"));
      const theirs = { guide: guide("Other tab"), frames: [], flags: [], editing: null, sending: KEY };
      await saveDraft(own, theirs, newWriter((await listDrafts())[0].savedAt));
      type(fields()[0], "This tab");
      await says(ui.errors.changedElsewhere);
      if (tried) {
        await press(t.publish); // which sends nothing, so the key it made up for that is worth nothing
        await pause(60);
        expect(calls).toEqual([]);
      }
      await press(t.replace);
      await until(async () => (await drafts())[0] === "This tab");
      expect((await listDrafts())[0].sending).toBe(KEY);
      close();
      await removeDraft(own, newWriter((await listDrafts())[0].savedAt));
    }
  });

  /** The other tab saves the guide, with this picture in it. */
  const theirs = async (image = "data:hidden") => {
    const steps = [{ ...guide("").steps[0], image }];
    const draft = { guide: guide("Other tab", { steps }), frames: [], flags: [], editing: null, sending: null };
    await saveDraft(own, draft, newWriter((await listDrafts())[0].savedAt));
  };
  /** The other tab hides something in the screenshot that both had. */
  const hiddenThere = (item: Flag) => remember(new Map([[item.image, { to: "data:hidden", items: [item] }]]), []);

  it("points out what the other tab has hidden when this one's pictures take the place of those", async () => {
    await open(guide("T"));
    hiddenThere(email);
    await theirs();
    type(fields()[0], "This tab");
    await says(ui.errors.changedElsewhere);
    expect(button(t.hideAll)).toBeUndefined();
    await press(t.replace);
    await until(() => button(t.hideAll));
    await until(async () => (await loadDraft(own))!.flags.length === 1);
  });

  it("points out what is hidden here and can be seen in the other tab's version, when that one is used", async () => {
    await open(guide("T"));
    await theirs("data:other"); // so this tab doesn't save any more
    remember(new Map([[email.image, { to: "data:other", items: [phone] }]]), []);
    type(fields()[0], "This tab");
    await says(ui.errors.changedElsewhere);
    remember(new Map([[email.image, { to: "data:mine", items: [email] }]]), []);
    await press(t.useNewer);
    await until(() => title() === "Other tab" && button(t.hideAll));
    await says("email");
    expect(document.body.textContent).not.toContain("phone");
  });

  it("asks about what the other tab has hidden in the same screenshot, after something else was hidden here", async () => {
    await open(guide("T"), null, [phone]);
    hiddenThere(email);
    await press(t.hideAll);
    await says(t.hidden);
    agree = false;
    await press(t.publish);
    expect([questions, calls]).toEqual([[count("en", t.confirmFlags, 1)], []]);
    await until(() => button(t.hideAll));
    await press(t.hideAll);
    await until(async () => (await loadDraft(own))?.guide.steps[0].image === "data:shot-60-10");
    server(() => answer(stored));
    await press(t.publish);
    await until(() => button(t.update));
    expect(questions).toHaveLength(1);
  });

  it("takes 'They're fine' only for what was shown", async () => {
    await open(guide("T"), null, [phone]);
    hiddenThere(email);
    await press(t.keepAll);
    await until(() => !button(t.hideAll));
    agree = false;
    await press(t.publish);
    expect([questions, calls]).toEqual([[count("en", t.confirmFlags, 1)], []]);
    await says("email");
    expect(document.body.textContent).not.toContain("phone");
  });

  it("asks before anything leaves this tab in which the other one has hidden something", async () => {
    await open(guide("T"));
    hiddenThere(email);
    const file = files();
    agree = false;
    await press("Markdown");
    await press(t.publish);
    expect(questions).toEqual(Array(2).fill(count("en", t.confirmFlags, 1)));
    expect([calls.length, file.mock.calls.length]).toEqual([0, 0]);
    await until(() => button(t.hideAll)); // and shows where
    agree = true;
    server(() => answer(stored));
    await press(t.publish);
    await until(() => button(t.update));
    expect(button(t.hideAll)).toBeUndefined();
    await press("Markdown"); // the author has said that it can stay
    expect([questions.length, file.mock.calls.length]).toEqual([3, 1]);
  });

  it("goes on with its own when the newer one is gone", async () => {
    await open(guide("T"));
    const me = newWriter((await listDrafts())[0].savedAt);
    await saveDraft(own, { guide: guide("Other tab"), frames: [], flags: [], editing: null, sending: null }, me);
    type(fields()[0], "This tab");
    await says(ui.errors.changedElsewhere);
    await removeDraft(own, me);
    await press(t.useNewer);
    await until(async () => (await drafts())[0] === "This tab");
    await until(() => !document.body.textContent!.includes(ui.errors.changedElsewhere));
    expect(title()).toBe("This tab");
  });
});

describe("a guide whose link was deleted in 'My guides'", () => {
  const anew = async () => {
    await until(() => button(t.publish) && !button(t.update));
    const [first, ...more] = await until(async () => ((await listDrafts())[0]?.published === false ? listDrafts() : null));
    expect(more).toEqual([]);
    return first;
  };

  it("is a new one again, and is saved, because it is nowhere else any more", async () => {
    // Another link was made from the same guide. That isn't this one's.
    const same = draftKey(guide("Public"), null);
    rememberPublished({ ...published, id: "xyz789abc0", from: same });
    rememberPublished(published);
    server(() => answer(guide("Public")));
    visit(`/studio?edit=${ID}`);
    await until(() => button(t.update));
    forgetDeleted(ID);
    back();
    const { key, title } = await anew();
    expect(title).toBe("Public");
    expect(key).not.toBe(same);
    back();
    await pause();
    expect(await places()).toEqual([key]);
    server(({ key }) => answer({ ...stored, id: "new456abc0", deleteToken: key }));
    await press(t.publish);
    await until(() => button(t.update));
    expect(sent("POST", "/api/guides")).toHaveLength(1);
  });

  it("brings along the changes that were left as a draft, unless there is no room for that", async () => {
    forgetDeleted(ID);
    const full = noRoomAt("new:");
    await open(guide("Mine"), { id: ID, base: null });
    await says(ui.studio.notKept);
    await pause();
    expect(await places()).toEqual([editKey(ID)]);
    full.mockRestore();
    close();
    await pause();
    for (const { key, savedAt } of await listDrafts()) await removeDraft(key, newWriter(savedAt));
    // A second link was on its way, too. It may have to be taken back.
    await open(guide("Mine"), { id: ID, base: null }, [], { sending: KEY });
    expect(await anew()).toMatchObject({ title: "Mine", sending: KEY });
  });

  it("is a new one also in a tab that never learned of the link", async () => {
    const own = draftKey(guide("T"), null);
    await open(guide("T"));
    // Publishing it in the other tab moved the draft, and deleting it there took it off the list.
    await removeDraft(own, newWriter((await listDrafts())[0].savedAt));
    rememberPublished({ ...published, from: own });
    forgetDeleted(ID);
    back();
    const [{ key }] = await until(async () => ((await listDrafts()).length ? listDrafts() : null));
    expect(key).not.toBe(own);
    back();
    await pause();
    expect(await places()).toEqual([key]);
    expect(title()).toBe("T");
  });

  it("has no link that stays when its changes are discarded", async () => {
    await save(guide("Mine"), { id: ID, base: null });
    visit("/studio");
    await says("with changes that aren't published yet");
    close();
    forgetDeleted(ID);
    visit("/studio");
    await says("not published yet");
    expect(document.body.textContent).not.toContain("with changes that aren't published yet");
    await press(ui.studio.discard);
    expect(questions).toEqual([fill(ui.studio.confirmDrop, { title: "Mine" })]);
  });

  it("goes on with the changes to it when its old edit link is opened, and doesn't put it back on the list", async () => {
    await save(guide("Mine"), { id: ID, base: null });
    forgetDeleted(ID);
    visit(`/studio?edit=${ID}#key=${KEY}`);
    expect((await anew()).title).toBe("Mine");
    expect(findPublished(ID)).toBeNull();
  });

  it("doesn't come back on the list with the late answer to an update", async () => {
    rememberPublished(published);
    await open(guide("Mine"), { id: ID, base: null });
    const wait = later();
    server(() => wait.reply);
    await press(t.update);
    await until(() => calls.length);
    forgetDeleted(ID);
    const copy = vi.spyOn(navigator.clipboard, "writeText");
    wait.give(answer({ id: ID, updatedAt: "2026-12-24T00:00:00.000Z" }));
    expect((await anew()).title).toBe("Mine"); // this is the only copy now
    expect(findPublished(ID)).toBeNull();
    expect(copy).not.toHaveBeenCalled(); // the link is dead
  });

  it("doesn't come back with the late answer to a new link either, but does when it is published again", async () => {
    forgetDeleted(ID); // some time ago
    await open(guide("T"));
    let wait = later();
    server(() => wait.reply);
    await press(t.publish);
    await until(() => calls.length);
    forgetDeleted(ID); // with an account, the list knows a guide as soon as the server does
    wait.give(answer(stored));
    await idle();
    await pause();
    expect(button(t.update)).toBeUndefined();
    expect(findPublished(ID)).toBeNull();
    expect((await listDrafts()).map(({ key, sending }) => [key, sending ?? null])).toEqual([[draftKey(guide("T"), null), null]]);
    // The same key would lead to the same link.
    wait = later();
    await press(t.publish);
    wait.give(answer(stored));
    await until(() => button(t.update));
    expect(findPublished(ID)).toMatchObject({ title: "T", deleteToken: KEY });
  });

  it("still has its link when it was only taken off the list", async () => {
    rememberPublished(published);
    await open(guide("Mine"), { id: ID, base: null });
    forgetPublished(ID);
    back();
    await pause();
    expect(button(t.update)).toBeTruthy();
    expect(await places()).toEqual([editKey(ID)]);
  });

  it("stays off the list when it was taken off while an update was on its way", async () => {
    rememberPublished(published);
    await open(guide("Mine"), { id: ID, base: null });
    const wait = later();
    server(() => wait.reply);
    await press(t.update);
    await until(() => calls.length);
    forgetPublished(ID);
    wait.give(answer({ id: ID, updatedAt: "2026-12-24T00:00:00.000Z" }));
    await says(t.updatedCopied); // that worked: the guide is still there
    expect(findPublished(ID)).toBeNull();
  });

  it("stays as it is while something is on its way", async () => {
    await open(guide("Mine"), { id: ID, base: null });
    const wait = later();
    server(() => wait.reply);
    await press(t.simplify);
    forgetDeleted(ID);
    back();
    await pause();
    expect(button(t.update)).toBeTruthy();
    wait.give(answer({}, 500));
    await anew(); // as soon as that is over
    const wrong = fill(ui.errors.server.other, { n: "500" });
    await says(wrong); // the author has to know, although the editor starts afresh
    type(fields()[0], "Mine, too");
    await until(() => !document.body.textContent!.includes(wrong));
  });

  it("waits until a finished video is downloaded, or not wanted any more", async () => {
    await open(guide("Mine"), { id: ID, base: null });
    await press(t.exportVideo);
    await press(ui.video.make);
    await until(() => button(ui.video.download));
    forgetDeleted(ID);
    back();
    await pause();
    expect(button(ui.video.download)).toBeTruthy();
    expect(leave()).toBe("asks"); // it took a while to make
    shut();
    await anew();
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("still says what went wrong once a video is out of the way, or the page is back in sight", async () => {
    const wrong = fill(ui.errors.server.other, { n: "500" });
    for (const waits of ["video", "page"]) {
      const render = await open(guide("Mine"), { id: ID, base: null });
      const wait = later();
      server(() => wait.reply);
      await press(t.update);
      await until(() => calls.length);
      forgetDeleted(ID);
      if (waits === "video") {
        await press(t.exportVideo);
        await press(ui.video.make);
        await until(() => button(ui.video.download));
      } else render(<App shown={false} />);
      await pause();
      wait.give(answer({}, 500));
      await pause();
      expect(await places()).toEqual([editKey(ID)]);
      if (waits === "video") shut();
      else render(<App />);
      const { key } = await anew();
      await says(wrong);
      close();
      forgetPublished(ID);
      localStorage.clear();
      calls.length = 0;
      await removeDraft(key, newWriter((await listDrafts())[0].savedAt));
    }
  });

  it("says that only as long as it is news, and only of the guide that it is about", async () => {
    const wrong = fill(ui.errors.server.other, { n: "500" });
    const [other, OTHER] = [guide("Other", { createdAt: "2026-12-02T10:00:00.000Z" }), "zzzzzzzzzz"];
    await save(other, { id: OTHER, base: null });
    await open(guide("Mine"), { id: ID, base: null });
    await press(t.simplify);
    await says(wrong);
    type(fields()[0], "Mine, too");
    await until(() => !document.body.textContent!.includes(wrong));
    forgetDeleted(ID);
    back();
    const mine = await until(async () => (await listDrafts()).find((d) => d.title === "Mine, too" && d.key !== editKey(ID)));
    expect(document.body.textContent).not.toContain(wrong);
    // The other guide is open by the time that this one gets its answer, and its own trouble is over.
    await press(t.simplify);
    await says(wrong);
    const wait = later();
    server(() => wait.reply);
    await press(t.simplify);
    await until(() => calls.length === 3);
    await press("New");
    await until(() => button(ui.studio.resume, 1));
    await press(ui.studio.resume, [...document.querySelectorAll("li")].findIndex((li) => li.textContent!.includes("Other")));
    await until(() => title() === "Other");
    forgetDeleted(OTHER);
    wait.give(answer({}, 500));
    await until(async () => !(await places()).includes(editKey(OTHER)));
    expect((await places()).length).toBe(2);
    expect(await places()).toContain(mine.key);
    expect(document.body.textContent).not.toContain(wrong);
  });

  it("doesn't say it of the next guide", async () => {
    const wrong = fill(ui.errors.server.other, { n: "500" });
    await save(guide("Next"), { id: ID, base: null });
    await open(guide("Mine"));
    await press(t.simplify);
    await says(wrong);
    await press("New");
    await until(() => button(ui.studio.resume, 1));
    await press(ui.studio.resume, [...document.querySelectorAll("li")].findIndex((li) => li.textContent!.includes("Next")));
    await until(() => title() === "Next");
    forgetDeleted(ID);
    back();
    await until(async () => !(await places()).includes(editKey(ID)));
    expect((await drafts()).sort()).toEqual(["Mine", "Next"]);
    expect(title()).toBe("Next");
    expect(document.body.textContent).not.toContain(wrong);
  });

  it("doesn't say it again when 'New guide' can't save the guide and brings it back", async () => {
    const wrong = fill(ui.errors.server.other, { n: "500" });
    await open(guide("Mine"), { id: ID, base: null });
    const wait = later();
    server(() => wait.reply);
    await press(t.update);
    await until(() => calls.length);
    forgetDeleted(ID);
    wait.give(answer({}, 500));
    await anew();
    await says(wrong);
    breakStorage("QuotaExceededError");
    type(fields()[0], "Mine, too");
    await says(ui.studio.notKept);
    await press("New");
    await until(() => !button(ui.studio.start));
    await until(() => title() === "Mine, too");
    expect(document.body.textContent).toContain(ui.studio.notKept);
    expect(document.body.textContent).not.toContain(wrong);
    breakStorage(null);
    type(fields()[0], "Mine at last");
    await until(async () => (await drafts()).includes("Mine at last"));
  });

  it("isn't brought back by a page that Next.js has let go of", async () => {
    await open(guide("Mine"), { id: ID, base: null });
    const wait = later();
    server(() => wait.reply);
    await press(t.update);
    await until(() => calls.length);
    close();
    forgetDeleted(ID);
    visit("/studio");
    await press(ui.studio.discard);
    await until(async () => (await places()).length === 0);
    wait.give(answer({ id: ID, updatedAt: "2026-12-24T00:00:00.000Z" }));
    await pause(60);
    expect(await places()).toEqual([]);
  });
});

describe("a video", () => {
  it("goes when its editor goes, and nothing waits for it after that", async () => {
    const ready = drawing.video;
    for (const made of [true, false]) {
      if (!made) drawing.video = new Promise(() => {});
      const render = await open(guide("Mine"), { id: ID, base: null });
      await press(t.exportVideo);
      await press(ui.video.make);
      if (made) await until(() => button(ui.video.download));
      expect(leave()).toBe("asks");
      // The Back button, and "New guide" from there
      render(<App shown={false} />);
      await pause();
      expect(leave()).toBe(made ? "goes" : "asks");
      await press("New");
      render(<App />);
      await press(ui.studio.resume);
      await until(() => title() === "Mine");
      expect(document.querySelector("dialog")).toBeNull();
      expect(leave()).toBe("goes");
      forgetDeleted(ID);
      back();
      const [{ key, savedAt }] = await until(async () => ((await places())[0] === editKey(ID) ? null : listDrafts()));
      close();
      forgetPublished(ID);
      localStorage.clear();
      await removeDraft(key, newWriter(savedAt));
      drawing.video = ready;
    }
  });

  it("is still there when the author comes back to it", async () => {
    const render = await open(guide("T"));
    await press(t.exportVideo);
    await press(ui.video.make);
    await until(() => button(ui.video.download));
    render(<App shown={false} />);
    await pause();
    render(<App />);
    await until(() => document.querySelector("dialog")!.open);
    expect(button(ui.video.download)).toBeTruthy();
    expect(leave()).toBe("asks");
    shut();
    expect(leave()).toBe("goes");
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
    // The link stays the one that was given to people, from the day it was made.
    expect(findPublished(ID)).toEqual({ ...published, title: "Mine", version: "2026-12-24T00:00:00.000Z" });
    // From now on, this is the version that changes are made to.
    type(fields()[0], "Mine again");
    await press(t.update);
    await until(() => calls.length === 3);
    expect(calls.at(-1)!.version).toBe("2026-12-24T00:00:00.000Z");
    await until(() => !document.body.textContent!.includes(t.changed));
    // What is typed after that isn't at the link, and it says so.
    type(fields()[0], "Mine, later");
    await says(t.changed);
  });

  it("can take the public version instead, and Undo brings the changes back", async () => {
    await open(guide("Mine"), { id: ID, base: null });
    const steps = [{ ...guide("").steps[0], image: "data:theirs" }];
    server(({ method }) =>
      method === "GET" ? answer(guide("Theirs", { updatedAt: theirs, steps })) : answer({ code: "changedElsewhere", version: theirs }, 409),
    );
    await press(t.update);
    await press(t.usePublic);
    await until(() => title() === "Theirs");
    await until(async () => (await drafts()).length === 0);
    // Its screenshots are there to choose from.
    await press(t.changeScreenshot);
    await until(() => document.querySelector<HTMLImageElement>("button[title] > img[alt='']")?.src === "data:theirs");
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

  it("hides them in the screenshots that no step uses, too", async () => {
    const frames = ["data:shot", "data:unused"].map((dataUrl, t) => ({ t, dataUrl }));
    await open(guide("T"), null, [email, { ...email, image: "data:unused" }], { frames });
    await press(t.hideAll);
    await says(t.hidden);
    await until(async () => (await loadDraft(draftKey(guide("T"), null)))?.flags.length === 0);
    const draft = (await loadDraft(draftKey(guide("T"), null)))!;
    expect(draft.frames.map((f) => f.dataUrl)).toEqual(["data:shot-10", "data:unused-10"]);
    expect(draft.guide.steps[0].image).toBe("data:shot-10");
  });

  it("keeps the marks in screenshots that no step uses, when the author says that the ones in view are fine", async () => {
    const frames = ["data:shot", "data:unused"].map((dataUrl, t) => ({ t, dataUrl }));
    await open(guide("T"), null, [email, { ...email, image: "data:unused" }], { frames });
    await press(t.keepAll);
    await until(() => !button(t.hideAll));
    await until(async () => (await loadDraft(draftKey(guide("T"), null)))?.flags.map((f) => f.image).join() === "data:unused");
  });

  it("says so when a screenshot can't be covered, and goes on pointing at the detail", async () => {
    await open(guide("T"), null, [email]);
    drawing.ready = Promise.reject(new Error("no canvas"));
    await press(t.hideAll);
    await says(t.hideFailed);
    expect(button(t.hideAll)).toBeTruthy();
    expect(document.body.textContent).not.toContain(t.hidden);
  });

  it("asks before any export while they can be seen, and still points at them after it", async () => {
    await open(guide("T"), null, [email]);
    const file = files();
    window.print = vi.fn();
    agree = false;
    const exports = [t.exportVideo, "PDF", t.exportHtml, "Markdown"];
    for (const name of exports) await press(name);
    expect(questions).toEqual(exports.map(() => count("en", t.confirmFlags, 1)));
    await pause();
    expect(document.querySelector("dialog")).toBeNull();
    expect(button(t.preview)).toBeTruthy(); // the PDF starts with the preview
    expect(file).not.toHaveBeenCalled();
    agree = true;
    await press("Markdown");
    expect(file).toHaveBeenCalledTimes(1);
    expect(button(t.hideAll)).toBeTruthy();
    // Once the author has said that they can stay, nothing asks again.
    await press(t.keepAll);
    await until(() => !button(t.hideAll));
    await press("Markdown");
    expect(questions).toHaveLength(5);
    await press("PDF");
    await until(() => vi.mocked(window.print).mock.calls.length);
    expect(button(t.back)).toBeTruthy();
  });

  it("points out again what Undo brings back into view", async () => {
    await open(guide("T"), null, [email]);
    await press(t.hideAll);
    await says(t.hidden);
    expect(button(t.hideAll)).toBeUndefined();
    await press(t.undo);
    await until(() => button(t.hideAll));
  });

  /** Begins to hide things in the first step. What comes back draws over an area that starts at `x`. */
  const byHand = async () => {
    await press(t.hide);
    const shot = await until(() => document.querySelector<HTMLElement>("[role=group]"));
    shot.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
    shot.setPointerCapture = () => {};
    return (x: number) => {
      for (const [type, clientX, clientY] of [["pointerdown", x, 10], ["pointerup", x + 20, 30]] as const) {
        shot.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId: 1, bubbles: true }));
      }
    };
  };

  it("does the same for what was hidden by hand, also when something else was hidden after that", async () => {
    await open(guide("T"));
    const cover = await byHand();
    cover(10);
    await says(t.hidden);
    await press(t.undo);
    await until(() => button(t.hideAll));
    cover(60);
    await says(t.hidden);
    await press(t.undo);
    const marks = () => document.querySelectorAll("[role=group] .border-dashed").length;
    await until(() => marks() === 2);
    // Once the author has said that they can stay, that is so, also after the next Undo.
    await press(t.keepAll);
    await until(() => marks() === 0);
    type(fields()[0], "T2");
    await until(() => title() === "T2");
    await press(t.undo);
    await until(() => title() === "T");
    expect(marks()).toBe(0);
  });

  it("takes a second go at the same spot in place of the first one", async () => {
    const file = files();
    await open(guide("T"));
    const cover = await byHand();
    cover(10);
    await says(t.hidden);
    await press(t.undo);
    await until(() => button(t.hideAll));
    cover(14); // nobody draws the same box twice: this one leaves a strip of the first in view
    await until(() => !button(t.hideAll));
    await press("Markdown");
    expect([questions.length, file.mock.calls.length]).toEqual([0, 1]);
  });

  it("points out in other guides what 'They're fine' was said of, once that is undone", async () => {
    await open(guide("T"));
    (await byHand())(10);
    await says(t.hidden);
    await press(t.undo);
    const other = () => flagExposed({ guide: guide("Other"), frames: [], flags: [] }).flags.length;
    await until(() => button(t.hideAll));
    await press(t.keepAll);
    await until(() => !button(t.hideAll));
    expect(other()).toBe(0);
    await press(t.undo);
    await until(() => button(t.hideAll));
    expect(other()).toBe(1);
  });

  it("covers one area after the other: the picture is another one after the first, and the second would get lost", async () => {
    await open(guide("T"));
    const cover = await byHand();
    let done!: () => void;
    drawing.ready = new Promise((r) => (done = r));
    cover(10);
    await says(t.hiding);
    cover(60);
    done();
    await says(t.hidden);
    expect(drawing.covered).toEqual([10]);
    cover(60);
    await until(async () => (await loadDraft((await listDrafts())[0].key))?.guide.steps[0].image === "data:shot-10-60");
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
    expect(leave()).toBe("asks");
    breakStorage(null);
    await press("New");
    await says(ui.studio.continue);
    expect(await drafts()).toEqual(["Mine"]);
  });

  it("are being saved while the start page is there already, and the browser asks until they are", async () => {
    await open(guide("T"));
    type(fields()[0], "Mine");
    await press("New");
    expect(leave()).toBe("asks");
    await until(async () => (await drafts())[0] === "Mine");
    await until(() => leave() === "goes");
  });

  it("are looked at again when the Back button brings this page out again", async () => {
    const render = await open(guide("T"));
    render(<App shown={false} />);
    await pause();
    const other = { guide: guide("Other page"), frames: [], flags: [], editing: null, sending: null };
    await saveDraft(draftKey(guide("T"), null), other, newWriter((await listDrafts())[0].savedAt));
    render(<App />);
    await until(() => title() === "Other page");
  });

  it("brings back the guide of an edit link, not another one that couldn't be saved either", async () => {
    const two = "xyz789abc0";
    await save(guide("A"), { id: ID, base: null });
    await save(guide("B"), { id: two, base: null });
    for (const [id, name] of [[ID, "A"], [two, "B"]]) {
      breakStorage(null);
      visit(`/studio?edit=${id}`);
      await until(() => title() === name);
      breakStorage("QuotaExceededError");
      type(fields()[0], `Mine ${name}`);
      await says(ui.studio.notKept);
      close();
    }
    breakStorage(null);
    for (const [id, name] of [[ID, "Mine A"], [two, "Mine B"]]) {
      visit(`/studio?edit=${id}`);
      await until(() => title()?.startsWith("Mine"));
      expect(title()).toBe(name);
      await until(async () => (await drafts()).includes(name));
      close();
    }
  });

  it("brings back what couldn't be saved after Next.js has let go of the page", async () => {
    for (const [address, editing] of [["/studio", null], [`/studio?edit=${ID}`, { id: ID, base: null }]] as const) {
      await open(guide("T"), editing);
      breakStorage("QuotaExceededError");
      type(fields()[0], "Mine");
      await says(ui.studio.notKept);
      close();
      expect(leave()).toBe("asks");
      visit(address);
      await until(() => title() === "Mine");
      await says(ui.studio.notKept);
      breakStorage(null);
      type(fields()[0], "Mine!");
      await until(() => !document.body.textContent!.includes(ui.studio.notKept));
      expect(await drafts()).toEqual(["Mine!"]);
      expect(leave()).toBe("goes");
      close();
      // Not for ever.
      visit("/studio");
      await says(ui.studio.continue);
      expect(title()).toBeUndefined();
      close();
      await removeDraft(draftKey(guide("T"), editing), newWriter((await listDrafts())[0].savedAt));
    }
  });

  it("are saved at once when the page goes out of sight", async () => {
    await open(guide("T"));
    type(fields()[0], "Mine");
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(async () => expect(await drafts()).toEqual(["Mine"]), { timeout: 300 }); // half of the pause after typing
  });

  it("can't be saved, but still be published", async () => {
    await open(guide("T"));
    breakStorage("QuotaExceededError");
    type(fields()[0], "Mine");
    await says(ui.studio.notKept);
    const wait = later();
    server(() => wait.reply);
    await press(t.publish);
    await until(() => calls.length);
    expect(calls[0].body.title).toBe("Mine");
    expect(leave()).toBe("asks");
    wait.give(answer(stored));
    await until(() => button(t.update));
    await until(() => leave() === "goes");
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

  it("doesn't take the newer one while its own is on the way to the database, because that one is refused", async () => {
    await open(guide("T"));
    const me = newWriter((await listDrafts())[0].savedAt);
    await saveDraft(draftKey(guide("T"), null), { guide: guide("Other tab"), frames: [], flags: [], editing: null, sending: null }, me);
    type(fields()[0], "This tab");
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange")); // saves at once
    visibility.mockRestore();
    window.dispatchEvent(new Event("focus"));
    await says(ui.errors.changedElsewhere);
    await pause();
    expect(title()).toBe("This tab");
    await press(t.useNewer);
    await until(() => title() === "Other tab");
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
    input.files = video;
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

  it("has the AI's ring and its marks on the screenshots that they are about", async () => {
    drawing.frames = ["data:a", "data:b"].map((dataUrl, t) => ({ t, dataUrl }));
    const steps = [0, 1].map((frameIndex) => ({ title: "s", description: "", frameIndex, box_2d: frameIndex ? [400, 200, 600, 400] : null }));
    const sensitive = [{ frameIndex: 1, box_2d: [100, 100, 200, 300], what: "email" }];
    server(() => answer({ guide: { ...made.guide, steps, sensitive } }));
    visit("/studio");
    await upload();
    await until(async () => (await drafts()).length > 0);
    const draft = (await loadDraft((await listDrafts())[0].key))!;
    expect(draft.guide.steps.map((s) => [s.image, s.highlight])).toEqual([["data:a", null], ["data:b", { x: 30, y: 50 }]]);
    expect(draft.flags).toMatchObject([{ image: "data:b", what: "email" }]);
    const { x, y, w, h } = draft.flags[0].area;
    // All of the box, and a little more.
    expect([x < 10, y < 10, x + w > 30, y + h > 20, w < 25, h < 15]).toEqual(Array(6).fill(true));
  });

  it("is sent in a size that the server accepts", async () => {
    server(() => answer(made));
    for (const [kind, sent] of [["data:", "data:960"], ["data:detailed", "data:640"]]) {
      drawing.frames = [{ t: 0, dataUrl: kind + "x".repeat(4_000_000) }];
      visit("/studio");
      await upload();
      await until(() => title() === "Fresh");
      expect(calls.at(-1)!.body.frames).toEqual([{ t: 0, dataUrl: sent }]);
      close();
    }
  });

  it("asks before it takes the place of one that the AI couldn't take", async () => {
    visit("/studio");
    server(() => answer({ code: "aiBusy" }, 503));
    await upload();
    await says(ui.errors.aiBusy);
    agree = false;
    await upload();
    await pause();
    expect(questions).toEqual([ui.studio.confirmReplace]);
    expect(calls).toHaveLength(1);
    await press(ui.studio.discardRecording);
    await upload();
    await until(() => calls.length === 2);
    expect(questions).toHaveLength(1);
    await says(ui.errors.aiBusy);
    await press(ui.studio.discardRecording);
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

  /** A screen to share. Tells whether it has been given back. */
  const shareScreen = (getUserMedia: () => Promise<unknown> = () => Promise.reject(new Error("no microphone"))) => {
    const track = { readyState: "live", stop: vi.fn(), addEventListener() {} };
    const stream = Object.assign(new MediaStream(), { getTracks: () => [track], getVideoTracks: () => [track] });
    vi.stubGlobal("navigator", { languages: ["en"], vendor: "", mediaDevices: { getDisplayMedia: async () => stream, getUserMedia } });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    return track;
  };

  it("sends what was said as text, and the sound only when the browser has no live captions", async () => {
    vi.stubGlobal(
      "MediaRecorder",
      class {
        static isTypeSupported = (type: string) => type === "audio/webm";
        state = "recording";
        mimeType = "audio/webm";
        ondataavailable?: (e: { data: Blob }) => void;
        onstop?: () => void;
        start() {}
        stop() {
          this.ondataavailable?.({ data: new Blob(["x".repeat(3000)]) });
          this.onstop?.();
        }
      },
    );
    class Captions {
      onresult?: (e: object) => void;
      start() {
        setTimeout(() => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: " Click Save " }], { isFinal: true })] }));
      }
      stop() {}
    }
    server(() => answer(made));
    for (const captions of [undefined, Captions]) {
      vi.stubGlobal("SpeechRecognition", captions);
      shareScreen(async () => ({ getTracks: () => [] }));
      visit("/studio");
      await press(ui.studio.start);
      if (captions) await says("Click Save");
      await press(ui.studio.stop);
      await until(() => title() === "Fresh");
      const { transcript, audio } = calls.at(-1)!.body;
      if (captions) expect([transcript, audio]).toEqual([expect.stringMatching(/^\[\d\.\ds\] Click Save$/), null]);
      else expect([transcript, audio]).toEqual(["", { mime: "audio/webm", data: btoa("x".repeat(3000)) }]);
      close();
    }
  });

  it("ends by itself after five minutes", async () => {
    const track = shareScreen();
    server(() => answer(made));
    visit("/studio");
    await press(ui.studio.start);
    await until(() => button(ui.studio.stop));
    const began = performance.now();
    const clock = vi.spyOn(performance, "now").mockReturnValue(began + 299_000);
    drawing.tick();
    await says("4:5");
    expect(track.stop).not.toHaveBeenCalled();
    clock.mockReturnValue(began + 300_500);
    drawing.tick();
    await until(() => title() === "Fresh");
    expect(track.stop).toHaveBeenCalled();
  });

  it("is finished, not thrown away, when the page is left", async () => {
    const track = shareScreen();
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

  it("gives the screen back when the page is left before it has begun", async () => {
    const askForSound = vi.fn(() => new Promise(() => {})); // the browser's question stays open
    const track = shareScreen(askForSound);
    const render = visit("/studio");
    await press(ui.studio.start);
    await until(() => askForSound.mock.calls.length);
    expect(track.stop).not.toHaveBeenCalled();
    render(<App shown={false} />);
    await until(() => track.stop.mock.calls.length);
  });
});

describe("the form for a new guide", () => {
  const chosen = () => [...document.querySelectorAll("select")].map((s) => s.value);
  const browser = (...languages: string[]) => vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);

  it("starts with the language of the site, and in English with the browser's", async () => {
    browser("de-AT", "en-IN");
    for (const lang of LOCALES) {
      visit("/studio", lang);
      const expected = lang === "en" ? "de" : lang.split("-")[0];
      await until(() => chosen().map((code) => code.split("-")[0]).join() === [expected, expected].join());
      close();
    }
    browser("en-IN", "de");
    visit("/studio");
    await until(() => chosen().join() === "en-IN,en-US");
  });

  it("remembers what was chosen", async () => {
    browser("en-US");
    visit("/studio");
    await until(() => chosen().length === 2);
    type(document.querySelectorAll("select")[1], "ja-JP");
    await until(() => chosen()[1] === "ja-JP");
    close();
    visit("/studio", "hi");
    await until(() => chosen().join() === "en-US,ja-JP");
  });

  it("doesn't take its own choice for one of the author's when the Back button fills in the form again", async () => {
    browser("de-AT");
    const remembered = () => localStorage.getItem("stepcast:languages");
    const filledIn = async (...codes: string[]) => {
      history.replaceState(null, "", "/studio");
      arrive(<App />, (page) => page.querySelectorAll("select").forEach((select, i) => (select.value = codes[i])));
      await until(() => chosen().join() === codes.join());
      await pause();
      close();
    };
    await filledIn("de-DE", "de-DE");
    expect(remembered()).toBeNull();
    await filledIn("hi-IN", "ja-JP");
    expect(JSON.parse(remembered()!)).toEqual({ speech: "hi-IN", guide: "ja-JP" });
  });

  it("takes over what was filled in before the page worked", async () => {
    browser("en-US");
    const wait = later();
    server(() => wait.reply);
    history.replaceState(null, "", "/studio");
    const field = <T extends HTMLElement = HTMLInputElement>(which: string) => document.querySelector<T>(which)!;
    let file!: HTMLInputElement;
    arrive(<App />, (page) => {
      field("input.field").value = "Typed early";
      page.querySelectorAll("select")[1].value = "hi-IN";
      field("input[type=checkbox]").checked = false;
      file = field("input[type=file]");
      file.files = video;
    });
    await until(() => calls.length);
    expect(file.files).toHaveLength(0); // or it would be taken once more when this page is shown again
    expect(calls[0].body).toMatchObject({ hint: "Typed early", language: "hi-IN" });
    wait.give(answer({ code: "aiBusy" }, 503));
    await says(ui.errors.aiBusy);
    expect(field("input.field").value).toBe("Typed early");
    expect(field("input[type=checkbox]").checked).toBe(false);
    expect(chosen()).toEqual(["en-US", "hi-IN"]);
    await press(ui.studio.discardRecording);
  });
});

describe("the steps", () => {
  const steps = ["One", "Two", "Three"].map((title) => ({ id: title, title, description: "", image: "data:shot", highlight: { x: 1, y: 2 } }));
  const saved = async () => (await loadDraft(draftKey(guide("T"), null)))!.guide.steps;
  const order = (...titles: string[]) => until(async () => (await saved()).map((s) => s.title).join() === titles.join());

  it("can be moved, deleted and added, each at its own place", async () => {
    await open(guide("T", { steps }));
    await press(fill(t.deleteStep, { n: 2 }));
    await order("One", "Three");
    await press(fill(t.moveUpStep, { n: 2 }));
    await order("Three", "One");
    await press(t.addBelow);
    await order("Three", t.newStep, "One");
    await press(t.undo);
    await press(t.undo);
    await press(t.undo);
    await order("One", "Two", "Three");
  });

  it("are 60 at most, because more can't be published", async () => {
    await open(guide("T", { steps: Array.from({ length: 59 }, (_, i) => ({ id: String(i), title: "s", description: "", image: null })) }));
    await press(t.addBelow);
    await until(() => (button(t.addBelow) as HTMLButtonElement).disabled);
    expect(button(t.addBelow)!.title).toBe(count("en", ui.errors.tooManySteps, 60));
  });

  it("lose the ring together with the screenshot", async () => {
    await open(guide("T", { steps }));
    await press(t.removeScreenshot, 1);
    await until(async () => (await saved())[1].image === null);
    expect((await saved()).map((s) => s.highlight)).toEqual([{ x: 1, y: 2 }, null, { x: 1, y: 2 }]);
  });

  it("have no tip when there is only a space in it, and a tip can be typed with spaces", async () => {
    await open(guide("T"));
    type(fields()[4], " ");
    type(fields()[3], "Text!");
    await until(async () => (await saved())[0].description === "Text!");
    expect((await saved())[0].tip).toBeUndefined();
    type(fields()[4], "Two ");
    await until(() => fields()[4].value === "Two ");
  });
});

it("previews a guide as readers will see it, but without a day: that is the link's, and this can be newer", async () => {
  for (const editing of [null, { id: ID, base: null }]) {
    await open(guide("Use **Save**", { updatedAt: "2026-12-02T00:00:00.000Z" }), editing);
    await press(t.preview);
    await until(() => document.querySelector("article strong")?.textContent === "Save");
    expect(document.querySelector("article time")).toBeNull();
    await press(t.back);
    await until(() => title() === "Use **Save**");
    close();
  }
});

it("asks before 'Start over' throws something away, and says when it couldn't take back the link", async () => {
  await open(guide("T"), null, [], { sending: KEY });
  agree = false;
  await press(t.startOver);
  await pause();
  expect(questions).toEqual([ui.studio.confirmDiscard]);
  expect(title()).toBe("T");
  agree = true;
  await press(t.startOver); // the server fails
  await says("500");
  expect(await drafts()).toEqual(["T"]);
  close();
  await open(guide("T"), { id: ID, base: null });
  agree = false;
  await press(t.startOver);
  expect(questions.at(-1)).toBe(ui.studio.confirmStop);
});

it("makes the screenshots of a big guide smaller before they are sent, and knows them when they come back", async () => {
  const big = `data:${"x".repeat(1_600_000)}`;
  const steps = (image: string) => [{ id: "a", title: "s", description: "", image }];
  await open(guide("T", { steps: steps(big) }));
  server(() => answer(stored));
  await press(t.publish);
  await until(() => button(t.update));
  expect(calls[0].body.steps[0].image).toBe("data:1024");
  expect((await until(() => document.querySelector("img")))!.src).toBe(big);
  server(({ method }) => (method === "GET" ? answer(guide("Public", { steps: steps("data:1024") })) : answer({ code: "changedElsewhere", version: "2" }, 409)));
  await press(t.update);
  await says(ui.errors.changedElsewhere);
  // Another tab hides something in the big one. The small one shows it, too.
  remember(new Map([[big, { to: "data:hidden", items: [email] }]]), []);
  await press(t.usePublic);
  await until(() => title() === "Public" && button(t.hideAll));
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
