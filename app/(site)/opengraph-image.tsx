import { ImageResponse } from "next/og";

export const alt = "StepCast: show it once, share the guide";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b5b50", color: "#fff", padding: 72 }}>
        <div style={{ display: "flex", fontSize: 36, fontWeight: 700 }}>StepCast</div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 104, fontWeight: 800, lineHeight: 1.05, letterSpacing: -3 }}>
          <span>Show it once.</span>
          <div style={{ display: "flex", alignItems: "center" }}>
            <span>Share the guide.</span>
            <div style={{ display: "flex", width: 84, height: 84, marginLeft: 36, borderRadius: 84, border: "10px solid #ff7463" }} />
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#c5e3db" }}>Turn a screen recording into a step-by-step guide</div>
      </div>
    ),
    size,
  );
}
