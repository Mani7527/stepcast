"use client";

import { useRef, useState } from "react";
import { type Area, areaFrom } from "@/lib/redact";
import type { Flag, Step } from "@/lib/types";
import { Highlight } from "./GuideView";

const pos = (a: Area) => ({ left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` });

/** An editable screenshot: click to place the highlight, or (when hiding) drag over anything private. */
export default function Screenshot({
  step,
  n,
  hiding,
  flags,
  onHighlight,
  onHide,
}: {
  step: Step;
  n: number;
  hiding: boolean;
  flags: Flag[];
  onHighlight: (at: { x: number; y: number }) => void;
  onHide: (area: Area) => void;
}) {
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
      className={`relative mt-4 cursor-crosshair overflow-hidden rounded-lg border select-none ${
        hiding ? "touch-none border-brand ring-2 ring-brand" : "border-line"
      }`}
      onClick={(e) => !hiding && onHighlight(at(e))}
      onPointerDown={(e) => {
        if (!hiding) return;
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
      <img src={step.image!} alt={`Screenshot for step ${n}`} draggable={false} className="block w-full" />
      <Highlight at={step.highlight} />
      {flags.map((f, i) => (
        <span key={i} className="pointer-events-none absolute border-2 border-dashed border-[#b07a00] bg-[#ffd34d55]" style={pos(f.area)} />
      ))}
      {drag && <span className="pointer-events-none absolute bg-[#10241fcc]" style={pos(drag)} />}
    </div>
  );
}
