import { ImageResponse } from "next/og";
import GuideCard from "@/components/GuideCard";
import { getGuide, getScreenshot } from "@/lib/store";
import type { Guide } from "@/lib/types";

// The link-preview card shown when a guide is shared on WhatsApp, Slack, LinkedIn, X, etc.

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The guide with the only screenshot that the card needs: its first. */
async function load(id: string): Promise<Guide | null> {
  const guide = await getGuide(id);
  const first = guide?.steps.findIndex((s) => s.image) ?? -1;
  if (!guide || first < 0) return guide;
  const image = await getScreenshot(id, first, guide.steps[first].id);
  return { ...guide, steps: guide.steps.map((s, i) => ({ ...s, image: i === first ? image : null })) };
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const guide = await load((await params).id).catch(() => null);
  return new ImageResponse(<GuideCard guide={guide} />, {
    ...size,
    // Short, because a guide can be edited or deleted and its card shows a screenshot.
    headers: guide ? { "Cache-Control": "public, max-age=300, s-maxage=300" } : undefined,
  });
}
