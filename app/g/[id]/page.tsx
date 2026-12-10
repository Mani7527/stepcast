import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import GuideView from "@/components/GuideView";
import PrintButton from "@/components/PrintButton";
import { getGuide } from "@/lib/store";

// Guides are user-generated; render on request.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/g/[id]">): Promise<Metadata> {
  const guide = await getGuide((await params).id);
  if (!guide) return { title: "Guide not found" };
  const title = `${guide.title} · StepCast`;
  // The preview image itself comes from ./opengraph-image.tsx.
  return {
    title,
    description: guide.summary,
    openGraph: { title, description: guide.summary, type: "article" },
    twitter: { card: "summary_large_image", title, description: guide.summary },
  };
}

export default async function SharedGuide({ params }: PageProps<"/g/[id]">) {
  const { id } = await params;
  const stored = await getGuide(id);
  if (!stored) notFound();
  // Point screenshots at the cached image route instead of inlining base64 (which would also be
  // duplicated in the RSC payload): the page drops from megabytes to a few KB.
  const guide = {
    ...stored,
    steps: stored.steps.map((s, i) => ({ ...s, image: s.image ? `/g/${id}/img/${i}` : null })),
  };

  return (
    <div className="px-4 py-10">
      <div className="mx-auto mb-8 flex max-w-3xl items-center justify-end gap-2 print:hidden">
        <PrintButton />
        <Link href="/studio" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500">
          Make your own
        </Link>
      </div>
      <GuideView guide={guide} />
      <p className="mx-auto mt-16 max-w-3xl text-sm text-zinc-400">
        Made with <Link href="/" className="underline">StepCast</Link>
      </p>
    </div>
  );
}
