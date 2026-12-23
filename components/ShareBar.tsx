"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { findPublished, subscribePublished } from "@/lib/history";
import { printGuide } from "@/lib/print";
import type { Guide } from "@/lib/types";
import Player from "./Player";

/** Actions above a published guide. "Edit" only shows in the browser that published it. */
export default function ShareBar({ guide, id }: { guide: Guide; id?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [printing, setPrinting] = useState(false);
  const mine = useSyncExternalStore(
    subscribePublished,
    () => Boolean(id && findPublished(id)?.deleteToken),
    () => false,
  );

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <button
        className="btn-primary"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        Walk me through it
      </button>
      <button
        className="btn"
        aria-disabled={printing}
        onClick={() => {
          if (printing) return;
          setPrinting(true);
          printGuide().finally(() => setPrinting(false));
        }}
      >
        {printing ? "Loading screenshots…" : "Save as PDF"}
      </button>
      <button
        className="btn"
        onClick={() =>
          navigator.clipboard?.writeText(location.href.split("#")[0]).then(
            () => setCopied(true),
            () => {},
          )
        }
      >
        <span role="status">{copied ? "Link copied" : "Copy link"}</span>
      </button>
      {mine && (
        <a className="btn" href={`/studio?edit=${id}`}>
          Edit
        </a>
      )}
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-label="Walkthrough"
        className="m-auto h-[calc(100dvh-2rem)] max-h-none w-[calc(100vw-2rem)] max-w-6xl rounded-xl bg-transparent text-ink backdrop:bg-[#06201bcc]"
      >
        {/* Mounted only while open, so closing it stops the reading and the timer. */}
        {open && (
          <div className="flex h-full flex-col gap-2">
            <button className="btn self-end" onClick={() => dialog.current?.close()}>
              Close
            </button>
            <div className="min-h-0 flex-1">
              <Player guide={guide} fill />
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
