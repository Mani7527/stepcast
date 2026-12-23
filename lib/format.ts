// Formatting + export helpers shared by the editor, the share page and downloads.

import type { Guide } from "./types";
import { langProps } from "./languages";
import { cleanHighlight } from "./validate";

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Minimal inline markdown: **bold**, `code`. Input is escaped first, so output is safe HTML. */
export function inlineMd(s: string) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`(.+?)`/g, "<code>$1</code>");
}

/** The same text with no markdown marks: for captions, voice-over and anywhere HTML can't go. */
export const plainText = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/`(.+?)`/g, "$1");

/** Split text by the browser's rules for any language: Japanese, Chinese and Thai have no spaces between words. */
export const segments = (text: string, by: "word" | "sentence", lang?: string) =>
  [...new Intl.Segmenter(lang, { granularity: by }).segment(text)].map((s) => s.segment);

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      // Letters and digits of any script (marks included: Hindi vowel signs are not letters).
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "guide"
  );
}

export function toMarkdown(g: Guide, withImages: boolean) {
  const lines = [`# ${g.title}`, "", g.summary, ""];
  g.steps.forEach((s, i) => {
    lines.push(`## Step ${i + 1}: ${s.title}`, "", s.description, "");
    if (s.tip) lines.push(`> 💡 ${s.tip}`, "");
    if (withImages && s.image) lines.push(`![Step ${i + 1}](${s.image})`, "");
  });
  lines.push("---", "_Made with StepCast_");
  return lines.join("\n");
}

/**
 * Point screenshots at the cached image route instead of inlining base64 (which would also be duplicated in the
 * page's data): the page drops from megabytes to a few KB. The version changes when the guide is edited, because
 * browsers keep these images for a year.
 */
export function withImageUrls(g: Guide, id: string): Guide {
  const v = g.updatedAt ? `?v=${Date.parse(g.updatedAt) || 0}` : "";
  return { ...g, steps: g.steps.map((s, i) => ({ ...s, image: s.image ? `/g/${id}/img/${i}${v}` : null })) };
}

/** Ready-to-paste embed code for a published guide. */
export const embedCode = (base: string, id: string, title: string) =>
  `<iframe src="${base}/embed/${id}" title="${escapeHtml(title)}" width="100%" height="640" style="border:0" loading="lazy" allowfullscreen></iframe>`;

function highlightHtml(at: unknown) {
  const h = cleanHighlight(at);
  return h ? `<span class="hl" style="left:${h.x}%;top:${h.y}%"></span>` : "";
}

/** A single self-contained HTML file (images inlined) that looks like the share page. */
export function toHtml(g: Guide) {
  const steps = g.steps
    .map(
      (s, i) => `
  <section class="step">
    <h2><span class="n">${i + 1}</span><span class="t">${inlineMd(s.title)}</span></h2>
    <p>${inlineMd(s.description)}</p>
    ${s.tip ? `<p class="tip">💡 ${inlineMd(s.tip)}</p>` : ""}
    ${
      s.image
        ? `<div class="shot"><img src="${escapeHtml(s.image)}" alt="Step ${i + 1}">${highlightHtml(s.highlight)}</div>`
        : ""
    }
  </section>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="${langProps(g.lang).lang}" dir="${langProps(g.lang).dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(g.title)}</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#18181b;line-height:1.6;overflow-wrap:anywhere}
h1{font-size:2rem;margin-bottom:.25rem}.summary{color:#52525b;margin-top:0}
.step{margin:36px 0;page-break-inside:avoid}h2{font-size:1.15rem;display:flex;gap:10px;align-items:center}
.t{min-width:0}.n{flex-shrink:0;background:#0b5b50;color:#fff;border-radius:999px;min-width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;font-size:.9rem}
.tip{background:#fef9c3;border-radius:8px;padding:8px 12px}.shot{position:relative;border:1px solid #e4e4e7;border-radius:10px;overflow:hidden}
.shot img{display:block;width:100%}.hl{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border:3px solid #e8412f;border-radius:999px;box-shadow:0 0 0 4px rgba(232,65,47,.25)}
code{background:#f4f4f5;padding:1px 5px;border-radius:4px}footer{color:#a1a1aa;font-size:.85rem;margin:48px 0}
</style></head><body>
<h1>${escapeHtml(g.title)}</h1>
<p class="summary">${inlineMd(g.summary)}</p>
${steps}
<footer>Made with StepCast</footer>
</body></html>`;
}

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
