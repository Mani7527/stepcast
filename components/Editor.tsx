"use client";

import { useEffect, useRef, useState } from "react";
import { call, fetchWork, send } from "@/lib/api";
import { shrinkFrame } from "@/lib/capture";
import { copyText } from "@/lib/clipboard";
import { draftKey } from "@/lib/drafts";
import { AppError } from "@/lib/errors";
import { download, embedCode, slugify, toHtml, toMarkdown } from "@/lib/format";
import { applyCoverings, byPicture, type Coverings, flagExposed, type Target } from "@/lib/hiding";
import { editLink, findPublished, rememberPublished } from "@/lib/history";
import { count, date, fill, list, number, plural, seconds } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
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
import VideoDialog from "./VideoDialog";

const REWRITES = ["simplify", "concise", "detailed", "fix"] as const satisfies RewriteMode[];

const uid = () => Math.random().toString(36).slice(2, 10);

/** Publishing stores screenshots at most this big (keeps the database and share page light). */
const PUBLISH_SHRINK_ABOVE = 1_500_000;

interface Props {
  work: Work;
  /** The published guide that "Update link" changes, or null for a new one. */
  editing: Editing | null;
  /** The guide object last published, if any. */
  published: Guide | null;
  /** When it was last saved, for a draft that was picked up again. */
  savedAt: string | null;
  /** Menu names of the languages to translate to: see languageLabels. */
  languages: Record<string, string>;
  /** Something the author has to know while editing, such as that this browser can't save the draft. */
  warning: string | null;
  onChange: (work: Work) => void;
  /** Called with where the draft was, the exact guide object that is public now, and its link. */
  onPublished: (key: string, guide: Guide, editing: Editing) => Promise<void>;
  onReset: () => void;
}

/**
 * Whether the publisher can take the link down later: yes, no (server issued no key), or only with the private edit
 * link, because this browser didn't store the key. These are the names of the texts that say so.
 */
type Deletable = "canChange" | "noKey" | "keyNotSaved";

export default function Editor({ work, editing, published, savedAt, languages, warning, onChange, onPublished, onReset }: Props) {
  const site = useI18n();
  const { explain } = site;
  const t = site.t.editor;
  const { guide, frames } = work;
  /** Our own words inside the guide, which can be in another language and direction. */
  const ours = { lang: site.lang, dir: site.dir };
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  /** The link this editor has published or updated. */
  const [link, setLink] = useState<{ id: string; url: string; isNew: boolean; deletable: Deletable; token: string | null } | null>(null);
  /** The public version isn't the one these changes were made to. */
  const [conflict, setConflict] = useState(false);
  const [picker, setPicker] = useState<string | null>(null);
  const [history, setHistory] = useState(() => emptyHistory<Work>());
  const [hiding, setHiding] = useState<string | null>(null);
  const [video, setVideo] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const steps = useRef<HTMLOListElement>(null);
  /** The boxes above the guide. When one needs a look, bring it into view: the button can be pressed anywhere in a long guide. */
  const boxes = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (link?.isNew || conflict) boxes.current?.scrollIntoView({ block: "nearest" });
  }, [link, conflict]);

  /** The work as it is now: AI and hiding take a while, and mustn't overwrite edits made meanwhile. */
  const latest = useRef(work);
  const replace = (next: Work) => {
    latest.current = next;
    onChange(next);
  };
  /** Every change goes through here so it can be undone. `key` groups quick edits to one field. */
  const change = (next: Partial<Work>, key: string | null = null) => {
    const before = latest.current;
    setHistory((h) => record(h, before, key));
    replace({ ...before, ...next });
    setMsg(null); // "Updated" isn't true any more
  };
  /** What was hidden in which picture, because Undo brings it back into view. */
  const coverings = useRef<Coverings>(new Map());
  const travel = (step: typeof undoStep) => {
    const to = step(history, work);
    if (!to) return;
    const next = flagExposed(to.value, coverings.current);
    setHistory(to.history);
    replace(next);
    setMsg(null);
    // Bring the step that changed into view: in a long guide it can be far away.
    const before = new Set(guide.steps);
    const changed = next.guide.steps.flatMap((s, i) => (before.has(s) ? [] : i));
    if (changed.length === 1) requestAnimationFrame(() => steps.current?.children[changed[0]]?.scrollIntoView({ block: "nearest" }));
  };
  const undo = () => travel(undoStep);
  const redo = () => travel(redoStep);

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (busy || preview || video || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      e.preventDefault();
      if (k === "y" || e.shiftKey) redo();
      else undo();
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const patch = (p: Partial<Guide>, key: string | null = null) => change({ guide: { ...latest.current.guide, ...p } }, key);
  const patchStep = (id: string, p: Partial<Step>, field: string | null = null) =>
    patch({ steps: latest.current.guide.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) }, field && `${id}.${field}`);
  const move = (from: number, to: number) => {
    const moved = moveItem(guide.steps, from, to);
    if (moved !== guide.steps) patch({ steps: moved });
  };
  const remove = (id: string) => patch({ steps: guide.steps.filter((s) => s.id !== id) });
  const addAfter = (i: number) => {
    const more = [...guide.steps];
    more.splice(i + 1, 0, { id: uid(), title: t.newStep, description: "", image: null, highlight: null });
    patch({ steps: more });
  };
  const full = guide.steps.length >= LIMITS.steps;

  /** Private details in the screenshots of the guide. There can be more in the ones that no step uses. */
  const inGuide = new Set(guide.steps.map((s) => s.image));
  const flags = work.flags.filter((f) => inGuide.has(f.image));
  /** The author looked at them and wants them to stay. */
  const accept = () => {
    for (const f of flags) coverings.current.delete(f.image);
    change({ flags: latest.current.flags.filter((f) => !flags.includes(f)) });
  };

  /** Cover private details: the pixels are replaced in the picture itself, everywhere it is used. */
  async function hide(targets: Target[]) {
    setBusy(t.hiding);
    setMsg(null);
    try {
      const made: Coverings = new Map();
      for (const [image, items] of byPicture(targets)) {
        made.set(image, { to: await redactImage(image, items.map((i) => i.area)), items });
      }
      for (const [image, m] of made) if (m.to !== image) coverings.current.set(image, m);
      change(applyCoverings(latest.current, made));
      setMsg(t.hidden);
    } catch {
      setMsg(t.hideFailed);
    } finally {
      setBusy(null);
    }
  }

  async function rewrite(mode: RewriteMode, language?: string) {
    setBusy(language ? t.translating : t.rewriting);
    setMsg(null);
    try {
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
      setMsg(t.rewritten);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  }

  /** Publish a new link, or save changes to the link being edited. `anyway`: also over changes made somewhere else. */
  async function publish(update: Editing | null, anyway = false) {
    if (flags.length > 0) {
      if (!confirm(count(site.lang, t.confirmFlags, flags.length))) return;
      accept();
    }
    setBusy(update ? t.updating : t.publishing);
    setMsg(null);
    setConflict(false);
    const key = draftKey(guide, editing);
    try {
      // The narration transcript is never sent (the server drops it too).
      const shared = { ...guide, transcript: "" };
      let body = JSON.stringify(shared);
      if (body.length > PUBLISH_SHRINK_ABOVE) {
        // Shrink screenshots: keeps the request under serverless limits and the share page fast.
        const small = await Promise.all(
          guide.steps.map(async (s) =>
            s.image ? { ...s, image: (await shrinkFrame({ t: 0, dataUrl: s.image }, 1024, 0.6)).dataUrl } : s,
          ),
        );
        body = JSON.stringify({ ...shared, steps: small });
      }
      const known = update ? findPublished(update.id) : null;
      const res = await call(update ? `/api/guides/${update.id}` : "/api/guides", {
        method: update ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(known?.deleteToken ? { "X-Guide-Token": known.deleteToken } : {}),
          ...(update && update.base !== undefined && !anyway ? { "X-Guide-Version": update.base ?? "first" } : {}),
        },
        body,
      });
      const json = await res.json();
      const id: string = json.id;
      const url = `${shareBase()}/g/${id}`;
      let token = known?.deleteToken ?? null;
      let deletable: Deletable = "canChange";
      if (!update) {
        token = typeof json.deleteToken === "string" ? json.deleteToken : null;
        const stored = rememberPublished({ id, title: guide.title, url, at: new Date().toISOString(), deleteToken: token });
        deletable = !token ? "noKey" : stored ? "canChange" : "keyNotSaved";
      } else if (known && !rememberPublished({ ...known, title: guide.title })) deletable = "keyNotSaved";
      const copied = await copyText(url);
      setLink({ id, url, isNew: !update, deletable, token });
      await onPublished(key, guide, { id, base: update ? json.updatedAt : null });
      setMsg(update ? (copied ? t.updatedCopied : t.updated) : copied ? t.publishedCopied : t.published);
    } catch (e) {
      if (e instanceof AppError && e.code === "changedElsewhere") setConflict(true);
      else setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  }

  /** Put the public version in place of these changes. Undo brings them back. */
  async function takePublic({ id }: Editing) {
    setBusy(site.t.studio.opening);
    setMsg(null);
    try {
      const theirs = await fetchWork(id);
      const now = latest.current;
      const have = new Set(now.frames.map((f) => f.dataUrl));
      change({ guide: theirs.guide, frames: [...now.frames, ...theirs.frames.filter((f) => !have.has(f.dataUrl))] });
      setConflict(false);
      await onPublished(draftKey(theirs.guide, editing), theirs.guide, { id, base: theirs.guide.updatedAt ?? null });
      setMsg(t.usingPublic);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  }

  function printPdf() {
    setPreview(true);
    // Once the preview is on the page.
    setTimeout(() => printGuide((n) => confirm(count(site.lang, site.t.share.missing, n))), 100);
  }

  const { lang, dir } = langProps(guide.lang);
  /** Close the menu the clicked item is in, and give focus back to its button. */
  const closeMenu = (e: React.SyntheticEvent<HTMLElement>) => {
    const menu = e.currentTarget.closest("details") as HTMLDetailsElement;
    menu.open = false;
    menu.querySelector("summary")?.focus();
  };
  // On a phone a menu spans the toolbar, because next to its button it could run off the screen.
  const menuBox = "absolute inset-x-4 z-20 mt-1 rounded-lg sm:inset-x-auto sm:w-64 border border-line bg-surface p-1 shadow-lg";
  const menuItem = "block w-full rounded px-3 py-2 text-start text-sm hover:bg-sunken disabled:opacity-50";

  return (
    <div>
      {video && <VideoDialog guide={guide} onClose={() => setVideo(false)} />}
      {/* The buttons, and what came of them. Both stay in view in a long guide. On a phone the buttons take up too much
          room for that, so there it's only the second part. */}
      <div className="z-20 max-sm:contents sm:sticky sm:top-0">
        <div className="relative z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-line bg-canvas px-4 py-3 print:hidden">
          <button className="btn" aria-pressed={preview} onClick={() => setPreview(!preview)}>
            {preview ? t.back : t.preview}
          </button>
          <button className="btn" disabled={!!busy || preview || history.past.length === 0} onClick={undo}>
            {t.undo}
          </button>
          <button className="btn" disabled={!!busy || preview || history.future.length === 0} onClick={redo}>
            {t.redo}
          </button>
          <details className="sm:relative">
            <summary className="btn list-none">{t.rewrite}</summary>
            <div className={menuBox}>
              {REWRITES.map((mode) => (
                <button
                  key={mode}
                  disabled={!!busy}
                  className={menuItem}
                  onClick={(e) => {
                    closeMenu(e);
                    rewrite(mode);
                  }}
                >
                  {t[mode]}
                </button>
              ))}
              <label className="block px-3 py-2 text-sm">
                {t.translate}
                <select
                  className="field mt-1"
                  value=""
                  disabled={!!busy}
                  onChange={(e) => {
                    const code = e.target.value;
                    closeMenu(e);
                    rewrite("translate", code);
                  }}
                >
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
            </div>
          </details>
          <div className="ms-auto flex flex-wrap gap-2">
            <details className="sm:relative">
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
                    onClick={(e) => {
                      closeMenu(e);
                      run();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </details>
            <button className="btn" onClick={onReset}>
              {t.startOver}
            </button>
            {editing && (
              <button className="btn" aria-disabled={!!busy} onClick={() => !busy && publish(null)}>
                {t.publishNew}
              </button>
            )}
            {/* aria-disabled (not disabled) so keyboard focus stays on the button while publishing. */}
            <button className="btn-primary" aria-disabled={!!busy} onClick={() => !busy && publish(editing)}>
              {editing ? t.update : t.publish}
            </button>
          </div>
        </div>
        <div className="mb-6 max-sm:sticky max-sm:top-0 max-sm:z-10 print:hidden">
          {warning && (
            <p role="alert" className="-mx-4 border-b border-mark bg-mark-soft px-4 py-2 text-sm text-ink">
              {warning}
            </p>
          )}
          {/* Always mounted, so screen readers announce progress, results and errors as they appear. */}
          <div role="status" className="-mx-4 bg-canvas px-4 text-sm not-empty:border-b not-empty:border-line not-empty:py-2">
            {busy && <p className="text-brand">{busy}</p>}
            {msg && <p className="wrap-anywhere text-ink">{msg}</p>}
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
          <button className="btn" disabled={!!busy} onClick={accept}>
            {t.keepAll}
          </button>
        </div>
      )}

      {/* Always mounted too. Not atomic: only what changed is read out, not the whole box again. */}
      <div ref={boxes} role="status" aria-atomic="false" className="mb-6 scroll-mt-32 space-y-2 empty:mb-0 print:hidden">
        {editing && (conflict || (savedAt && history.past.length === 0)) && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-tip px-4 py-3 text-sm text-tip-ink">
            <p className="min-w-56 flex-1">
              {conflict ? site.t.errors.changedElsewhere : fill(t.unpublished, { date: date(site.lang, savedAt ?? "", "medium") })}
            </p>
            <a className="btn" href={`/g/${editing.id}`} target="_blank">
              {t.seePublic}
            </a>
            {conflict && (
              <button className="btn" disabled={!!busy} onClick={() => publish(editing, true)}>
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
                onClick={async () => setMsg((await copyText(link.url)) ? site.t.share.copied : t.copyFailed)}
              >
                {site.t.common.copyLink}
              </button>
              <button
                className="btn"
                onClick={async () => {
                  const code = embedCode(shareBase(), link.id, (published ?? guide).title);
                  setMsg((await copyText(code)) ? t.embedCopied : code);
                }}
              >
                {t.copyEmbed}
              </button>
              {link.token && (
                <button
                  className="btn"
                  onClick={async () => {
                    const address = editLink(shareBase(), site.lang, link.id, link.token!);
                    setMsg((await copyText(address)) ? site.t.common.editLinkCopied : address);
                  }}
                >
                  {site.t.common.copyEditLink}
                </button>
              )}
            </div>
            <p className="mt-2 text-muted">
              {t.anyone} {t[link.deletable]}
            </p>
            {published !== guide && <p className="mt-2 text-muted">{t.changed}</p>}
          </div>
        )}
      </div>

      {preview ? (
        <GuideView guide={guide} lang={site.lang} dir={site.dir} t={site.t} />
      ) : (
        <div className="mx-auto max-w-3xl" lang={lang} dir={dir}>
          <h1 {...ours} className="sr-only">
            {t.heading}
          </h1>
          <GrowingText
            single
            value={guide.title}
            maxLength={LIMITS.title}
            aria-label={t.title}
            onChange={(title) => patch({ title }, "title")}
            className="rounded-lg text-3xl font-bold tracking-tight focus-within:bg-surface hover:bg-surface"
          />
          <GrowingText
            value={guide.summary}
            maxLength={LIMITS.summary}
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
                className={`scroll-mt-20 rounded-xl border bg-surface p-5 ${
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
                      maxLength={LIMITS.stepTitle}
                      onChange={(title) => patchStep(s.id, { title }, "title")}
                      aria-label={fill(t.stepTitle, { n: i + 1 })}
                      className="rounded font-semibold hover:bg-sunken"
                    />
                    <GrowingText
                      value={s.description}
                      maxLength={LIMITS.description}
                      onChange={(description) => patchStep(s.id, { description }, "description")}
                      aria-label={fill(t.stepText, { n: i + 1 })}
                      placeholder={t.describe}
                      className="mt-1 rounded text-ink hover:bg-sunken"
                    />
                    <GrowingText
                      single
                      value={s.tip ?? ""}
                      maxLength={LIMITS.tip}
                      onChange={(tip) => patchStep(s.id, { tip: tip || undefined }, "tip")}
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
                        disabled={off}
                        onClick={() => (to === null ? remove(s.id) : move(i, to))}
                        className="grid h-7 w-7 place-items-center rounded hover:bg-sunken disabled:opacity-30"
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
                    flags={flags.filter((f) => f.image === s.image)}
                    onHighlight={(highlight, key) => patchStep(s.id, { highlight }, key)}
                    onHide={(area) => !busy && hide([{ image: s.image!, area, what: "" }])}
                  />
                )}

                <div {...ours} className="mt-3 flex flex-wrap items-center gap-2">
                  {frames.length > 0 && (
                    <button className="btn" onClick={() => setPicker(picker === s.id ? null : s.id)}>
                      {s.image ? t.changeScreenshot : t.addScreenshot}
                    </button>
                  )}
                  {s.image && (
                    <button className="btn" aria-pressed={hiding === s.id} onClick={() => setHiding(hiding === s.id ? null : s.id)}>
                      {hiding === s.id ? t.doneHiding : t.hide}
                    </button>
                  )}
                  {s.highlight && (
                    <button className="btn" onClick={() => patchStep(s.id, { highlight: null })}>
                      {t.removeRing}
                    </button>
                  )}
                  {s.image && (
                    <button className="btn" onClick={() => patchStep(s.id, { image: null, highlight: null })}>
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
                        onClick={() => {
                          patchStep(s.id, { image: f.dataUrl, highlight: null });
                          setPicker(null);
                        }}
                        className={`shrink-0 overflow-hidden rounded border-2 ${
                          f.dataUrl === s.image ? "border-brand" : "border-transparent hover:border-line"
                        }`}
                        title={seconds(site.lang, f.t)}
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
            <button {...ours} className="btn mt-6" onClick={() => addAfter(-1)}>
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
