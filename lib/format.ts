// Formatting + export helpers shared by the editor, the share page and downloads.

import { type Locale, toLocale } from "./i18n/config";
import { fill } from "./i18n/format";
import { langProps } from "./languages";
import type { Guide, Step } from "./types";
import { cleanHighlight } from "./validate";

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * The two marks a guide's text can have: `code` and **bold**. Code comes first, so asterisks in it are just asterisks.
 * Every character can be read in one way only: otherwise a text full of backticks could keep the server busy for hours.
 */
const MARKS = /`([^`\n]+)`|\*\*((?:`[^`\n]+`|`(?![^`\n]+`)|[^`\n])+?)\*\*/g;

/** A guide's text as HTML. It is escaped first, so the result is safe. */
export function inlineMd(s: string) {
  const html = (text: string): string =>
    text.replace(MARKS, (_, code, bold) => (code ? `<code>${code}</code>` : `<strong>${html(bold)}</strong>`));
  return html(escapeHtml(s));
}

/** The same text without its marks: for captions, voice-over and anywhere HTML can't go. */
export const plainText = (s: string): string => s.replace(MARKS, (_, code, bold) => code ?? plainText(bold));

/** Split text by the browser's rules for any language: Japanese, Chinese and Thai have no spaces between words. */
export const segments = (text: string, by: "grapheme" | "word" | "sentence", lang?: string) =>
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

/** What means something in Markdown, but not on our page. Web addresses stay as they are, or their links would break. */
const escapeMd = (s: string) =>
  s.replace(
    /(https?:\/\/[^\s<]+)|[\\<*~`[\]]|&(?=#?\w+;)|(?<![\p{L}\p{N}_])_+|_+(?![\p{L}\p{N}_])/gu,
    (m, address) => address ?? m.replace(/./g, "\\$&"),
  );

/** One line of a guide's text in a Markdown file. */
function mdLine(s: string): string {
  let out = "";
  let at = 0;
  for (const { 0: mark, 1: code, 2: bold, index } of s.matchAll(MARKS)) {
    const end = index + mark.length;
    out += escapeMd(s.slice(at, index));
    if (code) out += mark;
    else {
      // Markdown doesn't see the end of **「保存」**を as one, because a letter follows right after the bracket; nor of **a****b**.
      const open = /^\s|^[\p{P}\p{S}]/u.test(bold) && /[^\s\p{P}\p{S}]$/u.test(s.slice(0, index));
      const close = /\s$|[\p{P}\p{S}]$/u.test(bold) && /^[^\s\p{P}\p{S}]/u.test(s.slice(end));
      out += open || close || s.startsWith("**", end) || bold !== bold.trim() ? `<b>${mdLine(bold)}</b>` : `**${mdLine(bold)}**`;
    }
    at = end;
  }
  return out + escapeMd(s.slice(at));
}

/** A guide's own words in a Markdown file, escaped so that they look the same there as on the page. */
const md = (s: string) =>
  s
    .split("\n")
    .map((line) =>
      mdLine(line.trim())
        .replace(/^(#{1,6}(?=\s|$)|>|=+$|[-+](?=[\s-]|$))/, "\\$1") // a heading, a quote or a list
        .replace(/^(\d{1,9})([.)](?=\s|$))/, "$1\\$2")
        .replace(/(?<=\s)(#+)$/, "\\$1"),
    )
    .join("\n")
    .replace(/(?<=[^\n])\n(?=[^\n])/g, "\\\n");

export function toMarkdown(g: Guide, withImages: boolean) {
  const { step, colon, madeWith } = words(g);
  const line = (s: string) => md(s.replace(/\s+/g, " "));
  const lines = [`# ${line(g.title)}`, "", md(g.summary), ""];
  g.steps.forEach((s, i) => {
    lines.push(`## ${step(i)}${colon}${line(s.title)}`, "", md(s.description), "");
    if (s.tip) lines.push(`> 💡 ${line(s.tip)}`, "");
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
  `<iframe src="${base}/embed/${id}" title="${escapeHtml(plainText(title))}" width="100%" height="640" style="border:0" loading="lazy" allowfullscreen></iframe>`;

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
<title>${escapeHtml(plainText(g.title))}</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#18181b;line-height:1.6;overflow-wrap:anywhere}
h1{font-size:2rem;margin-bottom:.25rem}.summary{color:#52525b;margin-top:0}
.summary,.step p{white-space:pre-line}.step{margin:36px 0;page-break-inside:avoid}h2{font-size:1.15rem;display:flex;gap:10px;align-items:center}
.t{min-width:0}.n{flex-shrink:0;background:#0b5b50;color:#fff;border-radius:999px;min-width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;font-size:.9rem}
.tip{background:#fef9c3;border-radius:8px;padding:8px 12px}.shot{position:relative;width:fit-content;max-width:100%;margin:0 auto;border:1px solid #e4e4e7;border-radius:10px;overflow:hidden}
.shot img{display:block;max-width:100%;max-height:80vh}@media print{.shot img{max-height:17cm}}
.hl{position:absolute;width:clamp(1.6rem,7%,3rem);aspect-ratio:1;box-sizing:border-box;transform:translate(-50%,-50%);border:3px solid #e8412f;border-radius:999px;box-shadow:0 0 0 6px rgba(232,65,47,.25);forced-color-adjust:none}
code{background:#f4f4f5;padding:1px 5px;border-radius:4px}footer{color:#a1a1aa;font-size:.85rem;margin:48px 0}
</style></head><body>
<h1>${inlineMd(g.title)}</h1>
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
