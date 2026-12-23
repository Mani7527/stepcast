import Link from "next/link";

// Shown when a share link points at a guide that doesn't exist (mistyped, or deleted by its owner).
export default function GuideNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight">This guide isn&apos;t here</h1>
      <p className="mt-3 text-muted">The link may be mistyped, or the person who published it has deleted it.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/studio" className="btn-primary">
          Make your own guide
        </Link>
        <Link href="/" className="btn">
          What is StepCast?
        </Link>
      </div>
    </div>
  );
}
