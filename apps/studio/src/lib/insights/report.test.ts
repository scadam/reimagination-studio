import { describe, expect, it } from 'vitest';
import { categoryOf, type UsageEvent } from './events';
import type { Facts } from './portfolio';
import { emptyRegistry, resolve, type ModelVerdict, type Registry } from './registry';
import { buildReport, reachedOf } from './report';

const NOW = Date.parse('2026-10-24T12:00:00.000Z');
const ago = (days: number, hours = 0) => new Date(NOW - days * 86_400_000 - hours * 3_600_000).toISOString();

const facts = (id: string, over: Partial<Facts> = {}): Facts => ({
  id, owner: 'p1', customerId: `c_${id}`, customer: 'Larkfield Group', process: 'Board papers', name: 'Workshop', sample: false,
  createdAt: ago(20), customerCreatedAt: ago(20), updatedAt: ago(2), files: 0, notes: false, refined: false, skills: [], servers: [], plugin: false, deck: false,
  planned: { total: 0, workiq: 0, mcp: 0 }, goals: { revenue: false, cost: false, risk: false }, ...over,
});
const ev = (a: string, daysAgo: number, over: Partial<UsageEvent> = {}): UsageEvent => ({ t: ago(daysAgo), u: 'p1', e: 'ann@contoso.com', n: 'Ann', a, ...over });
const real = (name?: string, sector: ModelVerdict['sector'] = 'Financial services'): ModelVerdict => ({ kind: 'real', confidence: 'high', reason: 'A listed UK bank', ...(name ? { name } : {}), sector, at: ago(1), model: 'm' });
const registry = (over: Partial<Registry> = {}): Registry => ({ ...emptyRegistry(), verdicts: { larkfield: real('Larkfield Group') }, ...over });
const report = (over: { events?: UsageEvent[]; facts?: Facts[]; registry?: Registry; days?: number; unreadable?: number } = {}) =>
  buildReport({ events: over.events ?? [], facts: over.facts ?? [], registry: over.registry ?? registry(), now: NOW, days: over.days ?? 30, unreadable: over.unreadable });
const analysed = (id: string, over: Partial<Facts> = {}) => facts(id, { analysedAt: ago(3), files: 3, currency: 'GBP', benefit: 100_000, cost: 40_000, roi: 1.5, ...over });

describe('the stages a workshop has reached', () => {
  it('distinguishes a real, confirmed demo from activity, then follows pilot agreement and results', () => {
    const r = report({
      facts: [facts('a', { pilotAgreed: ago(4), pilotMeasured: true }), facts('b', { pilotAgreed: ago(20) }), facts('c', { sample: true })],
      events: [ev('demo.rehearsed', 10, { w: 'a' }), ev('demo.shown', 9, { w: 'a' }), ev('demo.shown', 7, { w: 'a' }),
        ev('demo.shown', 9, { w: 'b' }), ev('demo.shown', 9, { w: 'c' }), ev('export.plugin', 4, { w: 'b' })],
    });
    expect(r.impact.proof).toEqual({ rehearsed: 1, shown: 2, agreed: 1, measured: 1 });
  });
  it('reads them from the workshop and from the log', () => {
    expect(reachedOf(facts('w'), [])).toEqual(['started']);
    expect(reachedOf(facts('w', { files: 2 }), [])).toEqual(['started', 'evidence']);
    expect(reachedOf(facts('w', { notes: true }), [])).toEqual(['started', 'evidence']);
    expect(reachedOf(facts('w'), [ev('evidence.upload', 1, { w: 'w' })])).toEqual(['started', 'evidence']);
    expect(reachedOf(facts('w', { analysedAt: ago(1), refined: true }), [])).toEqual(['started', 'analysed', 'refined']);
    expect(reachedOf(facts('w'), [ev('run.analyse', 1, { w: 'w', ok: true }), ev('case.edit', 1, { w: 'w' })])).toEqual(['started', 'analysed', 'refined']);
    expect(reachedOf(facts('w'), [ev('run.analyse', 1, { w: 'w', ok: false })])).toEqual(['started']);
    expect(reachedOf(facts('w', { skills: [{ name: 's', title: 'S', target: 'cowork', version: 1, updatedAt: ago(1), errors: 0 }] }), [])).toEqual(['started', 'built']);
    expect(reachedOf(facts('w', { plugin: true }), [])).toEqual(['started', 'shared']);
    expect(reachedOf(facts('w'), [ev('export.factory', 1, { w: 'w' })])).toEqual(['started', 'shared']);
    expect(reachedOf(facts('w'), [ev('export.diagram-png', 1, { w: 'w' })])).toEqual(['started']);
  });
});

describe('whose work an organisation is', () => {
  it('goes by the owner, then the sample flag, then the name, then a model', () => {
    const r = registry({ decisions: { acmedental: { kind: 'real', at: ago(1), by: 'me' } } });
    expect(resolve('Anything', true, r).kind).toBe('sample');
    expect(resolve('Contoso Ltd', false, r)).toMatchObject({ kind: 'demo', by: 'name', reason: 'fictional' });
    expect(resolve('Larkfield', false, r)).toMatchObject({ kind: 'real', by: 'model', canonical: 'Larkfield Group', sector: 'Financial services' });
    expect(resolve('Brightwave Logistics', false, r)).toMatchObject({ kind: 'review', by: 'none' });
    expect(resolve('Test Valley Borough Council', false, r)).toMatchObject({ kind: 'review', reason: 'hint:test' });
    const decided = registry({ decisions: { 'contoso': { kind: 'real', at: ago(1), by: 'me' }, larkfield: { kind: 'demo', at: ago(1), by: 'me' } } });
    expect(resolve('Contoso', false, decided)).toMatchObject({ kind: 'real', by: 'manual' });
    expect(resolve('Larkfield', false, decided)).toMatchObject({ kind: 'demo', by: 'manual' });
  });

  it('leaves an organisation for a person when the model is unsure or only weakly sure', () => {
    const unsure: ModelVerdict = { kind: 'unsure', confidence: 'low', reason: 'Not a name I know', at: ago(1), model: 'm' };
    expect(resolve('Brightwave', false, registry({ verdicts: { brightwave: unsure } }))).toMatchObject({ kind: 'review', reason: 'Not a name I know' });
    expect(resolve('Brightwave', false, registry({ verdicts: { brightwave: { ...real(), confidence: 'low' } } })).kind).toBe('review');
    expect(resolve('Brightwave', false, registry({ verdicts: { brightwave: { ...real(), confidence: 'medium' } } })).kind).toBe('real');
  });
});

describe('organisations and workshops', () => {
  it('counts the organisations by kind and leaves the sample out of the work', () => {
    const r = report({ facts: [
      facts('w1'), facts('w2', { customer: 'Contoso', owner: 'p2' }), facts('w3', { customer: 'Brightwave Logistics', owner: 'p2' }),
      facts('w4', { customer: 'Adventure Works', sample: true }), facts('w5', { customer: 'Adventure Works', sample: true, customerId: 'c_w4' }),
    ] });
    expect(r.customers).toMatchObject({ real: 1, demo: 1, review: 1, sample: 1, touched: 1 });
    expect(r.data).toEqual({ events: 0, workshops: 3, partitions: 2 });
    expect(report({ unreadable: 2 }).data.unreadable).toBe(2);
    expect(report({ unreadable: 0 }).data).not.toHaveProperty('unreadable');
    expect(r.workshopRows.map((w) => w.id).sort()).toEqual(['w1', 'w2', 'w3']);
  });

  it('merges the spellings of one organisation, across people, into one', () => {
    const verdicts = { 'lfb larkfield': real('Larkfield Group'), larkfield: real('Larkfield Group') };
    const r = report({ registry: registry({ verdicts }), facts: [facts('a', { customer: 'Larkfield' }), facts('b', { customer: 'LFB Larkfield', owner: 'p2' }), facts('c', { customer: 'Oakhurst', owner: 'p2' })] });
    const nat = r.customerRows.find((c) => c.name === 'Larkfield Group')!;
    expect(r.customerRows).toHaveLength(2);
    expect(nat.workshops).toBe(2);
    expect(nat.aliases.sort()).toEqual(['LFB Larkfield', 'Larkfield']);
    expect(nat.nameKeys.sort()).toEqual(['larkfield', 'lfb larkfield']);
    expect(nat.kind).toBe('real');
    expect(r.customerRows.find((c) => c.name === 'Oakhurst')!.kind).toBe('review');
  });

  it('counts an organisation as new in the period it was first created, wherever it was created', () => {
    const r = report({ facts: [
      facts('a', { customerCreatedAt: ago(5) }), facts('b', { customer: 'Larkfield', customerCreatedAt: ago(50), owner: 'p2' }),
      facts('c', { customer: 'Netherby', customerCreatedAt: ago(5), owner: 'p3' }), facts('d', { customer: 'Oakhurst', customerCreatedAt: ago(100), owner: 'p3' }),
    ], registry: registry({ verdicts: { larkfield: real('Larkfield Group'), netherby: real('Netherby Group'), oakhurst: real('Oakhurst') } }) });
    // Larkfield was first created 50 days ago (in the period before), by someone else; Netherby 5 days ago; Oakhurst long ago.
    expect(r.customers.new).toEqual({ now: 1, prev: 1 });
    expect(r.customers.real).toBe(3);
  });
});

describe('what was done, and for whom', () => {
  const people = [facts('w1'), facts('w2', { customer: 'Contoso', owner: 'p2' })];

  it('splits the work by who it was for and sets it against the period before', () => {
    const r = report({ facts: people, events: [
      ev('run.analyse', 40, { w: 'w1', ok: true }), ev('run.analyse', 2, { w: 'w1', ok: true }), ev('run.analyse', 3, { w: 'w2', ok: true, u: 'p2', e: 'bo@contoso.com', n: 'Bo' }),
      ev('run.analyse', 4, { w: 'gone', ok: true }), ev('run.analyse', 5, { w: 'w1', ok: false }), ev('run.forge', 2, { w: 'w1', ok: true }), ev('evidence.upload', 6, { w: 'w1', k: 4 }),
      ev('export.plugin', 1, { w: 'w1' }), ev('export.deck', 1, { w: 'w1' }), ev('export.diagram-png', 1, { w: 'w1' }),
    ] });
    expect(r.activity.analyses.now).toEqual({ real: 1, demo: 1, open: 1 });
    expect(r.activity.analyses.prev).toEqual({ real: 1, demo: 0, open: 0 });
    expect(r.activity.failures.now.real).toBe(1);
    expect(r.activity.skills.now.real).toBe(1);
    expect(r.activity.uploads.now.real).toBe(4);
    expect(r.activity.handoffs.now.real).toBe(1);
    expect(r.activity.decks.now.real).toBe(1);
  });

  it('counts work on the built-in sample as demonstration work, and work on a workshop that is gone as undecided', () => {
    const r = report({ facts: [facts('w1'), facts('s1', { customer: 'Adventure Works', sample: true })], events: [
      ev('run.analyse', 2, { w: 's1', ok: true }), ev('run.analyse', 3, { w: 'w1', ok: true }), ev('run.analyse', 4, { w: 'gone', ok: true }), ev('evidence.upload', 1, { w: 's1', k: 2 }),
    ] });
    expect(r.activity.analyses.now).toEqual({ real: 1, demo: 1, open: 1 });
    expect(r.activity.uploads.now).toEqual({ real: 0, demo: 2, open: 0 });
    expect(r.daily.reduce((n, d) => ({ real: n.real + d.real, demo: n.demo + d.demo, open: n.open + d.open }), { real: 0, demo: 0, open: 0 })).toEqual({ real: 1, demo: 3, open: 1 });
    expect(r.recent.find((e) => e.action === 'evidence.upload')).toMatchObject({ customer: 'Adventure Works', kind: 'sample' });
  });

  it('counts a demonstration as calls to a demo server less than 45 minutes apart', () => {
    const at = (minutes: number) => new Date(NOW - 3 * 86_400_000 + minutes * 60_000).toISOString();
    const call = (minutes: number, w = 'w1') => ({ ...ev('mcp.call', 0, { w, ok: true, e: '', n: '' }), t: at(minutes) });
    const r = report({ facts: people, events: [call(0), call(10), call(40), call(200), call(210), call(5, 'w2')] });
    expect(r.activity.calls.now).toEqual({ real: 5, demo: 1, open: 0 });
    expect(r.activity.sessions.now).toEqual({ real: 2, demo: 1, open: 0 });
    expect(r.build.tools.customersDemoed).toBe(1);
    expect(r.people.active.now).toBe(0);
  });

  it('counts people who did something, and those who worked on real organisations, apart from visitors', () => {
    const r = report({ facts: people, events: [
      ev('visit', 1), ev('visit', 2, { u: 'p3', e: 'cy@contoso.com', n: 'Cy' }), ev('run.analyse', 2, { w: 'w1', ok: true }), ev('run.analyse', 3, { w: 'w2', ok: true, u: 'p2', e: 'bo@contoso.com', n: 'Bo' }),
      ev('run.analyse', 45, { w: 'w1', ok: true }), ev('evidence.upload', 46, { w: 'w2', u: 'p2', e: 'bo@contoso.com', n: 'Bo' }),
    ] });
    expect(r.people.active).toEqual({ now: 2, prev: 2 });
    expect(r.people.building).toEqual({ now: 1, prev: 1 });
    expect(r.people.total).toBe(3);
  });

  it('counts people as new when their first activity, and their first organisation, falls in the period', () => {
    const r = report({ facts: [facts('a', { customerCreatedAt: ago(100) }), facts('b', { owner: 'p2', customerCreatedAt: ago(5) }), facts('c', { owner: 'p3', customerCreatedAt: ago(40) })], events: [
      ev('visit', 70), ev('visit', 1), ev('visit', 4, { u: 'p2', e: 'bo@contoso.com', n: 'Bo' }),
    ] });
    expect(r.people.newcomers).toEqual({ now: 1, prev: 1 });
  });
});

describe('the journey, the cases and what is being built', () => {
  const skill = (name: string, errors: number | null, target: 'cowork' | 'copilot-studio' = 'cowork') => ({ name, title: name, target, version: 1, updatedAt: ago(1), errors });
  const server = (system: string, kind: 'demo' | 'connected' = 'demo') => ({ system, kind, tools: 3, views: 1 });
  const set = [
    analysed('w1', { refined: true, skills: [skill('a', 0), skill('b', 2, 'copilot-studio')], servers: [server('SAP')], plugin: true, grounded: 0.6, complexity: 'medium', constraint: 'capacity', goals: { revenue: true, cost: false, risk: false }, industry: 'UK retail banking', process: 'Bid responses', planned: { total: 4, workiq: 3, mcp: 1 } }),
    analysed('w2', { customer: 'Oakhurst', owner: 'p2', benefit: 50_000, cost: 20_000, roi: 1, currency: 'USD', grounded: 0.4, complexity: 'high', constraint: 'budget', goals: { revenue: false, cost: true, risk: false }, process: 'Supplier onboarding', skills: [skill('c', null)], servers: [server('SAP'), server('Salesforce', 'connected')], planned: { total: 2, workiq: 1, mcp: 2 } }),
    facts('w3', { customer: 'Netherby', owner: 'p3', files: 2, process: 'Customer complaints' }),
    facts('w4', { customer: 'Contoso', owner: 'p3', files: 9, analysedAt: ago(2), currency: 'GBP', benefit: 5_000_000 }),
    analysed('w5', { customer: 'Brackendale', owner: 'p3', benefit: undefined, updatedAt: ago(1), process: 'Tender response' }),
  ];
  const verdicts = { larkfield: real('Larkfield Group'), oakhurst: real('Oakhurst', 'Retail & consumer'), netherby: real('Netherby Group', 'Telecoms & media'), brackendale: real('Brackendale', 'Retail & consumer') };
  const r = report({ facts: set, registry: registry({ verdicts, themes: { 'netherby|customer complaints': { theme: 'Customer service & operations', at: ago(1) } } }) });

  it('shows how far the real workshops worked on have been taken, and leaves demos out', () => {
    expect(r.funnel.base).toBe(4);
    expect(Object.fromEntries(r.funnel.stages.map((s) => [s.stage, s.count]))).toEqual({ started: 4, evidence: 4, analysed: 3, refined: 1, built: 2, shared: 1 });
    expect(r.spotlight[0].id).toBe('w1');
    expect(r.spotlight[0].stage).toBe('shared');
    expect(r.spotlight).toHaveLength(4);
  });

  it('adds up the cases by currency and says how well grounded they are', () => {
    expect(r.value.cases).toBe(3);
    expect(r.value.withMoney).toBe(2);
    expect(r.value.currencies).toEqual([
      { currency: 'GBP', benefit: 100_000, cost: 40_000, cases: 1, roiMedian: 1.5 },
      { currency: 'USD', benefit: 50_000, cost: 20_000, cases: 1, roiMedian: 1 },
    ]);
    expect(r.value.complexity).toEqual({ low: 0, medium: 1, high: 1 });
    expect(r.value.constraint).toEqual({ capacity: 1, budget: 1, none: 0 });
    expect(r.value.goals).toEqual({ revenue: 1, cost: 1, risk: 0 });
    expect(r.value.grounded).toBeCloseTo(0.5);
  });

  it('sorts organisations into sectors and processes into kinds of work, by a model first and by words after', () => {
    expect(r.build.sectors).toEqual([{ name: 'Retail & consumer', customers: 2 }, { name: 'Financial services', customers: 1 }, { name: 'Telecoms & media', customers: 1 }]);
    expect(r.build.themes).toEqual(expect.arrayContaining([
      { name: 'Bids, tenders & proposals', processes: 2 }, { name: 'Procurement & supply chain', processes: 1 }, { name: 'Customer service & operations', processes: 1 },
    ]));
    expect(r.build.unsorted).toEqual({ customers: 0, processes: 0 });
    const odd = report({ registry: registry({ verdicts: { kestrel: { ...real('Kestrel'), sector: undefined } } }), facts: [facts('o', { customer: 'Kestrel', process: 'Dance rehearsal', name: 'Rehearsal', industry: 'Something unusual' })] });
    expect(odd.build.unsorted).toEqual({ customers: 1, processes: 1 });
  });

  it('counts the skills and tools built for real organisations', () => {
    expect(r.build.skills).toMatchObject({ total: 3, cowork: 2, studio: 1, planned: 6, workiq: 4, mcp: 3 });
    expect(r.build.skills.clean).toBeCloseTo(0.5);
    expect(r.build.skills.perWorkshop).toBeCloseTo(1);
    expect(r.build.tools).toMatchObject({ servers: 2, tools: 6, connected: 1, views: 3 });
    expect(r.build.tools.systems).toEqual([{ name: 'SAP', count: 2 }]);
  });

  it('says the few things worth saying', () => {
    const ids = r.insights.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['customers', 'value', 'deepest', 'theme', 'sector', 'system', 'grounded']));
    expect(r.insights.find((i) => i.id === 'value')).toMatchObject({ vars: { amount: 100_000, currency: 'GBP', cases: 1, more: 1 } });
    expect(r.insights.find((i) => i.id === 'deepest')?.vars).toMatchObject({ customer: 'Larkfield Group', stage: 'shared' });
  });
});

describe('what needs a person', () => {
  it('lists the organisations nobody has decided on, and which of them no model has looked at', () => {
    const r = report({ facts: [facts('a', { customer: 'Brightwave', updatedAt: ago(1) }), facts('b', { customer: 'Kestrel Foods', updatedAt: ago(5) }), facts('c', { customer: 'Mystery Co', updatedAt: ago(3) })], registry: registry({
      verdicts: { mystery: { kind: 'unsure', confidence: 'low', reason: 'Not known', at: ago(1), model: 'm' } }, asked: { 'kestrel foods': new Date(NOW - 3_600_000).toISOString() },
    }) });
    expect(r.attention.review.total).toBe(3);
    expect(r.attention.review.items.map((c) => c.name)).toEqual(['Brightwave', 'Mystery Co', 'Kestrel Foods']);
    expect(r.attention.review.pending).toBe(1);
    expect(r.classifier).toMatchObject({ pending: 1, unsure: 1 });
    expect(r.insights.find((i) => i.id === 'review')?.vars).toEqual({ count: 3 });
  });

  it('notices real work that was analysed and then went quiet', () => {
    const r = report({ facts: [
      analysed('quiet', { updatedAt: ago(30) }), analysed('fresh', { updatedAt: ago(3) }), analysed('built', { updatedAt: ago(30), plugin: true }), analysed('old', { updatedAt: ago(200) }),
    ] });
    expect(r.attention.stalled.map((w) => w.id)).toEqual(['quiet']);
    expect(r.insights.find((i) => i.id === 'stalled')?.vars).toEqual({ count: 1, days: 14 });
  });

  it('warns when most analyses were for demos, and when they fail', () => {
    const r = report({ facts: [facts('r'), facts('d1', { customer: 'Contoso' }), facts('d2', { customer: 'Fabrikam' })], events: [
      ev('run.analyse', 1, { w: 'r', ok: true, ms: 300_000 }), ev('run.analyse', 2, { w: 'd1', ok: true, ms: 240_000 }), ev('run.analyse', 2, { w: 'd1', ok: true, ms: 250_000 }),
      ev('run.analyse', 2, { w: 'd2', ok: true, ms: 360_000 }), ev('run.analyse', 3, { w: 'd2', ok: false }),
    ] });
    expect(r.insights.find((i) => i.id === 'demoShare')?.vars).toEqual({ percent: 75, days: 30 });
    expect(r.runs.find((x) => x.kind === 'analyse')).toMatchObject({ runs: 5, ok: 4 });
    expect(r.insights.find((i) => i.id === 'reliability')).toMatchObject({ tone: 'watch', vars: { percent: 80 } });
  });

  it('says when real activity is up or down on the period before', () => {
    const base = { facts: [facts('r')] };
    const up = report({ ...base, events: [ev('run.analyse', 40, { w: 'r', ok: true }), ev('run.analyse', 41, { w: 'r', ok: true }), ev('run.forge', 42, { w: 'r', ok: true }), ...Array.from({ length: 6 }, (_, i) => ev('run.analyse', i + 1, { w: 'r', ok: true }))] });
    expect(up.insights.find((i) => i.id === 'momentum')).toMatchObject({ tone: 'good', vars: { percent: 100, direction: 'up' } });
    const down = report({ ...base, events: [...Array.from({ length: 6 }, (_, i) => ev('run.analyse', 40 + i, { w: 'r', ok: true })), ev('run.analyse', 2, { w: 'r', ok: true }), ev('run.analyse', 3, { w: 'r', ok: true })] });
    expect(down.insights.find((i) => i.id === 'momentum')).toMatchObject({ tone: 'watch', vars: { percent: 67, direction: 'down' } });
  });
});

describe('the log by day, by run and by person', () => {
  it('sets 7, 30 and 90 days side by side, for real organisations only', () => {
    const r = report({ days: 30, facts: [facts('w1', { updatedAt: ago(2) }), facts('w2', { customer: 'Contoso', owner: 'p2' }), facts('w3', { customer: 'Oakhurst', owner: 'p3', updatedAt: ago(20) }), facts('w4', { customer: 'Netherby', owner: 'p3', updatedAt: ago(70) })],
      registry: registry({ verdicts: { larkfield: real('Larkfield Group'), oakhurst: real('Oakhurst'), netherby: real('Netherby') } }),
      events: [
        ev('run.analyse', 3, { w: 'w1', ok: true }), ev('run.analyse', 25, { w: 'w3', ok: true, u: 'p3' }), ev('run.analyse', 60, { w: 'w4', ok: true, u: 'p3' }), ev('run.analyse', 3, { w: 'w2', ok: true, u: 'p2' }),
        ev('run.forge', 5, { w: 'w1', ok: true }), ev('export.plugin', 6, { w: 'w1' }), ev('run.server', 40, { w: 'w1', ok: true }), ev('run.analyse', 4, { w: 'w1', ok: false }),
      ] });
    expect(r.windows.map((w) => w.days)).toEqual([7, 30, 90]);
    expect(r.windows[0]).toEqual({ days: 7, builders: 1, customers: 1, workshops: 1, analyses: 1, skills: 1, servers: 0, handoffs: 1 });
    expect(r.windows[1]).toEqual({ days: 30, builders: 2, customers: 2, workshops: 2, analyses: 2, skills: 1, servers: 0, handoffs: 1 });
    expect(r.windows[2]).toEqual({ days: 90, builders: 2, customers: 3, workshops: 3, analyses: 3, skills: 1, servers: 1, handoffs: 1 });
    // The same on a longer period shown: the three columns do not change.
    expect(report({ days: 90, facts: [facts('w1')], events: [ev('run.analyse', 3, { w: 'w1', ok: true })] }).windows.map((w) => w.days)).toEqual([7, 30, 90]);
  });

  it('counts the real organisations each person worked on in the period', () => {
    const r = report({ facts: [facts('a', { updatedAt: ago(1) }), facts('b', { customer: 'Oakhurst', updatedAt: ago(2) }), facts('c', { customer: 'Netherby', updatedAt: ago(60) })],
      registry: registry({ verdicts: { larkfield: real('Larkfield Group'), oakhurst: real('Oakhurst'), netherby: real('Netherby') } }), events: [ev('run.analyse', 1, { w: 'a', ok: true })] });
    expect(r.peopleRows[0]).toMatchObject({ real: 3, touched: 2 });
  });

  it('gives each day of the period, and each person with the furthest a real workshop has been taken', () => {
    const r = report({ days: 7, facts: [analysed('w1', { plugin: true }), facts('w2', { customer: 'Contoso', owner: 'p2' })], events: [
      ev('visit', 0.5), ev('run.analyse', 1, { w: 'w1', ok: true, ms: 200_000 }), ev('run.forge', 1, { w: 'w1', ok: true, ms: 100_000 }), ev('run.forge', 2, { w: 'w1', ok: true, ms: 300_000 }), ev('run.forge', 2, { w: 'w1', ok: false }),
      ev('evidence.upload', 3, { w: 'w2', u: 'p2', e: 'bo@contoso.com', n: 'Bo' }), ev('mcp.call', 1, { w: 'w1', ok: true, e: '', n: '' }),
    ] });
    expect(r.daily).toHaveLength(7);
    expect(r.daily[6].day).toBe('2026-10-24');
    expect(r.daily.reduce((n, d) => n + d.real, 0)).toBe(4);
    expect(r.daily.reduce((n, d) => n + d.demo, 0)).toBe(1);
    const ann = r.peopleRows.find((p) => p.name === 'Ann')!;
    expect(ann).toMatchObject({ real: 1, workshops: 1, stage: 'shared', failures: 1, activeDays: 3, forgeMedianMs: 200_000 });
    expect(ann.counts['Demo servers']).toBe(1);
    expect(r.peopleRows.find((p) => p.name === 'Bo')).toMatchObject({ real: 0, stage: null });
    expect(r.recent[0].action).toBe('mcp.call');
    expect(r.recent.find((e) => e.action === 'run.analyse')).toMatchObject({ customer: 'Larkfield Group', kind: 'real' });
    expect(r.actions[0].count).toBeGreaterThan(0);
  });

  it('counts people who have work in the studio but did nothing in the period', () => {
    const r = report({ facts: [facts('a'), facts('b', { owner: 'p2' }), facts('c', { owner: 'p2' })], events: [ev('run.analyse', 1, { w: 'a', ok: true })] });
    expect(r.people.quiet).toEqual({ people: 1, workshops: 2 });
  });

  it('shows a download of the Cowork plugin as something a person did, under Setup, with the version', () => {
    const r = report({ facts: [facts('a')], events: [ev('plugin.download', 1, { d: '1.2.0' }), ev('plugin.download', 2, { d: '1.2.0' })] });
    expect(r.actions.find((a) => a.action === 'plugin.download')).toEqual({ action: 'plugin.download', count: 2, category: 'Setup' });
    expect(r.recent.find((e) => e.action === 'plugin.download')).toMatchObject({ detail: '1.2.0', who: 'Ann' });
    expect(r.people.active.now).toBe(1);
    expect(categoryOf('plugin.download')).toBe('Setup');
  });
});
