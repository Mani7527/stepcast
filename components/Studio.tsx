"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { fetchWork, send } from "@/lib/api";
import { blobToBase64, FrameSampler, pickFrames, sampleVideoFile, shrinkFrame, startTicker } from "@/lib/capture";
import {
  type Draft,
  type DraftInfo,
  draftKey,
  editKey,
  listDrafts,
  loadDraft,
  removeDraft,
  saveDraft,
  subscribeDrafts,
} from "@/lib/drafts";
import { findPublished, readEditLink, rememberPublished } from "@/lib/history";
import { count, date, fill, number, plural } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { GUIDE_LANGUAGES, matchLanguage, SPEECH_LANGUAGES } from "@/lib/languages";
import { onNewGuide } from "@/lib/new-guide";
import { areaFrom } from "@/lib/redact";
import { shareBase } from "@/lib/site";
import type { AiGuide, Editing, Frame, Guide, Work } from "@/lib/types";
import { boxToHighlight } from "@/lib/validate";
import Editor from "./Editor";
import Forgets from "./Forgets";
import { useI18n } from "./I18n";
import Link from "./Link";

/** The guide in the editor. A changed one is always a new object. */
interface Open {
  /** A new number for every guide that is opened, so that the editor starts afresh. */
  session: number;
  work: Work;
  /** The published guide that saving updates, or null for a new one. */
  editing: Editing | null;
  /** The guide object last published. While that is what's in the editor, there is nothing to keep as a draft. */
  published: Guide | null;
  /** When it was last saved, for a draft that was picked up again. */
  savedAt: string | null;
  /** Made without the AI, because the server has no key for it. */
  demo: boolean;
}

type Phase =
  | { kind: "idle" }
  | { kind: "recording" }
  | { kind: "working"; label: string; progress?: number }
  /** A draft or a published guide is on its way. */
  | { kind: "opening" }
  | { kind: "editing"; open: Open };

const MAX_SECONDS = 5 * 60;
const SAMPLE_MS = 500;
const MAX_AI_FRAMES = 24;
const MAX_REQUEST_BYTES = 3_500_000; // stay under Vercel's 4.5 MB function body limit

/** Language choices are remembered, and start from the browser's own language. */
const PREFS_KEY = "stepcast:languages";
function initialLanguages(): { speech: string; guide: string } {
  let saved: { speech?: unknown; guide?: unknown } = {};
  try {
    saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") ?? {};
  } catch {}
  const known = (v: unknown, list: typeof GUIDE_LANGUAGES) => list.find((l) => l.code === v)?.code;
  return {
    speech: known(saved.speech, SPEECH_LANGUAGES) ?? matchLanguage(navigator.languages, SPEECH_LANGUAGES).code,
    guide: known(saved.guide, GUIDE_LANGUAGES) ?? matchLanguage(navigator.languages, GUIDE_LANGUAGES).code,
  };
}

// Minimal typing for the (still prefixed in Chrome) Web Speech API.
interface SpeechRec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}
function getSpeechRecognition(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => SpeechRec) | null;
}

const noopSubscribe = () => () => {};
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A finished recording or upload. */
interface Capture {
  all: Frame[];
  audio: Blob | null;
  transcript: string;
  hint: string;
}

/**
 * Ask before the tab is closed or reloaded while something would be lost: a recording that isn't a guide yet, or
 * changes that this browser refused to save. Not set from Effects: Next.js keeps this page alive in the background
 * when you go to another one, with its Effects paused, and a guide can still be generating there.
 */
const reasons = new Set<unknown>();
const warnBeforeLeaving = (e: BeforeUnloadEvent) => e.preventDefault();
function guardLeaving(reason: unknown, on: boolean) {
  if (on) reasons.add(reason);
  else reasons.delete(reason);
  if (reasons.size > 0) window.addEventListener("beforeunload", warnBeforeLeaving);
  else window.removeEventListener("beforeunload", warnBeforeLeaving);
}

/**
 * The recording that the AI couldn't turn into a guide, for another try. Kept outside the component, because Next.js
 * lets go of a page in the background once a few others have been opened.
 */
let waiting: Capture | null = null;
const waitingListeners = new Set<() => void>();
function setWaiting(capture: Capture | null) {
  waiting = capture;
  guardLeaving("waiting", capture !== null);
  waitingListeners.forEach((tell) => tell());
}
function subscribeWaiting(onChange: () => void) {
  waitingListeners.add(onChange);
  return () => void waitingListeners.delete(onChange);
}

/** A draft, back in the editor. */
const resumed = ({ guide, frames, flags, editing, savedAt }: Draft): Omit<Open, "session"> => ({
  work: { guide, frames, flags },
  editing,
  published: null,
  savedAt,
  demo: false,
});

let sessions = 0;
/** How long after the last change a draft is saved. */
const SAVE_MS = 600;
/** Drafts shown before "Show all". */
const FEW_DRAFTS = 3;

/** `languages`: menu names of the languages to speak and write in, see languageLabels. */
export default function Studio({ languages }: { languages: Record<string, string> }) {
  const site = useI18n();
  const { lang, explain } = site;
  const t = site.t.studio;
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const retry = useSyncExternalStore(subscribeWaiting, () => waiting, () => null);
  const [hint, setHint] = useState(() => waiting?.hint ?? "");
  const [speechLang, setSpeechLang] = useState("en-US");
  const [guideLang, setGuideLang] = useState("en-US");
  const [useMic, setUseMic] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [frameCount, setFrameCount] = useState(0);
  const [caption, setCaption] = useState("");
  const [drafts, setDrafts] = useState<DraftInfo[]>([]);
  const [allDrafts, setAllDrafts] = useState(false);
  /** This browser refused to save the changes in the editor. */
  const [notKept, setNotKept] = useState(false);
  const stopRef = useRef<() => void>(() => {});
  const speechSupported = useSyncExternalStore(
    noopSubscribe,
    () => Boolean(getSpeechRecognition()),
    () => true,
  );

  const videoRef = useRef<HTMLVideoElement>(null);
  const rec = useRef<{
    display?: MediaStream;
    mic?: MediaStream | null;
    /** The element being sampled. Kept here because React clears videoRef before the hide cleanup below runs. */
    video?: HTMLVideoElement;
    sampler?: FrameSampler;
    stopTicks?: () => void;
    recorder?: MediaRecorder;
    chunks: Blob[];
    speech?: SpeechRec | null;
    segments: { t: number; text: string }[];
    start: number;
    active: boolean;
    /** False while Next.js keeps this page hidden in the background (or after it unmounts). */
    shown: boolean;
  }>({ chunks: [], segments: [], start: 0, active: false, shown: false });

  /** The phase as it is now, for work that outlives a render: recording, the AI, saving, publishing. */
  const now = useRef<Phase>(phase);
  const go = useCallback((next: Phase) => {
    now.current = next;
    setPhase(next);
    guardLeaving(rec, next.kind === "recording" || next.kind === "working");
    if (next.kind !== "editing") guardLeaving("unsaved", false);
  }, []);

  /** What was saved last, or is being saved. */
  const saving = useRef<{ open: Open; done: Promise<boolean> } | null>(null);
  /** Save the guide in the editor as a draft, or remove its draft once all of it is published. False if that failed. */
  const keep = useCallback((open: Open): Promise<boolean> => {
    if (saving.current?.open === open) return saving.current.done;
    const { work, editing, published } = open;
    const key = draftKey(work.guide, editing);
    const done = (work.guide === published ? removeDraft(key).then(() => true) : saveDraft(key, work, editing)).then((ok) => {
      if (!ok && saving.current?.open === open) saving.current = null; // so that the next attempt isn't skipped
      if (now.current.kind === "editing" && now.current.open.session === open.session) {
        setNotKept(!ok);
        guardLeaving("unsaved", !ok);
      }
      return ok;
    });
    saving.current = { open, done };
    return done;
  }, []);
  const saveNow = useCallback(() => {
    if (now.current.kind === "editing") void keep(now.current.open);
  }, [keep]);

  /** Put a guide in the editor. */
  const show = useCallback(
    (opened: Omit<Open, "session">): Open => {
      const open = { ...opened, session: ++sessions };
      saving.current = { open, done: Promise.resolve(true) }; // there is nothing to save until it changes
      setError(null);
      setNotKept(false);
      setDrafts([]); // read again when it is shown again
      setAllDrafts(false);
      go({ kind: "editing", open });
      return open;
    },
    [go],
  );

  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function change(session: number, work: Work) {
    const at = now.current;
    if (at.kind !== "editing" || at.open.session !== session) return; // closed while the AI was at it
    go({ kind: "editing", open: { ...at.open, work } });
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveNow, SAVE_MS);
  }
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && saveNow();
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [saveNow]);

  /** Back to the start page, with the guide that was open among the drafts. */
  const close = useCallback(async () => {
    const at = now.current;
    if (at.kind !== "editing") return;
    go({ kind: "idle" });
    setError(null);
    if (await keep(at.open)) return;
    // It is nowhere else, so bring it back.
    if (now.current.kind !== "idle") return;
    go(at);
    setNotKept(true);
    guardLeaving("unsaved", true);
  }, [go, keep]);
  // Before the page is painted, so the guide that was open doesn't flash by.
  useLayoutEffect(() => onNewGuide(close), [close]);

  useEffect(() => {
    stopRef.current = () => void stopRecording();
  });

  useEffect(() => {
    const r = rec.current;
    r.shown = true;
    return () => {
      // Next.js keeps this page alive in the background when you navigate away, but runs this cleanup.
      // Finish a recording in progress (so it isn't silently lost), then release the screen and mic.
      r.shown = false;
      if (r.active) stopRef.current();
      r.active = false;
      r.stopTicks?.();
      r.display?.getTracks().forEach((t) => t.stop());
      r.mic?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // After the first render, so the server's HTML and the browser's agree.
  useEffect(() => {
    const l = initialLanguages();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSpeechLang(l.speech);
    setGuideLang(l.guide);
  }, []);
  function chooseLanguages(speech: string, written: string) {
    setSpeechLang(speech);
    setGuideLang(written);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ speech, guide: written }));
    } catch {}
  }

  // /studio?edit=<id> opens a published guide, or the changes to it that were left here.
  useEffect(() => {
    const link = readEditLink(location);
    if (!link || now.current.kind !== "idle") return;
    let alive = true;
    // Done with the address: from here, a reload shows the start page with the draft on it.
    const finish = () => window.history.replaceState(null, "", location.pathname);
    (async () => {
      go({ kind: "opening" });
      try {
        const draft = await loadDraft(editKey(link.id));
        const work = draft ?? (await fetchWork(link.id));
        if (!alive) return;
        finish();
        // A private edit link gives this browser the key. It never replaces one that is already here.
        if (link.token && !findPublished(link.id)?.deleteToken) {
          const { title, createdAt } = work.guide;
          rememberPublished({ id: link.id, title, url: `${shareBase()}/g/${link.id}`, at: createdAt, deleteToken: link.token });
        }
        if (draft) show(resumed(draft));
        else show({ work, editing: { id: link.id, base: work.guide.updatedAt ?? null }, published: work.guide, savedAt: null, demo: false });
      } catch (e) {
        if (!alive) return;
        finish();
        setError(explain(e));
        go({ kind: "idle" });
      }
    })();
    return () => {
      alive = false;
      if (now.current.kind === "opening") go({ kind: "idle" });
    };
  }, [explain, go, show]);

  // The guides in progress, on the start page.
  const idle = phase.kind === "idle";
  useEffect(() => {
    if (!idle) return;
    let alive = true;
    const refresh = () => void listDrafts().then((list) => alive && setDrafts(list));
    refresh();
    const stop = subscribeDrafts(refresh);
    return () => {
      alive = false;
      stop();
    };
  }, [idle]);

  /** A new recording takes the place of one that is still waiting for the AI, so ask first. */
  const okToReplace = () => !waiting || confirm(t.confirmReplace);

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError(site.t.errors.cantRecord);
      return;
    }
    const r = rec.current;
    /**
     * True (after releasing the screen and mic) if this page was left while a browser prompt was open, or
     * the screen share ended meanwhile: leaving stops it, and so does the browser's "Stop sharing".
     */
    const abandoned = () => {
      if (r.shown && r.display?.getVideoTracks()[0]?.readyState === "live") return false;
      r.display?.getTracks().forEach((t) => t.stop());
      r.mic?.getTracks().forEach((t) => t.stop());
      setError(r.shown ? site.t.errors.sharingStopped : null);
      return true;
    };
    try {
      r.display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 10 }, audio: false });
    } catch {
      return; // user cancelled the picker
    }
    if (abandoned()) return;
    // Asked only after the picker: a dialog before it could use up the click that getDisplayMedia needs.
    if (!okToReplace()) {
      r.display.getTracks().forEach((t) => t.stop());
      return;
    }
    r.mic = null;
    if (useMic) {
      try {
        r.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        setError(site.t.errors.micBlocked);
      }
    }
    if (abandoned()) return;

    const video = videoRef.current!;
    r.video = video;
    video.srcObject = r.display;
    try {
      await video.play();
    } catch {
      if (!abandoned()) {
        r.display.getTracks().forEach((t) => t.stop());
        r.mic?.getTracks().forEach((t) => t.stop());
        setError(site.t.errors.noPicture);
      }
      return;
    }
    if (abandoned()) return;

    r.sampler = new FrameSampler();
    r.chunks = [];
    r.segments = [];
    r.start = performance.now();
    r.active = true;
    setElapsed(0);
    setFrameCount(0);
    setCaption("");
    go({ kind: "recording" });

    r.stopTicks = startTicker(SAMPLE_MS, () => {
      if (!r.active) return;
      const t = (performance.now() - r.start) / 1000;
      setElapsed(t);
      if (r.sampler!.sample(video, t)) setFrameCount(r.sampler!.frames.length);
      if (t >= MAX_SECONDS) stopRecording();
    });

    r.display.getVideoTracks()[0].addEventListener("ended", () => stopRecording());

    if (r.mic) {
      const mime = ["audio/ogg;codecs=opus", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((m) =>
        MediaRecorder.isTypeSupported(m),
      );
      r.recorder = new MediaRecorder(r.mic, { mimeType: mime, audioBitsPerSecond: 24000 });
      r.recorder.ondataavailable = (e) => e.data.size && r.chunks.push(e.data);
      r.recorder.start(1000);

      const SR = getSpeechRecognition();
      if (SR) {
        const s = new SR();
        s.lang = speechLang;
        s.continuous = true;
        s.interimResults = true;
        s.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const res = e.results[i];
            if (res.isFinal) {
              const t = (performance.now() - r.start) / 1000;
              r.segments.push({ t, text: res[0].transcript.trim() });
            } else interim += res[0].transcript;
          }
          setCaption(interim || r.segments.at(-1)?.text || "");
        };
        // Chrome ends recognition after silence; restart while we're still recording.
        s.onend = () => {
          if (r.active) {
            try {
              s.start();
            } catch {}
          }
        };
        s.onerror = () => {};
        try {
          s.start();
          r.speech = s;
        } catch {
          r.speech = null;
        }
      }
    }
  }

  async function stopRecording() {
    const r = rec.current;
    if (!r.active) return;
    r.active = false;
    r.stopTicks?.();
    // Not videoRef: when you navigate away mid-recording, this runs from the hide cleanup, after React cleared it.
    const video = r.video;
    const t = (performance.now() - r.start) / 1000;
    try {
      if (video) r.sampler?.sample(video, t, true); // keep the final screen if it's new
    } catch {
      // A failed last look at the screen mustn't lose the rest of the recording.
    }
    r.speech?.stop();

    let audio: Blob | null = null;
    if (r.recorder && r.recorder.state !== "inactive") {
      audio = await new Promise<Blob>((resolve) => {
        r.recorder!.onstop = () => resolve(new Blob(r.chunks, { type: r.recorder!.mimeType }));
        r.recorder!.stop();
      });
    }
    r.display?.getTracks().forEach((tr) => tr.stop());
    r.mic?.getTracks().forEach((tr) => tr.stop());
    if (video) video.srcObject = null;

    // Give the speech engine a moment to flush its last final result.
    await new Promise((res) => setTimeout(res, 600));
    const transcript = r.segments.map((s) => `[${s.t.toFixed(1)}s] ${s.text}`).join("\n");
    await processCapture(r.sampler?.frames ?? [], audio, transcript);
  }

  async function onUpload(file: File) {
    if (!okToReplace()) return;
    setError(null);
    go({ kind: "working", label: t.reading, progress: 0 });
    try {
      const fr = await sampleVideoFile(file, (p) => go({ kind: "working", label: t.finding, progress: p }));
      await processCapture(fr, null, "");
    } catch (e) {
      setError(explain(e));
      go({ kind: "idle" });
    }
  }

  // This can finish while the page is in the background (you went elsewhere on the site in the meantime).
  async function processCapture(all: Frame[], audio: Blob | null, transcript: string) {
    if (all.length === 0) {
      setError(site.t.errors.noScreenshots);
      go({ kind: "idle" });
      return;
    }
    setError(null);
    go({ kind: "working", label: count(lang, t.preparing, Math.min(all.length, MAX_AI_FRAMES)) });
    setWaiting(null);
    try {
      const picked = pickFrames(all, MAX_AI_FRAMES);
      let small = await Promise.all(picked.map((f) => shrinkFrame(f, 960, 0.6)));
      const bytes = (fs: Frame[]) => fs.reduce((n, f) => n + f.dataUrl.length, 0);
      if (bytes(small) > MAX_REQUEST_BYTES - 500_000) small = await Promise.all(picked.map((f) => shrinkFrame(f, 640, 0.5)));

      // Only ship raw audio when browser speech-to-text produced nothing.
      let audioPart: { mime: string; data: string } | null = null;
      if (!transcript && audio && audio.size > 2000 && audio.size < 1_200_000) {
        audioPart = { mime: audio.type.split(";")[0], data: await blobToBase64(audio) };
      }

      go({ kind: "working", label: t.writing });
      const res = await send("POST", "/api/generate", {
        frames: small,
        audio: audioPart,
        transcript,
        hint,
        language: guideLang,
        site: lang,
      });
      const json = await res.json();
      const ai = json.guide as AiGuide;
      const guide: Guide = {
        lang: guideLang,
        title: ai.title,
        summary: ai.summary,
        transcript: ai.transcript || transcript.replace(/^\[[\d.]+s\] /gm, ""),
        createdAt: new Date().toISOString(),
        steps: ai.steps.map((s) => ({
          id: uid(),
          title: s.title,
          description: s.description,
          tip: s.tip || undefined,
          image: picked[s.frameIndex]?.dataUrl ?? null,
          // AI auto-highlight: ring the element Gemini located in this screenshot.
          highlight: picked[s.frameIndex] ? boxToHighlight(s.box_2d) : null,
        })),
      };
      const flags = (ai.sensitive ?? []).flatMap((f) => {
        const [y1, x1, y2, x2] = f.box_2d.map((n) => n / 10);
        // A little larger than the AI's box, which can clip the first or last letter.
        const area = areaFrom({ x: x1 - 0.6, y: y1 - 0.8 }, { x: x2 + 0.6, y: y2 + 0.8 });
        const image = picked[f.frameIndex]?.dataUrl;
        return area && image ? [{ image, area, what: f.what }] : [];
      });
      setHint(""); // the next guide is about something else
      const work = { guide, frames: pickFrames(all, 60), flags };
      const open = show({ work, editing: null, published: null, savedAt: null, demo: Boolean(json.demo) });
      saving.current = null;
      void keep(open);
    } catch (e) {
      // Keep the recording so the user can try again (e.g. after a rate limit or a busy AI) without redoing it.
      setError(explain(e));
      setWaiting({ all, audio, transcript, hint });
      go({ kind: "idle" });
    }
  }

  /** "Start over": leave the guide in the editor, and drop what isn't published of it. */
  function reset() {
    const at = now.current;
    if (at.kind !== "editing") return;
    const { work, editing, published } = at.open;
    if (work.guide !== published && !confirm(editing ? t.confirmStop : t.confirmDiscard)) return;
    go({ kind: "idle" });
    setError(null);
    removeDraft(draftKey(work.guide, editing));
  }

  /** `guide`, whose draft is at `key`, is at a link now. It can have been changed or closed while it was being sent. */
  async function onPublished(key: string, guide: Guide, editing: Editing) {
    const same = (g: Guide) => g === guide || JSON.stringify(g) === JSON.stringify(guide);
    const at = now.current;
    if (at.kind === "editing" && draftKey(at.open.work.guide, at.open.editing) === key) {
      const mine = at.open.work.guide;
      const open = { ...at.open, editing, published: same(mine) ? mine : guide, savedAt: null };
      go({ kind: "editing", open }); // from now on, saving updates this link
      if ((await keep(open)) && key !== editKey(editing.id)) await removeDraft(key);
      return;
    }
    const draft = await loadDraft(key);
    if (!draft) return;
    const { guide: g, frames, flags } = draft;
    if (same(g) || ((await saveDraft(editKey(editing.id), { guide: g, frames, flags }, editing)) && key !== editKey(editing.id))) {
      await removeDraft(key);
    }
  }

  async function resume(key: string) {
    go({ kind: "opening" });
    const draft = await loadDraft(key);
    if (now.current.kind !== "opening") return; // the page was left in the meantime
    if (draft) show(resumed(draft));
    else go({ kind: "idle" }); // gone, in another tab: this also reads the list again
  }

  function discard(d: DraftInfo) {
    const title = d.title || site.t.common.untitled;
    if (confirm(fill(d.published ? t.confirmDropChanges : t.confirmDrop, { title }))) removeDraft(d.key);
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <video ref={videoRef} muted playsInline className="hidden" />

      <div role="alert" className="print:hidden">
        {error && (
          <div className="mb-6 rounded-lg border border-mark bg-mark-soft px-4 py-3 text-sm text-ink">{error}</div>
        )}
      </div>

      {phase.kind === "idle" && (
        <div className="mx-auto max-w-2xl">
          {retry && (
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-tip px-4 py-3 text-sm text-tip-ink">
              <span className="min-w-56 flex-1">{count(lang, t.retry, retry.all.length)}</span>
              <button
                onClick={() => processCapture(retry.all, retry.audio, retry.transcript)}
                className="btn-primary"
              >
                {site.t.common.tryAgain}
              </button>
              <button
                onClick={() => {
                  setWaiting(null);
                  setError(null);
                }}
                className="btn"
              >
                {t.discardRecording}
              </button>
            </div>
          )}
          {drafts.length > 0 && (
            <section className="mb-12">
              <h2 className="text-xl font-bold">{t.continue}</h2>
              <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
                {(allDrafts ? drafts : drafts.slice(0, FEW_DRAFTS)).map((d) => {
                  const title = d.title || site.t.common.untitled;
                  const about = { steps: count(lang, site.t.guide.steps, d.steps), date: date(lang, d.savedAt, "medium") };
                  return (
                    <li key={d.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                      <div className="min-w-60 flex-1">
                        <p className="font-bold wrap-anywhere">
                          <bdi>{title}</bdi>
                        </p>
                        <p className="text-sm text-faint">{fill(d.published ? t.unpublished : t.unfinished, about)}</p>
                      </div>
                      <div className="flex gap-2">
                        <button className="btn" onClick={() => resume(d.key)} aria-label={fill(t.resumeNamed, { title })}>
                          {t.resume}
                        </button>
                        <button className="btn text-mark" onClick={() => discard(d)} aria-label={fill(t.discardNamed, { title })}>
                          {t.discard}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {!allDrafts && drafts.length > FEW_DRAFTS && (
                <button className="btn mt-3" onClick={() => setAllDrafts(true)}>
                  {fill(t.showAll, { n: number(lang, drafts.length) })}
                </button>
              )}
              <p className="mt-2 text-sm text-faint">
                {t.kept}
                <Forgets />
              </p>
            </section>
          )}
          <h1 className="text-3xl font-bold tracking-tight">{site.t.common.newGuide}</h1>
          <p className="mt-2 text-muted">{t.intro}</p>

          <div className="mt-8 space-y-5 rounded-xl border border-line bg-surface p-6">
            <label className="block">
              <span className="text-sm font-medium">{t.topic}</span>
              <input
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder={t.topicExample}
                className="field mt-1"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium">{t.speak}</span>
                <select
                  value={speechLang}
                  onChange={(e) => chooseLanguages(e.target.value, guideLang)}
                  className="field mt-1"
                >
                  {SPEECH_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {languages[l.native]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium">{t.write}</span>
                <select
                  value={guideLang}
                  onChange={(e) => chooseLanguages(speechLang, e.target.value)}
                  className="field mt-1"
                >
                  {GUIDE_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {languages[l.native]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useMic} onChange={(e) => setUseMic(e.target.checked)} />
              {t.narrate}
              {!speechSupported && useMic && <span className="text-muted">{t.captions}</span>}
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={startRecording}
                className="btn-primary px-5 py-2.5 text-base"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff7463]" /> {t.start}
              </button>
              <span className="text-sm text-faint">{t.or}</span>
              <label className="btn cursor-pointer px-4 py-2.5 text-base focus-within:outline-3 focus-within:outline-brand">
                {t.upload}
                <input
                  type="file"
                  accept="video/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = ""; // so picking the same file again still triggers a change
                    if (file) onUpload(file);
                  }}
                />
              </label>
            </div>
            <p className="text-sm text-faint">{t.note}</p>
          </div>
          <p className="mt-6 text-sm text-muted">
            {rich(t.earlier, {
              link: (words) => (
                <Link href="/library" className="font-bold text-brand underline">
                  {words}
                </Link>
              ),
            })}
          </p>
        </div>
      )}

      {phase.kind === "recording" && (
        <div className="mx-auto max-w-xl rounded-xl border border-line bg-surface p-8 text-center">
          <div className="flex items-center justify-center gap-2 text-mark">
            <span className="h-3 w-3 animate-pulse rounded-full bg-mark" />
            <span className="font-semibold">{t.recording}</span>
            <span className="tabular-nums">{fmt(elapsed)}</span>
          </div>
          <p className="mt-4 text-4xl font-bold">{number(lang, frameCount)}</p>
          <p className="text-sm text-faint">{plural(lang, t.captured, frameCount)}</p>
          {useMic && (
            <p className="mt-6 min-h-12 rounded-lg bg-sunken px-4 py-3 text-sm italic text-muted">
              {caption ? <bdi>{caption}</bdi> : speechSupported ? t.talk : t.audioOnly}
            </p>
          )}
          <button
            onClick={stopRecording}
            className="btn-primary mt-6 px-5 py-2.5 text-base"
          >
            {t.stop}
          </button>
          <p className="mt-3 text-sm text-faint">{t.tip}</p>
        </div>
      )}

      {(phase.kind === "working" || phase.kind === "opening") && (
        <div className="mx-auto max-w-md py-20 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-line border-t-brand" />
          <p role="status" className="mt-5 font-medium">
            {phase.kind === "opening" ? t.opening : phase.label}
          </p>
          {phase.kind === "working" && phase.progress !== undefined && (
            <div className="mx-auto mt-4 h-2 w-full overflow-hidden rounded bg-sunken">
              <div className="h-full bg-brand transition-all" style={{ width: `${phase.progress * 100}%` }} />
            </div>
          )}
        </div>
      )}

      {phase.kind === "editing" && (
        <>
          {notKept && (
            <p role="alert" className="mb-6 rounded-lg border border-mark bg-mark-soft px-4 py-3 text-sm text-ink print:hidden">
              {t.notKept}
            </p>
          )}
          {phase.open.demo && (
            <div className="mb-6 rounded-lg border border-line bg-tip px-4 py-3 text-sm text-tip-ink print:hidden">
              {rich(t.demo, { code: (words) => <code>{words}</code> })}
            </div>
          )}
          <Editor
            key={phase.open.session}
            work={phase.open.work}
            editing={phase.open.editing}
            published={phase.open.published}
            savedAt={phase.open.savedAt}
            languages={languages}
            onChange={(work) => change(phase.open.session, work)}
            onPublished={onPublished}
            onReset={reset}
          />
        </>
      )}
    </div>
  );
}
