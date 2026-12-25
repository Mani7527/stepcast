// The example guide shown on the home page and at /example: how to make a guide with StepCast itself.
// Its screenshots are real ones of the app, taken in each language of the site.

import type { Locale } from "./i18n/config";
import type { English } from "./i18n/en";
import { GUIDE_LANGUAGES, matchLanguage } from "./languages";
import measured from "./sample-rings.json";
import type { Guide, Highlight } from "./types";

/** Where the ring goes in each screenshot, measured when it was taken: buttons are wider in some languages. */
const RINGS: Record<Locale, Highlight[]> = measured;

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
    image: `/sample/${lang}/${i + 1}.jpg`,
    highlight: RINGS[lang][i],
  })),
});
