// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/lib/clipboard";
import { printGuide } from "@/lib/print";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("printing", () => {
  /** A screenshot on the page, or on one that Next.js keeps hidden in the background. */
  function screenshot({ shown = true, loads = true }) {
    const img = document.body.appendChild(document.createElement("article")).appendChild(document.createElement("img"));
    img.src = "x.jpg";
    Object.defineProperty(img, "naturalWidth", { value: loads ? 100 : 0 });
    Object.defineProperty(img, "complete", { value: true });
    img.getClientRects = () => (shown ? [new DOMRect()] : []) as unknown as DOMRectList;
    img.decode = async () => {};
  }

  it("names the file after the guide, and leaves the page's title as it was", async () => {
    document.title = "The page";
    const names: string[] = [];
    vi.stubGlobal("print", () => names.push(document.title));
    await printGuide("The guide", () => true);
    expect(names).toEqual(["The guide"]);
    expect(document.title).toBe("The page");
  });

  it("asks about screenshots that are missing, but not about those of a page in the background", async () => {
    const print = vi.fn();
    const ask = vi.fn(() => false);
    vi.stubGlobal("print", print);
    screenshot({});
    screenshot({ shown: false, loads: false });
    await printGuide("T", ask);
    expect([ask.mock.calls, print.mock.calls.length]).toEqual([[], 1]);
    screenshot({ loads: false });
    await printGuide("T", ask);
    expect([ask.mock.calls, print.mock.calls.length]).toEqual([[[1]], 1]);
  });
});

describe("copying", () => {
  const refuse = () => vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("NotAllowedError"));
  /** The old way to copy, which some apps still need. */
  const old = (works: boolean) => {
    const copied: string[] = [];
    document.execCommand = () => {
      copied.push((document.activeElement as HTMLTextAreaElement).value);
      return works;
    };
    return copied;
  };

  it("has a second way where the browser has no clipboard for pages, also in a dialog", async () => {
    refuse();
    const copied = old(true);
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.open = true;
    const button = dialog.appendChild(document.createElement("button"));
    button.focus();
    let parent: Element | null = null;
    vi.spyOn(HTMLTextAreaElement.prototype, "select").mockImplementation(function (this: HTMLTextAreaElement) {
      parent = this.parentElement;
      this.focus();
    });
    expect(await copyText("a link")).toBe(true);
    expect(copied).toEqual(["a link"]);
    expect(parent).toBe(dialog);
    expect(document.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("doesn't say it worked when the browser refused both", async () => {
    refuse();
    old(false);
    expect(await copyText("a link")).toBe(false);
  });
});
