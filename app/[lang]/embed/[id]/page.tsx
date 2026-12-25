import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Player from "@/components/Player";
import { CountView } from "@/components/Reactions";
import { plainText, withImageUrls } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { langProps } from "@/lib/languages";
import { getGuide } from "@/lib/store";

// The walkthrough on its own, for an <iframe> in a help centre, wiki or course. The only page other sites may
// frame (see the headers in next.config.ts); it has no account features.
export const instant = false;
export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getI18n()).pages.embed.title,
  robots: { index: false },
});

export default async function Embed({ params }: PageProps<"/[lang]/embed/[id]">) {
  const { id } = await params;
  const guide = await getGuide(id);
  if (!guide) notFound();
  const { pages } = await getI18n();
  return (
    <main className="flex h-dvh flex-col">
      <h1 className="sr-only" {...langProps(guide.lang)}>
        {plainText(guide.title)}
      </h1>
      <CountView id={id} />
      <div className="min-h-0 flex-1">
        <Player guide={withImageUrls(guide, id)} fill />
      </div>
      <p className="px-3 py-1 text-xs text-faint">
        <a href={`/g/${id}`} target="_blank" rel="noopener" className="underline">
          {pages.embed.open}
        </a>
      </p>
    </main>
  );
}
