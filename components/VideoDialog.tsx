"use client";

import { useRef, useState } from "react";
import { slugify } from "@/lib/format";
import type { Guide } from "@/lib/types";
import { canMakeVideo, makeVideo } from "@/lib/video";

const VOICES = [
  { id: "Kore", label: "Kore (clear, firm)" },
  { id: "Aoede", label: "Aoede (light, relaxed)" },
  { id: "Puck", label: "Puck (upbeat)" },
  { id: "Charon", label: "Charon (deep, informative)" },
  { id: "", label: "No voice, captions only" },
];

/** Export as a narrated MP4. Mount it to open it. */
export default function VideoDialog({ guide, onClose }: { guide: Guide; onClose: () => void }) {
  const [voice, setVoice] = useState("Kore");
  const [progress, setProgress] = useState<{ label: string; fraction: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  async function start() {
    setError(null);
    abort.current = new AbortController();
    setProgress({ label: "Starting", fraction: 0 });
    try {
      const blob = await makeVideo({
        guide,
        voice: voice || null,
        signal: abort.current.signal,
        onProgress: (label, fraction) => setProgress({ label, fraction }),
      });
      setUrl(URL.createObjectURL(blob));
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <dialog
      ref={(d) => {
        if (d && !d.open) d.showModal();
      }}
      aria-labelledby="video-title"
      onClose={() => {
        abort.current?.abort();
        if (url) URL.revokeObjectURL(url);
        onClose();
      }}
      className="m-auto w-[calc(100vw-2rem)] max-w-xl rounded-xl border border-line bg-surface p-6 text-ink backdrop:bg-[#06201bcc]"
    >
      <h2 id="video-title" className="text-xl font-bold">
        Export as video
      </h2>
      {url ? (
        <>
          <video src={url} controls className="mt-4 w-full rounded-lg border border-line" />
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>
              Close
            </button>
            <a className="btn-primary" href={url} download={`${slugify(guide.title)}.mp4`}>
              Download video
            </a>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-muted">
            Each step becomes a scene that zooms in on what to click, with captions. The video is made on your computer;
            for the voice, the step text is sent to Google Gemini.
          </p>
          <label className="mt-5 block">
            <span className="text-sm font-bold">Voice</span>
            <select className="field mt-1" value={voice} disabled={!!progress} onChange={(e) => setVoice(e.target.value)}>
              {VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <div role="status" className="mt-4 min-h-10 text-sm">
            {progress && (
              <>
                <p>
                  {progress.label}: {Math.round(progress.fraction * 100)}%
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded bg-sunken">
                  <div className="h-full bg-brand" style={{ width: `${progress.fraction * 100}%` }} />
                </div>
              </>
            )}
            {error && <p className="text-mark">{error}</p>}
            {!canMakeVideo() && (
              <p className="text-mark">This browser can&apos;t make video files. Use a recent desktop Chrome, Edge or Safari.</p>
            )}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button className="btn" onClick={(e) => (progress ? abort.current?.abort() : e.currentTarget.closest("dialog")?.close())}>
              Cancel
            </button>
            <button className="btn-primary" disabled={!!progress || !canMakeVideo()} onClick={start}>
              Make video
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
