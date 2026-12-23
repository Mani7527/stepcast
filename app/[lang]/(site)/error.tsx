"use client";

import { useI18n } from "@/components/I18n";

/** Shown under the header when a page crashes. A guide that can't be loaded has its own (g/[id]/error.tsx). */
export default function PageError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{t.errors.unknown}</h1>
      <button onClick={() => retry()} className="btn-primary mt-6">
        {t.common.tryAgain}
      </button>
    </div>
  );
}
