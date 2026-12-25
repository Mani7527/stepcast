import { getI18n } from "@/lib/i18n/server";
import AccountMenu from "./AccountMenu";
import LanguageMenu from "./LanguageMenu";
import Link from "./Link";
import Logo from "./Logo";

/** Header and footer around every page except embeds. */
export default async function SiteFrame({ children }: { children: React.ReactNode }) {
  const { ui, pages } = await getI18n();
  const link = "text-muted hover:text-ink hover:underline";
  return (
    <>
      <a href="#main" className="btn sr-only z-50 focus:not-sr-only focus:absolute focus:m-2">
        {pages.site.skip}
      </a>
      <header className="border-b border-line bg-surface print:hidden">
        <nav aria-label={pages.site.nav} className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-x-2.5 gap-y-2 px-4 py-3 text-sm sm:gap-x-5">
          {/* The name wraps below the logo, out of view, where a phone has no room for it. */}
          <div className="flex min-w-0 flex-1 basis-7">
            <Link href="/" className="flex h-7 min-w-0 flex-wrap items-center gap-x-2 overflow-hidden text-base font-bold">
              <Logo /> <span>StepCast</span>
            </Link>
          </div>
          {/* Loading it ahead of time would load its first screenshots too, on every page. */}
          <Link href="/example" prefetch={false} className={`${link} hidden sm:inline`}>
            {pages.site.example}
          </Link>
          <Link href="/library" className={link}>
            {ui.common.myGuides}
          </Link>
          <AccountMenu />
          <LanguageMenu />
          <Link href="/studio" className="btn-primary">
            {ui.common.newGuide}
          </Link>
        </nav>
      </header>
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <footer className="mt-16 border-t border-line print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-8 text-sm">
          <span className="me-auto text-muted">{pages.site.tagline}</span>
          <Link href="/privacy" className={link}>
            {pages.site.privacy}
          </Link>
          <Link href="/terms" className={link}>
            {pages.site.terms}
          </Link>
          <a href="https://github.com/Mani7527/stepcast" className={link}>
            {pages.site.source}
          </a>
        </div>
      </footer>
    </>
  );
}
