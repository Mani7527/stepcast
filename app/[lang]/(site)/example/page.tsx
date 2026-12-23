import type { Metadata } from "next";
import GuideView from "@/components/GuideView";
import ShareBar from "@/components/ShareBar";
import { languageVersions } from "@/lib/i18n/seo";
import { getI18n } from "@/lib/i18n/server";
import { sampleGuide } from "@/lib/sample";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, pages } = await getI18n();
  return { ...pages.example, alternates: languageVersions(lang, "/example") };
}

export default async function Example() {
  const { lang, dir, ui, pages } = await getI18n();
  const guide = sampleGuide(lang, pages.sample);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <div className="mb-10">
        <ShareBar guide={guide} />
      </div>
      <GuideView guide={guide} lang={lang} dir={dir} t={ui} />
    </div>
  );
}
