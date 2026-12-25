import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { askForNewGuide, onNewGuide } from "@/lib/new-guide";

beforeEach(() => vi.stubGlobal("window", new EventTarget()));
afterEach(() => vi.unstubAllGlobals());

it("reaches a Studio that is open, and one that is only about to be shown", () => {
  const start = vi.fn();
  let stop = onNewGuide(start);
  expect(start).not.toHaveBeenCalled();
  askForNewGuide();
  expect(start).toHaveBeenCalledTimes(1);
  stop(); // Next.js hides the page
  askForNewGuide();
  expect(start).toHaveBeenCalledTimes(1);
  stop = onNewGuide(start); // and shows it again
  expect(start).toHaveBeenCalledTimes(2);
  stop();
  // The Back button: nobody asked.
  onNewGuide(start)();
  expect(start).toHaveBeenCalledTimes(2);
});
