import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasVoice, say, stopSpeaking } from "@/lib/speech";

const voices = (...langs: string[]) => langs.map((lang) => ({ lang }));

describe("hasVoice", () => {
  it("compares languages, not regions, however the browser spells them", () => {
    expect(hasVoice("pt-BR", voices("en-US", "pt-PT"))).toBe(true);
    expect(hasVoice("hi-Latn", voices("hi_IN"))).toBe(true); // Hinglish is read by a Hindi voice
    expect(hasVoice("he-IL", voices("iw-IL"))).toBe(true);
    expect(hasVoice("id-ID", voices("in-ID"))).toBe(true);
    expect(hasVoice("ta-IN", voices("en-IN", "hi-IN"))).toBe(false);
  });
  it("gives an unknown list the benefit of the doubt", () => {
    expect(hasVoice("ta-IN", [])).toBe(true);
  });
});

describe("say", () => {
  const u = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance;
  let said: string[];
  let clock = 0;
  const synth = {
    speaking: false,
    pending: false,
    speak: (x: { text: string }) => void (said.push(x.text), (synth.speaking = true)),
    cancel: vi.fn(() => void (synth.speaking = false)),
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.advanceTimersByTime((clock += 10_000)); // each test is later than the one before, as in a real browser
    said = [];
    synth.speaking = false;
    synth.cancel.mockClear();
    vi.stubGlobal("speechSynthesis", synth);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("starts at once, because an iPhone only allows it right after a tap", () => {
    say([u("one"), u("two")]);
    expect(said).toEqual(["one", "two"]);
    expect(synth.cancel).not.toHaveBeenCalled();
  });

  it("waits a moment after something was cut off", () => {
    const stop = say([u("one")]);
    stop();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    say([u("two")]);
    expect(said).toEqual(["one"]);
    vi.advanceTimersByTime(250);
    expect(said).toEqual(["one", "two"]);
  });

  it("can be called off before it has started, and doesn't cancel silence", () => {
    say([u("one")])();
    const stop = say([u("two")]);
    stop();
    vi.advanceTimersByTime(1000);
    expect(said).toEqual(["one"]);
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    stopSpeaking();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
  });
});
