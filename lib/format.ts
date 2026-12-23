// Formatting + export helpers shared by the editor, the share page and downloads.

import { type Locale, toLocale } from "./i18n/config";
import { fill } from "./i18n/format";
import { langProps } from "./languages";
import type { Guide, Step } from "./types";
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

/** What an exported file adds to the guide, in the guide's own language (English if it is one the site isn't in). */
const WORDS: Record<Locale, { step: string; colon: string; madeWith: string }> = {
  en: { step: "Step {n}", colon: ": ", madeWith: "Made with StepCast" },
  hi: { step: "चरण {n}", colon: ": ", madeWith: "StepCast से बनी" },
  es: { step: "Paso {n}", colon: ": ", madeWith: "Hecha con StepCast" },
  "pt-BR": { step: "Passo {n}", colon: ": ", madeWith: "Feito com o StepCast" },
  fr: { step: "Étape {n}", colon: "\u00a0: ", madeWith: "Créé avec StepCast" },
  de: { step: "Schritt {n}", colon: ": ", madeWith: "Erstellt mit StepCast" },
  id: { step: "Langkah {n}", colon: ": ", madeWith: "Dibuat dengan StepCast" },
  ar: { step: "الخطوة {n}", colon: ": ", madeWith: "أُنشئ باستخدام StepCast" },
  ja: { step: "ステップ{n}", colon: "：", madeWith: "StepCastで作成" },
};
const words = (g: Guide) => {
  const { step, colon, madeWith } = WORDS[toLocale(langProps(g.lang).lang) ?? "en"];
  return { step: (i: number) => fill(step, { n: i + 1 }), colon, madeWith };
};

/**
 * A guide's own words in a Markdown file. **Bold** and `code` mean the same there; a tag such as <div> would vanish, and
 * a backslash or &lt; would turn into something else. Inside `code` everything is shown as it is.
 */
const md = (s: string) => s.replace(/(`.+?`)|[\\<]|&(?=#?\w+;)/g, (m, code) => code ?? "\\" + m);

export function toMarkdown(g: Guide, withImages: boolean) {
  const { step, colon, madeWith } = words(g);
  const lines = [`# ${md(g.title)}`, "", md(g.summary), ""];
  g.steps.forEach((s, i) => {
    lines.push(`## ${step(i)}${colon}${md(s.title)}`, "", md(s.description), "");
    if (s.tip) lines.push(`> 💡 ${md(s.tip)}`, "");
    if (withImages && s.image) lines.push(`![${step(i)}](${s.image})`, "");
  });
  lines.push("---", `_${madeWith}_`);
  return lines.join("\n");
}

/**
 * Point screenshots at the cached image route instead of inlining base64 (which would also be duplicated in the
 * page's data): the page drops from megabytes to a few KB. The version changes when the guide is edited, because
 * browsers keep these images for a year. The step's id is there in case an edit moves the step while this page is open.
 */
export function withImageUrls(g: Guide, id: string): Guide {
  const v = Date.parse(g.updatedAt ?? "") || 0;
  const url = (s: Step, i: number) => `/g/${id}/img/${i}?v=${v}&s=${encodeURIComponent(s.id)}`;
  return { ...g, steps: g.steps.map((s, i) => ({ ...s, image: s.image ? url(s, i) : null })) };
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
  const { step, madeWith } = words(g);
  const steps = g.steps
    .map(
      (s, i) => `
  <section class="step">
    <h2><span class="n">${i + 1}</span><span class="t">${inlineMd(s.title)}</span></h2>
    <p>${inlineMd(s.description)}</p>
    ${s.tip ? `<p class="tip">💡 ${inlineMd(s.tip)}</p>` : ""}
    ${
      s.image
        ? `<div class="shot"><img src="${escapeHtml(s.image)}" alt="${step(i)}">${highlightHtml(s.highlight)}</div>`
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
.tip{background:#fef9c3;border-radius:8px;padding:8px 12px}.shot{position:relative;width:fit-content;max-width:100%;margin:0 auto;border:1px solid #e4e4e7;border-radius:10px;overflow:hidden}
.shot img{display:block;max-width:100%;max-height:80vh}@media print{.shot img{max-height:17cm}}.hl{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border:3px solid #e8412f;border-radius:999px;box-shadow:0 0 0 4px rgba(232,65,47,.25)}
code{background:#f4f4f5;padding:1px 5px;border-radius:4px}footer{color:#a1a1aa;font-size:.85rem;margin:48px 0}
</style></head><body>
<h1>${escapeHtml(g.title)}</h1>
<p class="summary">${inlineMd(g.summary)}</p>
${steps}
<footer>${madeWith}</footer>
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
