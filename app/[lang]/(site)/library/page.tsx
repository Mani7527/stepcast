import type { Metadata } from "next";
import Library from "@/components/Library";
import { getI18n } from "@/lib/i18n/server";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getI18n()).ui.common.myGuides,
  robots: { index: false },
});

export default function LibraryPage() {
  return <Library />;
}
