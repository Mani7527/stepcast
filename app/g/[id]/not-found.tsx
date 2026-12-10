import Link from "next/link";

// Shown when a share link points at a guide that doesn't exist (mistyped, or deleted by its owner).
export default function GuideNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-sm font-semibold text-indigo-600">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900">This guide isn&apos;t here</h1>
      <p className="mt-3 text-zinc-600">The link may be mistyped, or the person who published it has deleted it.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/studio" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">
          Make your own guide
        </Link>
        <Link href="/" className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-50">
          What is StepCast?
        </Link>
      </div>
    </div>
  );
}
