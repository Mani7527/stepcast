// The example guide shown on the home page and at /example: how to make a guide with StepCast itself.
// The screenshots in public/sample are real ones of the app.

import type { Locale } from "./i18n/config";
import type { English } from "./i18n/en";
import { GUIDE_LANGUAGES, matchLanguage } from "./languages";
import type { Guide } from "./types";

/** Where the ring goes in each screenshot. */
const RINGS = [
  { x: 89.9, y: 4.1 },
  { x: 32.3, y: 68.2 },
  { x: 26.9, y: 94.1 },
  { x: 38.7, y: 47.7 },
  { x: 84.6, y: 16.9 },
];

export const sampleGuide = (lang: Locale, { title, summary, steps }: English["pages"]["sample"]): Guide => ({
  title,
  summary,
  transcript: "",
  createdAt: "2026-12-23T00:00:00.000Z",
  lang: matchLanguage([lang], GUIDE_LANGUAGES).code,
  steps: steps.map((s, i) => ({
    id: `s${i + 1}`,
    title: s.title,
    description: s.text,
    tip: "tip" in s ? s.tip : undefined,
    image: `/sample/${i + 1}.jpg`,
    highlight: RINGS[i],
  })),
});
