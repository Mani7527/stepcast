import Link from "next/link";
import SiteFrame from "@/components/SiteFrame";

export default function NotFound() {
  return (
    <SiteFrame>
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-3 text-muted">There&apos;s nothing at this address.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn">
          Go to the home page
        </Link>
        <Link href="/studio" className="btn-primary">
          Record a guide
        </Link>
      </div>
    </div>
    </SiteFrame>
  );
}
