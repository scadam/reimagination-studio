import type { T } from '../i18n/translate';
import type { Case, Figure, LegacyCase } from '../model';
import { evaluate } from './formula';

/** A case saved before outcomes: named drivers and formulas. */
export const isLegacy = (c: unknown): c is LegacyCase => Boolean(c && typeof c === 'object' && Array.isArray((c as LegacyCase).drivers));

/**
 * The earlier case read as an outcome case: the same figures with their provenance, nothing invented. Hours were
 * priced as money there; here they are only time. The person is told to analyse again to build the outcomes.
 */
export function fromLegacy(old: LegacyCase, t?: T): Omit<Case, 'cost' | 'riskAdjustment' | 'rampMonths'> & { cost: Partial<Case['cost']> } {
  const drivers = new Map(old.drivers.map((d) => [d.id, d]));
  const values = new Map<string, number | null>();
  const visiting = new Set<string>();
  const resolve = (id: string): number | null => {
    if (values.has(id)) return values.get(id)!;
    if (visiting.has(id)) return null;
    visiting.add(id);
    const d = drivers.get(id);
    let value: number | null = null;
    try { value = d?.formula?.trim() ? evaluate(d.formula, resolve) : d?.value ?? null; } catch { value = null; }
    visiting.delete(id);
    values.set(id, value);
    return value;
  };
  const fig = (id: string, scale = 1): Figure => {
    const d = drivers.get(id);
    const value = resolve(id);
    const source = [d?.source, d?.formula ? `= ${d.formula}` : ''].filter(Boolean).join(' ');
    return { value: value === null ? null : value * scale, basis: d?.basis ?? 'assumption', ...(source ? { source } : {}), ...(d?.quote ? { quote: d.quote } : {}) };
  };
  const item = old.outcome?.unit?.trim() || (t ? t('case.defaultItem') : 'item');
  const items = t ? t('case.legacy.items', { item }) : `${item}s`;
  const perMonth = fig('outcomes_per_month');
  const worth = fig('value_per_outcome');
  const valued = (worth.value ?? 0) > 0;
  return {
    version: 2,
    currency: old.currency,
    ...(old.headline ? { headline: old.headline } : {}),
    team: { role: '', owner: '', industry: '', constraint: 'none', note: '' },
    work: { item, items, perMonth, hoursToday: fig('baseline_minutes', 1 / 60), hoursWithAgent: fig('reviewer_minutes', 1 / 60), people: { value: null, basis: 'assumption' } },
    outcomes: [{
      id: 'o1',
      name: old.outcome?.name || (t ? t('case.defaultOutcome') : 'A successful outcome'),
      measure: t ? t('case.legacy.measure') : 'right first time',
      unit: '%', better: 'up',
      baseline: fig('today_success_rate'), target: fig('agent_success_rate'),
      kind: valued ? 'value' : 'kpi',
      ...(perMonth.value !== null ? { scale: { ...perMonth, value: perMonth.value * 12, label: t ? t('case.itemsAYear', { items }) : `${items} a year` } } : {}),
      ...(valued ? { worth: { ...worth, label: drivers.get('value_per_outcome')?.label || '' } } : {}),
      link: old.outcome?.definition ?? '',
      headline: true,
    }],
    cost: {
      pricePerCredit: fig('price_per_credit'),
      run: { low: fig('credits_per_run'), high: fig('credits_per_run') },
      runsPerItem: fig('runs_per_outcome'),
    },
    notes: [...(old.notes ?? []), t ? t('case.legacy.note') : 'Converted from the earlier cost model: analyse again to build the outcomes for the role.'],
    legacy: true,
  };
}
