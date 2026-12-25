import type { Metadata } from "next";
import Studio from "@/components/Studio";
import { languageVersions } from "@/lib/i18n/seo";
import { getI18n } from "@/lib/i18n/server";
import { languageLabels } from "@/lib/languages";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, ui, pages } = await getI18n();
  return { title: ui.common.newGuide, description: pages.studio.description, alternates: languageVersions(lang, "/studio") };
}

export default async function StudioPage() {
  const { lang } = await getI18n();
  // Named here, not in the browser, whose own names can differ from the ones already in the page.
  return <Studio languages={languageLabels(lang)} />;
}
