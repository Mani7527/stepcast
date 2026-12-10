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
  return guide ? { title: `${guide.title} · StepCast`, description: guide.summary } : { title: "Guide not found" };
}

export default async function SharedGuide({ params }: PageProps<"/g/[id]">) {
  const guide = await getGuide((await params).id);
  if (!guide) notFound();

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
