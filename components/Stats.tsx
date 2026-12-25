import { fill, number, percent } from "@/lib/i18n/format";
import type { GuideStats } from "@/lib/types";
import { useI18n } from "./I18n";

/** How often a guide was viewed, and what its readers answered. */
export default function Stats({ views, helpful, unhelpful }: GuideStats) {
  const { lang, t } = useI18n();
  const answers = helpful + unhelpful;
  return (
    <dl className="flex gap-5 text-sm tabular-nums">
      <div>
        <dt className="text-faint">{t.library.views}</dt>
        <dd className="font-bold">{number(lang, views)}</dd>
      </div>
      <div>
        <dt className="text-faint">{t.library.helpful}</dt>
        <dd className="font-bold">
          {answers === 0 ? t.library.noAnswers : fill(t.library.share, { percent: percent(lang, helpful / answers), n: number(lang, answers) })}
        </dd>
      </div>
    </dl>
  );
}
