"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { inlineMd, plainText, segments } from "@/lib/format";
import { fill as put, number } from "@/lib/i18n/format";
import { langProps } from "@/lib/languages";
import { canRead, say, stopSpeaking, subscribeVoices } from "@/lib/speech";
import type { Guide } from "@/lib/types";
import { cleanHighlight } from "@/lib/validate";
import { longestSpeech, narration, sceneSeconds } from "@/lib/video";
import { Highlight } from "./GuideView";
import { useI18n } from "./I18n";
import { useBrowserValue } from "./useBrowserValue";

/** Read one sentence at a time: some browser voices go silent after about 15 seconds of unbroken speech. */
const sentences = (text: string, lang: string) =>
  segments(text, "sentence", lang).map((s) => s.trim()).filter(Boolean);

interface Props {
  guide: Guide;
  /** Take up all the room there is, for a dialog or a frame. */
  fill?: boolean;
  /** Listen to the arrow keys from the start. Not on a page of its own, and never in a frame on somebody else's. */
  takeFocus?: boolean;
}

/**
 * One step at a time: the screenshot zooms in on what to click. "Play" moves on by itself; "Read aloud" uses the
 * device's own voice, so readers need no account and nothing is sent anywhere.
 */
export default function Player({ guide, fill = false, takeFocus = false }: Props) {
  const site = useI18n();
  const t = site.t.player;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [aloud, setAloud] = useState(false);
  /** Paused or finished: say nothing more until the reader asks for something, even with "Read aloud" on. */
  const [quiet, setQuiet] = useState(false);
  /** There is a voice for this language, but it didn't work the last time. */
  const [broken, setBroken] = useState(false);
  const canSpeak = useBrowserValue(() => "speechSynthesis" in window, false);
  const player = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const steps = guide.steps;
  const last = steps.length - 1;
  const step = steps[Math.min(i, last)];
  const at = cleanHighlight(step?.highlight);
  const { lang, dir } = langProps(guide.lang);
  const hasVoice = useSyncExternalStore(subscribeVoices, () => !canSpeak || canRead(lang), () => true);

  const go = useCallback(
    (to: number) => {
      if (to < 0 || to > last) return;
      setQuiet(false);
      setI(to);
    },
    [last],
  );
  // The words can be longer than their panel. Every step starts at the top.
  useLayoutEffect(() => {
    words.current?.scrollTo(0, 0);
  }, [i]);
  useEffect(() => {
    if (takeFocus) player.current?.focus({ preventScroll: true });
  }, [takeFocus]);
  // Next.js hides this page when you leave it, and shows it again when you come back. Then it shouldn't start to talk.
  useLayoutEffect(
    () => () => {
      setPlaying(false);
      setAloud(false);
    },
    [],
  );

  // Reading and automatic advance. Leaving a step (or the page) always stops its speech and timer.
  useEffect(() => {
    if (!step || quiet || (!playing && !aloud)) return;
    const text = narration(step);
    const reading = sceneSeconds(text, null);
    let live = true;
    const done = () => {
      if (!live || !playing) return;
      if (i < last) return setI(i + 1);
      setPlaying(false);
      setQuiet(true);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (seconds: number, then: () => void) => {
      clearTimeout(timer);
      timer = setTimeout(then, seconds * 1000);
    };
    // Held until the step ends: browsers can drop an utterance nothing refers to, and then never report its end.
    let speech: SpeechSynthesisUtterance[] = [];
    let stop = () => {};
    let ended = false;
    /** The voice is through with this step, or it won't be: then carry on at reading speed. */
    const end = (works: boolean, pause: number) => {
      if (!live || ended) return;
      ended = true;
      setBroken(!works);
      wait(pause, done);
      if (!works) stopSpeaking();
    };
    if (aloud && hasVoice) {
      speech = sentences(text, lang).map((sentence, k, all) => {
        const u = new SpeechSynthesisUtterance(sentence);
        u.lang = lang === "hi-Latn" ? "hi-IN" : lang;
        if (k === all.length - 1) u.onend = () => end(true, 0.5);
        u.onerror = () => end(false, reading);
        return u;
      });
    }
    if (speech.length > 0) {
      stop = say(speech);
      wait(longestSpeech(text), () => end(false, 0)); // some voices never say that they are through
    } else wait(reading, done);
    return () => {
      live = false;
      speech = [];
      clearTimeout(timer);
      stop();
    };
  }, [i, playing, aloud, quiet, hasVoice, step, last, lang]);

  if (!step) return null;

  return (
    <div
      ref={player}
      role="group"
      tabIndex={takeFocus ? -1 : undefined}
      aria-roledescription={t.role}
      aria-label={plainText(guide.title)}
      onKeyDown={(e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d || e.altKey || e.ctrlKey || e.metaKey) return; // with those, the browser has a use for the arrows
        e.preventDefault();
        go(i + (site.dir === "rtl" ? -d : d)); // the way the bar fills and the buttons are laid out
      }}
      className={`flex flex-col rounded-xl border border-line bg-surface outline-none ${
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
      {/* As a panel, it fades out at the bottom, or nothing would show that there is more to scroll to. In a low frame it
          gives way to the buttons. */}
      <div
        ref={words}
        lang={lang}
        dir={dir}
        aria-live={playing ? "off" : "polite"}
        className={`px-5 pt-4 wrap-anywhere ${
          fill
            ? "h-40 min-h-28 overflow-y-auto pb-5 [mask-image:linear-gradient(#000_calc(100%-1.25rem),transparent)] upright:h-56 sideways:h-auto sideways:min-h-0"
            : "min-h-32"
        }`}
      >
        <p className="font-bold">
          {i + 1}. <span dangerouslySetInnerHTML={{ __html: inlineMd(step.title) }} />
        </p>
        <p className="mt-1 whitespace-pre-line text-muted" dangerouslySetInnerHTML={{ __html: inlineMd(step.description) }} />
        {step.tip && (
          <p
            className="mt-2 rounded-lg bg-tip px-3 py-2 text-sm text-tip-ink"
            dangerouslySetInnerHTML={{ __html: "💡 " + inlineMd(step.tip) }}
          />
        )}
      </div>
      {/* In a low frame, a second row of buttons would leave no room for the words. In French, they are long. */}
      <div className="flex flex-wrap items-center gap-2 px-5 py-4 text-sm low:gap-1.5 low:px-3 low:py-2 low:[&_button]:px-2">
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
          <button className="btn" onClick={() => (setQuiet(false), setBroken(false), setAloud(!aloud))}>
            {aloud && hasVoice ? t.stopReading : t.readAloud}
          </button>
        )}
        <div className="ms-auto flex flex-wrap items-center justify-end gap-2 low:gap-1.5 sideways:flex-nowrap">
          <span className="whitespace-nowrap text-faint tabular-nums">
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
          (hasVoice
            ? broken && t.voiceFailed
            : put(t.noVoice, { language: new Intl.DisplayNames(site.lang, { type: "language" }).of(lang.split("-")[0]) ?? lang }))}
      </p>
    </div>
  );
}
