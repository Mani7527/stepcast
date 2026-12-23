import { inlineMd } from "@/lib/format";
import { langProps } from "@/lib/languages";
import type { Guide } from "@/lib/types";
import { cleanHighlight } from "@/lib/validate";

/** Read-only rendering of a guide (share page + preview). */
export default function GuideView({ guide }: { guide: Guide }) {
  const date = guide.updatedAt ?? guide.createdAt;
  return (
    <article {...langProps(guide.lang)} className="mx-auto w-full max-w-3xl wrap-anywhere">
      <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">{guide.title}</h1>
      {guide.summary && (
        <p className="mt-3 text-lg text-muted" dangerouslySetInnerHTML={{ __html: inlineMd(guide.summary) }} />
      )}
      <p lang="en" dir="ltr" className="mt-3 text-sm text-faint rtl:text-right">
        {guide.steps.length} {guide.steps.length === 1 ? "step" : "steps"}
        {date && (
          <>
            , {guide.updatedAt ? "updated" : "published"}{" "}
            <time dateTime={date}>
              {new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
            </time>
          </>
        )}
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
              className="mt-2 ps-10 text-ink/90 [&_code]:rounded [&_code]:bg-sunken [&_code]:px-1"
              dangerouslySetInnerHTML={{ __html: inlineMd(s.description) }}
            />
            {s.tip && (
              <p
                className="ms-10 mt-3 rounded-lg bg-tip px-3 py-2 text-sm text-tip-ink"
                dangerouslySetInnerHTML={{ __html: "💡 " + inlineMd(s.tip) }}
              />
            )}
            {s.image && (
              <div className="relative mt-4 overflow-hidden rounded-lg border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.image} alt={`Screenshot for step ${i + 1}`} loading={i > 1 ? "lazy" : undefined} className="block w-full" />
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
      className={`pointer-events-none absolute aspect-square w-[clamp(1.6rem,7%,3rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#e8412f] shadow-[0_0_0_6px_rgba(232,65,47,0.25)] ${animate ? "animate-ring" : ""}`}
      style={{ left: `${h.x}%`, top: `${h.y}%`, ...(animate ? { transform: "translate(-50%,-50%)", translate: "none" } : {}) }}
    />
  );
}
