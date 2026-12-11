"use client";

import { useState } from "react";
import { shrinkFrame } from "@/lib/capture";
import { download, slugify, toHtml, toMarkdown } from "@/lib/format";
import type { Frame, Guide, RewriteMode, Step } from "@/lib/types";
import { rememberPublished } from "@/lib/history";
import { siteUrl } from "@/lib/site";
import GuideView, { Highlight } from "./GuideView";

const REWRITES: { mode: RewriteMode; label: string }[] = [
  { mode: "simplify", label: "Simplify for beginners" },
  { mode: "concise", label: "Make concise" },
  { mode: "detailed", label: "Add detail" },
  { mode: "hindi", label: "Translate to Hindi" },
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
  onReset: () => void;
  /** Called with the exact guide object that was published. */
  onPublished?: (g: Guide) => void;
}

/** Whether the publisher can take the link down later: yes, no (server issued no key), or key not stored. */
type Deletable = "yes" | "no" | "unstored";

export default function Editor({ guide, setGuide, frames, onReset, onPublished }: Props) {
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [published, setPublished] = useState<{ url: string; guide: Guide; copied: boolean; deletable: Deletable } | null>(
    null,
  );
  const [picker, setPicker] = useState<string | null>(null);
  const [undo, setUndo] = useState<Guide | null>(null);

  const patch = (p: Partial<Guide>) => setGuide({ ...guide, ...p });
  const patchStep = (id: string, p: Partial<Step>) =>
    patch({ steps: guide.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) });
  const move = (i: number, d: -1 | 1) => {
    const steps = [...guide.steps];
    const j = i + d;
    if (j < 0 || j >= steps.length) return;
    [steps[i], steps[j]] = [steps[j], steps[i]];
    patch({ steps });
  };
  const remove = (id: string) => patch({ steps: guide.steps.filter((s) => s.id !== id) });
  const addAfter = (i: number) => {
    const steps = [...guide.steps];
    steps.splice(i + 1, 0, { id: uid(), title: "New step", description: "", image: null, highlight: null });
    patch({ steps });
  };

  async function rewrite(mode: RewriteMode) {
    setBusy("Rewriting with AI…");
    setMsg(null);
    try {
      const res = await fetch("/api/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          title: guide.title,
          summary: guide.summary,
          steps: guide.steps.map(({ title, description, tip }) => ({ title, description, tip: tip ?? "" })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Rewrite failed");
      setUndo(guide);
      setGuide({
        ...guide,
        title: json.title || guide.title,
        summary: json.summary ?? guide.summary,
        steps: guide.steps.map((s, i) => {
          const r = json.steps?.[i];
          return r ? { ...s, title: r.title, description: r.description, tip: r.tip || undefined } : s;
        }),
      });
      setMsg("Done. You can undo if you don't like it.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    setBusy("Publishing…");
    setMsg(null);
    try {
      // The narration transcript is never published (the server drops it too).
      const shared = { ...guide, transcript: "" };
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
      const res = await fetch("/api/guides", { method: "POST", headers: { "Content-Type": "application/json" }, body });
      const json = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
      if (!res.ok) throw new Error(json.error || "Publish failed");
      const url = `${shareBase()}/g/${json.id}`;
      const deleteToken = typeof json.deleteToken === "string" ? json.deleteToken : null;
      const stored = rememberPublished({ id: json.id, title: guide.title, url, at: new Date().toISOString(), deleteToken });
      const copied = await copyText(url);
      setPublished({ url, guide, copied, deletable: !deleteToken ? "no" : stored ? "yes" : "unstored" });
      onPublished?.(guide);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function printPdf() {
    setPreview(true);
    setTimeout(() => window.print(), 300);
  }

  const btn = "rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50";

  return (
    <div>
      {/* Toolbar */}
      <div className="sticky top-0 z-10 -mx-4 mb-6 flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur print:hidden">
        <button className={btn} onClick={() => setPreview(!preview)}>
          {preview ? "✎ Edit" : "👁 Preview"}
        </button>
        <details className="relative">
          <summary className={`${btn} cursor-pointer list-none`}>✨ AI rewrite</summary>
          <div className="absolute left-0 mt-1 w-56 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg">
            {REWRITES.map((r) => (
              <button
                key={r.mode}
                disabled={!!busy}
                onClick={(e) => {
                  const menu = e.currentTarget.closest("details") as HTMLDetailsElement;
                  menu.open = false;
                  menu.querySelector("summary")?.focus(); // the clicked item is now hidden
                  rewrite(r.mode);
                }}
                className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-zinc-100"
              >
                {r.label}
              </button>
            ))}
          </div>
        </details>
        {undo && (
          <button
            className={btn}
            onClick={() => {
              setGuide(undo);
              setUndo(null);
              setMsg(null);
            }}
          >
            ↶ Undo AI
          </button>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <button className={btn} onClick={() => download(`${slugify(guide.title)}.md`, toMarkdown(guide, true), "text/markdown")}>
            ⬇ Markdown
          </button>
          <button className={btn} onClick={() => download(`${slugify(guide.title)}.html`, toHtml(guide), "text/html")}>
            ⬇ HTML
          </button>
          <button className={btn} onClick={printPdf}>
            🖨 PDF
          </button>
          {/* aria-disabled (not disabled) so keyboard focus stays on the button while publishing. */}
          <button
            aria-disabled={!!busy}
            onClick={() => !busy && publish()}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 aria-disabled:opacity-50"
          >
            🔗 Publish link
          </button>
          <button className={btn} onClick={onReset}>
            New
          </button>
        </div>
      </div>

      {/* Always mounted, so screen readers announce progress, results and errors as they appear. Not atomic: only
          what changed is read out (e.g. "link copied"), not the whole published banner again. The label is keyed
          by the link, so publishing again reads out "Published — link copied:" with the new link. */}
      <div role="status" aria-atomic="false" className="mb-6 space-y-2 empty:mb-0 print:hidden">
        {busy && <p className="text-sm text-indigo-700">{busy}</p>}
        {msg && <p className="text-sm text-zinc-700">{msg}</p>}
        {published && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <div className="flex flex-wrap items-center gap-2">
              <span key={published.url}>{published.copied ? "Published — link copied:" : "Published:"}</span>
              <a href={published.url} target="_blank" rel="noreferrer" className="font-medium break-all underline">
                {published.url}
              </a>
              <button
                className={btn}
                onClick={async () => {
                  const copied = await copyText(published.url);
                  setPublished({ ...published, copied });
                  if (!copied) setMsg("Couldn't copy automatically — select the link and copy it.");
                }}
              >
                Copy link
              </button>
            </div>
            <p className="mt-2 text-emerald-800">
              Anyone with the link can view it.{" "}
              {published.deletable === "yes" &&
                "To take it down later, use Delete under “Your published guides” on the New guide page, in this browser."}
              {published.deletable === "unstored" &&
                "This browser couldn't store its delete key, so you won't be able to delete this link later."}
              {published.deletable === "no" &&
                "This link can't be deleted later: the site's database needs an update (site owner: re-run supabase.sql)."}
            </p>
            {published.guide !== guide && (
              <p className="mt-2 text-emerald-800">
                You&apos;ve edited the guide since publishing. Publish again to share the latest version.
              </p>
            )}
          </div>
        )}
      </div>

      {preview ? (
        <GuideView guide={guide} />
      ) : (
        <div className="mx-auto max-w-3xl">
          <input
            value={guide.title}
            onChange={(e) => patch({ title: e.target.value })}
            className="w-full rounded-lg px-2 py-1 text-3xl font-bold tracking-tight outline-none hover:bg-zinc-50 focus:bg-zinc-50"
          />
          <textarea
            value={guide.summary}
            onChange={(e) => patch({ summary: e.target.value })}
            rows={1}
            className="field-sizing-content mt-1 w-full resize-none rounded-lg px-2 py-1 text-lg text-zinc-600 outline-none hover:bg-zinc-50 focus:bg-zinc-50"
          />
          <p className="px-2 text-xs text-zinc-400">
            Use **double asterisks** for bold. Click a screenshot to highlight where to click.
          </p>

          <ol className="mt-8 space-y-6">
            {guide.steps.map((s, i) => (
              <li key={s.id} className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="mt-1.5 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-indigo-600 text-sm text-white">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <input
                      value={s.title}
                      onChange={(e) => patchStep(s.id, { title: e.target.value })}
                      className="w-full rounded px-2 py-1 font-semibold outline-none hover:bg-zinc-50 focus:bg-zinc-50"
                    />
                    <textarea
                      value={s.description}
                      onChange={(e) => patchStep(s.id, { description: e.target.value })}
                      placeholder="Describe this step…"
                      rows={2}
                      className="field-sizing-content mt-1 w-full resize-none rounded px-2 py-1 text-zinc-700 outline-none hover:bg-zinc-50 focus:bg-zinc-50"
                    />
                    <input
                      value={s.tip ?? ""}
                      onChange={(e) => patchStep(s.id, { tip: e.target.value || undefined })}
                      placeholder="💡 Optional tip"
                      className="mt-1 w-full rounded bg-amber-50/60 px-2 py-1 text-sm text-amber-900 outline-none placeholder:text-amber-700/50"
                    />
                  </div>
                  <div className="flex shrink-0 flex-col gap-1 text-zinc-500">
                    <button title="Move up" onClick={() => move(i, -1)} className="rounded px-2 hover:bg-zinc-100">
                      ↑
                    </button>
                    <button title="Move down" onClick={() => move(i, 1)} className="rounded px-2 hover:bg-zinc-100">
                      ↓
                    </button>
                    <button title="Delete step" onClick={() => remove(s.id)} className="rounded px-2 hover:bg-rose-50 hover:text-rose-600">
                      ✕
                    </button>
                  </div>
                </div>

                {s.image ? (
                  <div
                    className="relative mt-4 cursor-crosshair overflow-hidden rounded-xl border border-zinc-200"
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      patchStep(s.id, {
                        highlight: {
                          x: +(((e.clientX - r.left) / r.width) * 100).toFixed(2),
                          y: +(((e.clientY - r.top) / r.height) * 100).toFixed(2),
                        },
                      });
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.image} alt={`Step ${i + 1}`} className="block w-full" />
                    <Highlight at={s.highlight} />
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {frames.length > 0 && (
                    <button className={btn} onClick={() => setPicker(picker === s.id ? null : s.id)}>
                      {s.image ? "Change screenshot" : "Add screenshot"}
                    </button>
                  )}
                  {s.highlight && (
                    <button className={btn} onClick={() => patchStep(s.id, { highlight: null })}>
                      Remove highlight
                    </button>
                  )}
                  {s.image && (
                    <button className={btn} onClick={() => patchStep(s.id, { image: null, highlight: null })}>
                      Remove screenshot
                    </button>
                  )}
                  <button className={btn} onClick={() => addAfter(i)}>
                    + Step below
                  </button>
                </div>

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
                          f.dataUrl === s.image ? "border-indigo-600" : "border-transparent hover:border-zinc-300"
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
            <button className={`${btn} mt-6`} onClick={() => addAfter(-1)}>
              + Add a step
            </button>
          )}

          {guide.transcript && (
            <details className="mt-10 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm">
              <summary className="cursor-pointer font-medium">Narration transcript</summary>
              <p className="mt-3 whitespace-pre-wrap text-zinc-600">{guide.transcript}</p>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
