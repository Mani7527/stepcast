"use client";

import { useEffect, useState } from "react";
import { useI18n } from "./I18n";

/** One view per guide per browser session, counted without cookies or any identifier. */
export function CountView({ id }: { id: string }) {
  useEffect(() => {
    try {
      const key = `stepcast:viewed:${id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    send(id, "view");
  }, [id]);
  return null;
}

function send(id: string, event: string) {
  return fetch(`/api/guides/${id}/event`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => {});
}

export function Helpful({ id }: { id: string }) {
  const t = useI18n().t.reactions;
  const [done, setDone] = useState(false);
  const answer = (event: string) => {
    setDone(true);
    send(id, event);
  };
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 print:hidden">
      {done ? (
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
