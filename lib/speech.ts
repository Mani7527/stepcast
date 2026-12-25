"use client";
// The device's own voices, for "Read aloud".

/** A language without its region. Some browsers still use the codes that Hebrew and Indonesian had long ago. */
const base = (code: string) => code.toLowerCase().split(/[-_]/)[0].replace(/^iw$/, "he").replace(/^in$/, "id");

/** Whether one of these voices speaks a language. None at all means that isn't known (yet): then just try. */
export const hasVoice = (lang: string, voices: { lang: string }[]) =>
  voices.length === 0 || voices.some((v) => base(v.lang) === base(lang));

export const canRead = (lang: string) => hasVoice(lang, speechSynthesis.getVoices());

/** Browsers load their voices late, and people can add some. */
export function subscribeVoices(onChange: () => void) {
  window.speechSynthesis?.addEventListener?.("voiceschanged", onChange);
  return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", onChange);
}

/** Chrome on a Mac can drop what is said within a moment of cutting something off. */
const RECOVERY_MS = 250;
let cutOff = -RECOVERY_MS;

export function stopSpeaking() {
  if (!speechSynthesis.speaking && !speechSynthesis.pending) return;
  speechSynthesis.cancel();
  cutOff = performance.now();
}

/** Say these one after another. At once if possible, because an iPhone only allows it right after a tap. Returns a way to call it off. */
export function say(speech: SpeechSynthesisUtterance[]): () => void {
  const start = () => speech.forEach((u) => speechSynthesis.speak(u));
  const wait = cutOff + RECOVERY_MS - performance.now();
  const timer = wait > 0 ? setTimeout(start, wait) : start();
  return () => {
    clearTimeout(timer ?? undefined);
    stopSpeaking();
  };
}
