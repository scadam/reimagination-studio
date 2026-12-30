import { compute, normaliseCase } from '../case';
import { count, kpi } from '../case/explain';
import type { Locale } from '../i18n/locales';
import type { T } from '../i18n/translate';
import type { DemoKit, Workshop } from '../model';
import { wholeSentences } from '../text-fit';

/** One account of the work, shared by Demo, the speaker notes and the Cowork plugin. */
export function meetingStory(w: Workshop, kit: DemoKit, t: T, locale: Locale) {
  const first = kit.steps[0];
  const plan = w.suggestions.find((s) => s.name === first?.skill) ?? w.suggestions[0];
  const c = w.case && normaliseCase(w.case, t);
  const computed = c && compute(c);
  const fmt = { t, locale, currency: c?.currency ?? '' };
  const metric = computed?.headline;
  const perRun = computed?.profiles.find((p) => p.key === 'team')?.creditsPerRun;
  const runs = c?.cost.runsPerItem.value;
  const perItem = perRun && runs != null && runs > 0 ? { low: perRun.low * runs, high: perRun.high * runs } : undefined;
  const volume = perItem && (perItem.low === perItem.high ? count(perItem.low, fmt) : `${count(perItem.low, fmt)}–${count(perItem.high, fmt)}`);
  const work = Array.isArray(kit.film.steps) ? kit.film.steps.filter((s): s is string => typeof s === 'string') : [];
  const story = kit.meeting ?? {
    why: w.brief?.outcome || c?.headline || wholeSentences(kit.premise, 190) || kit.title,
    method: plan?.why || work.slice(0, 3).join(' · ') || plan?.job || first?.title || kit.title,
    result: first?.shows || kit.title,
    decision: typeof kit.film.decide_line === 'string' ? kit.film.decide_line : first?.value ?? '',
  };
  return {
    ...story, role: kit.persona, prompt: first?.prompt, inputs: first?.documents ?? [],
    ...(plan?.routine ? { routine: plan.routine } : {}),
    ...(metric ? { measure: metric.name, baseline: kpi(metric.baseline.value, metric.unit, fmt), target: kpi(metric.target.value, metric.unit, fmt) } : {}),
    ...(volume && c?.work.item ? { estimated_credits: t('seller.credits', { range: volume, item: c.work.item }) } : {}),
    pilot_question: t('seller.pilot'),
  };
}
