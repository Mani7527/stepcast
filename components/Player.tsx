"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { inlineMd } from "@/lib/format";
import { langProps } from "@/lib/languages";
import type { Guide } from "@/lib/types";
import { cleanHighlight } from "@/lib/validate";
import { narration, sceneSeconds } from "@/lib/video";
import { Highlight } from "./GuideView";

const never = () => () => {};

/** Read one sentence at a time: some browser voices go silent after about 15 seconds of unbroken speech. */
const sentences = (text: string, lang: string) =>
  [...new Intl.Segmenter(lang, { granularity: "sentence" }).segment(text)].map((s) => s.segment.trim()).filter(Boolean);

/**
 * One step at a time: the screenshot zooms in on what to click. "Play" moves on by itself; "Read aloud" uses the
 * device's own voice, so readers need no account and nothing is sent anywhere.
 */
export default function Player({ guide, fill = false }: { guide: Guide; fill?: boolean }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [aloud, setAloud] = useState(false);
  const canSpeak = useSyncExternalStore(never, () => "speechSynthesis" in window, () => false);
  const box = useRef<HTMLDivElement>(null);
  const steps = guide.steps;
  const last = steps.length - 1;
  const step = steps[Math.min(i, last)];
  const at = cleanHighlight(step?.highlight);
  const { lang, dir } = langProps(guide.lang);

  const go = useCallback((to: number) => setI(Math.max(0, Math.min(last, to))), [last]);

  // Reading and automatic advance. Leaving a step (or the page) always stops its speech and timer.
  useEffect(() => {
    if (!step || (!playing && !aloud)) return;
    const text = narration(step);
    let live = true;
    const done = () => {
      if (!live || !playing) return;
      if (i >= last) setPlaying(false);
      else setI(i + 1);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Held until the step ends: browsers can drop an utterance nothing refers to, and then never report its end.
    let speech: SpeechSynthesisUtterance[] = [];
    if (aloud) {
      speech = sentences(text, lang).map((sentence, k, all) => {
        const u = new SpeechSynthesisUtterance(sentence);
        u.lang = lang === "hi-Latn" ? "hi-IN" : lang;
        if (k === all.length - 1) u.onend = () => (timer ??= setTimeout(done, 500));
        // No voice for this language, or speech blocked: carry on at reading speed.
        u.onerror = () => {
          if (!live || timer) return;
          timer = setTimeout(done, sceneSeconds(text, null) * 1000);
          speechSynthesis.cancel();
        };
        return u;
      });
      for (const u of speech) speechSynthesis.speak(u);
    } else timer = setTimeout(done, sceneSeconds(text, null) * 1000);
    return () => {
      live = false;
      speech = [];
      clearTimeout(timer);
      if (aloud) speechSynthesis.cancel();
    };
  }, [i, playing, aloud, step, last, lang]);

  if (!step) return null;

  return (
    <div
      ref={box}
      role="group"
      aria-roledescription="walkthrough"
      aria-label={guide.title}
      onKeyDown={(e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        go(i + (dir === "rtl" ? -d : d));
      }}
      className={`flex flex-col overflow-hidden rounded-xl border border-line bg-surface ${fill ? "h-full" : ""}`}
    >
      <div className={`relative overflow-hidden bg-sunken [container-type:size] ${fill ? "min-h-0 flex-1" : "aspect-video"}`}>
        {step.image ? (
          <div className="flex h-full items-center justify-center">
            <div
              key={step.id}
              className="relative"
              style={at ? { transformOrigin: `${at.x}% ${at.y}%`, animation: "zoom-in 1.1s cubic-bezier(.3,.7,.2,1) .5s both" } : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={step.image} alt={`Screenshot for step ${i + 1}`} className="block max-h-[100cqh] max-w-[100cqw]" />
              <Highlight at={step.highlight} animate />
            </div>
          </div>
        ) : (
          <p className="grid h-full place-items-center p-8 text-faint">This step has no screenshot.</p>
        )}
      </div>
      <div className="h-1 bg-sunken" aria-hidden="true">
        <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
      </div>
      <div lang={lang} dir={dir} aria-live={playing ? "off" : "polite"} className={`px-5 pt-4 wrap-anywhere ${fill ? "h-28 overflow-y-auto" : "min-h-32"}`}>
        <p className="font-bold">
          {i + 1}. <span dangerouslySetInnerHTML={{ __html: inlineMd(step.title) }} />
        </p>
        <p className="mt-1 text-muted" dangerouslySetInnerHTML={{ __html: inlineMd(step.description) }} />
      </div>
      <div className="flex flex-wrap items-center gap-2 px-5 py-4 text-sm">
        <button className="btn-primary min-w-20" onClick={() => (!playing && i === last && setI(0), setPlaying(!playing))}>
          {playing ? "Pause" : i === last ? "Replay" : "Play"}
        </button>
        {canSpeak && (
          <button className="btn" aria-pressed={aloud} onClick={() => setAloud(!aloud)}>
            {aloud ? "Stop reading" : "Read aloud"}
          </button>
        )}
        <span className="ms-auto text-faint tabular-nums">
          {i + 1} of {steps.length}
        </span>
        <button className="btn" aria-disabled={i === 0} onClick={() => go(i - 1)}>
          Back
        </button>
        <button className="btn" aria-disabled={i === last} onClick={() => go(i + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
