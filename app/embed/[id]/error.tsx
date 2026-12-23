"use client";

/** The guide can't be loaded right now (e.g. the database is briefly unreachable). */
export default function EmbedError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="grid h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-xl font-bold">Couldn&apos;t load this guide</h1>
        <button onClick={() => retry()} className="btn-primary mt-4">
          Try again
        </button>
      </div>
    </main>
  );
}
