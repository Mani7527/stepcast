import type { Metadata } from "next";
import Link from "@/components/Link";
import Player from "@/components/Player";
import { count } from "@/lib/i18n/format";
import { languageVersions } from "@/lib/i18n/seo";
import { getI18n } from "@/lib/i18n/server";
import { LANGUAGES } from "@/lib/languages";
import { sampleGuide } from "@/lib/sample";

export const generateMetadata = async (): Promise<Metadata> => ({ alternates: languageVersions((await getI18n()).lang, "/") });

export default async function Home() {
  const { lang, pages } = await getI18n();
  const t = pages.home;
  return (
    <div className="mx-auto w-full max-w-6xl px-4">
      <section className="grid grid-cols-1 items-center gap-10 py-12 lg:grid-cols-[5fr_7fr] lg:py-20">
        <div>
          <h1 className="text-5xl leading-hero font-extrabold tracking-tight sm:text-6xl">{t.title}</h1>
          <p className="mt-6 max-w-lg text-lg text-muted">{t.intro}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/studio" className="btn-primary px-5 py-3 text-base">
              {t.record}
            </Link>
            <Link href="/example" className="btn px-5 py-3 text-base">
              {t.example}
            </Link>
          </div>
          <p className="mt-4 text-sm text-faint">{t.free}</p>
        </div>
        <Player guide={sampleGuide(lang, pages.sample)} />
      </section>

      <section className="border-t border-line py-14">
        <h2 className="max-w-2xl text-3xl font-bold tracking-tight">{t.abilitiesTitle}</h2>
        <dl className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {t.abilities.map(({ title, text }) => (
            <div key={title}>
              <dt className="text-lg font-bold">{title}</dt>
              <dd className="mt-1 max-w-prose text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-line py-14 lg:grid lg:grid-cols-[5fr_7fr] lg:gap-10">
        <h2 className="text-3xl font-bold tracking-tight">{t.languagesTitle}</h2>
        <div>
          <p className="mt-4 text-muted lg:mt-0">{count(lang, t.languages, LANGUAGES.length)}</p>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-lg">
            {LANGUAGES.map((l) => (
              <li key={l.code} lang={l.code} dir={l.rtl ? "rtl" : "ltr"}>
                {l.native}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-line py-14 lg:grid lg:grid-cols-[5fr_7fr] lg:gap-10">
        <h2 className="text-3xl font-bold tracking-tight">{t.outputsTitle}</h2>
        <dl className="mt-6 divide-y divide-line lg:mt-0">
          {t.outputs.map(({ title, text }) => (
            <div key={title} className="py-4 first:pt-0 sm:grid sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-bold">{title}</dt>
              <dd className="text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl bg-brand px-6 py-12 text-on-brand sm:px-12">
        <h2 className="text-3xl font-bold tracking-tight">{t.closingTitle}</h2>
        <p className="mt-2 max-w-xl">{t.closing}</p>
        <Link href="/studio" className="btn mt-6 px-5 py-3 text-base wrap-anywhere">
          {t.record}
        </Link>
      </section>
    </div>
  );
}
