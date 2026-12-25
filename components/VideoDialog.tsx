"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { slugify } from "@/lib/format";
import { fill, percent } from "@/lib/i18n/format";
import type { Guide } from "@/lib/types";
import { canMakeVideo, makeVideo, type VideoStage } from "@/lib/video";
import { useI18n } from "./I18n";

/** The AI's names for its voices, and ours for their descriptions. */
const VOICES = [
  ["Kore", "kore"],
  ["Aoede", "aoede"],
  ["Puck", "puck"],
  ["Charon", "charon"],
  ["", "silent"],
] as const;

interface Props {
  guide: Guide;
  /** A video is being made, or not any more. */
  onBusy: (on: boolean) => void;
  /** There is a video, and this gets rid of it. Null once it is downloaded, or not wanted any more. */
  onVideo: (drop: (() => void) | null) => void;
  onClose: () => void;
}

/** Export as a narrated MP4. Mount it to open it. */
export default function VideoDialog({ guide, onBusy, onVideo, onClose }: Props) {
  const { lang, t, explain } = useI18n();
  const [voice, setVoice] = useState("Kore");
  const [progress, setProgress] = useState<{ stage: VideoStage; fraction: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef(false);
  // Next.js hides this page when you leave it, and a hidden modal dialog would block the next page: close it then, and
  // open it again on return. An export carries on meanwhile.
  useLayoutEffect(() => {
    const d = dialog.current!;
    shown.current = true;
    d.showModal();
    return () => {
      shown.current = false;
      d.close();
    };
  }, []);

  // The button that made it is gone by now, and this is what comes next.
  const save = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    save.current?.focus();
  }, [url]);

  async function start() {
    if (progress) return;
    const making = (abort.current = new AbortController());
    const { signal } = making;
    onBusy(true);
    onVideo(() => making.abort());
    setError(null);
    setProgress({ stage: "starting", fraction: 0 });
    try {
      const blob = await makeVideo({
        guide,
        voice: voice || null,
        signal,
        onProgress: (stage, fraction) => setProgress({ stage, fraction }),
      });
      signal.throwIfAborted(); // the dialog was closed at the last moment
      const made = URL.createObjectURL(blob);
      onVideo(() => URL.revokeObjectURL(made));
      setUrl(made);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(explain(e));
      onVideo(null);
    } finally {
      setProgress(null);
      onBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="video-title"
      onClose={(e) => {
        if (!shown.current || e.currentTarget.open) return; // the page was left, not the dialog
        abort.current?.abort();
        if (url) URL.revokeObjectURL(url);
        onClose();
        if (url) onVideo(null);
      }}
      className="m-auto w-[calc(100vw-2rem)] max-w-xl rounded-xl border border-line bg-surface p-6 text-ink backdrop:bg-[#06201bcc]"
    >
      <h2 id="video-title" className="text-xl font-bold">
        {t.video.title}
      </h2>
      {/* Always mounted. Every percent would be too much to listen to. */}
      <p role="status" className="sr-only">
        {url ? t.video.ready : progress && t.video[progress.stage]}
      </p>
      {url ? (
        <>
          <video src={url} controls className="mt-4 w-full rounded-lg border border-line" />
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>
              {t.common.close}
            </button>
            {/* Not before the click has done its work: this dialog can be gone after that. */}
            <a
              ref={save}
              className="btn-primary"
              href={url}
              download={`${slugify(guide.title)}.mp4`}
              onClick={() => setTimeout(() => onVideo(null))}
            >
              {t.video.download}
            </a>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-muted">{t.video.intro}</p>
          <label className="mt-5 block">
            <span className="text-sm font-bold">{t.video.voice}</span>
            <select className="field mt-1" value={voice} disabled={!!progress} onChange={(e) => setVoice(e.target.value)}>
              {VOICES.map(([id, key]) => (
                <option key={id} value={id}>
                  {t.video[key]}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-4 min-h-10 text-sm">
            {progress && (
              <>
                <p>{fill(t.video.progress, { doing: t.video[progress.stage], percent: percent(lang, progress.fraction) })}</p>
                <div
                  role="progressbar"
                  aria-label={t.video[progress.stage]}
                  aria-valuenow={Math.round(progress.fraction * 100)}
                  className="mt-2 h-2 overflow-hidden rounded bg-sunken"
                >
                  <div className="h-full bg-brand" style={{ width: `${progress.fraction * 100}%` }} />
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="text-mark">
                {error}
              </p>
            )}
            {!canMakeVideo() && <p className="text-mark">{t.errors.cantMakeVideo}</p>}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button className="btn" onClick={(e) => (progress ? abort.current?.abort() : e.currentTarget.closest("dialog")?.close())}>
              {t.common.cancel}
            </button>
            <button className="btn-primary" aria-disabled={!!progress} disabled={!canMakeVideo()} onClick={start}>
              {t.video.make}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
