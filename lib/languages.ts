// Languages for narration (speech-to-text), the written guide, translation and voice-over. The language of the site's
// own buttons and pages is separate: lib/i18n.

export interface Language {
  /** BCP 47 code: used for speech recognition, `lang` attributes and picking a voice. */
  code: string;
  /** English name: this is what the AI is told. */
  name: string;
  /** The language's own name, shown in menus. */
  native: string;
  rtl?: boolean;
}

export const LANGUAGES: Language[] = [
  { code: "en-US", name: "English", native: "English" },
  { code: "hi-IN", name: "Hindi", native: "हिन्दी" },
  { code: "es-ES", name: "Spanish", native: "Español" },
  { code: "pt-BR", name: "Portuguese (Brazil)", native: "Português" },
  { code: "fr-FR", name: "French", native: "Français" },
  { code: "de-DE", name: "German", native: "Deutsch" },
  { code: "it-IT", name: "Italian", native: "Italiano" },
  { code: "nl-NL", name: "Dutch", native: "Nederlands" },
  { code: "pl-PL", name: "Polish", native: "Polski" },
  { code: "tr-TR", name: "Turkish", native: "Türkçe" },
  { code: "ru-RU", name: "Russian", native: "Русский" },
  { code: "uk-UA", name: "Ukrainian", native: "Українська" },
  { code: "ar-SA", name: "Arabic", native: "العربية", rtl: true },
  { code: "he-IL", name: "Hebrew", native: "עברית", rtl: true },
  { code: "ur-PK", name: "Urdu", native: "اردو", rtl: true },
  { code: "bn-IN", name: "Bengali", native: "বাংলা" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்" },
  { code: "te-IN", name: "Telugu", native: "తెలుగు" },
  { code: "mr-IN", name: "Marathi", native: "मराठी" },
  { code: "gu-IN", name: "Gujarati", native: "ગુજરાતી" },
  { code: "id-ID", name: "Indonesian", native: "Bahasa Indonesia" },
  { code: "vi-VN", name: "Vietnamese", native: "Tiếng Việt" },
  { code: "th-TH", name: "Thai", native: "ไทย" },
  { code: "ja-JP", name: "Japanese", native: "日本語" },
  { code: "ko-KR", name: "Korean", native: "한국어" },
  { code: "zh-CN", name: "Chinese (Simplified)", native: "简体中文" },
];

/** Written in Latin script; read aloud with a Hindi voice. */
const HINGLISH: Language = { code: "hi-Latn", name: "Hinglish (Hindi written in Latin script)", native: "Hinglish" };

/** What a guide can be written in or translated to. */
export const GUIDE_LANGUAGES: Language[] = [...LANGUAGES.slice(0, 2), HINGLISH, ...LANGUAGES.slice(2)];

/** What you can speak while recording: the same list, plus English accents that recognise much better. */
export const SPEECH_LANGUAGES: Language[] = [
  { code: "en-US", name: "English (US)", native: "English (US)" },
  { code: "en-GB", name: "English (UK)", native: "English (UK)" },
  { code: "en-IN", name: "English (India)", native: "English (India)" },
  ...LANGUAGES.slice(1),
];

/**
 * Look up a guide language by code. Unknown codes return null, so nothing arbitrary reaches a prompt or an attribute.
 * The first version of the site sent names, "Hindi" or "Hinglish (Hindi in Latin script)": a tab can still have it open.
 */
export function guideLanguage(code: unknown): Language | null {
  if (typeof code !== "string") return null;
  const name = code.split(" (")[0];
  return GUIDE_LANGUAGES.find((l) => l.code === code || l.name.split(" (")[0] === name) ?? null;
}

/**
 * Names for menus, for someone reading `reader`: "हिन्दी (Hindi)", or just "English" when both names match. Listed by the
 * language's own name, because "English" and "English (US)" share a code.
 */
export function languageLabels(reader: string): Record<string, string> {
  const names = new Intl.DisplayNames(reader, { type: "language" });
  const label = ({ code, native }: Language) => {
    const name = names.of(code.split("-")[0]) ?? native;
    return native.toLowerCase().includes(name.toLowerCase()) || native.includes("(") ? native : `${native} (${name})`;
  };
  return Object.fromEntries([...GUIDE_LANGUAGES, ...SPEECH_LANGUAGES].map((l) => [l.native, label(l)]));
}

/** `lang` and `dir` for text written in this language (safe defaults for old guides without one). */
export function langProps(code: unknown): { lang: string; dir: "ltr" | "rtl" | "auto" } {
  const l = guideLanguage(code);
  return l ? { lang: l.code, dir: l.rtl ? "rtl" : "ltr" } : { lang: "en", dir: "auto" };
}

/** Best match for the browser's preferred languages, e.g. "pt" → pt-BR. */
export function matchLanguage(preferred: readonly string[], list: Language[]): Language {
  for (const p of preferred) {
    const exact = list.find((l) => l.code.toLowerCase() === p.toLowerCase());
    if (exact) return exact;
    const base = list.find((l) => l.code.split("-")[0] === p.split("-")[0].toLowerCase());
    if (base) return base;
  }
  return list[0];
}
