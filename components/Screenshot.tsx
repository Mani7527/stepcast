"use client";

import { useRef, useState } from "react";
import { fill } from "@/lib/i18n/format";
import { type Area, areaFrom } from "@/lib/redact";
import type { Flag, Step } from "@/lib/types";
import { cleanHighlight } from "@/lib/validate";
import { Highlight } from "./GuideView";
import { useI18n } from "./I18n";

const pos = (a: Area) => ({ left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` });

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** An editable screenshot: click or use the arrow keys to place the ring, or (when hiding) drag over anything private. */
export default function Screenshot({
  step,
  n,
  hiding,
  paused,
  flags,
  onHighlight,
  onHide,
}: {
  step: Step;
  n: number;
  hiding: boolean;
  /** Something is being hidden already: one at a time. */
  paused: boolean;
  flags: Flag[];
  /** `key` groups quick moves with the arrow keys into one undo step. */
  onHighlight: (at: { x: number; y: number }, key?: string) => void;
  onHide: (area: Area) => void;
}) {
  const { lang, t } = useI18n();
  const start = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<Area | null>(null);
  const at = (e: React.PointerEvent | React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: +(((e.clientX - r.left) / r.width) * 100).toFixed(2),
      y: +(((e.clientY - r.top) / r.height) * 100).toFixed(2),
    };
  };
  return (
    <div
      role="group"
      tabIndex={0}
      lang={lang}
      aria-label={fill(t.editor.moveRing, { n })}
      onKeyDown={(e) => {
        const by = ARROWS[e.key];
        if (!by || hiding || e.altKey || e.ctrlKey || e.metaKey) return; // with those, the browser or the computer has a use for them
        e.preventDefault();
        const from = cleanHighlight(step.highlight) ?? { x: 50, y: 50 };
        const move = (v: number, d: number) => +Math.min(100, Math.max(0, v + d * (e.shiftKey ? 5 : 1))).toFixed(2);
        onHighlight({ x: move(from.x, by[0]), y: move(from.y, by[1]) }, "ring");
      }}
      className={`relative mx-auto mt-4 w-fit max-w-full cursor-crosshair overflow-hidden rounded-lg border select-none ${
        hiding ? "touch-none border-brand ring-2 ring-brand" : "border-line"
      }`}
      onClick={(e) => !hiding && onHighlight(at(e))}
      onPointerDown={(e) => {
        if (!hiding || paused) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = at(e);
      }}
      onPointerMove={(e) => start.current && setDrag(areaFrom(start.current, at(e)))}
      onPointerUp={(e) => {
        const area = start.current && areaFrom(start.current, at(e));
        start.current = null;
        setDrag(null);
        if (area) onHide(area);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDrag(null);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={step.image!} alt={fill(t.common.screenshot, { n })} draggable={false} className="block max-h-[80svh] max-w-full" />
      <Highlight at={step.highlight} />
      {flags.map((f, i) => (
        <span key={i} className="pointer-events-none absolute border-2 border-dashed border-[#b07a00] bg-[#ffd34d55]" style={pos(f.area)} />
      ))}
      {drag && <span className="pointer-events-none absolute bg-[#10241fcc]" style={pos(drag)} />}
    </div>
  );
}
