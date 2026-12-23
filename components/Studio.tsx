"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { blobToBase64, FrameSampler, pickFrames, sampleVideoFile, shrinkFrame, startTicker } from "@/lib/capture";
import { clearDraft, type Draft, loadDraft, saveDraft } from "@/lib/drafts";
import { GUIDE_LANGUAGES, languageLabel, matchLanguage, SPEECH_LANGUAGES } from "@/lib/languages";
import { areaFrom } from "@/lib/redact";
import type { AiGuide, Frame, Guide } from "@/lib/types";
import { boxToHighlight } from "@/lib/validate";
import Editor from "./Editor";

type Phase =
  | { kind: "idle" }
  | { kind: "recording" }
  | { kind: "working"; label: string; progress?: number }
  | { kind: "editing" };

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

/** A finished recording or upload, kept until the AI has turned it into a guide (so a failure can be retried). */
interface Capture {
  all: Frame[];
  audio: Blob | null;
  transcript: string;
}

/**
 * Ask before the tab is closed or reloaded while a recording is in progress, being turned into a guide, or waiting to
 * be retried. Set from outside Effects too: after you navigate to another page of the site, Next.js keeps this page
 * alive in the background with its Effects paused, and a guide can still be generating there.
 */
const warnBeforeLeaving = (e: BeforeUnloadEvent) => e.preventDefault();
function guardLeaving(on: boolean) {
  if (on) window.addEventListener("beforeunload", warnBeforeLeaving);
  else window.removeEventListener("beforeunload", warnBeforeLeaving);
}

export default function Studio() {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const [speechLang, setSpeechLang] = useState("en-US");
  const [guideLang, setGuideLang] = useState("en-US");
  const [useMic, setUseMic] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [frameCount, setFrameCount] = useState(0);
  const [caption, setCaption] = useState("");
  const [frames, setFrames] = useState<Frame[]>([]);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [demo, setDemo] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [retry, setRetry] = useState<Capture | null>(null);
  /** The guide object last published; autosave skips it so a published guide isn't offered as a draft. */
  const [publishedGuide, setPublishedGuide] = useState<Guide | null>(null);
  /** The published guide being edited: saving updates its link instead of making a new one. */
  const [editing, setEditing] = useState<string | null>(null);
  const guideRef = useRef<Guide | null>(null);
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

  useEffect(() => {
    guideRef.current = guide;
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

  // /studio?edit=<id> opens a published guide for editing.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("edit");
    if (!id || !/^[a-z0-9]{6,20}$/.test(id)) return;
    let alive = true;
    // Done with the address: from here, a reload offers the autosaved draft instead of starting again.
    const finish = () => window.history.replaceState(null, "", "/studio");
    (async () => {
      setPhase({ kind: "working", label: "Opening your guide…" });
      try {
        const res = await fetch(`/api/guides/${id}`);
        const json = await res.json().catch(() => null);
        if (!res.ok || !json) throw new Error(json?.error || "Couldn't open that guide. Try again in a moment.");
        if (!alive) return;
        finish();
        const g = json as Guide;
        setGuide(g);
        setPublishedGuide(g);
        setEditing(id);
        setFrames(g.steps.flatMap((s, i) => (s.image ? [{ t: i, dataUrl: s.image }] : [])));
        setPhase({ kind: "editing" });
      } catch (e) {
        if (!alive) return;
        finish();
        setError((e as Error).message);
        setPhase({ kind: "idle" });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Offer to resume a guide that was being edited when the tab was closed.
  useEffect(() => {
    let alive = true;
    loadDraft().then((d) => {
      if (alive && d) setDraft(d);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Autosave the guide being edited (debounced) so a reload or crash doesn't lose work. Once it's back to exactly
  // what was published (an AI rewrite undone after publishing), the saved copy is stale: remove it.
  useEffect(() => {
    if (phase.kind !== "editing" || !guide) return;
    const t = setTimeout(() => (guide === publishedGuide ? clearDraft() : saveDraft(guide, frames, editing)), 600);
    return () => clearTimeout(t);
  }, [phase.kind, guide, frames, publishedGuide, editing]);

  // Warn before leaving mid-recording, mid-generation, or with a recording that still needs the AI (editing is
  // autosaved). No cleanup on purpose: the warning has to stay on while this page is hidden in the background.
  useEffect(() => {
    guardLeaving(phase.kind === "recording" || phase.kind === "working" || retry !== null);
  }, [phase.kind, retry]);

  /** Starting a new guide replaces the autosaved one once the new guide is ready, so ask first. */
  function okToReplaceDraft() {
    return (
      !draft ||
      confirm(
        `Start a new guide? Your guide in progress, "${draft.guide.title || "Untitled"}", will be replaced once the new one is ready.`,
      )
    );
  }

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("Screen recording isn't supported in this browser. Use desktop Chrome, Edge, Firefox or Safari, or upload a video instead.");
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
      setError(r.shown ? "Screen sharing stopped before the recording began. Start again when you're ready." : null);
      return true;
    };
    try {
      r.display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 10 }, audio: false });
    } catch {
      return; // user cancelled the picker
    }
    if (abandoned()) return;
    // Asked only after the picker: a dialog before it could use up the click that getDisplayMedia needs.
    if (!okToReplaceDraft()) {
      r.display.getTracks().forEach((t) => t.stop());
      return;
    }
    setRetry(null);
    r.mic = null;
    if (useMic) {
      try {
        r.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        setError("The microphone is blocked, so this recording has no narration.");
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
        setError("Couldn't show the shared screen. Start again.");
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
    setPhase({ kind: "recording" });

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
    if (!okToReplaceDraft()) return;
    setError(null);
    setRetry(null);
    setPhase({ kind: "working", label: "Reading your video…", progress: 0 });
    try {
      const fr = await sampleVideoFile(file, (p) =>
        setPhase({ kind: "working", label: "Finding the key moments in your video…", progress: p }),
      );
      await processCapture(fr, null, "");
    } catch (e) {
      guardLeaving(false);
      setError((e as Error).message);
      setPhase({ kind: "idle" });
    }
  }

  // This can finish while the page is hidden (you navigated away mid-recording), when its Effects don't run: so it
  // sets the leave warning and saves the new guide itself.
  async function processCapture(all: Frame[], audio: Blob | null, transcript: string) {
    if (all.length === 0) {
      guardLeaving(false);
      setError("No screenshots were captured. Try recording for a few seconds longer.");
      setPhase({ kind: "idle" });
      return;
    }
    guardLeaving(true);
    setError(null);
    setRetry(null);
    setPhase({ kind: "working", label: `Preparing ${Math.min(all.length, MAX_AI_FRAMES)} key screenshots…` });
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

      setPhase({ kind: "working", label: "Writing your guide…" });
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frames: small, audio: audioPart, transcript, hint, language: guideLang }),
      });
      const json = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
      if (!res.ok) throw new Error(json.error || "Generation failed");
      const ai = json.guide as AiGuide;
      const ids = ai.steps.map(uid);
      const made: Guide = {
        lang: guideLang,
        title: ai.title,
        summary: ai.summary,
        transcript: ai.transcript || transcript.replace(/^\[[\d.]+s\] /gm, ""),
        createdAt: new Date().toISOString(),
        steps: ai.steps.map((s, i) => ({
          id: ids[i],
          title: s.title,
          description: s.description,
          tip: s.tip || undefined,
          image: picked[s.frameIndex]?.dataUrl ?? null,
          // AI auto-highlight: ring the element Gemini located in this screenshot.
          highlight: picked[s.frameIndex] ? boxToHighlight(s.box_2d) : null,
        })),
        flags: (ai.sensitive ?? []).flatMap((f) =>
          ai.steps.flatMap((s, i) => {
            if (s.frameIndex !== f.frameIndex || !picked[s.frameIndex]) return [];
            const [y1, x1, y2, x2] = f.box_2d.map((n) => n / 10);
            // A little larger than the AI's box, which can clip the first or last letter.
            const area = areaFrom({ x: x1 - 0.6, y: y1 - 0.8 }, { x: x2 + 0.6, y: y2 + 0.8 });
            return area ? [{ stepId: ids[i], area, what: f.what }] : [];
          }),
        ),
      };
      const kept = pickFrames(all, 60);
      setDemo(Boolean(json.demo));
      setGuide(made);
      setFrames(kept);
      setPublishedGuide(null);
      setEditing(null);
      setDraft(null);
      setPhase({ kind: "editing" });
      saveDraft(made, kept); // the new guide takes over the autosave slot
      guardLeaving(false);
    } catch (e) {
      // Keep the recording so the user can try again (e.g. after a rate limit or a busy AI) without redoing it.
      setError((e as Error).message);
      setRetry({ all, audio, transcript });
      setPhase({ kind: "idle" });
      guardLeaving(true);
    }
  }

  function reset() {
    if (!confirm(editing ? "Stop editing this guide? Changes since your last update are lost; the published link stays as it is." : "Discard this guide and start a new recording? Publish or export it first if you want to keep it."))
      return;
    clearDraft();
    setDraft(null);
    setGuide(null);
    setFrames([]);
    setDemo(false);
    setPublishedGuide(null);
    setEditing(null);
    setPhase({ kind: "idle" });
  }

  function onPublished(g: Guide, id: string) {
    setEditing(id); // from now on, saving updates this link
    setPublishedGuide(g);
    setDraft(null);
    // Edits made while publishing aren't in the published copy: keep their autosave.
    if (guideRef.current === g) clearDraft();
  }

  function resumeDraft() {
    if (!draft) return;
    setGuide(draft.guide);
    setFrames(draft.frames ?? []);
    setEditing(draft.editing ?? null);
    setDraft(null);
    setError(null);
    setPhase({ kind: "editing" });
  }

  function discardDraft() {
    clearDraft();
    setDraft(null);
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
              <span className="min-w-56 flex-1">
                Your recording is still here ({retry.all.length} screenshots). You can try again without recording it again.
              </span>
              <button
                onClick={() => processCapture(retry.all, retry.audio, retry.transcript)}
                className="btn-primary"
              >
                Try again
              </button>
              <button
                onClick={() => {
                  setRetry(null);
                  setError(null);
                }}
                className="btn"
              >
                Discard recording
              </button>
            </div>
          )}
          {draft && (
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-brand-soft px-4 py-3 text-sm text-ink">
              <span className="min-w-56 flex-1">
                Continue where you left off: <strong>{draft.guide.title || "Untitled"}</strong> (
                {draft.guide.steps.length} steps, not published since your last edit)
              </span>
              <button
                onClick={resumeDraft}
                className="btn-primary"
              >
                Resume editing
              </button>
              <button onClick={discardDraft} className="btn">
                Discard
              </button>
            </div>
          )}
          <h1 className="text-3xl font-bold tracking-tight">New guide</h1>
          <p className="mt-2 text-muted">
            Share a tab or window, do the task once while explaining it out loud, then hit stop. StepCast picks the key
            screenshots and writes the guide.
          </p>

          <div className="mt-8 space-y-5 rounded-xl border border-line bg-surface p-6">
            <label className="block">
              <span className="text-sm font-medium">What are you showing? (optional)</span>
              <input
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="e.g. How to create a GitHub repository"
                className="field mt-1"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium">I&apos;ll narrate in</span>
                <select
                  value={speechLang}
                  onChange={(e) => chooseLanguages(e.target.value, guideLang)}
                  className="field mt-1"
                >
                  {SPEECH_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {languageLabel(l)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium">Write the guide in</span>
                <select
                  value={guideLang}
                  onChange={(e) => chooseLanguages(speechLang, e.target.value)}
                  className="field mt-1"
                >
                  {GUIDE_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {languageLabel(l)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useMic} onChange={(e) => setUseMic(e.target.checked)} />
              Record my voice narration
              {!speechSupported && useMic && (
                <span className="text-muted">(live captions need Chrome or Edge)</span>
              )}
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={startRecording}
                className="btn-primary px-5 py-2.5 text-base"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff7463]" /> Start recording
              </button>
              <span className="text-sm text-faint">or</span>
              <label className="btn cursor-pointer px-4 py-2.5 text-base focus-within:outline-3 focus-within:outline-brand">
                Upload a video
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
            <p className="text-sm text-faint">
              Up to 5 minutes. The recording stays in your browser; key screenshots and your narration are sent to Google
              Gemini to write the guide, so don&apos;t record passwords or private data.
            </p>
          </div>
          <p className="mt-6 text-sm text-muted">
            Looking for something you made before?{" "}
            <Link href="/library" className="font-bold text-brand underline">
              Open My guides
            </Link>
          </p>
        </div>
      )}

      {phase.kind === "recording" && (
        <div className="mx-auto max-w-xl rounded-xl border border-line bg-surface p-8 text-center">
          <div className="flex items-center justify-center gap-2 text-mark">
            <span className="h-3 w-3 animate-pulse rounded-full bg-mark" />
            <span className="font-semibold">Recording</span>
            <span className="tabular-nums">{fmt(elapsed)}</span>
          </div>
          <p className="mt-4 text-4xl font-bold">{frameCount}</p>
          <p className="text-sm text-faint">key screenshots captured</p>
          {useMic && (
            <p className="mt-6 min-h-12 rounded-lg bg-sunken px-4 py-3 text-sm italic text-muted">
              {caption || (speechSupported ? "Start talking. Your words appear here." : "Recording audio…")}
            </p>
          )}
          <button
            onClick={stopRecording}
            className="btn-primary mt-6 px-5 py-2.5 text-base"
          >
            Stop and write the guide
          </button>
          <p className="mt-3 text-sm text-faint">Tip: switch to the shared tab and do your task. Come back here to stop.</p>
        </div>
      )}

      {phase.kind === "working" && (
        <div className="mx-auto max-w-md py-20 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-line border-t-brand" />
          <p role="status" className="mt-5 font-medium">
            {phase.label}
          </p>
          {phase.progress !== undefined && (
            <div className="mx-auto mt-4 h-2 w-full overflow-hidden rounded bg-sunken">
              <div className="h-full bg-brand transition-all" style={{ width: `${phase.progress * 100}%` }} />
            </div>
          )}
        </div>
      )}

      {phase.kind === "editing" && guide && (
        <>
          {demo && (
            <div className="mb-6 rounded-lg border border-line bg-tip px-4 py-3 text-sm text-tip-ink print:hidden">
              Demo mode: no <code>GEMINI_API_KEY</code> is set on the server, so these steps are placeholders.
            </div>
          )}
          <Editor key={guide.createdAt} guide={guide} setGuide={setGuide} frames={frames} setFrames={setFrames} editing={editing} onReset={reset} onPublished={onPublished} />
        </>
      )}
    </div>
  );
}
