import { date } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { getI18n } from "@/lib/i18n/server";

interface Section {
  title: string;
  text?: readonly string[];
  list?: readonly string[];
}

/** Where the words marked with <gemini> and <issues> lead. */
const LINKS = {
  gemini: (words: string) => <a href="https://ai.google.dev/gemini-api/terms">{words}</a>,
  issues: (words: string) => <a href="https://github.com/Mani7527/stepcast/issues">{words}</a>,
};

/** Plain long-form page: a title and sections of text. */
export default async function Prose({ title, updated, sections }: { title: string; updated: string; sections: readonly Section[] }) {
  const { lang, pages } = await getI18n();
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight max-[22rem]:text-[1.75rem]">{title}</h1>
      <p className="mt-2 text-sm text-faint">
        {rich(pages.updated, { date: <time dateTime={updated}>{date(lang, updated, "long", "UTC")}</time> })}
      </p>
      {sections.map((s) => (
        <section key={s.title} className="mt-8">
          <h2 className="text-xl font-bold">{s.title}</h2>
          <div className="mt-2 space-y-3 text-muted [&_a]:text-brand [&_a]:underline [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:ps-5">
            {s.text?.map((p) => <p key={p}>{rich(p, LINKS)}</p>)}
            {s.list && (
              <ul>
                {s.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
