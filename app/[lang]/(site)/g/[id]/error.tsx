"use client";

import { useI18n } from "@/components/I18n";
import Link from "@/components/Link";

/** Shown when a guide can't be loaded right now (e.g. the database is briefly unreachable). */
export default function GuideError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{t.guide.failed}</h1>
      <p className="mt-2 text-muted">{t.guide.failedText}</p>
      <div className="mt-6 flex justify-center gap-3">
        <button
          onClick={() => retry()}
          className="btn-primary"
        >
          {t.common.tryAgain}
        </button>
        <Link href="/" className="btn">
          {t.guide.home}
        </Link>
      </div>
    </div>
  );
}
