import type { Metadata } from "next";
import Link from "@/components/Link";
import { getI18n } from "@/lib/i18n/server";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getI18n()).pages.guide.notFoundTitle });

// Shown when a share link points at a guide that doesn't exist (mistyped, or deleted by its owner).
export default async function GuideNotFound() {
  const t = (await getI18n()).pages.guide;
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight">{t.notFound}</h1>
      <p className="mt-3 text-muted">{t.notFoundText}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/studio" className="btn-primary">
          {t.make}
        </Link>
        <Link href="/" className="btn">
          {t.what}
        </Link>
      </div>
    </div>
  );
}
