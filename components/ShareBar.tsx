"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { copyText } from "@/lib/clipboard";
import { plainText } from "@/lib/format";
import { findPublished, subscribePublished } from "@/lib/history";
import { localPath } from "@/lib/i18n/config";
import { count } from "@/lib/i18n/format";
import { printGuide } from "@/lib/print";
import type { Guide } from "@/lib/types";
import { useI18n } from "./I18n";
import Player from "./Player";
import { useStatus } from "./useStatus";

/** Actions above a published guide. "Edit" shows in browsers that have its key: they published it, or opened its private edit link. */
export default function ShareBar({ guide, id }: { guide: Guide; id?: string }) {
  const { lang, t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const { status, say } = useStatus();
  const [printing, setPrinting] = useState(false);
  // Next.js hides this page when you leave it, and a hidden modal dialog would block the next page.
  useLayoutEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);
  const mine = useSyncExternalStore(
    subscribePublished,
    () => Boolean(id && findPublished(id)?.deleteToken),
    () => false,
  );

  return (
    <div className="print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn-primary"
          onClick={() => {
            setOpen(true);
            dialog.current?.showModal();
          }}
        >
          {t.share.open}
        </button>
        <button
          className="btn"
          aria-disabled={printing}
          onClick={() => {
            if (printing) return;
            setPrinting(true);
            printGuide(plainText(guide.title), (n) => confirm(count(lang, t.share.missing, n))).finally(() => setPrinting(false));
          }}
        >
          {printing ? t.share.loadingPdf : t.share.pdf}
        </button>
        <button
          className="btn"
          onClick={async () => {
            const address = location.href.split("#")[0];
            // With the address, because a browser inside another app may not show it anywhere.
            say((await copyText(address)) ? t.share.copied : `${t.common.copyFailed} ${address}`);
          }}
        >
          {t.common.copyLink}
        </button>
        {mine && (
          <a className="btn" href={localPath(lang, `/studio?edit=${id}`)}>
            {t.common.edit}
          </a>
        )}
      </div>
      <p role="status" className="mt-2 text-sm wrap-anywhere text-muted empty:mt-0">
        {status}
      </p>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-label={t.share.walkthrough}
        className="m-auto h-[calc(100dvh-2rem)] max-h-none w-[calc(100vw-2rem)] max-w-6xl rounded-xl bg-transparent text-ink backdrop:bg-[#06201bcc]"
      >
        {/* Mounted only while open, so closing it stops the reading and the timer. */}
        {open && (
          <div className="flex h-full flex-col gap-2">
            <button className="btn self-end" onClick={() => dialog.current?.close()}>
              {t.common.close}
            </button>
            <div className="min-h-0 flex-1">
              <Player guide={guide} fill takeFocus />
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
