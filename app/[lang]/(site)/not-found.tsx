import type { Metadata } from "next";
import Link from "@/components/Link";
import { getI18n } from "@/lib/i18n/server";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getI18n()).pages.notFound.title });

export default async function NotFound() {
  const { pages } = await getI18n();
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight">{pages.notFound.title}</h1>
      <p className="mt-3 text-muted">{pages.notFound.text}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn">
          {pages.notFound.home}
        </Link>
        <Link href="/studio" className="btn-primary">
          {pages.home.record}
        </Link>
      </div>
    </div>
  );
}
