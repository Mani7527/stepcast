import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import GuideView from "@/components/GuideView";
import { CountView, Helpful } from "@/components/Reactions";
import ShareBar from "@/components/ShareBar";
import { getGuide } from "@/lib/store";
import { withImageUrls } from "@/lib/format";

// Guides are user-generated; render on request.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/g/[id]">): Promise<Metadata> {
  const { id } = await params;
  const guide = await getGuide(id);
  if (!guide) return { title: "Guide not found" };
  const { title, summary: description } = guide;
  // The preview image itself comes from ./opengraph-image.tsx.
  return {
    title,
    description,
    alternates: { canonical: `/g/${id}` },
    // People share guides by link; they didn't ask for them to turn up in search results.
    robots: { index: false },
    openGraph: { title, description, type: "article" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function SharedGuide({ params }: PageProps<"/g/[id]">) {
  const { id } = await params;
  const stored = await getGuide(id);
  if (!stored) notFound();
  const guide = withImageUrls(stored, id);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <CountView id={id} />
      <div className="mb-10">
        <ShareBar guide={guide} id={id} />
      </div>
      <GuideView guide={guide} />
      <div className="mt-16 border-t border-line pt-6">
        <Helpful id={id} />
        <p className="mt-6 text-sm text-faint print:mt-0">
          Made with{" "}
          <Link href="/" className="underline">
            StepCast
          </Link>
        </p>
      </div>
    </div>
  );
}
