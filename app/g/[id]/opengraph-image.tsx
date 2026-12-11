import { ImageResponse } from "next/og";
import { getGuide } from "@/lib/store";
import { cleanHighlight, cleanImage } from "@/lib/validate";

// The link-preview card shown when a guide is shared on WhatsApp, Slack, LinkedIn, X, etc.

export const alt = "Preview of a step-by-step guide made with StepCast";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The bundled OG font covers Latin text only; other scripts (e.g. Hindi) would render as boxes. */
const LATIN = /^[ -~ -ɏ–—‘-‟…]*$/;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guide = await getGuide(id).catch(() => null);

  const title = guide?.title && LATIN.test(guide.title) ? guide.title.slice(0, 90) : "Step-by-step guide";
  const steps = guide?.steps.length ?? 0;
  const first = guide?.steps.find((s) => cleanImage(s.image));
  const shot = first ? cleanImage(first.image) : null;
  const ring = first ? cleanHighlight(first.highlight) : null;
  const SHOT_W = 626;
  const SHOT_H = 352;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#eef2ff", padding: 48, gap: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 430 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 32, fontWeight: 700, color: "#4f46e5" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "#4f46e5",
                color: "white",
                fontSize: 26,
              }}
            >
              S
            </div>
            StepCast
          </div>
          <div style={{ display: "flex", fontSize: title.length > 50 ? 44 : 54, fontWeight: 700, color: "#18181b", lineHeight: 1.15 }}>
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 28, color: "#52525b" }}>
            {steps > 0 ? `${steps} step${steps === 1 ? "" : "s"} · with screenshots` : "Show it once. Get the guide."}
          </div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
          {shot ? (
            // The frame crops; the image keeps its own aspect ratio (only a width is given) and the ring sits
            // in the same box as the image, so its percentages line up for any screen shape (16:9, 16:10, 4:3…).
            <div
              style={{
                display: "flex",
                position: "relative",
                alignItems: "center",
                width: SHOT_W,
                height: SHOT_H,
                borderRadius: 16,
                overflow: "hidden",
                border: "2px solid #c7d2fe",
                boxShadow: "0 20px 40px rgba(79,70,229,0.18)",
              }}
            >
              <div style={{ display: "flex", position: "relative", flexShrink: 0 }}>
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                <img src={shot} width={SHOT_W - 4} />
                {ring && (
                  <div
                    style={{
                      position: "absolute",
                      left: `${ring.x}%`,
                      top: `${ring.y}%`,
                      marginLeft: -26,
                      marginTop: -26,
                      width: 52,
                      height: 52,
                      borderRadius: 26,
                      border: "4px solid #f43f5e",
                    }}
                  />
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18, width: 420 }}>
              {[0.95, 0.7, 0.85].map((w, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 18 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      width: 52,
                      height: 52,
                      borderRadius: 26,
                      background: "#4f46e5",
                      color: "white",
                      fontSize: 26,
                    }}
                  >
                    {i + 1}
                  </div>
                  <div style={{ display: "flex", flexShrink: 0, height: 22, width: Math.round(w * 340), borderRadius: 11, background: "#c7d2fe" }} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...size,
      // Published guides never change, so browsers may keep the card; the CDN keeps it only briefly so
      // a deleted guide's card (which shows its first screenshot) stops being served within minutes.
      headers: guide ? { "Cache-Control": "public, max-age=31536000, s-maxage=300, immutable" } : undefined,
    },
  );
}
