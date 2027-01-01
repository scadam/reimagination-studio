import { describe, expect, it } from 'vitest';
import type { UsageEvent } from './events';
import { nameKey } from './names';
import type { DiagnosisCounts, Facts } from './portfolio';
import { emptyRegistry, type ModelVerdict, type Registry } from './registry';
import { buildReport } from './report';

const NOW = Date.parse('2026-10-24T12:00:00.000Z');
const ago = (days: number, minutes = 0) => new Date(NOW - days * 86_400_000 + minutes * 60_000).toISOString();
const day = (days: number) => ago(days).slice(0, 10);

const skill = (name: string, target: Facts['skills'][number]['target']): Facts['skills'][number] => ({ name, title: name, target, version: 1, updatedAt: ago(5), errors: 0 });
const dx = (problems: number, firm: number): DiagnosisCounts => ({ problems, kinds: {}, redesign: {}, firm, open: 0, controls: 0, human: 0 });
const facts = (id: string, over: Partial<Facts>): Facts => ({
  id, owner: 'p1', customerId: `c_${id}`, customer: 'Larkfield Group', process: 'Board papers', name: 'Workshop', sample: false,
  createdAt: ago(60), customerCreatedAt: ago(60), updatedAt: ago(2), files: 0, notes: false, refined: false, skills: [], servers: [], plugin: false, deck: false,
  planned: { total: 0, workiq: 0, mcp: 0 }, goals: { revenue: false, cost: false, risk: false }, ...over,
});

const FACTS: Facts[] = [
  // Larkfield, worked on now: analysed on the organisation's own evidence, with a Cowork, an Autopilot and an Office app skill, and a pipeline partly written.
  facts('w1', {
    analysedAt: ago(3), files: 4, refined: true, diagnosis: dx(5, 3), skills: [skill('triage', 'cowork'), skill('nightly', 'autopilot'), skill('sheet', 'app')],
    pipeline: { records: 3, written: 2, revenue: 120_000, writtenRevenue: 120_000 },
  }),
  // Thornbury, worked on now: personalised from a library scenario, whose reference scenario is its only evidence.
  facts('w2', {
    owner: 'p2', customer: 'Thornbury', analysedAt: ago(40), files: 1, reference: 1, scenario: 'supplier-onboarding', diagnosis: dx(2, 0), skills: [skill('onboard', 'cowork')],
    pipeline: { records: 2, written: 0, revenue: 50_000, writtenRevenue: 0 },
  }),
  // Thornbury again, last touched long ago, with a library reference scenario among its evidence: it counts in all only.
  facts('w3', {
    owner: 'p2', customer: 'Thornbury', process: 'Claims', createdAt: ago(150), customerCreatedAt: ago(150), updatedAt: ago(100), files: 2, reference: 1,
    skills: [skill('a', 'cowork'), skill('b', 'cowork')], pipeline: { records: 1, written: 1, revenue: 10_000, writtenRevenue: 10_000 },
  }),
  // A demo organisation and the sample never count.
  facts('w4', {
    owner: 'p3', customer: 'Contoso', analysedAt: ago(3), files: 3, plugin: true, diagnosis: dx(4, 4), skills: [skill('demo', 'cowork')],
    pipeline: { records: 5, written: 5, revenue: 900_000, writtenRevenue: 900_000 },
  }),
  facts('w5', { customer: 'Adventure Works', sample: true, skills: [skill('sample', 'cowork')], plugin: true }),
];
const real: ModelVerdict = { kind: 'real', confidence: 'high', reason: 'A listed UK bank', sector: 'Financial services', at: ago(1), model: 'm' };
const REGISTRY: Registry = { ...emptyRegistry(), verdicts: { [nameKey('Larkfield Group')]: real, [nameKey('Thornbury')]: real } };

const ev = (a: string, at: string, over: Partial<UsageEvent> = {}): UsageEvent => ({ t: at, u: 'p1', e: 'ann@contoso.com', n: 'Ann', a, ...over });
const bob = { u: 'p2', e: 'bob@contoso.com', n: 'Bob' };
const cara = { u: 'p3', e: 'cara@contoso.com', n: 'Cara' };
const EVENTS: UsageEvent[] = [
  // Before the period, and in the period before.
  ev('export.cmr-app', ago(45), { w: 'w1' }),
  ev('export.film', ago(45), { w: 'w1' }),
  ev('connector.call', ago(40), bob),
  // In the period.
  ev('evidence.upload', ago(20), { w: 'w4', ...cara }),
  ev('case.edit', ago(10), { w: 'w2', ...bob }),
  ev('export.studio', ago(5), { w: 'w1' }),
  ev('export.studio', ago(5), { w: 'w4', ...cara }),
  ev('export.deck', ago(4), { w: 'w1' }),
  ev('export.deck', ago(4), { w: 'w4', ...cara }),
  ev('run.analyse', ago(3), { w: 'w1', ok: true }),
  ev('export.cmr-app', ago(3), { w: 'w2', ...bob }),
  // Demonstrations: two calls ten minutes apart are one, a call two days later another; a demo organisation's is not counted.
  ev('mcp.call', ago(3), { w: 'w1' }),
  ev('mcp.call', ago(3, 10), { w: 'w1' }),
  ev('mcp.call', ago(1), { w: 'w1' }),
  ev('mcp.call', ago(2), { w: 'w4', ...cara }),
  // Films and decks handed over: the film saved, the film Cowork made downloaded; a deck downloaded is not a film.
  ev('export.film', ago(2), { w: 'w1' }),
  ev('files.download', ago(2), { w: 'w2', d: 'video', ...bob }),
  ev('files.download', ago(2), { w: 'w1', d: 'presentation' }),
  ev('export.film', ago(2), { w: 'w4', ...cara }),
  // Through Cowork: Ann and Cara now, Bob in the period before; a visit is not use.
  ev('connector.call', ago(2), cara),
  ev('connector.call', ago(1)),
  ev('visit', ago(1), { u: 'p4', e: 'dan@contoso.com', n: 'Dan' }),
  // Cowork checking on a run or on the Studio, and the service owners' own work, are nobody's use of the Studio.
  ev('connector.call', ago(1), { u: 'p4', e: 'dan@contoso.com', n: 'Dan', d: 'get_job · cowork' }),
  ev('connector.call', ago(1, 5), { d: 'list_jobs' }),
  ev('connector.call', ago(2), { u: 'p5', e: 'olga@contoso.com', n: 'Olga', d: 'get_usage_report · cowork' }),
  ev('admin.inspect', ago(2), { u: 'p5', e: 'olga@contoso.com', n: 'Olga', w: 'w1' }),
  ev('library.promote', ago(3), { u: 'p5', e: 'olga@contoso.com', n: 'Olga' }),
].sort((a, b) => a.t.localeCompare(b.t));

const report = (days = 30) => buildReport({ events: EVENTS, facts: FACTS, registry: REGISTRY, now: NOW, days });

describe('what the Studio brings Microsoft', () => {
  it('counts the people using it and those through Cowork, never Cowork\'s polling or the service owners\' own work', () => {
    const r = report();
    expect(r.impact.people).toEqual({ active: { now: 3, prev: 2 }, building: 2 });
    expect(r.impact.cowork).toEqual({ now: 2, prev: 1 });
  });

  it('leaves Cowork\'s polling out of the recent activity', () => {
    const details = report().recent.filter((e) => e.action === 'connector.call').map((e) => e.detail ?? '');
    expect(details).toContain('get_usage_report · cowork');
    expect(details.filter((d) => /^(get_job|list_jobs)/.test(d))).toEqual([]);
  });

  it('sums the CRM pipeline of every real workshop, however long ago, and none of a demo organisation', () => {
    expect(report().impact.pipeline).toEqual({ workshops: 3, records: 6, written: 3, revenue: 180_000, writtenRevenue: 130_000 });
  });

  it('follows people, people through Cowork and real organisations week by week, or day by day over a week', () => {
    const weeks = report().impact.trend;
    expect(weeks.step).toBe('week');
    expect(weeks.steps.map(({ active, cowork, customers }) => [active, cowork, customers])).toEqual([[0, 0, 0], [1, 0, 0], [1, 0, 1], [3, 2, 2]]);
    expect([weeks.steps[0].from, weeks.steps[0].to, weeks.steps[3].to]).toEqual([day(27), day(21), day(0)]);

    const days = report(7).impact.trend;
    expect(days.step).toBe('day');
    expect(days.steps).toHaveLength(7);
    expect(days.steps[6]).toEqual({ from: day(0), to: day(0), active: 0, cowork: 0, customers: 0 });
    expect(days.steps[5]).toMatchObject({ from: day(1), active: 1, cowork: 1, customers: 0 });
    expect(days.steps[4]).toMatchObject({ from: day(2), active: 3, cowork: 1, customers: 2 });
  });
});

describe('what colleagues add to the scenarios', () => {
  it('counts the Cowork skills made for real organisations in all, and the people who made them', () => {
    expect(report().impact.skills).toEqual({ total: 4, people: 2 });
    // The same in any period.
    expect(report(7).impact.skills).toEqual({ total: 4, people: 2 });
  });

  it('counts the real workshops started from the library, by a scenario or a reference scenario', () => {
    expect(report().impact.library).toEqual({ started: 2, workshops: 3 });
  });

  it('gives each colleague with a real organisation their organisations and skills, by their name in the log', () => {
    expect(report().impact.contributors).toEqual([
      { owner: 'p2', name: 'Bob', email: 'bob@contoso.com', customers: 1, skills: 3 },
      { owner: 'p1', name: 'Ann', email: 'ann@contoso.com', customers: 1, skills: 1 },
    ]);
  });
});

describe('what organisations discover and see', () => {
  it('counts the real workshops worked on in the period that were analysed, their own evidence and the problems found', () => {
    expect(report().impact.discovery).toEqual({ analysed: 2, own: 1, problems: 7, firm: 3 });
  });

  it('counts the demonstrations, and the films and decks handed over, for real organisations in the period', () => {
    expect(report().impact.demos).toEqual({ sessions: 2, films: 2, decks: 1 });
  });

  it('says which products real organisations worked on in the period were shown', () => {
    expect(report().impact.products).toEqual({ cowork: 2, studio: 1, autopilot: 1, code: 1 });
  });

  it('says how far each real organisation worked on in the period got', () => {
    const { journey } = report().impact;
    expect(journey.base).toBe(2);
    expect(journey.stages.map((s) => [s.stage, s.count])).toEqual([['started', 2], ['evidence', 2], ['analysed', 2], ['refined', 2], ['built', 2], ['shared', 1]]);
  });
});
