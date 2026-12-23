import Link from "next/link";
import AccountMenu from "./AccountMenu";
import Logo from "./Logo";

/** Header and footer around every page except embeds. */
export default function SiteFrame({ children }: { children: React.ReactNode }) {
  const link = "text-muted hover:text-ink hover:underline";
  return (
    <>
      <a href="#main" className="btn sr-only z-50 focus:not-sr-only focus:absolute focus:m-2">
        Skip to content
      </a>
      <header className="border-b border-line bg-surface print:hidden">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
          <Link href="/" className="me-auto flex items-center gap-2 text-base font-bold">
            <Logo /> StepCast
          </Link>
          <Link href="/example" className={`${link} hidden sm:inline`}>
            Example
          </Link>
          <Link href="/library" className={link}>
            My guides
          </Link>
          <AccountMenu />
          <Link href="/studio" className="btn-primary">
            New guide
          </Link>
        </nav>
      </header>
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <footer className="mt-16 border-t border-line print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-8 text-sm">
          <span className="me-auto text-muted">StepCast. Show it once, share the guide.</span>
          <Link href="/privacy" className={link}>
            Privacy
          </Link>
          <Link href="/terms" className={link}>
            Terms
          </Link>
          <a href="https://github.com/Mani7527/stepcast" className={link}>
            Source code
          </a>
        </div>
      </footer>
    </>
  );
}
