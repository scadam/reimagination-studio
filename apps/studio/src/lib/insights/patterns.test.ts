import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DiagnosisCounts, Facts } from './portfolio';
import { nameKey } from './names';
import { diagnosisCounts } from './portfolio';
import { emptyRegistry, themeKey, type ModelVerdict, type Registry } from './registry';
import { buildReport, patternInputs } from './report';
import { resolveCommentary, type StoredCommentary } from './patterns';

// A commentary written before the Patterns tab was retired is read from a scratch store.
Object.assign(process.env, { STUDIO_DEMO: '1', STUDIO_DATA_DIR: mkdtempSync(path.join(tmpdir(), 'studio-patterns-')), STUDIO_ANALYTICS: 'off' });
delete process.env.STUDIO_STORAGE_ACCOUNT;

const NOW = Date.parse('2026-11-10T12:00:00.000Z');
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const real = (sector: ModelVerdict['sector']): ModelVerdict => ({ kind: 'real', confidence: 'high', reason: 'Listed company', sector, at: ago(1), model: 'm' });
const dx = (over: Partial<DiagnosisCounts> = {}): DiagnosisCounts => ({ problems: 3, kinds: { rework: 2, rekeying: 1 }, redesign: { prevent: 2, delegate: 1 }, firm: 2, open: 1, controls: 2, human: 1, ...over });
const facts = (id: string, customer: string, process: string, over: Partial<Facts> = {}): Facts => ({
  id, owner: 'p1', customerId: `c_${customer}`, customer, process, name: 'Workshop', sample: false, createdAt: ago(30), customerCreatedAt: ago(30), updatedAt: ago(2),
  files: 2, notes: false, refined: false, skills: [], servers: [], plugin: false, deck: false, planned: { total: 0, workiq: 0, mcp: 0 },
  goals: { revenue: false, cost: false, risk: false }, analysedAt: ago(3), ...over,
});
const skill = { name: 's', title: 'S', target: 'cowork' as const, version: 1, updatedAt: ago(1), errors: 0 };
const server = (system: string) => ({ system, kind: 'demo' as const, tools: 3, views: 1 });

const FACTS: Facts[] = [
  // Supplier due diligence, built for two banks: ready to package.
  facts('w1', 'Larkfield Group', 'Larkfield supplier onboarding', { owner: 'p1', currency: 'GBP', benefit: 400_000, roi: 3, payback: 2, skills: [skill], servers: [server('Coupa')], diagnosis: dx(), outcomes: { cash: 1, value: 1, kpi: 1, sized: 2, explained: 3 }, app: true }),
  facts('w2', 'Thornbury', 'Third-party due diligence', { owner: 'p2', currency: 'GBP', benefit: 600_000, roi: 5, payback: 1, skills: [skill], servers: [server('coupa (procurement suite)'), server('SAP S/4HANA - finance')], plugin: true, diagnosis: dx({ kinds: { rework: 1, waiting: 2 }, redesign: { remove: 1, prevent: 1 } }), outcomes: { cash: 0, value: 2, kpi: 1, sized: 1, explained: 1 } }),
  // Claims, seen with two insurers but built for one: emerging.
  facts('w3', 'Marlowe', 'Claims triage', { owner: 'p1', currency: 'GBP', benefit: 250_000, skills: [skill], diagnosis: dx({ kinds: { variation: 1 }, redesign: { delegate: 1 }, firm: 0, problems: 1, open: 0, controls: 0 }), outcomes: { cash: 0, value: 0, kpi: 2, sized: 0, explained: 0 } }),
  facts('w4', 'Ashcombe', 'Motor claims first notice', { owner: 'p3', analysedAt: undefined }),
  // One organisation, not sorted into a kind of work yet.
  facts('w5', 'Oakhurst', 'Something unusual', { owner: 'p2', currency: 'EUR', benefit: 90_000 }),
  // Not real work: a demo organisation, the sample, and one nobody has decided on.
  facts('w6', 'Contoso', 'Supplier onboarding', { skills: [skill] }),
  facts('w7', 'Adventure Works', 'Supplier onboarding', { sample: true }),
  facts('w8', 'Brightwave Logistics', 'Supplier onboarding', { skills: [skill] }),
];
const REGISTRY: Registry = {
  ...emptyRegistry(),
  verdicts: Object.fromEntries(([['Larkfield Group', 'Financial services'], ['Thornbury', 'Financial services'], ['Marlowe', 'Insurance'], ['Ashcombe', 'Insurance'], ['Oakhurst', 'Retail & consumer']] as const).map(([name, sector]) => [nameKey(name), real(sector)])),
  themes: {
    [themeKey('Larkfield Group', 'Larkfield supplier onboarding')]: { theme: 'Procurement & supply chain', at: ago(1) },
    [themeKey('Thornbury', 'Third-party due diligence')]: { theme: 'Procurement & supply chain', at: ago(1) },
    [themeKey('Marlowe', 'Claims triage')]: { theme: 'Customer service & operations', at: ago(1) },
    [themeKey('Ashcombe', 'Motor claims first notice')]: { theme: 'Customer service & operations', at: ago(1) },
  },
};
const report = (commentary?: StoredCommentary) => buildReport({ events: [], facts: FACTS, registry: REGISTRY, now: NOW, days: 30, commentary });

describe('patterns across organisations', () => {
  it('groups real work by kind of work and says what is ready to package', () => {
    const p = report().patterns;
    expect(p.scope).toEqual({ workshops: 5, analysed: 4, customers: 5, people: 3, kinds: 2, recurring: 2, ready: 1 });
    expect(p.kinds.map((k) => [k.theme, k.readiness, k.customers, k.workshops])).toEqual([
      ['Procurement & supply chain', 'package', 2, 2], ['Customer service & operations', 'emerging', 2, 2], ['', 'single', 1, 1],
    ]);
    const due = p.kinds[0];
    expect(due).toMatchObject({ analysed: 2, built: 2, shared: 1, currency: 'GBP', median: 500_000, cases: 2, roi: 4, skills: 2, sectors: ['Financial services'], people: 2 });
    // Seen in both workshops before once; the same system however it is written.
    expect(due.problems[0]).toEqual({ kind: 'rework', workshops: 2 });
    expect(due.redesign[0]).toEqual({ move: 'prevent', count: 3 });
    expect(due.systems).toEqual([{ name: 'Coupa', workshops: 2 }, { name: 'SAP S/4HANA', workshops: 1 }]);
    expect(due.items.map((i) => i.id)).toEqual(['w2', 'w1']);
    // Demo, sample and undecided work stays out of it.
    expect(JSON.stringify(p)).not.toMatch(/Contoso|Adventure Works|Brightwave/);
  });

  it('sums the value cases and the diagnoses of the real analysed work', () => {
    const { value, diagnosis } = report().patterns;
    expect(value).toMatchObject({ cases: 4, withMoney: 4, outcomes: { cash: 1, value: 3, kpi: 4 }, sized: 3, explained: 4, apps: 1 });
    expect(value.currencies[0]).toMatchObject({ currency: 'GBP', cases: 3, median: 400_000, low: 250_000, high: 600_000, roi: 4, payback: 1.5 });
    expect(value.currencies[1]).toMatchObject({ currency: 'EUR', cases: 1, median: 90_000 });
    expect(diagnosis).toMatchObject({ workshops: 3, problems: 7, firm: 4, open: 2, controls: 2, human: 3 });
    expect(diagnosis.kinds[0]).toEqual({ kind: 'rework', workshops: 2, problems: 3 });
    expect(diagnosis.redesign).toEqual([{ move: 'prevent', count: 3 }, { move: 'delegate', count: 2 }, { move: 'remove', count: 1 }]);
  });

  it('keeps of a diagnosis only its counts', () => {
    const counts = diagnosisCounts({
      outcome: 'Orders recovered on time', human: ['Approve the refund'], controls: ['Weekly on-time rate', 'Evaluation cases'],
      problems: [
        { id: 'p1', kind: 'rework', title: 'Packs come back twice', steps: [], evidence: { class: 'observed', text: 'Ticket log' }, redesign: 'prevent', change: 'Check first', outcomes: [] },
        { id: 'p2', kind: 'waiting', title: 'Waits for stock', steps: [], evidence: { class: 'hypothesis', text: 'Likely' }, redesign: 'delegate', change: 'Agent checks', outcomes: [], question: 'How long?' },
      ],
    });
    expect(counts).toEqual({ problems: 2, kinds: { rework: 1, waiting: 1 }, redesign: { prevent: 1, delegate: 1 }, firm: 1, open: 1, controls: 2, human: 1 });
    expect(JSON.stringify(counts)).not.toMatch(/Packs|stock|Ticket|refund/);
    expect(diagnosisCounts(undefined)).toBeUndefined();
    expect(diagnosisCounts({ outcome: '', problems: [], human: [], controls: [] })).toBeUndefined();
  });
});

describe('the commentary for scaling', () => {
  const rows = patternInputs({ events: [], facts: FACTS, registry: REGISTRY });

  it('works each pattern\'s numbers out again from the workshops it names, as they are now', () => {
    const stored: StoredCommentary = {
      version: 1, at: ago(0), by: 'owner@contoso.com', model: 'm', read: 4, headline: 'Due diligence recurs.', findings: ['f'], gaps: [], actions: ['a'],
      patterns: [
        { name: 'Supplier due diligence', why: 'Recurs', reuse: 'Skills', readiness: 'package', ids: ['w1', 'w2', 'w6', 'gone'] },
        { name: 'Only demo work', why: 'x', reuse: 'y', readiness: 'watch', ids: ['w6', 'w7'] },
      ],
    };
    const c = report(stored).commentary!;
    expect(c.patterns).toHaveLength(1);
    expect(c.patterns[0]).toMatchObject({ name: 'Supplier due diligence', readiness: 'package', workshops: 2, customers: 2, built: 2, shared: 1, currency: 'GBP', median: 500_000, sectors: ['Financial services'] });
    expect(c).toMatchObject({ headline: 'Due diligence recurs.', findings: ['f'], actions: ['a'], read: 4 });
    expect(resolveCommentary(null, rows)).toBeNull();
  });

  it('reads the commentary a service owner last wrote, and none when there is none', async () => {
    const { readCommentary } = await import('./commentary');
    expect(await readCommentary()).toBeNull();
    const stored: StoredCommentary = {
      version: 1, at: ago(0), by: 'owner@contoso.com', model: 'm', read: 4, headline: 'Due diligence recurs.', findings: [], gaps: [], actions: [],
      patterns: [{ name: 'Procurement & supply chain', why: 'Recurs', reuse: 'Skills', readiness: 'package', ids: ['w2', 'w1'] }],
    };
    const { putJson } = await import('../store');
    await putJson('analytics/commentary.json', stored);
    expect(await readCommentary()).toEqual(stored);
    expect(report(stored).commentary?.patterns[0]).toMatchObject({ customers: 2, built: 2 });
  });
});
