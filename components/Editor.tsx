"use client";

import { useEffect, useRef, useState } from "react";
import { shrinkFrame } from "@/lib/capture";
import { download, embedCode, slugify, toHtml, toMarkdown } from "@/lib/format";
import { findPublished, rememberPublished } from "@/lib/history";
import { GUIDE_LANGUAGES, languageLabel, langProps } from "@/lib/languages";
import { printGuide } from "@/lib/print";
import { type Area, redactImage } from "@/lib/redact";
import type { Frame, Guide, RewriteMode, Step } from "@/lib/types";
import { emptyHistory, moveItem, record, redo as redoStep, undo as undoStep } from "@/lib/undo";
import { siteUrl } from "@/lib/site";
import GuideView from "./GuideView";
import Screenshot from "./Screenshot";
import VideoDialog from "./VideoDialog";

const REWRITES: { mode: RewriteMode; label: string }[] = [
  { mode: "simplify", label: "Simplify for beginners" },
  { mode: "concise", label: "Make concise" },
  { mode: "detailed", label: "Add detail" },
  { mode: "fix", label: "Fix grammar" },
];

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
  /** Id of the published guide being edited, or null for a new one. */
  editing: string | null;
  onReset: () => void;
  /** Called with the exact guide object that was published. */
  onPublished?: (g: Guide, id: string) => void;
}

/** Whether the publisher can take the link down later: yes, no (server issued no key), or key not stored. */
type Deletable = "yes" | "no" | "unstored";

export default function Editor({ guide, setGuide: replaceGuide, frames, setFrames, editing, onReset, onPublished }: Props) {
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
    steps.splice(i + 1, 0, { id: uid(), title: "New step", description: "", image: null, highlight: null });
    patch({ steps });
  };

  /** Cover private details: the pixels are replaced in this screenshot everywhere it is used. */
  async function hide(targets: { stepId: string; area: Area }[]) {
    setBusy("Hiding…");
    setMsg(null);
    try {
      const images = new Map<string, Area[]>();
      for (const t of targets) {
        const image = guide.steps.find((s) => s.id === t.stepId)?.image;
        if (image) images.set(image, [...(images.get(image) ?? []), t.area]);
      }
      const done = new Map<string, string>();
      for (const [image, areas] of images) done.set(image, await redactImage(image, areas));
      const covered = new Set(targets.map((t) => t.area));
      const now = latest.current;
      setGuide({
        ...now,
        steps: now.steps.map((s) => (s.image && done.has(s.image) ? { ...s, image: done.get(s.image)! } : s)),
        // Suggestions just covered are dealt with; hiding something by hand leaves them in place.
        flags: now.flags?.filter((f) => !covered.has(f.area)),
      });
      setFrames(frames.map((f) => (done.has(f.dataUrl) ? { ...f, dataUrl: done.get(f.dataUrl)! } : f)));
      setMsg("Hidden. Those pixels are gone from the screenshot, not just covered.");
    } catch {
      setMsg("Couldn't change that screenshot. Remove it, or pick another one.");
    } finally {
      setBusy(null);
    }
  }

  async function rewrite(mode: RewriteMode, language?: string) {
    setBusy(language ? "Translating…" : "Rewriting with AI…");
    setMsg(null);
    try {
      const res = await fetch("/api/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          language,
          title: guide.title,
          summary: guide.summary,
          steps: guide.steps.map(({ title, description, tip }) => ({ title, description, tip: tip ?? "" })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Rewrite failed");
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
      setMsg("Done. Use Undo if you preferred it before.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Publish a new link, or save changes to the link being edited. */
  async function publish(update: string | null) {
    setBusy(update ? "Updating…" : "Publishing…");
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
      const res = await fetch(update ? `/api/guides/${update}` : "/api/guides", {
        method: update ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(known?.deleteToken ? { "X-Guide-Token": known.deleteToken } : {}),
        },
        body,
      });
      const json = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
      if (!res.ok) throw new Error(json.error || "Publishing failed");
      const id: string = json.id;
      const url = `${shareBase()}/g/${id}`;
      let deletable: Deletable = "yes";
      if (!update) {
        const deleteToken = typeof json.deleteToken === "string" ? json.deleteToken : null;
        const stored = rememberPublished({ id, title: guide.title, url, at: new Date().toISOString(), deleteToken });
        deletable = !deleteToken ? "no" : stored ? "yes" : "unstored";
      } else if (known) rememberPublished({ ...known, title: guide.title });
      const copied = await copyText(url);
      setPublished({ id, url, guide, copied, updated: Boolean(update), deletable });
      onPublished?.(guide, id);
    } catch (e) {
      setMsg((e as Error).message);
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
          {preview ? "Back to editing" : "Preview"}
        </button>
        <button className="btn" disabled={!!busy || preview || history.past.length === 0} onClick={undo}>
          Undo
        </button>
        <button className="btn" disabled={!!busy || preview || history.future.length === 0} onClick={redo}>
          Redo
        </button>
        <details className="sm:relative">
          <summary className="btn list-none">Rewrite with AI</summary>
          <div className={menuBox}>
            {REWRITES.map((m) => (
              <button
                key={m.mode}
                disabled={!!busy}
                className={menuItem}
                onClick={(e) => {
                  closeMenu(e);
                  rewrite(m.mode);
                }}
              >
                {m.label}
              </button>
            ))}
            <label className="block px-3 py-2 text-sm">
              Translate to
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
                  Choose a language
                </option>
                {GUIDE_LANGUAGES.filter((l) => l.code !== guide.lang).map((l) => (
                  <option key={l.code} value={l.code}>
                    {languageLabel(l)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </details>
        <div className="ms-auto flex flex-wrap gap-2">
          <details className="sm:relative">
            <summary className="btn list-none">Export</summary>
            <div className={`${menuBox} sm:end-0`}>
              {(
                [
                  ["Video with voice (MP4)", () => setVideo(true)],
                  ["PDF", printPdf],
                  ["Web page (HTML)", () => download(`${slugify(guide.title)}.html`, toHtml(guide), "text/html")],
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
            Start over
          </button>
          {editing && (
            <button className="btn" aria-disabled={!!busy} onClick={() => !busy && publish(null)}>
              Publish as new link
            </button>
          )}
          {/* aria-disabled (not disabled) so keyboard focus stays on the button while publishing. */}
          <button className="btn-primary" aria-disabled={!!busy} onClick={() => !busy && publish(editing)}>
            {editing ? "Update link" : "Publish link"}
          </button>
        </div>
      </div>

      {flags.length > 0 && !preview && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg bg-tip px-4 py-3 text-sm text-tip-ink print:hidden">
          <p className="min-w-56 flex-1">
            <strong>
              {flags.length === 1 ? "1 private detail" : `${flags.length} private details`} may be visible:
            </strong>{" "}
            {[...new Set(flags.map((f) => f.what))].join(", ")}. They&apos;re outlined on the screenshots below. The AI can
            miss some, so check yourself too.
          </p>
          <button className="btn-primary" disabled={!!busy} onClick={() => hide(flags)}>
            Hide all
          </button>
          <button className="btn" onClick={() => patch({ flags: [] })}>
            They&apos;re fine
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
              <span key={published.url}>{`${published.updated ? "Updated" : "Published"}${published.copied ? ", link copied:" : ":"}`}</span>
              <a href={published.url} target="_blank" rel="noreferrer" className="font-medium break-all underline">
                {published.url}
              </a>
              <button
                className="btn"
                onClick={async () => {
                  const copied = await copyText(published.url);
                  setPublished({ ...published, copied });
                  if (!copied) setMsg("Couldn't copy automatically. Select the link and copy it.");
                }}
              >
                Copy link
              </button>
              <button
                className="btn"
                onClick={async () => {
                  const code = embedCode(shareBase(), published.id, published.guide.title);
                  setMsg((await copyText(code)) ? "Embed code copied. Paste it into your site's HTML." : code);
                }}
              >
                Copy embed code
              </button>
            </div>
            <p className="mt-2 text-muted">
              Anyone with the link can view it.{" "}
              {published.deletable === "yes" &&
                "To change it or take it down later, open My guides."}
              {published.deletable === "unstored" &&
                "This browser couldn't store its delete key, so you won't be able to change or delete this link later."}
              {published.deletable === "no" &&
                "This link can't be changed or deleted later: the site's database needs an update (site owner: re-run supabase.sql)."}
            </p>
            {published.guide !== guide && (
              <p className="mt-2 text-muted">
                You&apos;ve edited the guide since publishing. Choose Update link to share the latest version.
              </p>
            )}
          </div>
        )}
      </div>

      {preview ? (
        <GuideView guide={guide} />
      ) : (
        <div className="mx-auto max-w-3xl" lang={lang} dir={dir}>
          <h1 lang="en" className="sr-only">
            Edit guide
          </h1>
          <input
            value={guide.title}
            aria-label="Guide title"
            onChange={(e) => patch({ title: e.target.value }, "title")}
            className="w-full rounded-lg px-2 py-1 text-3xl font-bold tracking-tight outline-none hover:bg-surface focus:bg-surface focus:ring-2 focus:ring-brand"
          />
          <textarea
            value={guide.summary}
            aria-label="Summary"
            onChange={(e) => patch({ summary: e.target.value }, "summary")}
            rows={1}
            className="field-sizing-content mt-1 w-full resize-none rounded-lg px-2 py-1 text-lg text-muted outline-none hover:bg-surface focus:bg-surface focus:ring-2 focus:ring-brand"
          />
          <p lang="en" dir="ltr" className="px-2 text-sm text-faint">
            Put **two asterisks** around button names to make them bold. Click a screenshot to move its red ring, or use the arrow keys.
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
                    title="Drag to reorder"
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
                      aria-label={`Title of step ${i + 1}`}
                      className="w-full rounded px-2 py-1 font-semibold outline-none hover:bg-sunken focus:ring-2 focus:ring-brand"
                    />
                    <textarea
                      value={s.description}
                      onChange={(e) => patchStep(s.id, { description: e.target.value }, "description")}
                      aria-label={`Description of step ${i + 1}`}
                      placeholder="Describe this step…"
                      rows={2}
                      className="field-sizing-content mt-1 w-full resize-none rounded px-2 py-1 text-ink outline-none hover:bg-sunken focus:ring-2 focus:ring-brand"
                    />
                    <input
                      value={s.tip ?? ""}
                      onChange={(e) => patchStep(s.id, { tip: e.target.value || undefined }, "tip")}
                      aria-label={`Tip for step ${i + 1}`}
                      placeholder="Add a tip (optional)"
                      className={`mt-1 w-full rounded px-2 py-1 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-brand ${
                        s.tip ? "bg-tip text-tip-ink" : "hover:bg-sunken"
                      }`}
                    />
                  </div>
                  <div className="flex shrink-0 flex-col text-muted">
                    {(
                      [
                        ["Move up", "↑", () => move(i, i - 1), i === 0],
                        ["Move down", "↓", () => move(i, i + 1), i === guide.steps.length - 1],
                        ["Delete", "✕", () => remove(s.id), false],
                      ] as const
                    ).map(([label, icon, run, off]) => (
                      <button
                        key={label}
                        title={label}
                        aria-label={`${label} step ${i + 1}`}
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

                <div lang="en" dir="ltr" className="mt-3 flex flex-wrap items-center gap-2">
                  {frames.length > 0 && (
                    <button className="btn" onClick={() => setPicker(picker === s.id ? null : s.id)}>
                      {s.image ? "Change screenshot" : "Add screenshot"}
                    </button>
                  )}
                  {s.image && (
                    <button className="btn" aria-pressed={hiding === s.id} onClick={() => setHiding(hiding === s.id ? null : s.id)}>
                      {hiding === s.id ? "Done hiding" : "Hide private info"}
                    </button>
                  )}
                  {s.highlight && (
                    <button className="btn" onClick={() => patchStep(s.id, { highlight: null })}>
                      Remove ring
                    </button>
                  )}
                  {s.image && (
                    <button className="btn" onClick={() => patchStep(s.id, { image: null, highlight: null })}>
                      Remove screenshot
                    </button>
                  )}
                  <button className="btn" onClick={() => addAfter(i)}>
                    Add step below
                  </button>
                </div>

                {hiding === s.id && (
                  <p lang="en" dir="ltr" className="mt-2 text-sm text-muted">
                    Drag over a name, email or number on the screenshot to remove it.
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
                        title={`${f.t.toFixed(1)}s`}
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
            <button className={"btn mt-6"} onClick={() => addAfter(-1)}>
              Add a step
            </button>
          )}

          {guide.transcript && (
            <details className="mt-10 rounded-xl border border-line bg-surface p-4 text-sm">
              <summary className="cursor-pointer font-medium">Narration transcript</summary>
              <p className="mt-3 whitespace-pre-wrap text-muted">{guide.transcript}</p>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
