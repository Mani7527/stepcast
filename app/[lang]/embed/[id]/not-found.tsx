import type { Metadata } from "next";
import { getI18n } from "@/lib/i18n/server";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getI18n()).pages.guide.notFoundTitle });

/** Shown inside someone else's page, so no site header or links. */
export default async function EmbedNotFound() {
  const { pages } = await getI18n();
  return (
    <main className="grid h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-xl font-bold">{pages.guide.notFound}</h1>
        <p className="mt-2 text-muted">{pages.embed.notFoundText}</p>
      </div>
    </main>
  );
}
