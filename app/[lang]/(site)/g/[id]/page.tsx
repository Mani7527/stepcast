import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GuideView from "@/components/GuideView";
import Link from "@/components/Link";
import { CountView, Helpful } from "@/components/Reactions";
import ShareBar from "@/components/ShareBar";
import { plainText, withImageUrls } from "@/lib/format";
import { rich } from "@/lib/i18n/rich";
import { getI18n } from "@/lib/i18n/server";
import { getGuide } from "@/lib/store";

// Guides are user-generated; render on request.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[lang]/g/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { pages } = await getI18n();
  const guide = await getGuide(id);
  if (!guide) return { title: pages.guide.notFoundTitle };
  const title = plainText(guide.title);
  const description = plainText(guide.summary);
  // Drawn by app/g/[id]/opengraph-image.tsx: like the page's address, the same in every language.
  const images = [{ url: `/g/${id}/opengraph-image`, width: 1200, height: 630, type: "image/png", alt: pages.guide.cardAlt }];
  return {
    title,
    description,
    alternates: { canonical: `/g/${id}` },
    // People share guides by link; they didn't ask for them to turn up in search results.
    robots: { index: false },
    openGraph: { title, description, type: "article", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function SharedGuide({ params }: PageProps<"/[lang]/g/[id]">) {
  const { id } = await params;
  const stored = await getGuide(id);
  if (!stored) notFound();
  const guide = withImageUrls(stored, id);
  const { lang, dir, ui, pages } = await getI18n();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <CountView id={id} />
      <div className="mb-10">
        <ShareBar guide={guide} id={id} />
      </div>
      <GuideView guide={guide} lang={lang} dir={dir} t={ui} />
      <div className="mt-16 border-t border-line pt-6">
        <Helpful id={id} />
        <p className="mt-6 text-sm text-faint print:mt-0">
          {rich(pages.guide.madeWith, {
            link: (words) => (
              <Link href="/" className="underline">
                {words}
              </Link>
            ),
          })}
        </p>
      </div>
    </div>
  );
}
