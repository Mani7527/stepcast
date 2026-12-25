"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { call, fetchWork, send } from "@/lib/api";
import { shrink } from "@/lib/capture";
import { copyText } from "@/lib/clipboard";
import { draftKey } from "@/lib/drafts";
import { AppError } from "@/lib/errors";
import { download, embedCode, plainText, slugify, toHtml, toMarkdown } from "@/lib/format";
import { applyCoverings, byPicture, flagExposed, forget, type Made, recall, remember, type Target, withPublic } from "@/lib/hiding";
import { editLink, findPublished, rememberPublished, watchDeleted } from "@/lib/history";
import { count, date, fill, list, number, plural, seconds } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { newKey, uid } from "@/lib/keys";
import { GUIDE_LANGUAGES, langProps } from "@/lib/languages";
import { LIMITS } from "@/lib/limits";
import { printGuide } from "@/lib/print";
import { redactImage } from "@/lib/redact";
import { shareBase } from "@/lib/site";
import type { Editing, Guide, RewriteMode, Step, Work } from "@/lib/types";
import { emptyHistory, moveItem, record, redo as redoStep, undo as undoStep } from "@/lib/undo";
import GrowingText from "./GrowingText";
import GuideView from "./GuideView";
import { useI18n } from "./I18n";
import Screenshot from "./Screenshot";
import { useMenu } from "./useMenu";
import { useStatus } from "./useStatus";
import VideoDialog from "./VideoDialog";

const REWRITES = ["simplify", "concise", "detailed", "fix"] as const satisfies RewriteMode[];

/** Above this many characters in all, screenshots are made smaller before they are sent (keeps the database and the share page light). */
const PUBLISH_SHRINK_ABOVE = 1_500_000;

interface Props {
  work: Work;
  /** The published guide that "Update link" changes, or null for a new one. */
  editing: Editing | null;
  /** The guide object last published, if any. */
  published: Guide | null;
  /** When it was last saved, for a draft that was picked up again. */
  savedAt: string | null;
  /** The key of a new link that was sent, but not answered. */
  sending: string | null;
  /** Menu names of the languages to translate to: see languageLabels. */
  languages: Record<string, string>;
  /** This browser can't save the draft. */
  unsaved: boolean;
  /** Another editor has saved this guide since, so nothing is saved here until the author chooses one of the two. */
  newer: boolean;
  onTakeNewer: () => void;
  onReplaceNewer: () => Promise<void>;
  /** What went wrong just before this editor had to start afresh. */
  problem: string | null;
  /** Something that takes a while has begun, or has ended. */
  onBusy: (on: boolean) => void;
  /** See VideoDialog. */
  onVideo: (drop: (() => void) | null) => void;
  /** What this editor says went wrong, or null once it doesn't say that any more. */
  onProblem: (text: string | null) => void;
  /** `typing` when more of the same will follow. False when this guide isn't open any more. */
  onChange: (work: Work, typing: boolean) => boolean;
  /** Before anything is sent, with the key of a new link. False when it mustn't be. */
  onSending: (key: string | null) => Promise<boolean>;
  /** There is no new link: the server refused it, or it was deleted before the answer came. */
  onNotSent: () => void;
  /** Called with where the draft was, the exact guide object that is public now, and its link. */
  onPublished: (key: string, guide: Guide, editing: Editing) => Promise<void>;
  onReset: () => Promise<void>;
}

/**
 * How the author can change or delete the link later: with this browser's key, with their account, only with the private
 * edit link (this browser didn't store the key), or not at all (the server issued no key). These are the names of the
 * texts that say so.
 */
type Changeable = "canChange" | "inAccount" | "keyNotSaved" | "noKey";

export default function Editor(props: Props) {
  const { work, editing, published, savedAt, sending, languages, unsaved, newer } = props;
  const site = useI18n();
  const { explain } = site;
  const t = site.t.editor;
  const { guide, frames } = work;
  /** Our own words inside the guide, which can be in another language and direction. */
  const ours = { lang: site.lang, dir: site.dir };
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { status, say: tell } = useStatus(props.problem);
  const say = (text: string | null, wrong = false) => {
    tell(text);
    props.onProblem(wrong ? text : null);
  };
  /** The link this editor has published or updated. */
  const [link, setLink] = useState<{ id: string; url: string; isNew: boolean; changeable: Changeable; token: string | null } | null>(null);
  /** The public version isn't the one these changes were made to. This says which one it is. */
  const [conflict, setConflict] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [history, setHistory] = useState(() => emptyHistory<Work>());
  const [hiding, setHiding] = useState<string | null>(null);
  const [video, setVideo] = useState(false);
  const [target, setTarget] = useState("");
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const { menu: rewriteMenu, close: closeRewrite } = useMenu();
  const { menu: exportMenu, close: closeExport } = useMenu();
  const steps = useRef<HTMLOListElement>(null);
  const firstStep = useRef<HTMLButtonElement>(null);

  // A guide that opens takes the place of what had the focus, and a screen reader should hear about it.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  /** What stays at the top of the window: the bar with the buttons and messages, or on a phone only the messages. */
  const bar = useRef<HTMLDivElement>(null);
  const messages = useRef<HTMLDivElement>(null);
  /** Nothing that the browser scrolls to, such as the field that Shift+Tab leads to, may end up behind it. */
  const keepClear = useCallback(() => {
    const covered = bar.current?.offsetHeight || messages.current?.offsetHeight || 0;
    document.documentElement.style.scrollPaddingTop = `${covered + 8}px`;
    return covered;
  }, []);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => void keepClear());
    for (const el of [bar.current, messages.current]) if (el) watch.observe(el);
    return () => {
      watch.disconnect();
      document.documentElement.style.scrollPaddingTop = "";
    };
  }, [keepClear]);

  /** The boxes above the guide. When one needs a look, bring it into view: the button can be pressed anywhere in a long guide. */
  const boxes = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!boxes.current || (!link?.isNew && !conflict)) return;
    const { top, bottom } = boxes.current.getBoundingClientRect();
    if (top < keepClear() || bottom > innerHeight) boxes.current.scrollIntoView({ block: "start" });
  }, [link, conflict, keepClear]);
  /** Once the button that was pressed is gone, the keyboard goes on from here and not from the top of the page. */
  const holdFocus = () =>
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) boxes.current?.focus({ preventScroll: true });
    });
  /** The same in a row of buttons: the first one takes over. */
  const passFocus = (row: Element | null) => requestAnimationFrame(() => row?.querySelector("button")?.focus({ preventScroll: true }));

  /** Say what is going on until it is done, and then what went wrong. */
  async function during(doing: string, job: () => Promise<void>) {
    setBusy(doing);
    props.onBusy(true);
    say(null);
    try {
      await job();
    } catch (e) {
      say(explain(e), true);
    } finally {
      setBusy(null);
      props.onBusy(false);
      holdFocus();
    }
  }

  /** The work as it is now: AI and hiding take a while, and mustn't overwrite edits made meanwhile. */
  const latest = useRef(work);
  /** False when this guide isn't open any more. */
  const replace = (next: Work, typing: boolean) => {
    latest.current = next;
    return props.onChange(next, typing);
  };
  /** Every change goes through here so it can be undone. `key` groups quick edits to one field. */
  const change = (next: Partial<Work>, key: string | null = null) => {
    const before = latest.current;
    setHistory((h) => record(h, before, key));
    say(null); // "Updated" isn't true any more
    return replace({ ...before, ...next }, key !== null);
  };
  const canUndo = !busy && !preview && history.past.length > 0;
  const canRedo = !busy && !preview && history.future.length > 0;
  const travel = (step: typeof undoStep) => {
    const to = step(history, work);
    if (!to) return;
    recall(to.value.flags);
    const next = flagExposed(to.value); // Undo brings back what was hidden
    setHistory(to.history);
    replace(next, true);
    say(null);
    // Bring the step that changed into view: in a long guide it can be far away.
    const before = new Set(guide.steps);
    const changed = next.guide.steps.flatMap((s, i) => (before.has(s) ? [] : i));
    if (changed.length === 1) requestAnimationFrame(() => steps.current?.children[changed[0]]?.scrollIntoView({ block: "nearest" }));
  };
  const undo = () => canUndo && travel(undoStep);
  const redo = () => canRedo && travel(redoStep);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (busy || preview || video || !(e.metaKey || e.ctrlKey) || e.altKey) return;
    // On a keyboard for Arabic or Hindi, for example, the Z key types another letter.
    const k = (/^[a-z]$/i.test(e.key) ? e.key : e.code.replace("Key", "")).toLowerCase();
    if (k !== "z" && k !== "y") return;
    e.preventDefault();
    if (k === "y" || e.shiftKey) redo();
    else undo();
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const patch = (p: Partial<Guide>, key: string | null = null) => change({ guide: { ...latest.current.guide, ...p } }, key);
  const patchStep = (id: string, p: Partial<Step>, field: string | null = null) =>
    patch({ steps: latest.current.guide.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) }, field && `${id}.${field}`);
  const move = (from: number, to: number) => {
    const before = latest.current.guide.steps;
    const moved = moveItem(before, from, to);
    if (moved !== before) patch({ steps: moved });
  };
  const remove = (id: string, i: number) => {
    patch({ steps: latest.current.guide.steps.filter((s) => s.id !== id) });
    // The next step takes its place, for the keyboard too.
    requestAnimationFrame(() => {
      const left = steps.current?.children;
      const next = left?.[Math.min(i, left.length - 1)]?.querySelector<HTMLElement>("[data-delete]");
      (next ?? firstStep.current)?.focus();
    });
  };
  const addAfter = (i: number) => {
    const more = [...latest.current.guide.steps];
    more.splice(i + 1, 0, { id: uid(), title: t.newStep, description: "", image: null, highlight: null });
    patch({ steps: more });
    requestAnimationFrame(() => {
      const title = steps.current?.children[i + 1]?.querySelector("textarea");
      title?.focus();
      title?.select();
    });
  };
  const full = guide.steps.length >= LIMITS.steps;

  /** Private details in the screenshots of the guide. There can be more in the ones that no step uses. */
  const flagsIn = ({ guide, flags }: Work) => flags.filter((f) => guide.steps.some((s) => s.image === f.image));
  const flags = flagsIn(work);
  /** The author looked at them, and they can stay visible. */
  const keepVisible = () => {
    const seen = flagsIn(latest.current);
    if (seen.length === 0) return;
    forget(seen);
    change({ flags: latest.current.flags.filter((f) => !seen.includes(f)) });
    holdFocus();
  };
  /** Another tab can have hidden something that is still visible in the pictures here. */
  const pointOut = () => {
    const next = flagExposed(latest.current);
    if (next !== latest.current) replace(next, false);
  };
  /** Asked before the guide leaves this page in any way. */
  const mayBeSeen = () => {
    pointOut();
    const n = flagsIn(latest.current).length;
    return n === 0 || confirm(count(site.lang, t.confirmFlags, n));
  };

  /** Cover private details: the pixels are replaced in the picture itself, everywhere it is used. */
  const hide = (targets: Target[]) =>
    during(t.hiding, async () => {
      const made: Made = new Map();
      try {
        for (const [image, items] of byPicture(targets)) {
          made.set(image, { to: await redactImage(image, items.map((i) => i.area)), items });
        }
      } catch {
        return say(t.hideFailed, true);
      }
      remember(made, latest.current.flags);
      change(applyCoverings(latest.current, made));
      say(t.hidden);
    });

  const rewrite = (mode: RewriteMode, language?: string) =>
    during(language ? t.translating : t.rewriting, async () => {
      const res = await send("POST", "/api/rewrite", {
        mode,
        language,
        title: guide.title,
        summary: guide.summary,
        steps: guide.steps.map(({ title, description, tip }) => ({ title, description, tip: tip ?? "" })),
      });
      const json = await res.json();
      const now = latest.current.guide;
      /** What was typed in the meantime wins over what the AI made of the text before it. */
      const pick = <T,>(sent: T, mine: T, ai: T) => (mine === sent ? ai : mine);
      const sent = new Map(guide.steps.map((s, i) => [s.id, { was: s, ai: json.steps[i] }]));
      patch({
        ...(language ? { lang: language } : {}),
        title: pick(guide.title, now.title, json.title || now.title),
        summary: pick(guide.summary, now.summary, json.summary ?? now.summary),
        steps: now.steps.map((s) => {
          const known = sent.get(s.id);
          if (!known) return s; // added in the meantime
          const { was, ai } = known;
          return {
            ...s,
            title: pick(was.title, s.title, ai.title),
            description: pick(was.description, s.description, ai.description),
            tip: pick(was.tip, s.tip, ai.tip || undefined),
          };
        }),
      });
      say(t.rewritten);
    });

  /**
   * Publish a new link, or save changes to the link being edited. The server refuses changes when another version is
   * public than the one they were made to. `over` is the one that the author agreed to replace after all.
   */
  async function publish(update: Editing | null, over: string | null = null) {
    if (!mayBeSeen()) return;
    keepVisible();
    setConflict(null);
    const draft = draftKey(guide, editing);
    /** What a new link can be changed with. Sent again after a lost answer, it leads to the same link. */
    const key = update ? null : (sending ?? newKey());
    const known = update ? findPublished(update.id) : null;
    await during(update ? t.updating : t.publishing, async () => {
      if (!(await props.onSending(key))) return;
      // The narration transcript is never sent (the server drops it too).
      const shared = { ...guide, transcript: "" };
      let body = JSON.stringify(shared);
      if (body.length > PUBLISH_SHRINK_ABOVE) {
        // Shrink screenshots: keeps the request under serverless limits and the share page fast.
        const made: Made = new Map();
        const small = await Promise.all(
          guide.steps.map(async (s) => {
            if (!s.image) return s;
            const image = await shrink(s.image, 1024, 0.6);
            made.set(s.image, { to: image, items: [] });
            return { ...s, image };
          }),
        );
        remember(made, []); // they can come back, with the public version
        body = JSON.stringify({ ...shared, steps: small });
      }
      const wasDeletedSince = watchDeleted();
      let answer: { id: string; deleteToken?: string | null; updatedAt: string | null };
      try {
        const token = key ?? known?.deleteToken;
        const res = await call(update ? `/api/guides/${update.id}` : "/api/guides", {
          method: update ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { "X-Guide-Token": token } : {}),
            ...(update ? { "X-Guide-Version": over ?? update.base ?? "first" } : {}),
          },
          body,
        });
        answer = await res.json();
      } catch (e) {
        if (e instanceof AppError) {
          if (e.version) return setConflict(e.version);
          // Without a clear no, there can be a link: this one, or one from an earlier try with the same key.
          if (key && !sending && e.status && e.status < 500) props.onNotSent();
        }
        throw e;
      }
      const { id } = answer;
      if (wasDeletedSince(id)) return props.onNotSent(); // in "My guides", so there is no link any more
      const url = `${shareBase()}/g/${id}`;
      const token = (update ? known?.deleteToken : answer.deleteToken) ?? null;
      // It can also have been taken off the list in the meantime: then it mustn't come back.
      const entry = update ? findPublished(id) : { id, url, at: new Date().toISOString(), deleteToken: token, from: draft };
      const stored = !entry || rememberPublished({ ...entry, title: guide.title, version: answer.updatedAt });
      const changeable = !token ? (update ? "inAccount" : "noKey") : stored ? "canChange" : "keyNotSaved";
      const copied = await copyText(url);
      setLink({ id, url, isNew: !update, changeable, token });
      await props.onPublished(draft, guide, { id, base: answer.updatedAt });
      const done = update ? (copied ? t.updatedCopied : t.updated) : copied ? t.publishedCopied : t.published;
      say(changeable === "noKey" || changeable === "keyNotSaved" ? `${done} ${t[changeable]}` : done);
    });
  }

  /** Put the public version in place of these changes. Undo brings them back. */
  const takePublic = ({ id }: Editing) =>
    during(site.t.studio.opening, async () => {
      const theirs = await fetchWork(id);
      if (!(await props.onSending(null))) return; // a new link that went unanswered isn't wanted any more
      if (!change(withPublic(latest.current, theirs))) return;
      setConflict(null);
      await props.onPublished(draftKey(theirs.guide, editing), theirs.guide, { id, base: theirs.guide.updatedAt ?? null });
      say(t.usingPublic);
    });

  function printPdf() {
    flushSync(() => setPreview(true)); // what gets printed is the preview
    printGuide(plainText(guide.title), (n) => confirm(count(site.lang, site.t.share.missing, n)));
  }

  const { lang, dir } = langProps(guide.lang);
  // On a phone a menu spans the toolbar, because next to its button it could run off the screen.
  const menuBox = "absolute inset-x-4 z-20 mt-1 rounded-lg sm:inset-x-auto sm:w-64 border border-line bg-surface p-1 shadow-lg";
  const menuItem = "block w-full rounded px-3 py-2 text-start text-sm hover:bg-sunken disabled:opacity-50";

  return (
    <div>
      {!preview && (
        <h1 ref={heading} tabIndex={-1} className="sr-only">
          {t.heading}
        </h1>
      )}
      {video && <VideoDialog guide={guide} onBusy={props.onBusy} onVideo={props.onVideo} onClose={() => setVideo(false)} />}
      {/* The buttons, and what came of them. Both stay in view in a long guide. On a phone the buttons take up too much
          room for that, so there it's only the second part. */}
      <div ref={bar} className="z-20 max-sm:contents sm:sticky sm:top-0">
        <div className="relative z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-line bg-canvas px-4 py-3 print:hidden">
          <button className="btn" onClick={() => setPreview(!preview)}>
            {preview ? t.back : t.preview}
          </button>
          {/* aria-disabled (not disabled), so a button keeps the keyboard's focus when it has nothing more to do. */}
          <button className="btn" aria-disabled={!canUndo} onClick={undo}>
            {t.undo}
          </button>
          <button className="btn" aria-disabled={!canRedo} onClick={redo}>
            {t.redo}
          </button>
          <details ref={rewriteMenu} className="sm:relative">
            <summary className="btn list-none">{t.rewrite}</summary>
            <div className={menuBox}>
              {REWRITES.map((mode) => (
                <button
                  key={mode}
                  disabled={!!busy}
                  className={menuItem}
                  onClick={() => {
                    closeRewrite();
                    rewrite(mode);
                  }}
                >
                  {t[mode]}
                </button>
              ))}
              {/* Choosing a language isn't enough: with the keyboard, its first letter already chooses one. */}
              <form
                className="space-y-2 px-3 py-2 text-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  closeRewrite();
                  setTarget("");
                  rewrite("translate", target);
                }}
              >
                <label className="block">
                  {t.translate}
                  <select className="field mt-1" value={target} disabled={!!busy} onChange={(e) => setTarget(e.target.value)}>
                    <option value="" disabled>
                      {t.chooseLanguage}
                    </option>
                    {GUIDE_LANGUAGES.filter((l) => l.code !== guide.lang).map((l) => (
                      <option key={l.code} value={l.code}>
                        {languages[l.native]}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn w-full" disabled={!!busy || !target}>
                  {t.translateNow}
                </button>
              </form>
            </div>
          </details>
          <div className="ms-auto flex flex-wrap gap-2">
            <details ref={exportMenu} className="sm:relative">
              <summary className="btn list-none">{t.export}</summary>
              <div className={`${menuBox} sm:end-0`}>
                {(
                  [
                    [t.exportVideo, () => setVideo(true)],
                    ["PDF", printPdf],
                    [t.exportHtml, () => download(`${slugify(guide.title)}.html`, toHtml(guide), "text/html")],
                    ["Markdown", () => download(`${slugify(guide.title)}.md`, toMarkdown(guide, true), "text/markdown")],
                  ] as const
                ).map(([label, run]) => (
                  <button
                    key={label}
                    className={menuItem}
                    onClick={() => {
                      closeExport();
                      if (mayBeSeen()) run();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </details>
            <button className="btn" aria-disabled={!!busy} onClick={() => !busy && props.onReset().catch((e) => say(explain(e), true))}>
              {t.startOver}
            </button>
            {editing && (
              <button className="btn" aria-disabled={!!busy} onClick={() => !busy && publish(null)}>
                {t.publishNew}
              </button>
            )}
            <button className="btn-primary" aria-disabled={!!busy} onClick={() => !busy && publish(editing)}>
              {editing ? t.update : t.publish}
            </button>
          </div>
        </div>
        <div ref={messages} className="mb-6 max-sm:sticky max-sm:top-0 max-sm:z-10 print:hidden">
          {(unsaved || newer) && (
            <div className="-mx-4 flex flex-wrap items-center gap-2 border-b border-mark bg-mark-soft px-4 py-2 text-sm text-ink">
              <p role="alert" className="min-w-56 flex-1">
                {newer ? site.t.errors.changedElsewhere : site.t.studio.notKept}
              </p>
              {newer && (
                <>
                  <button className="btn" disabled={!!busy} onClick={props.onTakeNewer}>
                    {t.useNewer}
                  </button>
                  <button className="btn" disabled={!!busy} onClick={() => props.onReplaceNewer().then(pointOut)}>
                    {t.replace}
                  </button>
                </>
              )}
            </div>
          )}
          {/* Always mounted, so screen readers announce progress, results and errors as they appear. */}
          <div role="status" className="-mx-4 bg-canvas px-4 text-sm not-empty:border-b not-empty:border-line not-empty:py-2">
            {busy && <p className="text-brand">{busy}</p>}
            {status && <p className="wrap-anywhere text-ink">{status}</p>}
          </div>
        </div>
      </div>

      {flags.length > 0 && !preview && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg bg-tip px-4 py-3 text-sm text-tip-ink print:hidden">
          <p className="min-w-56 flex-1">
            {rich(plural(site.lang, t.flags, flags.length), {
              n: number(site.lang, flags.length),
              details: list(site.lang, [...new Set(flags.map((f) => f.what || (f.undone ? t.hiddenBefore : t.privateDetail)))]),
              b: (words) => <strong>{words}</strong>,
            })}
          </p>
          {/* All of them, also in the screenshots that no step uses yet. */}
          <button className="btn-primary" disabled={!!busy} onClick={() => hide(work.flags)}>
            {t.hideAll}
          </button>
          <button className="btn" disabled={!!busy} onClick={keepVisible}>
            {t.keepAll}
          </button>
        </div>
      )}

      <div ref={boxes} tabIndex={-1} className="mb-6 space-y-2 outline-none empty:mb-0 print:hidden">
        {editing && (conflict || (savedAt && history.past.length === 0)) && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-tip px-4 py-3 text-sm text-tip-ink">
            <p role={conflict ? "alert" : undefined} className="min-w-56 flex-1">
              {conflict ? site.t.errors.changedElsewhere : fill(t.unpublished, { date: date(site.lang, savedAt ?? "", "medium") })}
            </p>
            <a className="btn" href={`/g/${editing.id}`} target="_blank">
              {t.seePublic}
            </a>
            {conflict && (
              <button className="btn" disabled={!!busy} onClick={() => publish(editing, conflict)}>
                {t.replace}
              </button>
            )}
            <button className="btn" disabled={!!busy} onClick={() => takePublic(editing)}>
              {t.usePublic}
            </button>
          </div>
        )}
        {link && (
          <div className="rounded-lg border border-line bg-brand-soft px-4 py-3 text-sm text-ink">
            <div className="flex flex-wrap items-center gap-2">
              <a href={link.url} target="_blank" rel="noreferrer" className="font-medium break-all underline">
                {link.url}
              </a>
              <button
                className="btn"
                onClick={async () => say((await copyText(link.url)) ? site.t.share.copied : site.t.common.copyFailed)}
              >
                {site.t.common.copyLink}
              </button>
              <button
                className="btn"
                onClick={async () => {
                  const code = embedCode(shareBase(), link.id, (published ?? guide).title);
                  say((await copyText(code)) ? t.embedCopied : `${t.embedNotCopied} ${code}`);
                }}
              >
                {t.copyEmbed}
              </button>
              {link.token && (
                <button
                  className="btn"
                  onClick={async () => {
                    const address = editLink(shareBase(), site.lang, link.id, link.token!);
                    say((await copyText(address)) ? site.t.common.editLinkCopied : `${site.t.common.editLinkNotCopied} ${address}`);
                  }}
                >
                  {site.t.common.copyEditLink}
                </button>
              )}
            </div>
            <p className="mt-2 text-muted">
              {t.anyone} {t[link.changeable]}
            </p>
            {published !== guide && <p className="mt-2 text-muted">{t.changed}</p>}
          </div>
        )}
      </div>

      {preview ? (
        // The day is that of the link, and this can be newer.
        <GuideView guide={{ ...guide, createdAt: "", updatedAt: undefined }} lang={site.lang} dir={site.dir} t={site.t} />
      ) : (
        <div className="mx-auto max-w-3xl" lang={lang} dir={dir}>
          <GrowingText
            single
            value={guide.title}
            aria-label={t.title}
            onChange={(title) => patch({ title }, "title")}
            className="rounded-lg text-3xl font-bold tracking-tight focus-within:bg-surface hover:bg-surface"
          />
          <GrowingText
            value={guide.summary}
            aria-label={t.summary}
            onChange={(summary) => patch({ summary }, "summary")}
            className="mt-1 rounded-lg text-lg text-muted focus-within:bg-surface hover:bg-surface"
          />
          <p {...ours} className="mt-2 px-2 text-sm text-faint">
            {t.hint}
          </p>

          <ol ref={steps} className="mt-8 space-y-6">
            {guide.steps.map((s, i) => (
              <li
                key={s.id}
                onDragOver={(e) => {
                  if (dragged === null) return;
                  e.preventDefault();
                  setOver(i);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged !== null) move(dragged, i);
                  setDragged(null);
                  setOver(null);
                }}
                className={`rounded-xl border bg-surface p-5 ${
                  over === i && dragged !== null && dragged !== i ? "border-brand ring-2 ring-brand" : "border-line"
                } ${dragged === i ? "opacity-50" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <span
                    draggable
                    title={t.drag}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(i + 1));
                      setDragged(i);
                    }}
                    onDragEnd={() => {
                      setDragged(null);
                      setOver(null);
                    }}
                    className="mt-1 inline-flex h-8 min-w-8 cursor-grab items-center justify-center rounded-full bg-brand text-sm font-bold text-on-brand active:cursor-grabbing"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <GrowingText
                      single
                      value={s.title}
                      onChange={(title) => patchStep(s.id, { title }, "title")}
                      aria-label={fill(t.stepTitle, { n: i + 1 })}
                      className="rounded font-semibold hover:bg-sunken"
                    />
                    <GrowingText
                      value={s.description}
                      onChange={(description) => patchStep(s.id, { description }, "description")}
                      aria-label={fill(t.stepText, { n: i + 1 })}
                      placeholder={t.describe}
                      className="mt-1 rounded text-ink hover:bg-sunken"
                    />
                    <GrowingText
                      single
                      value={s.tip ?? ""}
                      onChange={(tip) => patchStep(s.id, { tip: tip.trim() ? tip : undefined }, "tip")}
                      aria-label={fill(t.stepTip, { n: i + 1 })}
                      placeholder={t.addTip}
                      className={`mt-2 rounded text-sm ${s.tip ? "bg-tip text-tip-ink" : "hover:bg-sunken"}`}
                    />
                  </div>
                  <div lang={site.lang} className="flex shrink-0 flex-col text-muted">
                    {(
                      [
                        [t.moveUp, t.moveUpStep, "↑", i - 1, i === 0],
                        [t.moveDown, t.moveDownStep, "↓", i + 1, i === guide.steps.length - 1],
                        [site.t.common.delete, t.deleteStep, "✕", null, false],
                      ] as const
                    ).map(([label, named, icon, to, off]) => (
                      <button
                        key={label}
                        title={label}
                        aria-label={fill(named, { n: i + 1 })}
                        aria-disabled={off}
                        data-delete={to === null || undefined}
                        onClick={() => (to === null ? remove(s.id, i) : move(i, to))}
                        className="grid h-7 w-7 place-items-center rounded hover:bg-sunken aria-disabled:opacity-30"
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                {s.image && (
                  <Screenshot
                    step={s}
                    n={i + 1}
                    hiding={hiding === s.id}
                    paused={!!busy}
                    flags={flags.filter((f) => f.image === s.image)}
                    onHighlight={(highlight, key) => patchStep(s.id, { highlight }, key)}
                    onHide={(area) => hide([{ image: s.image!, area, what: "" }])}
                  />
                )}

                <div {...ours} data-tools className="mt-3 flex flex-wrap items-center gap-2">
                  {frames.length > 0 && (
                    <button className="btn" aria-expanded={picker === s.id} onClick={() => setPicker(picker === s.id ? null : s.id)}>
                      {s.image ? t.changeScreenshot : t.addScreenshot}
                    </button>
                  )}
                  {s.image && (
                    <button className="btn" onClick={() => setHiding(hiding === s.id ? null : s.id)}>
                      {hiding === s.id ? t.doneHiding : t.hide}
                    </button>
                  )}
                  {s.highlight && (
                    <button
                      className="btn"
                      onClick={(e) => {
                        patchStep(s.id, { highlight: null });
                        passFocus(e.currentTarget.parentElement);
                      }}
                    >
                      {t.removeRing}
                    </button>
                  )}
                  {s.image && (
                    <button
                      className="btn"
                      onClick={(e) => {
                        patchStep(s.id, { image: null, highlight: null });
                        passFocus(e.currentTarget.parentElement);
                      }}
                    >
                      {t.removeScreenshot}
                    </button>
                  )}
                  <button
                    className="btn"
                    disabled={full}
                    title={full ? count(site.lang, site.t.errors.tooManySteps, LIMITS.steps) : undefined}
                    onClick={() => addAfter(i)}
                  >
                    {t.addBelow}
                  </button>
                </div>

                {hiding === s.id && (
                  <p {...ours} className="mt-2 text-sm text-muted">
                    {t.hideHint}
                  </p>
                )}
                {picker === s.id && (
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
                    {frames.map((f, k) => (
                      <button
                        key={k}
                        onClick={(e) => {
                          patchStep(s.id, { image: f.dataUrl, highlight: null });
                          setPicker(null);
                          passFocus(e.currentTarget.closest("li")!.querySelector("[data-tools]"));
                        }}
                        className={`shrink-0 overflow-hidden rounded border-2 ${
                          f.dataUrl === s.image ? "border-brand" : "border-transparent hover:border-line"
                        }`}
                        title={f.t === undefined ? number(site.lang, k + 1) : seconds(site.lang, f.t)}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={f.dataUrl} alt="" className="h-20 w-auto" />
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>

          {guide.steps.length === 0 && (
            <button {...ours} ref={firstStep} className="btn mt-6" onClick={() => addAfter(-1)}>
              {t.addStep}
            </button>
          )}

          {guide.transcript && (
            <details className="mt-10 rounded-xl border border-line bg-surface p-4 text-sm">
              <summary {...ours} className="cursor-pointer font-medium">
                {t.transcript}
              </summary>
              <p className="mt-3 whitespace-pre-wrap text-muted">{guide.transcript}</p>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
