import { ImageResponse } from "next/og";
import { imageSize } from "@/lib/image";
import { getGuide } from "@/lib/store";
import { cleanHighlight, cleanImage } from "@/lib/validate";

// The link-preview card shown when a guide is shared on WhatsApp, Slack, LinkedIn, X, etc.

export const alt = "Preview of a step-by-step guide made with StepCast";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The bundled font has Latin letters only, and the renderer can't shape scripts like Hindi or Arabic. Guides in
 * those get a card with a bigger screenshot and no words: the app showing the card prints the title next to it.
 */
const LATIN = /^[ -~ -ɏ–—‘-‟…]*$/;

const PAD = 56;
const RED = "#ff7463";

/** Step numbers instead of "5 steps", so the card needs no translation: 1 2 3 4 5, or 1 2 3 4 … 12. */
function numbers(count: number): string[] {
  const all = Array.from({ length: count }, (_, i) => String(i + 1));
  return count <= 7 ? all : [...all.slice(0, 5), "…", String(count)];
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guide = await getGuide(id).catch(() => null);

  const title = !guide ? "Show it once. Share the guide." : LATIN.test(guide.title) ? guide.title.slice(0, 90).trim() : "";
  const first = guide?.steps.find((s) => cleanImage(s.image));
  const shot = first ? cleanImage(first.image) : null;
  const px = shot ? imageSize(Buffer.from(shot.slice(shot.indexOf(",") + 1), "base64")) : null;
  // The whole screenshot always fits, whatever its shape, so the ring can't end up outside the card.
  const room = title ? { w: 640, h: 518 } : { w: 1088, h: 430 };
  const k = px ? Math.min(room.w / px.w, room.h / px.h) : 0;
  const ring = cleanHighlight(first?.highlight);

  const brand = (
    <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 36, color: "#fff" }}>
      <div style={{ display: "flex", width: 44, height: 44, borderRadius: 44, border: `7px solid ${RED}` }} />
      StepCast
    </div>
  );
  const steps = (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      {numbers(guide?.steps.length ?? 0).map((n, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 44,
            height: 44,
            borderRadius: 44,
            fontSize: 24,
            ...(n === "…" ? { color: "#c5e3db" } : { background: "#fff", color: "#0b5b50" }),
          }}
        >
          {n}
        </div>
      ))}
    </div>
  );
  const picture = shot && px && (
    <div style={{ display: "flex", position: "relative", width: px.w * k, height: px.h * k, borderRadius: 16, overflow: "hidden" }}>
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <img src={shot} width={px.w * k} height={px.h * k} />
      {ring && (
        <div
          style={{
            position: "absolute",
            left: `${ring.x}%`,
            top: `${ring.y}%`,
            marginLeft: -29,
            marginTop: -29,
            width: 58,
            height: 58,
            borderRadius: 58,
            border: "6px solid #e8412f",
          }}
        />
      )}
    </div>
  );

  return new ImageResponse(
    title ? (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 48, background: "#0b5b50", padding: PAD }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: "100%", flex: 1 }}>
          {brand}
          <div style={{ display: "flex", color: "#fff", fontSize: !picture ? 88 : title.length > 50 ? 44 : 54, lineHeight: 1.12, letterSpacing: -1 }}>
            {title}
          </div>
          {steps}
        </div>
        {picture}
      </div>
    ) : (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b5b50", padding: PAD }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {brand}
          {steps}
        </div>
        <div style={{ display: "flex", justifyContent: "center" }}>{picture}</div>
      </div>
    ),
    {
      ...size,
      // Short, because a guide can be edited or deleted and its card shows a screenshot.
      headers: guide ? { "Cache-Control": "public, max-age=300, s-maxage=300" } : undefined,
    },
  );
}
