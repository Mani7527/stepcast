import { ImageResponse } from "next/og";
import GuideCard from "@/components/GuideCard";
import { getGuide } from "@/lib/store";

// The link-preview card shown when a guide is shared on WhatsApp, Slack, LinkedIn, X, etc.

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const guide = await getGuide((await params).id).catch(() => null);
  return new ImageResponse(<GuideCard guide={guide} />, {
    ...size,
    // Short, because a guide can be edited or deleted and its card shows a screenshot.
    headers: guide ? { "Cache-Control": "public, max-age=300, s-maxage=300" } : undefined,
  });
}
