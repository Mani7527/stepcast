"use client";

import { useEffect, useState } from "react";
import { useI18n } from "./I18n";
import { useBrowserValue } from "./useBrowserValue";

// One view and one answer per guide per browser session, counted without cookies or any identifier.

const viewed = (id: string) => `stepcast:viewed:${id}`;
const answered = (id: string) => `stepcast:answered:${id}`;

function happened(key: string): boolean {
  try {
    return sessionStorage.getItem(key) !== null;
  } catch {
    return false; // storage is switched off for this site
  }
}

/** Counts an event on the server, unless it was counted before. */
function countOnce(key: string, id: string, event: "view" | "helpful" | "unhelpful") {
  if (happened(key)) return;
  try {
    sessionStorage.setItem(key, "1");
  } catch {}
  fetch(`/api/guides/${id}/event`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => {});
}

export function CountView({ id }: { id: string }) {
  useEffect(() => countOnce(viewed(id), id, "view"), [id]);
  return null;
}

export function Helpful({ id }: { id: string }) {
  const t = useI18n().t.reactions;
  const before = useBrowserValue(() => happened(answered(id)), false);
  const [now, setNow] = useState(false);
  const answer = (event: "helpful" | "unhelpful") => {
    setNow(true);
    countOnce(answered(id), id, event);
  };
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 print:hidden">
      {before || now ? (
        <p>{t.thanks}</p>
      ) : (
        <>
          <p className="font-bold">{t.question}</p>
          <button className="btn" onClick={() => answer("helpful")}>
            {t.yes}
          </button>
          <button className="btn" onClick={() => answer("unhelpful")}>
            {t.no}
          </button>
        </>
      )}
    </div>
  );
}
