import { inlineMd } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import type { English } from "@/lib/i18n/en";
import { count, date, fill } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { langProps } from "@/lib/languages";
import type { Guide } from "@/lib/types";
import { cleanHighlight } from "@/lib/validate";

/**
 * Read-only rendering of a guide (share page + preview). The guide keeps its own language and direction; the words
 * around it are in the site's. Those come as props, because this runs on the server as well as in the browser.
 */
export default function GuideView({ guide, lang, dir, t }: { guide: Guide; lang: Locale; dir: "ltr" | "rtl"; t: English["ui"] }) {
  const day = guide.updatedAt ?? guide.createdAt;
  const steps = count(lang, t.guide.steps, guide.steps.length);
  return (
    <article {...langProps(guide.lang)} className="mx-auto w-full max-w-3xl wrap-anywhere">
      <h1
        className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl"
        dangerouslySetInnerHTML={{ __html: inlineMd(guide.title) }}
      />
      {guide.summary && (
        <p className="mt-3 text-lg whitespace-pre-line text-muted" dangerouslySetInnerHTML={{ __html: inlineMd(guide.summary) }} />
      )}
      <p className="mt-3 text-sm text-faint">
        <bdi lang={lang} dir={dir}>
          {day
            ? rich(guide.updatedAt ? t.guide.updated : t.guide.published, {
                steps,
                date: <time dateTime={day}>{date(lang, day, "long")}</time>,
              })
            : steps}
        </bdi>
      </p>

      <ol className="mt-10 space-y-12">
        {guide.steps.map((s, i) => (
          <li key={s.id} id={`step-${i + 1}`} className="scroll-mt-6 break-inside-avoid">
            <h2 className="flex items-start gap-3 text-xl font-bold">
              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-brand text-sm text-on-brand">
                {i + 1}
              </span>
              <span className="min-w-0" dangerouslySetInnerHTML={{ __html: inlineMd(s.title) }} />
            </h2>
            <p
              className="mt-2 ps-10 whitespace-pre-line text-ink/90 [&_code]:rounded [&_code]:bg-sunken [&_code]:px-1"
              dangerouslySetInnerHTML={{ __html: inlineMd(s.description) }}
            />
            {s.tip && (
              <p
                className="ms-10 mt-3 rounded-lg bg-tip px-3 py-2 text-sm text-tip-ink"
                dangerouslySetInnerHTML={{ __html: "💡 " + inlineMd(s.tip) }}
              />
            )}
            {s.image && (
              <div className="relative mx-auto mt-4 w-fit max-w-full overflow-hidden rounded-lg border border-line">
                {/* A screenshot of a phone is limited by its height: on the page to the window, on paper to one sheet. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={s.image}
                  lang={lang}
                  alt={fill(t.common.screenshot, { n: i + 1 })}
                  loading={i > 1 ? "lazy" : undefined}
                  className="block max-h-[80svh] max-w-full print:max-h-[17cm]"
                />
                <Highlight at={s.highlight} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </article>
  );
}

/** Red ring over a screenshot. Coordinates are re-validated here so stored data can never inject CSS. */
export function Highlight({ at, animate = false }: { at: unknown; animate?: boolean }) {
  const h = cleanHighlight(at);
  if (!h) return null;
  return (
    <span
      className={`pointer-events-none absolute aspect-square w-[clamp(1.6rem,7%,3rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#e8412f] shadow-[0_0_0_6px_rgba(232,65,47,0.25)] forced-color-adjust-none ${animate ? "animate-ring" : ""}`}
      style={{ left: `${h.x}%`, top: `${h.y}%`, ...(animate ? { transform: "translate(-50%,-50%)", translate: "none" } : {}) }}
    />
  );
}
