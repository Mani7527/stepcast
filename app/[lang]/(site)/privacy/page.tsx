import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { languageVersions } from "@/lib/i18n/seo";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, pages } = await getI18n();
  const { title, description } = pages.privacy;
  return { title, description, alternates: languageVersions(lang, "/privacy") };
}

export default async function Privacy() {
  const { title, sections } = (await getI18n()).pages.privacy;
  return <Prose title={title} updated="2026-12-23" sections={sections} />;
}
