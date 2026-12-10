"use client";

import Link from "next/link";

/** Shown when a guide can't be loaded right now (e.g. the database is briefly unreachable). */
export default function GuideError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Couldn&apos;t load this guide</h1>
      <p className="mt-2 text-zinc-600">Something went wrong on our side. Please try again in a moment.</p>
      <div className="mt-6 flex justify-center gap-3">
        <button
          onClick={() => retry()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Try again
        </button>
        <Link href="/" className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-50">
          Home
        </Link>
      </div>
    </div>
  );
}
