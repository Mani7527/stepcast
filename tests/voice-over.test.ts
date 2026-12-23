// Asking the server for voice-overs. makeVideo() gets all of them first, and then stops here for want of a canvas.

import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import type { Guide } from "@/lib/types";
import { makeVideo } from "@/lib/video";

const guide = (...titles: string[]): Guide => ({
  title: "T",
  summary: "",
  transcript: "",
  createdAt: "",
  steps: titles.map((title, i) => ({ id: String(i), title, description: "", image: null })),
});
const sound = () => new Response(new Uint8Array(4));
const failure = (status: number, code: string) => new Response(JSON.stringify({ code }), { status });

let asked: string[];
let answer: (nth: number) => Response;
let decodes: boolean;
let ended: number;
const run = async (g: Guide, signal = new AbortController().signal) => {
  const end = makeVideo({ guide: g, voice: "Kore", signal, onProgress: () => {} })
    .then(
      () => "made",
      (e) => (e instanceof AppError ? e.code : e.name),
    )
    .finally(() => (ended = Date.now()));
  await vi.runAllTimersAsync();
  return end;
};

beforeAll(() => import("mediabunny")); // makeVideo() waits for it too, and not on a clock that a test can turn
beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  decodes = true;
  vi.stubGlobal(
    "OfflineAudioContext",
    class {
      async decodeAudioData() {
        if (!decodes) throw new DOMException("", "EncodingError");
        return { length: 1, getChannelData: () => new Float32Array(1) };
      }
    },
  );
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    if (init.signal?.aborted) throw new DOMException("", "AbortError");
    const { text } = JSON.parse(String(init.body));
    asked.push(text);
    return answer(asked.filter((x) => x === text).length);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("asks up to three times while the voices are overloaded", async () => {
  answer = (nth) => (nth < 3 ? failure(502, "voiceBusy") : sound());
  await run(guide("busy at first"));
  expect(asked).toHaveLength(3);
  asked = [];
  answer = () => failure(502, "voiceBusy");
  expect(await run(guide("busy for ever"))).toBe("voiceBusy");
  expect(asked).toHaveLength(3);
});

it("doesn't make anyone wait for that after Cancel", async () => {
  answer = () => failure(502, "voiceBusy");
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 1000);
  const began = Date.now();
  expect(await run(guide("busy when cancelled"), stop.signal)).toBe("AbortError");
  expect(asked).toHaveLength(1);
  expect(ended - began).toBe(1000);
});

it("puts a short pause between the pieces of a long text", async () => {
  answer = sound;
  const put = vi.fn();
  vi.stubGlobal(
    "AudioBuffer",
    class {
      copyToChannel = (_: unknown, __: number, at: number) => put(at);
    },
  );
  await run(guide(Array(3).fill("w".repeat(400)).join(". ")));
  expect(asked).toHaveLength(3);
  expect(put.mock.calls.flat()).toEqual([0, 7201, 14402]); // 0.15 seconds, and the one sample of each piece
});

it("only records what is new when it is tried again", async () => {
  answer = sound;
  await run(guide("one", "two"));
  await run(guide("one", "two, edited"));
  expect(asked).toEqual(["one.", "two.", "two, edited."]);
});

it("doesn't keep an answer that isn't sound", async () => {
  answer = sound;
  decodes = false;
  expect(await run(guide("broken"))).toBe("EncodingError");
  decodes = true;
  await run(guide("broken"));
  expect(asked).toEqual(["broken.", "broken."]);
});

it("starts nothing new after a failure, or once it is cancelled", async () => {
  answer = () => (asked.length === 1 ? failure(429, "voiceLimit") : sound());
  expect(await run(guide(..."abcdefghij"))).toBe("voiceLimit");
  expect(asked.length).toBeLessThanOrEqual(3);
  asked = [];
  const stop = new AbortController();
  answer = () => (stop.abort(), sound());
  expect(await run(guide(..."klmnopqrst"), stop.signal)).toBe("AbortError");
  expect(asked.length).toBeLessThanOrEqual(3);
});
