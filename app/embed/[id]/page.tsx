import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Player from "@/components/Player";
import { CountView } from "@/components/Reactions";
import { withImageUrls } from "@/lib/format";
import { getGuide } from "@/lib/store";

// The walkthrough on its own, for an <iframe> in a help centre, wiki or course. The only page other sites may
// frame (see the headers in next.config.ts); it has no account features.
export const instant = false;
export const metadata: Metadata = { title: "Guide", robots: { index: false } };

export default async function Embed({ params }: PageProps<"/embed/[id]">) {
  const { id } = await params;
  const guide = await getGuide(id);
  if (!guide) notFound();
  return (
    <div className="flex h-dvh flex-col">
      <CountView id={id} />
      <div className="min-h-0 flex-1">
        <Player guide={withImageUrls(guide, id)} fill />
      </div>
      <p className="px-3 py-1 text-xs text-faint">
        <a href={`/g/${id}`} target="_blank" rel="noopener" className="underline">
          Open the full guide in StepCast
        </a>
      </p>
    </div>
  );
}
