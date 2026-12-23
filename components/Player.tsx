"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { inlineMd, segments } from "@/lib/format";
import { fill as put, number } from "@/lib/i18n/format";
import { langProps } from "@/lib/languages";
import { canRead, say, stopSpeaking, subscribeVoices } from "@/lib/speech";
import type { Guide } from "@/lib/types";
import { cleanHighlight } from "@/lib/validate";
import { narration, sceneSeconds } from "@/lib/video";
import { Highlight } from "./GuideView";
import { useI18n } from "./I18n";

const never = () => () => {};

/** Read one sentence at a time: some browser voices go silent after about 15 seconds of unbroken speech. */
const sentences = (text: string, lang: string) =>
  segments(text, "sentence", lang).map((s) => s.trim()).filter(Boolean);

/**
 * One step at a time: the screenshot zooms in on what to click. "Play" moves on by itself; "Read aloud" uses the
 * device's own voice, so readers need no account and nothing is sent anywhere.
 */
export default function Player({ guide, fill = false }: { guide: Guide; fill?: boolean }) {
  const site = useI18n();
  const t = site.t.player;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [aloud, setAloud] = useState(false);
  /** Paused or finished: say nothing more until the reader asks for something, even with "Read aloud" on. */
  const [quiet, setQuiet] = useState(false);
  const canSpeak = useSyncExternalStore(never, () => "speechSynthesis" in window, () => false);
  const box = useRef<HTMLDivElement>(null);
  const steps = guide.steps;
  const last = steps.length - 1;
  const step = steps[Math.min(i, last)];
  const at = cleanHighlight(step?.highlight);
  const { lang, dir } = langProps(guide.lang);
  const voice = useSyncExternalStore(subscribeVoices, () => !canSpeak || canRead(lang), () => true);

  const go = useCallback(
    (to: number) => {
      setQuiet(false);
      setI(Math.max(0, Math.min(last, to)));
    },
    [last],
  );

  // Reading and automatic advance. Leaving a step (or the page) always stops its speech and timer.
  useEffect(() => {
    if (!step || quiet || (!playing && !aloud)) return;
    const text = narration(step);
    let live = true;
    const done = () => {
      if (!live || !playing) return;
      if (i < last) return setI(i + 1);
      setPlaying(false);
      setQuiet(true);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Held until the step ends: browsers can drop an utterance nothing refers to, and then never report its end.
    let speech: SpeechSynthesisUtterance[] = [];
    let stop = () => {};
    if (aloud && voice) {
      speech = sentences(text, lang).map((sentence, k, all) => {
        const u = new SpeechSynthesisUtterance(sentence);
        u.lang = lang === "hi-Latn" ? "hi-IN" : lang;
        if (k === all.length - 1) u.onend = () => (timer ??= setTimeout(done, 500));
        // The voice doesn't work, or speech is blocked: carry on at reading speed.
        u.onerror = () => {
          if (!live || timer) return;
          timer = setTimeout(done, sceneSeconds(text, null) * 1000);
          stopSpeaking();
        };
        return u;
      });
    }
    if (speech.length > 0) stop = say(speech);
    else timer = setTimeout(done, sceneSeconds(text, null) * 1000);
    return () => {
      live = false;
      speech = [];
      clearTimeout(timer);
      stop();
    };
  }, [i, playing, aloud, quiet, voice, step, last, lang]);

  if (!step) return null;

  return (
    <div
      ref={box}
      role="group"
      aria-roledescription={t.role}
      aria-label={guide.title}
      onKeyDown={(e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        go(i + (site.dir === "rtl" ? -d : d)); // the way the bar fills and the buttons are laid out
      }}
      className={`flex flex-col rounded-xl border border-line bg-surface ${
        fill
          ? "h-full overflow-y-auto sideways:grid sideways:grid-cols-[3fr_2fr] sideways:grid-rows-[auto_minmax(0,1fr)_auto_auto]"
          : "overflow-hidden"
      }`}
    >
      <div
        className={`relative overflow-hidden bg-sunken [container-type:size] ${
          fill ? "min-h-40 flex-1 sideways:row-span-4 sideways:min-h-0" : "aspect-video"
        }`}
      >
        {step.image ? (
          <div className="flex h-full items-center justify-center">
            <div
              key={step.id}
              className="relative"
              style={at ? { transformOrigin: `${at.x}% ${at.y}%`, animation: "zoom-in 1.1s cubic-bezier(.3,.7,.2,1) .5s both" } : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={step.image} alt={put(site.t.common.screenshot, { n: i + 1 })} className="block max-h-[100cqh] max-w-[100cqw]" />
              <Highlight at={step.highlight} animate />
            </div>
          </div>
        ) : (
          <p className="grid h-full place-items-center p-8 text-faint">{t.noScreenshot}</p>
        )}
      </div>
      <div className="h-1 shrink-0 bg-sunken" aria-hidden="true">
        <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
      </div>
      <div lang={lang} dir={dir} aria-live={playing ? "off" : "polite"} className={`px-5 pt-4 wrap-anywhere ${fill ? "h-28 shrink-0 overflow-y-auto sideways:h-auto" : "min-h-32"}`}>
        <p className="font-bold">
          {i + 1}. <span dangerouslySetInnerHTML={{ __html: inlineMd(step.title) }} />
        </p>
        <p className="mt-1 text-muted" dangerouslySetInnerHTML={{ __html: inlineMd(step.description) }} />
      </div>
      <div className="flex flex-wrap items-center gap-2 px-5 py-4 text-sm">
        <button
          className="btn-primary min-w-20"
          onClick={() => {
            if (!playing && i === last) setI(0);
            setQuiet(playing);
            setPlaying(!playing);
          }}
        >
          {playing ? t.pause : i === last ? t.replay : t.play}
        </button>
        {canSpeak && (
          <button className="btn" aria-pressed={aloud} onClick={() => (setQuiet(false), setAloud(!aloud))}>
            {aloud ? t.stopReading : t.readAloud}
          </button>
        )}
        <div className="ms-auto flex items-center gap-2">
          <span className="text-faint tabular-nums">
            {put(t.position, { n: number(site.lang, i + 1), total: number(site.lang, steps.length) })}
          </span>
          <button className="btn" aria-disabled={i === 0} onClick={() => go(i - 1)}>
            {t.back}
          </button>
          <button className="btn" aria-disabled={i === last} onClick={() => go(i + 1)}>
            {t.next}
          </button>
        </div>
      </div>
      <p role="status" className="px-5 text-sm text-muted not-empty:pb-4">
        {aloud &&
          !voice &&
          put(t.noVoice, { language: new Intl.DisplayNames(site.lang, { type: "language" }).of(lang.split("-")[0]) ?? lang })}
      </p>
    </div>
  );
}
