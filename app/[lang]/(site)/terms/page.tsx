import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { languageVersions } from "@/lib/i18n/seo";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, pages } = await getI18n();
  const { title, description } = pages.terms;
  return { title, description, alternates: languageVersions(lang, "/terms") };
}

export default async function Terms() {
  const { title, sections } = (await getI18n()).pages.terms;
  return <Prose title={title} updated="2026-12-23" sections={sections} />;
}
