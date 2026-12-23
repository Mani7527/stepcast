// @vitest-environment happy-dom
// The player that shows a guide step by step, with a voice that does what the test says; and what counts its readers.

import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Player from "@/components/Player";
import { CountView, Helpful } from "@/components/Reactions";
import type { Guide } from "@/lib/types";
import { answer, button, calls, close, ID, pause, press, says, server, show, ui, until } from "./page";

const t = ui.player;
const guide: Guide = {
  title: "Use **Save**",
  summary: "",
  transcript: "",
  createdAt: "",
  lang: "en-US",
  steps: ["One", "Two", "Three"].map((title) => ({ id: title, title, description: "", image: null, ...(title === "Two" && { tip: "A **tip**" }) })),
};

type Utterance = { text: string; lang: string; onend?: () => void; onerror?: () => void };
/** What the voice has been given to say, until it is cut off. */
let saying: Utterance[];
const voice = Object.assign(new EventTarget(), {
  speaking: false,
  pending: false,
  getVoices: () => [{ lang: "en-GB" }],
  speak: (u: Utterance) => void (saying.push(u), (voice.speaking = true)),
  cancel: () => void ((saying = []), (voice.speaking = false)),
});

beforeEach(() => {
  saying = [];
  voice.speaking = false;
  vi.stubGlobal("speechSynthesis", voice);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(readonly text: string) {}
    },
  );
  Element.prototype.scrollTo = async () => {}; // a promise, as in new browsers
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
});
afterEach(() => {
  close();
  calls.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const at = (step: string) => until(() => document.querySelector("p.font-bold")?.textContent?.endsWith(step));
const key = (k: string, more = {}) => {
  const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...more });
  document.querySelector("[role=group]")!.dispatchEvent(e);
  return e.defaultPrevented;
};

describe("Player", () => {
  it("goes through the steps by hand and with the arrow keys, but not past the end", async () => {
    show(<Player guide={guide} takeFocus />);
    await at("One");
    await until(() => document.activeElement === document.querySelector("[role=group]"));
    expect(document.querySelector("[role=group]")!.getAttribute("aria-label")).toBe("Use Save");
    key("ArrowLeft");
    await press(t.next);
    await at("Two");
    await says("💡 A tip");
    key("ArrowRight");
    await at("Three");
    button(t.next)!.click();
    key("ArrowRight");
    await pause();
    await at("Three");
    expect(button(t.replay)).toBeTruthy();
    expect(key("ArrowLeft", { altKey: true })).toBe(false); // the browser goes back with that
    await at("Three");
  });

  it("moves on at reading speed, and stops at the end", async () => {
    show(<Player guide={guide} />);
    await press(t.play);
    await until(() => button(t.pause));
    for (const step of ["Two", "Three"]) {
      await vi.advanceTimersByTimeAsync(3600);
      await at(step);
    }
    await vi.advanceTimersByTimeAsync(3600);
    await until(() => button(t.replay));
    expect(saying).toEqual([]);
  });

  it("moves on when the voice is through with a step, tip included", async () => {
    show(<Player guide={guide} />);
    await press(t.play);
    await press(t.readAloud);
    await until(() => saying.length);
    expect(saying.map((u) => u.text)).toEqual(["One."]);
    await vi.advanceTimersByTimeAsync(5000);
    await at("One"); // a slow voice isn't cut off
    saying[0].onend!();
    await vi.advanceTimersByTimeAsync(600);
    await at("Two");
    await until(() => saying.length === 2);
    expect(saying.map((u) => u.text)).toEqual(["Two.", "A tip."]);
    saying[0].onend?.();
    await vi.advanceTimersByTimeAsync(600);
    await at("Two");
    saying[1].onend!();
    await vi.advanceTimersByTimeAsync(600);
    await at("Three");
  });

  it("carries on, and says so, when the voice fails or never ends", async () => {
    show(<Player guide={guide} />);
    await press(t.play);
    await press(t.readAloud);
    await until(() => saying.length);
    saying[0].onerror!();
    await says(t.voiceFailed);
    await vi.advanceTimersByTimeAsync(3600);
    await at("Two");
    await until(() => saying.length); // and tries again
    await vi.advanceTimersByTimeAsync(14_500);
    await at("Three");
    expect(button(t.stopReading)).toBeTruthy();
  });

  it("falls silent when the page is left, and doesn't start again by itself", async () => {
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Player guide={guide} />
      </Activity>
    );
    const render = show(page("visible"));
    await press(t.readAloud);
    await until(() => saying.length);
    render(page("hidden"));
    await until(() => !voice.speaking);
    render(page("visible"));
    await until(() => button(t.readAloud));
    expect(saying).toEqual([]);
  });

  it("says when the device has no voice for the language", async () => {
    show(<Player guide={{ ...guide, lang: "ta-IN" }} />);
    await press(t.readAloud);
    await says("Tamil");
    expect(button(t.readAloud)).toBeTruthy(); // nothing to stop
    expect(saying).toEqual([]);
  });
});

describe("Reactions", () => {
  beforeEach(() => {
    sessionStorage.clear();
    server(() => answer(null, 200));
  });
  const page = (
    <>
      <CountView id={ID} />
      <Helpful id={ID} />
    </>
  );

  it("count a view and an answer once, also when the page is opened again", async () => {
    show(page);
    await press(ui.reactions.yes);
    await says(ui.reactions.thanks);
    close();
    show(page);
    await says(ui.reactions.thanks);
    expect(calls.map((c) => [c.path, c.body.event])).toEqual([
      [`/api/guides/${ID}/event`, "view"],
      [`/api/guides/${ID}/event`, "helpful"],
    ]);
  });

  it("are for each guide on its own", async () => {
    show(page);
    await press(ui.reactions.no);
    close();
    show(<Helpful id="another123" />);
    await says(ui.reactions.question);
  });
});
