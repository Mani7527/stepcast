"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { call, fetchWork, keyWorks, send } from "@/lib/api";
import { blobToBase64, FrameSampler, pickFrames, sampleVideoFile, shrink, startTicker } from "@/lib/capture";
import {
  type Draft,
  type DraftInfo,
  draftKey,
  editKey,
  listDrafts,
  loadDraft,
  newerDraft,
  newWriter,
  onReturn,
  removeDraft,
  saveDraft,
  subscribeDrafts,
  successor,
  type Writer,
} from "@/lib/drafts";
import { AppError } from "@/lib/errors";
import { focusNext } from "@/lib/focus";
import { plainText } from "@/lib/format";
import { flagExposed, withPublic } from "@/lib/hiding";
import { findLink, findPublished, readEditLink, rememberPublished, wasDeleted } from "@/lib/history";
import type { Locale } from "@/lib/i18n/config";
import { count, date, fill, number, plural } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { uid } from "@/lib/keys";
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
import { useBrowserValue } from "./useBrowserValue";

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
  /** The key of a new link, from just before it is sent until the answer is here. */
  sending: string | null;
  /** Made without the AI, because the server has no key for it. */
  demo: boolean;
  /** What went wrong just before the editor had to start afresh. */
  problem: string | null;
  /** Who this editor is to the drafts. */
  me: Writer;
}

/** Why the guide in the editor isn't saved: this browser refused, or another editor has saved the guide since (and when). */
type Unsaved = "refused" | { newer: string };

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

/**
 * Language choices are remembered. The first ones are the language of the site. When that is English, which also people see
 * whose language the site doesn't have, the browser's own languages say more.
 */
const PREFS_KEY = "stepcast:languages";
function initialLanguages(site: Locale): { speech: string; guide: string } {
  let saved: { speech?: unknown; guide?: unknown } = {};
  try {
    saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") ?? {};
  } catch {}
  const known = (v: unknown, list: typeof GUIDE_LANGUAGES) => list.find((l) => l.code === v)?.code;
  const wanted = site === "en" ? navigator.languages : [site];
  return {
    speech: known(saved.speech, SPEECH_LANGUAGES) ?? matchLanguage(wanted, SPEECH_LANGUAGES).code,
    guide: known(saved.guide, GUIDE_LANGUAGES) ?? matchLanguage(wanted, GUIDE_LANGUAGES).code,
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

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A finished recording or upload. */
interface Capture {
  all: Frame[];
  audio: Blob | null;
  transcript: string;
  hint: string;
}

/**
 * Ask before the tab is closed or reloaded while something would be lost: a recording that isn't a guide yet, changes
 * that aren't saved, or a guide that is being published. This outlives the component's Effects: Next.js keeps this page
 * alive in the background when you go to another one, with its Effects paused, and a guide can still be generating there.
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

/** Where the draft of the guide in an editor belongs. */
const keyOf = ({ work, editing }: Open) => draftKey(work.guide, editing);

/** What is in an editor and couldn't be saved, by the place of its draft. Outside the component for the same reason. */
const unkept = new Map<string, Open>();
function setUnkept(open: Open, on: boolean) {
  if (on) unkept.set(keyOf(open), open);
  else unkept.delete(keyOf(open));
  guardLeaving("unkept", unkept.size > 0);
}

/**
 * The guide in an editor, after another tab or page has published it. A new guide goes on as a change to that link. It
 * isn't known which version of it this one was made from, so the server asks before the public one is replaced.
 */
function withLink(open: Open): Open {
  const link = findLink({ key: open.sending, from: open.editing ? null : keyOf(open) });
  return link ? { ...open, editing: open.editing ?? { id: link.id, base: "unknown" }, sending: null } : open;
}

/** What it takes to put a guide in the editor. */
type Opened = Pick<Open, "work" | "editing"> & Partial<Pick<Open, "published" | "savedAt" | "sending" | "demo" | "problem">>;

/** A draft, back in the editor. */
const resumed = ({ guide, frames, flags, ...rest }: Draft): Opened => ({ work: { guide, frames, flags }, ...rest });

/** A private edit link in the address is done with: from here, a reload shows the start page with the draft on it. */
function forgetEditLink() {
  if (readEditLink(location)) window.history.replaceState(null, "", location.pathname);
}

let sessions = 0;
/** Typing is saved after a pause of this long, and without a pause after a few seconds. Other changes are saved at once. */
const PAUSE_MS = 600;
const NO_PAUSE_MS = 3000;
/** Drafts shown before "Show all". */
const FEW_DRAFTS = 3;

/** `languages`: menu names of the languages to speak and write in, see languageLabels. */
export default function Studio({ languages }: { languages: Record<string, string> }) {
  const site = useI18n();
  const { lang, explain } = site;
  const t = site.t.studio;
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const waitingCapture = useSyncExternalStore(subscribeWaiting, () => waiting, () => null);
  const [hint, setHint] = useState(() => waiting?.hint ?? "");
  const [speechLang, setSpeechLang] = useState("en-US");
  const [guideLang, setGuideLang] = useState("en-US");
  const [useMic, setUseMic] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [frameCount, setFrameCount] = useState(0);
  const [caption, setCaption] = useState("");
  const [drafts, setDrafts] = useState<DraftInfo[]>([]);
  const [allDrafts, setAllDrafts] = useState(false);
  const [unsaved, setUnsaved] = useState<Unsaved | null>(null);
  const speechSupported = useBrowserValue(() => Boolean(getSpeechRecognition()), true);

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

  /** What was saved last, or is being saved. */
  const saving = useRef<{ open: Open; done: Promise<Unsaved | null> } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When the first change was made that isn't saved yet. */
  const changedAt = useRef<number | null>(null);

  /** How many things that take a while the editor is at, such as publishing. */
  const busy = useRef(0);
  /** Gets rid of the video that is being made there, or waits to be downloaded. */
  const dropVideo = useRef<(() => void) | null>(null);
  /** Nothing may take the editor away then. */
  const inUse = useCallback(() => busy.current > 0 || dropVideo.current !== null, []);
  /** What went wrong there last, for as long as it says so. */
  const wrong = useRef<string | null>(null);

  /** The phase as it is now, for work that outlives a render: recording, the AI, saving, publishing. */
  const now = useRef<Phase>(phase);
  const go = useCallback((next: Phase) => {
    const was = now.current;
    if (was.kind === "editing") setUnkept(was.open, false); // what comes in its place is saved in its turn
    if (was.kind !== "editing" || next.kind !== "editing" || was.open.session !== next.open.session) {
      wrong.current = next.kind === "editing" ? next.open.problem : null;
      dropVideo.current?.(); // nobody could get at it any more
      dropVideo.current = null;
      guardLeaving(dropVideo, false);
    }
    now.current = next;
    setPhase(next);
    guardLeaving(rec, next.kind === "recording" || next.kind === "working");
    if (next.kind !== "editing") guardLeaving(saving, false);
    if (rec.current.shown && next.kind !== "idle" && next.kind !== "opening") forgetEditLink();
  }, []);

  /** Save the guide in the editor as a draft, or remove its draft once all of it is published. Null when that worked. */
  const keep = useCallback((open: Open): Promise<Unsaved | null> => {
    if (saving.current?.open === open) return saving.current.done;
    clearTimeout(saveTimer.current);
    changedAt.current = null;
    const { work, editing, published, sending, me } = open;
    const key = keyOf(open);
    const allPublished = work.guide === published && !sending;
    const done = (allPublished ? removeDraft(key, me) : saveDraft(key, { ...work, editing, sending }, me))
      .then(
        (newer): Unsaved | null => (newer === null ? null : { newer }),
        (e): Unsaved => {
          console.warn("Couldn't save the draft", e);
          return "refused";
        },
      )
      .then((problem) => {
        if (problem && saving.current?.open === open) saving.current = null; // so that the next attempt isn't skipped
        const at = now.current;
        if (at.kind === "editing" && at.open.session === open.session) {
          setUnsaved(problem);
          setUnkept(at.open, problem !== null);
          if (at.open === open) guardLeaving(saving, false); // otherwise there is more to save by now
        }
        return problem;
      });
    saving.current = { open, done };
    return done;
  }, []);
  const saveNow = useCallback(() => {
    if (now.current.kind === "editing") void keep(now.current.open);
  }, [keep]);

  /** Put a guide in the editor. */
  const show = useCallback(
    (opened: Opened): Open => {
      const open: Open = {
        published: null,
        savedAt: null,
        sending: null,
        demo: false,
        problem: null,
        ...opened,
        work: flagExposed(opened.work),
        session: ++sessions,
        me: newWriter(opened.savedAt ?? null),
      };
      saving.current = { open, done: Promise.resolve(null) }; // there is nothing to save until it changes
      setError(null);
      setUnsaved(null);
      setDrafts([]); // read again when it is shown again
      setAllDrafts(false);
      go({ kind: "editing", open });
      guardLeaving(saving, false);
      return open;
    },
    [go],
  );

  /** What is in that editor now. Null when it is gone: things that take a while can end after that. */
  const openIn = (session: number) =>
    now.current.kind === "editing" && now.current.open.session === session ? now.current.open : null;

  /** False when that guide isn't in the editor any more: it was closed while the AI was at it. */
  function change(session: number, work: Work, typing: boolean): boolean {
    const open = openIn(session);
    if (!open) return false;
    go({ kind: "editing", open: { ...open, work } });
    guardLeaving(saving, true);
    clearTimeout(saveTimer.current);
    if (typing) {
      changedAt.current ??= Date.now();
      saveTimer.current = setTimeout(saveNow, Math.min(PAUSE_MS, changedAt.current + NO_PAUSE_MS - Date.now()));
    } else saveNow();
    return true;
  }

  /** The guide in the editor can have a link by now: another tab published it, or the page that the Back button left. */
  const findOwnLink = useCallback(async () => {
    await saving.current?.done;
    const at = now.current;
    if (at.kind !== "editing" || withLink(at.open) === at.open) return;
    const key = keyOf(at.open);
    const draft = await loadDraft(key).catch(() => null);
    const then = now.current;
    if (then.kind !== "editing" || then.open.session !== at.open.session || inUse()) return;
    const open = withLink(then.open);
    if (open === then.open) return;
    const saved = saving.current?.open === then.open;
    go({ kind: "editing", open });
    // Without a draft, and with nothing new here, the link has all of it. Otherwise the draft goes along.
    if (saved && !draft) saving.current = { open, done: Promise.resolve(null) };
    else if (!(await keep(open)) && keyOf(open) !== key) await removeDraft(key, open.me);
  }, [go, inUse, keep]);
  /** What is at the link can be newer: another tab published it. With nothing here that would be lost, go on with that. */
  const followLink = useCallback(async () => {
    const at = now.current;
    if (at.kind !== "editing" || !at.open.editing) return;
    const { open } = at;
    const { id, base } = at.open.editing;
    if (base !== "unknown" && (findPublished(id)?.version ?? "") <= (base ?? "")) return;
    const asBefore = () => now.current === at && saving.current?.open === open && !inUse();
    if (!asBefore() || (await loadDraft(keyOf(open)).catch(() => true))) return; // a draft isn't at the link yet
    const theirs = await fetchWork(id).catch(() => null);
    if (!theirs || !asBefore()) return;
    const work = withPublic(open.work, theirs);
    show({ work, editing: { id, base: work.guide.updatedAt ?? null }, published: work.guide });
  }, [inUse, show]);
  /** The link can be gone, too: its guide was deleted in "My guides". What is here is the only copy then, and a new guide. */
  const startAnew = useCallback(async () => {
    const at = now.current;
    if (at.kind !== "editing" || !wasDeleted(at.open.editing?.id ?? keyOf(at.open)) || inUse()) return;
    const { work, sending, me } = at.open;
    // Made just now, so that nothing takes it for the guide that had the link.
    const guide = { ...work.guide, createdAt: new Date().toISOString() };
    const open = show({ work: { ...work, guide }, editing: null, sending, problem: wrong.current });
    saving.current = null;
    if (!(await keep(open))) await removeDraft(keyOf(at.open), me);
  }, [inUse, keep, show]);
  /** What happened to this guide while this page was out of sight. */
  const catchUp = useCallback(async () => {
    await startAnew();
    await findOwnLink(); // this also waits for what is being saved: that isn't news
    const at = now.current;
    if (at.kind !== "editing") return;
    const key = keyOf(at.open);
    const newer = await newerDraft(key, at.open.me);
    if (!newer) return followLink();
    const draft = await loadDraft(key).catch(() => null);
    const then = now.current;
    if (!draft || then.kind !== "editing" || then.open.session !== at.open.session) return;
    // With nothing here that would be lost, simply go on with the newer one.
    if (saving.current?.open === then.open && !inUse()) show(resumed(draft));
    else setUnsaved({ newer });
  }, [findOwnLink, followLink, inUse, show, startAnew]);
  useEffect(() => {
    // Next.js has let go of this page since a guide was in it that couldn't be saved: go on with that one.
    const link = readEditLink(location);
    const left = link ? unkept.get(editKey(link.id)) : [...unkept.values()].at(-1);
    if (left && now.current.kind === "idle") {
      const open = { ...left, session: ++sessions, me: successor(left.me), problem: null };
      go({ kind: "editing", open });
      void keep(open);
    }
    void catchUp(); // this page can be back from the background, after the guide was changed on another page of this site
    const stop = onReturn(catchUp);
    const onHide = () => document.visibilityState === "hidden" && saveNow();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onHide);
      saveNow(); // you went to another page of this site, where the same guide can be opened again
    };
  }, [catchUp, go, keep, saveNow]);

  /** Leave what is in the editor, and go on with the newer draft. */
  async function takeNewer() {
    const at = now.current;
    if (at.kind !== "editing") return;
    try {
      const draft = await loadDraft(keyOf(at.open));
      const then = now.current;
      if (then.kind !== "editing" || then.open.session !== at.open.session) return;
      if (draft) return void show(resumed(draft));
      setUnsaved(null); // it was published or discarded in the meantime, so there is nothing newer any more
      void keep(then.open);
    } catch (e) {
      setError(explain(e));
    }
  }

  /** Put what is in the editor in place of the newer draft. */
  async function replaceNewer() {
    const at = now.current;
    if (at.kind !== "editing" || !unsaved || unsaved === "refused") return;
    const theirs = await loadDraft(keyOf(at.open)).catch(() => null);
    const then = now.current;
    if (then.kind !== "editing" || then.open.session !== at.open.session) return;
    // The key of a new link that went unanswered there goes along: without it, nobody could take that link back. One that
    // is here as well was never sent, because this one was the older.
    const sending = theirs?.sending ?? then.open.sending;
    const open = { ...then.open, sending, me: { ...then.open.me, from: unsaved.newer } };
    go({ kind: "editing", open });
    void keep(open);
  }

  /** Back to the start page, with the guide that was open among the drafts. */
  const close = useCallback(async () => {
    const at = now.current;
    if (at.kind === "opening") go({ kind: "idle" }); // what is being loaded isn't wanted any more
    if (at.kind !== "editing") return;
    go({ kind: "idle" });
    guardLeaving(saving, true); // until it is saved
    setError(null);
    const problem = await keep(at.open);
    if (now.current.kind !== "editing") guardLeaving(saving, false);
    if (!problem) return;
    setUnkept(at.open, true);
    if (now.current.kind !== "idle") return;
    // It is nowhere else, so bring it back.
    go({ kind: "editing", open: { ...at.open, problem: null } });
    setUnsaved(problem);
  }, [go, keep]);
  // Before the page is painted, so the guide that was open doesn't flash by.
  useLayoutEffect(() => onNewGuide(close), [close]);

  const onLeave = useEffectEvent(() => void stopRecording());
  useEffect(() => {
    const r = rec.current;
    r.shown = true;
    guardLeaving(dropVideo, dropVideo.current !== null);
    return () => {
      guardLeaving(dropVideo, false); // Next.js can let go of this page, and then nobody would take the question back
      // Next.js keeps this page alive in the background when you navigate away, but runs this cleanup.
      // Finish a recording in progress (so it isn't silently lost), then release the screen and mic.
      r.shown = false;
      if (r.active) onLeave();
      r.active = false;
      r.stopTicks?.();
      r.display?.getTracks().forEach((t) => t.stop());
      r.mic?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // The fields of the start page. On a slow connection, someone can use them before React runs, which then hears nothing of
  // it. So whatever isn't as React has put it there was chosen by hand. That is also when the languages are looked up: after
  // the first render, so that the server's HTML and the browser's agree.
  const topicField = useRef<HTMLInputElement>(null);
  const speakField = useRef<HTMLSelectElement>(null);
  const writeField = useRef<HTMLSelectElement>(null);
  const micField = useRef<HTMLInputElement>(null);
  const videoField = useRef<HTMLInputElement>(null);
  /** A video that was chosen too early. It waits for the next render, which knows the other fields. */
  const [early, setEarly] = useState<File | null>(null);
  const readFields = useEffectEvent(() => {
    const first = initialLanguages(lang);
    const speak = speakField.current?.value ?? speechLang;
    const write = writeField.current?.value ?? guideLang;
    const speech = speak === speechLang ? first.speech : speak;
    const written = write === guideLang ? first.guide : write;
    // After "Back", a browser can put in again what this page had chosen by itself.
    if (speech !== first.speech || written !== first.guide) chooseLanguages(speech, written);
    setSpeechLang(speech);
    setGuideLang(written);
    setHint(topicField.current?.value ?? hint);
    setUseMic(micField.current?.checked ?? useMic);
    const video = videoField.current?.files?.[0];
    if (!video) return;
    videoField.current!.value = "";
    setEarly(video);
  });
  useEffect(() => readFields(), []);
  const onEarly = useEffectEvent((video: File) => {
    setEarly(null);
    void onUpload(video);
  });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, for something done before this page worked
    if (early) onEarly(early);
  }, [early]);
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
    /** Not when this page was left, or "New guide" was pressed. */
    const wanted = () => alive && now.current.kind === "opening";
    (async () => {
      go({ kind: "opening" });
      try {
        const { id, token } = link;
        const draft = await loadDraft(editKey(id));
        const work: Work = draft ?? (await fetchWork(id));
        // A private edit link gives this browser its key. One that is here already stays, unless only the new one works.
        const known = findPublished(id)?.deleteToken;
        const take = token && !wasDeleted(id) && token !== known && (!known || (await keyWorks(id, token)));
        if (!wanted()) return;
        const { title, createdAt, updatedAt } = work.guide;
        if (take) rememberPublished({ id, title, url: `${shareBase()}/g/${id}`, at: createdAt, deleteToken: token });
        show(draft ? resumed(draft) : { work, editing: { id, base: updatedAt ?? null }, published: work.guide });
        if (draft) void catchUp();
      } catch (e) {
        if (!wanted()) return;
        // Otherwise the link stays in the address, for a reload to try again.
        if (e instanceof AppError && e.code === "notFound") forgetEditLink();
        setError(explain(e));
        go({ kind: "idle" });
      }
    })();
    return () => {
      alive = false;
      if (now.current.kind === "opening") go({ kind: "idle" });
    };
  }, [catchUp, explain, go, show]);

  // When what had the focus is gone, as after "Start over", the keyboard goes on from what came in its place.
  const heading = useRef<HTMLHeadingElement>(null);
  const stopButton = useRef<HTMLButtonElement>(null);
  const kindBefore = useRef(phase.kind);
  useEffect(() => {
    const next = heading.current ?? stopButton.current;
    if (kindBefore.current !== phase.kind && document.activeElement === document.body) next?.focus({ preventScroll: true });
    kindBefore.current = phase.kind;
  }, [phase.kind]);

  // The guides in progress, on the start page.
  const idle = phase.kind === "idle";
  useEffect(() => {
    if (!idle) return;
    let alive = true;
    /** Once a guide was deleted in "My guides", the changes to it aren't changes to a link any more. They are all there is. */
    const asNow = (d: DraftInfo) => (wasDeleted(d.key.slice(editKey("").length)) ? { ...d, published: false } : d);
    const refresh = () => void listDrafts().then((list) => alive && setDrafts(list.map(asNow)));
    refresh();
    const stop = subscribeDrafts(refresh);
    return () => {
      alive = false;
      stop();
    };
  }, [idle]);
  const draftList = useRef<HTMLUListElement>(null);
  /** The draft that was discarded. The next one takes its place, for the keyboard too. */
  const discarded = useRef<{ key: string; i: number } | null>(null);
  useEffect(() => {
    const gone = discarded.current;
    if (!gone || drafts.some((d) => d.key === gone.key)) return;
    discarded.current = null;
    focusNext(draftList.current, gone.i, heading.current);
  }, [drafts]);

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
    } catch (e) {
      // Closing the picker needs no message. But a computer can refuse too: a Mac does until its settings allow it.
      const closed = e instanceof DOMException && e.name === "NotAllowedError" && !/system/i.test(e.message);
      if (!closed) setError(site.t.errors.screenBlocked);
      return;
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
      const smaller = (maxW: number, quality: number) =>
        Promise.all(picked.map(async ({ t, dataUrl }) => ({ t, dataUrl: await shrink(dataUrl, maxW, quality) })));
      let small = await smaller(960, 0.6);
      const bytes = small.reduce((n, f) => n + f.dataUrl.length, 0);
      if (bytes > MAX_REQUEST_BYTES - 500_000) small = await smaller(640, 0.5);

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
      const open = show({ work, editing: null, demo: Boolean(json.demo) });
      saving.current = null;
      void keep(open);
    } catch (e) {
      // Keep the recording so the user can try again (e.g. after a rate limit or a busy AI) without redoing it.
      setError(explain(e));
      setWaiting({ all, audio, transcript, hint });
      go({ kind: "idle" });
    }
  }

  /**
   * A new link that was sent, but never answered, can be there all the same. Nobody knows it, so when the guide goes, or
   * its author decides otherwise, it has to go too. Unless it got its answer in another tab: then it is one of "My guides".
   */
  const withdraw = async (key: string | null) => {
    if (key && !findLink({ key })) await call("/api/guides", { method: "DELETE", headers: { "X-Guide-Token": key } });
  };

  /** "Start over": leave the guide in the editor, and drop what isn't published of it. */
  async function reset() {
    const at = now.current;
    if (at.kind !== "editing") return;
    const { work, editing, published, sending, me, session } = at.open;
    if (work.guide !== published && !confirm(editing ? t.confirmStop : t.confirmDiscard)) return;
    await withdraw(sending);
    if (now.current.kind !== "editing" || now.current.open.session !== session) return;
    go({ kind: "idle" });
    setError(null);
    await saving.current?.done;
    void removeDraft(keyOf(at.open), me);
  }

  /**
   * Save before anything is sent. `key` is the one that a new link will have: with it in the draft, trying again after a
   * lost answer reaches the same link. False when another editor has saved the guide since: that comes first.
   */
  async function beforeSending(session: number, key: string | null): Promise<boolean> {
    const was = openIn(session)?.sending;
    if (was && was !== key) await withdraw(was); // a new link went unanswered, and now it is an update after all
    let sent = openIn(session);
    if (!sent) return false;
    if (key && !sent.editing && withLink(sent) !== sent) return false; // published in another tab just now: see catchUp
    if (sent.sending !== key) {
      sent = { ...sent, sending: key };
      go({ kind: "editing", open: sent });
    }
    const problem = await keep(sent);
    if (problem) return problem === "refused"; // then a link is all the more welcome
    const newer = await newerDraft(keyOf(sent), sent.me);
    if (newer) setUnsaved({ newer });
    return !newer;
  }

  /** What happened to the guide meanwhile had to wait until the editor was done. Out of sight, it waits for the way back. */
  function settle() {
    if (rec.current.shown && !inUse()) void startAnew().then(findOwnLink);
  }

  /** See VideoDialog. */
  function holdVideo(session: number, drop: (() => void) | null) {
    if (!openIn(session)) return drop?.();
    dropVideo.current = drop;
    guardLeaving(dropVideo, drop !== null && rec.current.shown);
    if (!drop) settle();
  }

  /** There is no new link, and no answer to wait for. */
  function notSent(session: number) {
    const at = openIn(session);
    if (!at?.sending) return;
    const open = { ...at, sending: null };
    go({ kind: "editing", open });
    void keep(open);
  }

  /** `guide`, whose draft is at `key`, is at a link now. It can have been changed or closed while it was being sent. */
  async function onPublished(key: string, guide: Guide, editing: Editing) {
    const same = (g: Guide) => g === guide || JSON.stringify(g) === JSON.stringify(guide);
    const moved = key !== editKey(editing.id);
    const at = now.current;
    if (at.kind === "editing" && keyOf(at.open) === key) {
      const mine = at.open.work.guide;
      const open = { ...at.open, editing, published: same(mine) ? mine : guide, savedAt: null, sending: null };
      go({ kind: "editing", open }); // from now on, saving updates this link
      if (!(await keep(open)) && moved) await removeDraft(key, open.me);
      return;
    }
    const draft = await loadDraft(key).catch(() => null);
    if (!draft) return;
    const { savedAt, ...rest } = draft;
    const me = newWriter(savedAt);
    if (!same(draft.guide)) {
      // What wasn't published stays a draft, now of the guide at that link.
      const problem = await saveDraft(editKey(editing.id), { ...rest, editing, sending: null }, me).catch(() => "refused");
      if (problem || !moved) return;
    }
    await removeDraft(key, me);
  }

  async function resume(key: string) {
    go({ kind: "opening" });
    const draft = await loadDraft(key).catch((e) => explain(e));
    if (now.current.kind !== "opening") return; // the page was left, or "New guide" was pressed
    if (draft && typeof draft !== "string") {
      show(resumed(draft));
      return void catchUp();
    }
    setError(draft);
    go({ kind: "idle" }); // it can't be read now, or it is gone, in another tab: this also reads the list again
  }

  async function discard(d: DraftInfo, i: number) {
    const title = plainText(d.title) || site.t.common.untitled;
    if (!confirm(fill(d.published ? t.confirmDropChanges : t.confirmDrop, { title }))) return;
    setError(null);
    try {
      await withdraw(d.sending);
      discarded.current = { key: d.key, i };
      await removeDraft(d.key, newWriter(d.savedAt));
    } catch (e) {
      setError(explain(e));
    }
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
          {waitingCapture && (
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-tip px-4 py-3 text-sm text-tip-ink">
              <span className="min-w-56 flex-1">{count(lang, t.retry, waitingCapture.all.length)}</span>
              <button
                onClick={() => processCapture(waitingCapture.all, waitingCapture.audio, waitingCapture.transcript)}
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
              <ul ref={draftList} className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
                {(allDrafts ? drafts : drafts.slice(0, FEW_DRAFTS)).map((d, i) => {
                  const title = plainText(d.title) || site.t.common.untitled;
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
                        <button className="btn text-mark" onClick={() => discard(d, i)} aria-label={fill(t.discardNamed, { title })}>
                          {t.discard}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {!allDrafts && drafts.length > FEW_DRAFTS && (
                <button
                  className="btn mt-3"
                  onClick={() => {
                    setAllDrafts(true);
                    requestAnimationFrame(() => focusNext(draftList.current, FEW_DRAFTS, heading.current));
                  }}
                >
                  {fill(t.showAll, { n: number(lang, drafts.length) })}
                </button>
              )}
              <p className="mt-2 text-sm text-faint">
                {t.kept}
                <Forgets />
              </p>
            </section>
          )}
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">
            {site.t.common.newGuide}
          </h1>
          <p className="mt-2 text-muted">{t.intro}</p>

          <div className="mt-8 space-y-5 rounded-xl border border-line bg-surface p-6">
            <label className="block">
              <span className="text-sm font-medium">{t.topic}</span>
              <input
                ref={topicField}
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
                  ref={speakField}
                  autoComplete="off"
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
                  ref={writeField}
                  autoComplete="off"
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
              <input ref={micField} type="checkbox" checked={useMic} onChange={(e) => setUseMic(e.target.checked)} />
              {t.narrate}
              {!speechSupported && useMic && <span className="text-muted">{t.captions}</span>}
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={startRecording}
                className="btn-primary px-5 py-2.5 text-base wrap-anywhere"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff7463]" /> {t.start}
              </button>
              <span className="text-sm text-faint">{t.or}</span>
              <label className="btn cursor-pointer px-4 py-2.5 text-base focus-within:outline-3 focus-within:outline-brand">
                {t.upload}
                <input
                  ref={videoField}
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
            ref={stopButton}
            onClick={stopRecording}
            className="btn-primary mt-6 px-5 py-2.5 text-base wrap-anywhere"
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
            sending={phase.open.sending}
            languages={languages}
            unsaved={unsaved === "refused"}
            newer={unsaved !== null && unsaved !== "refused"}
            onTakeNewer={takeNewer}
            onReplaceNewer={replaceNewer}
            problem={phase.open.problem}
            onProblem={(text) => {
              if (openIn(phase.open.session)) wrong.current = text;
            }}
            onBusy={(on) => {
              busy.current += on ? 1 : -1;
              guardLeaving(busy, busy.current > 0);
              if (!on) settle();
            }}
            onVideo={(drop) => holdVideo(phase.open.session, drop)}
            onChange={(work, typing) => change(phase.open.session, work, typing)}
            onSending={(key) => beforeSending(phase.open.session, key)}
            onNotSent={() => notSent(phase.open.session)}
            onPublished={onPublished}
            onReset={reset}
          />
        </>
      )}
    </div>
  );
}
