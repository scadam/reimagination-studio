import { compactMoney } from '@/lib/case';
import type { T } from '@/lib/i18n/translate';
import type { ActivityId, Insight, Report } from '@/lib/insights/types';
import { labels } from './format';

/** One insight in words. The server sends the id and the numbers; the language is the person's. */
export function insightText(t: T, locale: string, insight: Insight): string {
  const L = labels(t);
  const v = insight.vars;
  const num = (key: string) => Number(v[key]);
  switch (insight.id) {
    case 'customers': return t('admin.insight.customers', { count: num('count'), days: num('days'), new: num('new') });
    case 'momentum': return t(v.direction === 'up' ? 'admin.insight.momentumUp' : 'admin.insight.momentumDown', { percent: num('percent'), days: num('days') });
    case 'value': {
      const text = t('admin.insight.value', { amount: compactMoney(num('amount'), String(v.currency), locale), count: num('cases') });
      return num('more') > 0 ? `${text} ${t('admin.insight.valueMore', { count: num('more') })}` : text;
    }
    case 'handoffs': return t('admin.insight.handoffs', { count: num('count'), days: num('days') });
    case 'deepest': return t('admin.insight.deepest', { customer: String(v.customer), process: String(v.process), stage: L.stage(String(v.stage)) });
    case 'demos': return t('admin.insight.demos', { count: num('sessions'), calls: num('calls'), customers: num('customers') });
    case 'newcomers': return t('admin.insight.newcomers', { count: num('count'), active: num('active') });
    case 'theme': return t('admin.insight.theme', { theme: String(v.theme), count: num('count') });
    case 'sector': return t('admin.insight.sector', { sector: String(v.sector), count: num('count') });
    case 'system': return t('admin.insight.system', { system: String(v.system), count: num('count') });
    case 'grounded': return t('admin.insight.grounded', { percent: num('percent') });
    case 'demoShare': return t('admin.insight.demoShare', { percent: num('percent'), days: num('days') });
    case 'stalled': return t('admin.insight.stalled', { count: num('count'), days: num('days') });
    case 'review': return t('admin.insight.review', { count: num('count') });
    case 'reliability': return t('admin.insight.reliability', { percent: num('percent'), minutes: num('minutes') });
  }
}

/** The report as a few lines of text, to paste into an email or a slide for the leadership team. */
export function summaryText(t: T, locale: string, r: Report): string {
  const real = (id: ActivityId) => r.activity[id].now.real;
  const reached = (stage: string) => r.funnel.stages.find((s) => s.stage === stage)?.count ?? 0;
  const lines = [
    t('admin.summary.title', { days: r.days, date: new Date(r.generatedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) }),
    '',
    `• ${t('admin.summary.people', { count: r.people.building.now, active: r.people.active.now })}`,
    `• ${t('admin.summary.customers', { count: r.customers.touched, new: r.customers.new.now, workshops: r.workshops.touched })}`,
    `• ${t('admin.summary.reached', { base: r.funnel.base, analysed: reached('analysed'), refined: reached('refined'), built: reached('built'), shared: reached('shared') })}`,
    `• ${t('admin.summary.done', { analyses: real('analyses'), skills: real('skills'), servers: real('servers'), handoffs: real('handoffs') })}`,
    ...r.value.currencies.slice(0, 3).map((c) => `• ${t('admin.summary.value', { amount: compactMoney(c.benefit, c.currency, locale), count: c.cases })}`),
  ];
  if (r.insights.length) lines.push('', t('admin.summary.highlights'), ...r.insights.map((i) => `• ${insightText(t, locale, i)}`));
  lines.push('', t('admin.summary.note'));
  return lines.join('\n');
}
