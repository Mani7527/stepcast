// @vitest-environment happy-dom
// Small parts that many pages share: text boxes, menus, the language of the site, the dialog that makes a video.

import { Activity, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GrowingText from "@/components/GrowingText";
import LanguageMenu from "@/components/LanguageMenu";
import { useStatus } from "@/components/useStatus";
import VideoDialog from "@/components/VideoDialog";
import { LOCALE_NAMES } from "@/lib/i18n/config";
import { makeVideo } from "@/lib/video";
import { button, close, fields, pause, press, show, type, ui, until } from "./page";

vi.mock("@/lib/video", () => ({ canMakeVideo: () => true, makeVideo: vi.fn() }));
afterEach(() => {
  close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GrowingText", () => {
  const Field = ({ single }: { single: boolean }) => {
    const [text, setText] = useState("");
    return <GrowingText single={single} value={text} onChange={setText} />;
  };
  /** True when the Enter key would add a line. */
  const enter = (more = {}) =>
    fields()[0].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...more }));

  it("keeps a title on one line, also one that was pasted with several", async () => {
    show(<Field single />);
    await until(() => fields().length);
    type(fields()[0], "One \n\n  two\nthree");
    await until(() => fields()[0].value === "One two three");
    expect(enter()).toBe(false);
    expect(enter({ isComposing: true })).toBe(true); // that Enter chooses a word, as in Japanese
  });

  it("has as many lines as somebody types where they are allowed", async () => {
    show(<Field single={false} />);
    await until(() => fields().length);
    type(fields()[0], "One\ntwo");
    await until(() => fields()[0].value === "One\ntwo");
    expect(enter()).toBe(true);
  });
});

describe("the menu for the language of the site", () => {
  const menu = () => document.querySelector("details")!;

  it("closes with Escape, which gives the focus back, and with a tap next to it", async () => {
    show(<LanguageMenu />);
    await until(menu);
    await until(() => {
      menu().open = true;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      return !menu().open;
    });
    expect(document.activeElement).toBe(menu().querySelector("summary"));
    menu().open = true;
    menu().querySelector("li")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(menu().open).toBe(true);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(menu().open).toBe(false);
  });

  it("remembers the choice and opens the same page in that language", async () => {
    const go = vi.spyOn(location, "assign").mockImplementation(() => {});
    const again = vi.spyOn(location, "reload").mockImplementation(() => {});
    history.replaceState(null, "", "/studio?edit=abc123def0#key=x");
    show(<LanguageMenu />);
    await press(LOCALE_NAMES.hi);
    expect(document.cookie).toContain("stepcast_lang=hi");
    expect(go).toHaveBeenLastCalledWith("/hi/studio?edit=abc123def0#key=x");
    // A shared guide has one address for all of its readers.
    history.replaceState(null, "", "/g/abc123def0");
    await press(LOCALE_NAMES["pt-BR"]);
    expect(document.cookie).toContain("stepcast_lang=pt-BR");
    expect(go).toHaveBeenCalledTimes(1);
    expect(again).toHaveBeenCalledTimes(1);
    // The one it is in already
    await press(LOCALE_NAMES.en);
    expect(document.cookie).toContain("stepcast_lang=en");
    expect(go.mock.calls.length + again.mock.calls.length).toBe(2);
  });
});

it("says the same thing again as something new, so that screen readers do too", async () => {
  const Message = () => {
    const { status, say } = useStatus();
    return (
      <>
        <p role="status">{status}</p>
        <button onClick={() => say("Copied")}>Copy</button>
      </>
    );
  };
  show(<Message />);
  const message = () => document.querySelector("[role=status] > *");
  await press("Copy");
  const first = await until(message);
  await press("Copy");
  await until(() => message() !== first);
  expect(message()!.textContent).toBe("Copied");
});

describe("the dialog for videos", () => {
  const guide = { title: "T", summary: "", transcript: "", createdAt: "", steps: [] };
  const dialog = () => document.querySelector("dialog")!;

  it("stops the video with Cancel, and goes on with it when the dialog is only hidden with its page", async () => {
    let signal!: AbortSignal;
    vi.mocked(makeVideo).mockImplementation(
      (o) =>
        new Promise((_, reject) => {
          signal = o.signal;
          signal.addEventListener("abort", () => reject(new DOMException("", "AbortError")));
        }),
    );
    const onBusy = vi.fn();
    const onVideo = vi.fn();
    const onClose = vi.fn();
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <VideoDialog guide={guide} onBusy={onBusy} onVideo={onVideo} onClose={onClose} />
      </Activity>
    );
    const render = show(page("visible"));
    await until(() => dialog()?.open);
    await press(ui.video.make);
    await until(() => signal);
    await press(ui.common.cancel);
    expect(signal.aborted).toBe(true);
    // Cancelled, not failed: nothing to report, and it can start again.
    await until(() => onBusy.mock.calls.join() === "true,false");
    expect(onVideo.mock.calls).toEqual([[expect.any(Function)], [null]]);
    expect(document.querySelector("[role=alert]")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await press(ui.video.make);
    await until(() => !signal.aborted);
    // Another page of the site, and back
    render(page("hidden"));
    await until(() => !dialog().open);
    dialog().dispatchEvent(new Event("close"));
    render(page("visible"));
    await until(() => dialog().open);
    expect(signal.aborted).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    // Escape closes the dialog, and that ends it too.
    dialog().close();
    dialog().dispatchEvent(new Event("close"));
    expect(signal.aborted).toBe(true);
    expect(onClose).toHaveBeenCalled();
    await pause();
    expect(button(ui.video.download)).toBeUndefined();
  });

  const shut = () => {
    dialog().close();
    dialog().dispatchEvent(new Event("close"));
  };

  it("holds on to a finished video until it is downloaded, or not wanted any more", async () => {
    vi.mocked(makeVideo).mockResolvedValue(new Blob(["x"]));
    for (const downloaded of [true, false]) {
      const onBusy = vi.fn();
      const onVideo = vi.fn();
      show(<VideoDialog guide={guide} onBusy={onBusy} onVideo={onVideo} onClose={() => {}} />);
      await press(ui.video.make);
      const link = await until(() => button(ui.video.download));
      await until(() => onBusy.mock.calls.join() === "true,false");
      expect(onVideo).toHaveBeenLastCalledWith(expect.any(Function));
      const before = onVideo.mock.calls.length;
      link.addEventListener("click", (e) => e.preventDefault());
      if (downloaded) {
        link.click();
        expect(onVideo).toHaveBeenCalledTimes(before); // the browser hasn't seen to the click yet
        await until(() => onVideo.mock.calls.length > before);
        expect(onVideo).toHaveBeenLastCalledWith(null);
      }
      shut();
      expect(onVideo).toHaveBeenLastCalledWith(null);
      close();
    }
  });

  it("gives away how to get rid of a video, while it is made and after that", async () => {
    let signal!: AbortSignal;
    let done!: (video: Blob) => void;
    vi.mocked(makeVideo).mockImplementation((o) => ((signal = o.signal), new Promise((r) => (done = r))));
    const drop = vi.spyOn(URL, "revokeObjectURL");
    const onVideo = vi.fn();
    show(<VideoDialog guide={guide} onBusy={() => {}} onVideo={onVideo} onClose={() => {}} />);
    await press(ui.video.make);
    await until(() => signal);
    const [stop] = onVideo.mock.calls.at(-1)!;
    done(new Blob(["x"]));
    const { src } = await until(() => document.querySelector("video"));
    onVideo.mock.calls.at(-1)![0]();
    expect(drop.mock.calls).toEqual([[src]]);
    expect(signal.aborted).toBe(false);
    stop();
    expect(signal.aborted).toBe(true);
  });

  it("doesn't wait for a video that was ready just when the dialog was closed", async () => {
    let done!: (video: Blob) => void;
    vi.mocked(makeVideo).mockReturnValue(new Promise((r) => (done = r)));
    const onBusy = vi.fn();
    const onVideo = vi.fn();
    show(<VideoDialog guide={guide} onBusy={onBusy} onVideo={onVideo} onClose={() => {}} />);
    await press(ui.video.make);
    shut();
    done(new Blob(["x"]));
    await until(() => onBusy.mock.calls.join() === "true,false");
    expect(onVideo.mock.calls).toEqual([[expect.any(Function)], [null]]);
  });
});
