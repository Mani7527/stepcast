import { readFileSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import GuideCard, { LATIN } from "@/components/GuideCard";
import { dictionary } from "@/lib/i18n";
import { LOCALES, toLocale } from "@/lib/i18n/config";
import { sampleGuide } from "@/lib/sample";

// The card shown when one of the site's own pages is shared, drawn once per language when the site is built.
// layout.tsx links to it, with a description in that language.

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const generateStaticParams = () => LOCALES.map((lang) => ({ lang }));

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const lang = toLocale((await params).lang) ?? "en";
  const { card, sample } = (await dictionary(lang)).pages;
  if (!LATIN.test(card.line1)) {
    const guide = sampleGuide(lang, sample);
    const [first, ...others] = guide.steps;
    // Read at once, because Next leaves anything it has to wait for until a visit, and the deployed server has no public folder.
    const shot = readFileSync(path.join(process.cwd(), "public", first.image!), "base64");
    const steps = [{ ...first, image: `data:image/jpeg;base64,${shot}` }, ...others];
    return new ImageResponse(<GuideCard guide={{ ...guide, steps }} />, size);
  }
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b5b50", color: "#fff", padding: 72 }}>
        <div style={{ display: "flex", fontSize: 36, fontWeight: 700 }}>StepCast</div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: card.line2.length > 18 ? 96 : 104, fontWeight: 800, lineHeight: 1.05, letterSpacing: -3 }}>
          <span>{card.line1}</span>
          <div style={{ display: "flex", alignItems: "center" }}>
            <span>{card.line2}</span>
            <div style={{ display: "flex", width: 84, height: 84, marginLeft: 36, borderRadius: 84, border: "10px solid #ff7463" }} />
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#c5e3db" }}>{card.text}</div>
      </div>
    ),
    size,
  );
}
