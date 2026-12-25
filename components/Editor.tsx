"use client";

import { useEffect, useRef, useState } from "react";
import { call, send } from "@/lib/api";
import { shrinkFrame } from "@/lib/capture";
import { download, embedCode, slugify, toHtml, toMarkdown } from "@/lib/format";
import { findPublished, rememberPublished } from "@/lib/history";
import { fill, list, number, plural, seconds } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { GUIDE_LANGUAGES, langProps } from "@/lib/languages";
import { printGuide } from "@/lib/print";
import { type Area, redactImage } from "@/lib/redact";
import type { Frame, Guide, RewriteMode, Step } from "@/lib/types";
import { emptyHistory, moveItem, record, redo as redoStep, undo as undoStep } from "@/lib/undo";
import { siteUrl } from "@/lib/site";
import GuideView from "./GuideView";
import { useI18n } from "./I18n";
import Screenshot from "./Screenshot";
import VideoDialog from "./VideoDialog";

const REWRITES = ["simplify", "concise", "detailed", "fix"] as const satisfies RewriteMode[];

const uid = () => Math.random().toString(36).slice(2, 10);

/** Base URL for share links: the public site (see lib/site.ts), else wherever we're running. */
const shareBase = () => siteUrl() ?? location.origin;

async function copyText(value: string): Promise<boolean> {
  try {
    if (!navigator.clipboard) return false;
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

/** Publishing stores screenshots at most this big (keeps the database and share page light). */
const PUBLISH_SHRINK_ABOVE = 1_500_000;

interface Props {
  guide: Guide;
  setGuide: (g: Guide) => void;
  frames: Frame[];
  setFrames: (f: Frame[]) => void;
  /** Menu names of the languages to translate to: see languageLabels. */
  languages: Record<string, string>;
  /** Id of the published guide being edited, or null for a new one. */
  editing: string | null;
  onReset: () => void;
  /** Called with the exact guide object that was published. */
  onPublished?: (g: Guide, id: string) => void;
}

/**
 * Whether the publisher can take the link down later: yes, no (server issued no key), or no because this browser
 * didn't store the key. These are the names of the texts that say so.
 */
type Deletable = "canChange" | "noKey" | "keyNotSaved";

export default function Editor({ guide, setGuide: replaceGuide, frames, setFrames, languages, editing, onReset, onPublished }: Props) {
  const site = useI18n();
  const { explain } = site;
  const t = site.t.editor;
  /** Our own words inside the guide, which can be in another language and direction. */
  const ours = { lang: site.lang, dir: site.dir };
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [published, setPublished] = useState<{ id: string; url: string; guide: Guide; copied: boolean; updated: boolean; deletable: Deletable } | null>(
    null,
  );
  const [picker, setPicker] = useState<string | null>(null);
  const [history, setHistory] = useState(() => emptyHistory<Guide>());
  const [hiding, setHiding] = useState<string | null>(null);
  const [video, setVideo] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  /** The guide as it is now: AI and hiding take a while, and mustn't overwrite edits made meanwhile. */
  const latest = useRef(guide);
  useEffect(() => {
    latest.current = guide;
  });

  /** Every change goes through here so it can be undone. `key` groups quick edits to one field. */
  const setGuide = (g: Guide, key: string | null = null) => {
    const before = latest.current;
    setHistory((h) => record(h, before, key));
    replaceGuide(g);
  };
  const travel = (step: typeof undoStep) => {
    const to = step(history, guide);
    if (!to) return;
    setHistory(to.history);
    replaceGuide(to.value);
    setMsg(null);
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

  const patch = (p: Partial<Guide>, key: string | null = null) => setGuide({ ...guide, ...p }, key);
  const patchStep = (id: string, p: Partial<Step>, field: string | null = null) =>
    patch({ steps: guide.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) }, field && `${id}.${field}`);
  const move = (from: number, to: number) => {
    const steps = moveItem(guide.steps, from, to);
    if (steps !== guide.steps) patch({ steps });
  };
  const remove = (id: string) => patch({ steps: guide.steps.filter((s) => s.id !== id) });
  const addAfter = (i: number) => {
    const steps = [...guide.steps];
    steps.splice(i + 1, 0, { id: uid(), title: t.newStep, description: "", image: null, highlight: null });
    patch({ steps });
  };

  /** Cover private details: the pixels are replaced in this screenshot everywhere it is used. */
  async function hide(targets: { stepId: string; area: Area }[]) {
    setBusy(t.hiding);
    setMsg(null);
    try {
      const images = new Map<string, Area[]>();
      for (const { stepId, area } of targets) {
        const image = guide.steps.find((s) => s.id === stepId)?.image;
        if (image) images.set(image, [...(images.get(image) ?? []), area]);
      }
      const done = new Map<string, string>();
      for (const [image, areas] of images) done.set(image, await redactImage(image, areas));
      const covered = new Set(targets.map(({ area }) => area));
      const now = latest.current;
      setGuide({
        ...now,
        steps: now.steps.map((s) => (s.image && done.has(s.image) ? { ...s, image: done.get(s.image)! } : s)),
        // Suggestions just covered are dealt with; hiding something by hand leaves them in place.
        flags: now.flags?.filter((f) => !covered.has(f.area)),
      });
      setFrames(frames.map((f) => (done.has(f.dataUrl) ? { ...f, dataUrl: done.get(f.dataUrl)! } : f)));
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
      const now = latest.current;
      const rewritten = new Map(guide.steps.map((s, i) => [s.id, json.steps?.[i]]));
      setGuide({
        ...now,
        ...(language ? { lang: language } : {}),
        title: json.title || now.title,
        summary: json.summary ?? now.summary,
        steps: now.steps.map((s) => {
          const r = rewritten.get(s.id);
          return r ? { ...s, title: r.title, description: r.description, tip: r.tip || undefined } : s;
        }),
      });
      setMsg(t.rewritten);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  }

  /** Publish a new link, or save changes to the link being edited. */
  async function publish(update: string | null) {
    setBusy(update ? t.updating : t.publishing);
    setMsg(null);
    try {
      // The narration transcript and the AI's privacy notes are never sent (the server drops them too).
      const shared = { ...guide, transcript: "", flags: undefined };
      let body = JSON.stringify(shared);
      if (body.length > PUBLISH_SHRINK_ABOVE) {
        // Shrink screenshots: keeps the request under serverless limits and the share page fast.
        const steps = await Promise.all(
          guide.steps.map(async (s) =>
            s.image ? { ...s, image: (await shrinkFrame({ t: 0, dataUrl: s.image }, 1024, 0.6)).dataUrl } : s,
          ),
        );
        body = JSON.stringify({ ...shared, steps });
      }
      const known = update ? findPublished(update) : null;
      const res = await call(update ? `/api/guides/${update}` : "/api/guides", {
        method: update ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(known?.deleteToken ? { "X-Guide-Token": known.deleteToken } : {}),
        },
        body,
      });
      const json = await res.json();
      const id: string = json.id;
      const url = `${shareBase()}/g/${id}`;
      let deletable: Deletable = "canChange";
      if (!update) {
        const deleteToken = typeof json.deleteToken === "string" ? json.deleteToken : null;
        const stored = rememberPublished({ id, title: guide.title, url, at: new Date().toISOString(), deleteToken });
        deletable = !deleteToken ? "noKey" : stored ? "canChange" : "keyNotSaved";
      } else if (known) rememberPublished({ ...known, title: guide.title });
      const copied = await copyText(url);
      setPublished({ id, url, guide, copied, updated: Boolean(update), deletable });
      onPublished?.(guide, id);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  }

  function printPdf() {
    setPreview(true);
    setTimeout(printGuide, 100); // once the preview is on the page
  }

  const flags = guide.flags ?? [];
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
      <div className="relative z-10 -mx-4 mb-6 sm:sticky sm:top-0 flex flex-wrap items-center gap-2 border-b border-line bg-canvas px-4 py-3 print:hidden">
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

      {flags.length > 0 && !preview && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg bg-tip px-4 py-3 text-sm text-tip-ink print:hidden">
          <p className="min-w-56 flex-1">
            {rich(plural(site.lang, t.flags, flags.length), {
              n: number(site.lang, flags.length),
              details: list(site.lang, [...new Set(flags.map((f) => f.what || t.privateDetail))]),
              b: (words) => <strong>{words}</strong>,
            })}
          </p>
          <button className="btn-primary" disabled={!!busy} onClick={() => hide(flags)}>
            {t.hideAll}
          </button>
          <button className="btn" onClick={() => patch({ flags: [] })}>
            {t.keepAll}
          </button>
        </div>
      )}

      {/* Always mounted, so screen readers announce progress, results and errors as they appear. Not atomic: only
          what changed is read out (e.g. "link copied"), not the whole published banner again. The label is keyed
          by the link, so publishing again reads out "Published, link copied:" with the new link. */}
      <div role="status" aria-atomic="false" className="mb-6 space-y-2 empty:mb-0 print:hidden">
        {busy && <p className="text-sm text-brand">{busy}</p>}
        {msg && <p className="text-sm text-ink">{msg}</p>}
        {published && (
          <div className="rounded-lg border border-line bg-brand-soft px-4 py-3 text-sm text-ink">
            <div className="flex flex-wrap items-center gap-2">
              <span key={published.url}>
                {published.updated
                  ? published.copied
                    ? t.updatedCopied
                    : t.updatedAt
                  : published.copied
                    ? t.publishedCopied
                    : t.publishedAt}
              </span>
              <a href={published.url} target="_blank" rel="noreferrer" className="font-medium break-all underline">
                {published.url}
              </a>
              <button
                className="btn"
                onClick={async () => {
                  const copied = await copyText(published.url);
                  setPublished({ ...published, copied });
                  if (!copied) setMsg(t.copyFailed);
                }}
              >
                {site.t.common.copyLink}
              </button>
              <button
                className="btn"
                onClick={async () => {
                  const code = embedCode(shareBase(), published.id, published.guide.title);
                  setMsg((await copyText(code)) ? t.embedCopied : code);
                }}
              >
                {t.copyEmbed}
              </button>
            </div>
            <p className="mt-2 text-muted">
              {t.anyone} {t[published.deletable]}
            </p>
            {published.guide !== guide && (
              <p className="mt-2 text-muted">{t.changed}</p>
            )}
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
          <input
            value={guide.title}
            aria-label={t.title}
            onChange={(e) => patch({ title: e.target.value }, "title")}
            className="w-full rounded-lg px-2 py-1 text-3xl font-bold tracking-tight outline-none hover:bg-surface focus:bg-surface focus:ring-2 focus:ring-brand"
          />
          <textarea
            value={guide.summary}
            aria-label={t.summary}
            onChange={(e) => patch({ summary: e.target.value }, "summary")}
            rows={1}
            className="field-sizing-content mt-1 w-full resize-none rounded-lg px-2 py-1 text-lg text-muted outline-none hover:bg-surface focus:bg-surface focus:ring-2 focus:ring-brand"
          />
          <p {...ours} className="px-2 text-sm text-faint">
            {t.hint}
          </p>

          <ol className="mt-8 space-y-6">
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
                    <input
                      value={s.title}
                      onChange={(e) => patchStep(s.id, { title: e.target.value }, "title")}
                      aria-label={fill(t.stepTitle, { n: i + 1 })}
                      className="w-full rounded px-2 py-1 font-semibold outline-none hover:bg-sunken focus:ring-2 focus:ring-brand"
                    />
                    <textarea
                      value={s.description}
                      onChange={(e) => patchStep(s.id, { description: e.target.value }, "description")}
                      aria-label={fill(t.stepText, { n: i + 1 })}
                      placeholder={t.describe}
                      rows={2}
                      className="field-sizing-content mt-1 w-full resize-none rounded px-2 py-1 text-ink outline-none hover:bg-sunken focus:ring-2 focus:ring-brand"
                    />
                    <input
                      value={s.tip ?? ""}
                      onChange={(e) => patchStep(s.id, { tip: e.target.value || undefined }, "tip")}
                      aria-label={fill(t.stepTip, { n: i + 1 })}
                      placeholder={t.addTip}
                      className={`mt-1 w-full rounded px-2 py-1 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-brand ${
                        s.tip ? "bg-tip text-tip-ink" : "hover:bg-sunken"
                      }`}
                    />
                  </div>
                  <div lang={site.lang} className="flex shrink-0 flex-col text-muted">
                    {(
                      [
                        [t.moveUp, t.moveUpStep, "↑", () => move(i, i - 1), i === 0],
                        [t.moveDown, t.moveDownStep, "↓", () => move(i, i + 1), i === guide.steps.length - 1],
                        [site.t.common.delete, t.deleteStep, "✕", () => remove(s.id), false],
                      ] as const
                    ).map(([label, named, icon, run, off]) => (
                      <button
                        key={label}
                        title={label}
                        aria-label={fill(named, { n: i + 1 })}
                        disabled={off}
                        onClick={run}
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
                    flags={flags.filter((f) => f.stepId === s.id)}
                    onHighlight={(highlight, key) => patchStep(s.id, { highlight }, key)}
                    onHide={(area) => !busy && hide([{ stepId: s.id, area }])}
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
                  <button className="btn" onClick={() => addAfter(i)}>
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
