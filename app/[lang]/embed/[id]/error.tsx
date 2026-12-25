"use client";

import { useI18n } from "@/components/I18n";

/** The guide can't be loaded right now (e.g. the database is briefly unreachable). */
export default function EmbedError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { t } = useI18n();
  return (
    <main className="grid h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-xl font-bold">{t.guide.failed}</h1>
        <button onClick={() => retry()} className="btn-primary mt-4">
          {t.common.tryAgain}
        </button>
      </div>
    </main>
  );
}
