import { inlineMd } from "@/lib/format";
import type { Guide } from "@/lib/types";
import { cleanHighlight } from "@/lib/validate";

/** Read-only rendering of a guide (share page + preview). */
export default function GuideView({ guide }: { guide: Guide }) {
  return (
    <article className="mx-auto w-full max-w-3xl wrap-anywhere">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl">{guide.title}</h1>
      {guide.summary && (
        <p className="mt-2 text-lg text-zinc-600" dangerouslySetInnerHTML={{ __html: inlineMd(guide.summary) }} />
      )}
      <p className="mt-3 text-sm text-zinc-400">
        {guide.steps.length} steps
        {guide.createdAt ? ` · ${new Date(guide.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}` : ""}
      </p>

      <ol className="mt-10 space-y-12">
        {guide.steps.map((s, i) => (
          <li key={s.id} className="break-inside-avoid">
            <h2 className="flex items-start gap-3 text-lg font-semibold text-zinc-900">
              <span className="mt-0.5 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-indigo-600 text-sm text-white">
                {i + 1}
              </span>
              <span className="min-w-0" dangerouslySetInnerHTML={{ __html: inlineMd(s.title) }} />
            </h2>
            <p
              className="mt-2 pl-10 text-zinc-700 [&_code]:rounded [&_code]:bg-zinc-100 [&_code]:px-1"
              dangerouslySetInnerHTML={{ __html: inlineMd(s.description) }}
            />
            {s.tip && (
              <p
                className="mt-3 ml-10 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"
                dangerouslySetInnerHTML={{ __html: "💡 " + inlineMd(s.tip) }}
              />
            )}
            {s.image && (
              <div className="relative mt-4 overflow-hidden rounded-xl border border-zinc-200 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.image} alt={`Step ${i + 1}`} className="block w-full" />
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
export function Highlight({ at }: { at: unknown }) {
  const h = cleanHighlight(at);
  if (!h) return null;
  return (
    <span
      className="pointer-events-none absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-rose-500 shadow-[0_0_0_6px_rgba(244,63,94,0.25)]"
      style={{ left: `${h.x}%`, top: `${h.y}%` }}
    />
  );
}
