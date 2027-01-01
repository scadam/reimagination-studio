/** Tests for lib/scenario-library/harvest: every forged Cowork skill weighed for the library, real evidence first, grouped by kind. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { repoPath } from '../env';
import type { UsageEvent } from '../insights/events';
import { nameKey } from '../insights/names';
import type { Facts } from '../insights/portfolio';
import { emptyRegistry, type Registry } from '../insights/registry';
import { alikeness, assess, CLOSE, CONSIDER, COVERED, evidencePoints, libraryText, skillText, termsOf, vectorsOf, weigh, type Weighable } from './harvest';
import type { CandidateSource, Promotion } from './promotions';
import type { LibrarySkill } from './types';

const catalog = JSON.parse(readFileSync(repoPath('config', 'scenario-library', 'catalog.json'), 'utf8')) as { skills: LibrarySkill[]; renamed: Record<string, string> };
const library = catalog.skills;

let n = 0;
type Made = {
  customer: string; title: string; summary?: string; process?: string; owner?: string; sample?: boolean; plugin?: boolean; imported?: boolean; locale?: string;
  version?: number; described?: boolean; at?: string;
  /** The workshop's evidence: files read (of which the library's reference scenarios), the library scenario it started from, meeting notes, a person shaping the analysis. */
  files?: number; reference?: number; scenario?: string; notes?: boolean; refined?: boolean;
  /** The share of the case's figures from evidence, the problems backed by firm evidence, the case's money and an approved CRM pipeline. */
  grounded?: number; firm?: number; benefit?: number; pipeline?: boolean;
};
/** A forged Cowork skill in a workshop of its own, as the portfolio digests it; by default with three evidence files, notes and a person's changes. */
function made(o: Made): CandidateSource {
  const id = `w_test${++n}`;
  const name = o.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  const at = o.at ?? `2026-12-${String((n % 28) + 1).padStart(2, '0')}T10:00:00.000Z`;
  const s: Facts['skills'][number] = {
    name, title: o.title, target: 'cowork', version: o.version ?? 1, updatedAt: at, errors: 0,
    ...(o.summary ? { summary: o.summary } : {}), ...(o.imported ? { imported: true } : {}), ...(o.locale ? { locale: o.locale } : {}), ...(o.described ? { described: true } : {}),
  };
  const f: Facts = {
    id, owner: o.owner ?? 'a'.repeat(32), customerId: `c_${n}`, customer: o.customer, process: o.process ?? 'Claims', name: 'Workshop 1', sample: Boolean(o.sample),
    createdAt: at, customerCreatedAt: at, updatedAt: at, files: o.files ?? 3, notes: o.notes ?? true, refined: o.refined ?? true, skills: [s], servers: [],
    plugin: Boolean(o.plugin), deck: false, planned: { total: 1, workiq: 1, mcp: 0 }, goals: { revenue: false, cost: true, risk: false },
    ...(o.reference ? { reference: o.reference } : {}), ...(o.scenario ? { scenario: o.scenario } : {}), ...(o.grounded !== undefined ? { grounded: o.grounded } : {}),
    ...(o.firm !== undefined ? { diagnosis: { problems: Math.max(1, o.firm), kinds: {}, redesign: {}, firm: o.firm, open: 0, controls: 0, human: 0 } } : {}),
    ...(o.benefit ? { benefit: o.benefit, currency: 'GBP' } : {}),
    ...(o.pipeline ? { pipeline: { records: 3, written: 0, revenue: 250_000, writtenRevenue: 0 } } : {}),
  };
  return { c: { owner: f.owner, workshopId: id, skill: name, title: o.title, customer: o.customer, process: f.process, sample: f.sample, passed: true, updatedAt: at }, f, s };
}
/** The owners' decisions: these organisations are real. */
function real(...names: string[]): Registry {
  const r = emptyRegistry();
  for (const name of names) r.decisions[nameKey(name)] = { kind: 'real', at: '2026-11-01T00:00:00.000Z', by: 'test' };
  return r;
}
/** A promotion of a skill, with the other skills of its group. */
const promotion = (id: string, status: Promotion['status'], lead: CandidateSource, members: CandidateSource[] = []) => {
  const source = ({ c }: CandidateSource) => ({ owner: c.owner, workshopId: c.workshopId, skillId: 'k_test', skill: c.skill, title: c.title, customer: c.customer, process: c.process, sample: c.sample, version: 1 });
  return { id, status, updatedAt: '2026-12-05T10:00:00.000Z', source: source(lead), ...(members.length ? { members: members.map(source) } : {}) } as Promotion;
};
const event = (a: string, w: string, minutes: number): UsageEvent => ({ t: new Date(Date.parse('2026-12-01T09:00:00Z') + minutes * 60_000).toISOString(), u: 'p'.repeat(32), e: '', n: '', a, w, ok: true });

describe('likeness, measured on the packaged skills whose rewrites are today\'s library', () => {
  it('finds each packaged skill as the library skill it became, and no other library skill as close', () => {
    const packed = (JSON.parse(readFileSync(repoPath('config', 'scenarios', 'packaged.json'), 'utf8')) as { skills: { skill: string; title: string; description: string }[] }).skills;
    // A forged skill has a title, a name and a summary of a sentence or two: the packaged skill's title, name and first sentence.
    const first = (t: string) => (/^.*?[.!?](\s|$)/.exec(t)?.[0] ?? t).trim();
    const vectors = vectorsOf([...library.map((s) => termsOf(libraryText(s))), ...packed.map((p) => termsOf(skillText({ title: p.title, skill: p.skill, process: '' }, first(p.description))))]);
    let right = 0, covered = 0, wrongCovered = 0;
    packed.forEach((p, i) => {
      const want = catalog.renamed[p.skill] ?? p.skill;
      const scores = library.map((s, j) => ({ skill: s.skill, alike: alikeness(vectors[library.length + i], vectors[j]) })).sort((a, b) => b.alike - a.alike);
      if (scores[0].skill === want) right++;
      if (scores.find((x) => x.skill === want)!.alike >= COVERED) covered++;
      if (scores.some((x) => x.skill !== want && x.alike >= COVERED)) wrongCovered++;
    });
    expect(packed.length).toBe(59);
    expect(right).toBe(packed.length);
    expect(covered).toBeGreaterThanOrEqual(packed.length - 2);
    expect(wrongCovered).toBe(0);
  });

  it('gives a skill new to the library the most original points, one close to a library skill fewer the closer it is, and one covered none', () => {
    const x: Weighable = {
      kind: 'real', evidence: { files: 0, notes: false, shaped: false, firm: 0 }, fromLibrary: true, described: false, imported: false, downloads: 0, demos: 0,
      pipeline: false, versions: 1, customers: 1, people: 1, passed: true, value: false, industrySkills: null, alike: null,
    };
    const original = (alike: number | null) => weigh({ ...x, alike }).parts.original;
    // Not compared, as it is not in English, sits in the middle.
    expect([0.1, CLOSE, (CLOSE + COVERED) / 2, COVERED - 0.001, COVERED, null].map(original)).toEqual([12, 8, 5, 2, 0, 6]);
  });
});

describe('the harvest', () => {
  it('puts first a kind of skill built on real evidence and asked for again, with who made it and the copies under it', () => {
    const demurrage = (customer: string, more: Partial<Made> = {}) => made({
      customer, title: `${customer.split(' ')[0]} demurrage claim checks`, process: 'Demurrage claims',
      summary: 'Checks vessel demurrage claims against the laytime statements and charter party terms, and drafts the dispute letters.', ...more,
    });
    const lead = demurrage('Kestrelmoor Freight', { files: 4, grounded: 0.7, firm: 3, plugin: true, imported: true, owner: 'b'.repeat(32) });
    const kind = [lead, demurrage('Brightwater Shipping'), demurrage('Harbourline Logistics'), demurrage('Contoso Freight', { plugin: true, imported: true })];
    const pnl = library.find((s) => s.skill === 'prepare-monthly-pnl-variance')!;
    const covered = made({ customer: 'Fairmont Haulage', title: 'Prepare the monthly P&L variance commentary', summary: pnl.summary, process: 'Month-end close' });
    const single = made({ customer: 'Northvale County Council', title: 'Plan school transport routes', summary: 'Plans school bus routes from pupil addresses and timetables.', process: 'School transport' });
    const promoted = made({ customer: 'Harbourline Logistics', title: 'Reconcile supplier invoice exceptions', summary: 'Clears the supplier invoice exception queue with the evidence for each.', process: 'Accounts payable' });
    const sample = made({ customer: 'Adventure Works', title: 'Recover routine at-risk orders', sample: true, process: 'Click-and-collect order promise recovery' });
    // A model's verdict gives two organisations their sector: the public sector and transport have few library skills.
    const registry = real('Kestrelmoor Freight', 'Brightwater Shipping', 'Harbourline Logistics');
    for (const [name, sector] of [['Northvale County Council', 'Public sector & defence'], ['Fairmont Haulage', 'Transport & logistics']] as const) {
      registry.verdicts[nameKey(name)] = { kind: 'real', confidence: 'high', reason: 'test', sector, at: '2026-11-01T00:00:00.000Z', model: 'test' };
    }
    const people = new Map([['b'.repeat(32), { name: 'Bea Okafor', email: 'bea.okafor@contoso.com' }]]);

    // Exercise the under-represented industry bonus independently of new additions upstream.
    const publicSector = library.filter((s) => s.industry === 'Public sector').slice(0, 2);
    const catalogue = [...library.filter((s) => s.industry !== 'Public sector'), ...publicSector];
    const { groups, skills } = assess({ sources: [single, covered, ...kind, promoted, sample], events: [], library: catalogue, promotions: [promotion('p_harvesttest01', 'ready', promoted)], registry, people });

    expect(skills).toBe(8);
    // The organisations' own names are left out, so the four demurrage skills are one kind; the demo organisation's does not count as demand.
    const [top] = groups;
    expect(top.workshopId).toBe(lead.c.workshopId);
    expect(top.person).toEqual({ name: 'Bea Okafor', email: 'bea.okafor@contoso.com' });
    expect(top.similar).toHaveLength(3);
    expect(top.similar[0].person).toEqual({ name: '', email: '' });
    expect(top).toMatchObject({ customers: 3, people: 2, fit: 'promote', realness: 'real', downloads: 1, imported: true, evidence: { files: 4, notes: true, shaped: true, grounded: 0.7, firm: 3 } });
    expect(top.nearest!.alike).toBeLessThan(CLOSE);
    // Every point of its evidence; used with the organisation; new to the library, from the organisation and made its own; three organisations by two people.
    expect(top.parts).toEqual({ evidence: 40, use: 12, original: 20, demand: 8, ready: 3 });
    expect(top.score).toBe(83);
    // The demo organisation's copy was built and used too, but a made-up organisation's evidence and use count for nothing.
    const demo = top.similar.find((s) => s.customer === 'Contoso Freight')!;
    expect(demo).toMatchObject({ kind: 'demo', realness: 'none', parts: { evidence: 0, use: 0 } });
    expect(top.similar.at(-1)).toBe(demo);
    // On the organisation's own evidence alone, for one organisation: worth a look, after the kind asked for again; its industry is thin.
    expect(groups[1].workshopId).toBe(single.c.workshopId);
    expect(groups[1]).toMatchObject({ fit: 'consider', realness: 'real', parts: { evidence: 26, use: 0, demand: 0, ready: 5 } });
    expect(groups[1].industry).toEqual({ name: 'Public sector', skills: publicSector.length });
    // Then the kinds already promoted, already in the library, and the sample's, in that order. A skill the library has fills no gap.
    expect(groups.slice(2).map((g) => g.fit)).toEqual(['promoted', 'covered', 'sample']);
    expect(groups[2].promotion).toEqual({ id: 'p_harvesttest01', status: 'ready' });
    expect(groups[3].nearest!.skill).toBe('prepare-monthly-pnl-variance');
    expect(groups[3].nearest!.alike).toBeGreaterThanOrEqual(COVERED);
    expect(groups[3].parts.ready).toBe(3);
  });

  it('lets the skill on the organisation\'s own evidence lead one lightly customised from a library scenario, and sinks one for a demo organisation', () => {
    const claims = (customer: string, more: Partial<Made>) => made({
      customer, title: `${customer.split(' ')[0]} warranty claim triage`, process: 'Warranty claims',
      summary: 'Triages incoming warranty claims against the product register and the warranty terms, and drafts the replies.', ...more,
    });
    const own = claims('Ashcombe Motors', { files: 3, at: '2026-12-01T10:00:00.000Z' });
    // Personalised from a library scenario, whose reference file is its only evidence; built with the team and downloaded, and newer.
    const customised = claims('Brackenfield Appliances', { scenario: 'warranty-claims', files: 1, reference: 1, notes: false, grounded: 0.8, imported: true, plugin: true, at: '2026-12-09T10:00:00.000Z' });
    const demo = claims('Fabrikam Appliances', { files: 6, grounded: 0.9, firm: 4, imported: true, plugin: true, benefit: 400_000, at: '2026-12-10T10:00:00.000Z' });

    const { groups } = assess({ sources: [demo, customised, own], events: [], library, promotions: [], registry: real('Ashcombe Motors', 'Brackenfield Appliances') });

    expect(groups).toHaveLength(1);
    const [g] = groups;
    // The two real ones score the same; the one with more of the organisation's own evidence leads, though the other is newer.
    expect(g.workshopId).toBe(own.c.workshopId);
    expect(g).toMatchObject({ realness: 'real', fromLibrary: false, parts: { evidence: 26, use: 0, original: 16 } });
    const [second, third] = g.similar;
    expect(second.workshopId).toBe(customised.c.workshopId);
    expect(second).toMatchObject({ realness: 'library', fromLibrary: true, evidence: { files: 0 }, parts: { evidence: 14, use: 12, original: 16 } });
    expect(second.score).toBe(g.score);
    expect(third).toMatchObject({ workshopId: demo.c.workshopId, kind: 'demo', fit: 'early', parts: { evidence: 0, use: 0 } });
    expect(third.score).toBeLessThan(CONSIDER);
  });

  it('counts the evidence of an organisation not decided yet at half in the score, says what evidence there is, and tells it from none', () => {
    const undecided = made({ customer: 'Pellworth Marine', title: 'Plan hull inspection visits', summary: 'Plans the hull inspection visits for the fleet from the class survey dates.', plugin: true });
    const bare = made({ customer: 'Quenby Dairies', title: 'Schedule milk collection rounds', summary: 'Schedules the milk collection rounds from the farm volumes.', files: 0, notes: false, refined: false });

    const { groups } = assess({ sources: [undecided, bare], events: [], library, promotions: [], registry: real('Quenby Dairies') });

    const byCustomer = new Map(groups.map((g) => [g.customer, g]));
    // Its own evidence earns 26 points, which the score halves until the organisation is marked real; what it is built on does not change.
    expect(byCustomer.get('Pellworth Marine')).toMatchObject({ kind: 'review', realness: 'real', parts: { evidence: 13, use: 2 } });
    expect(byCustomer.get('Quenby Dairies')).toMatchObject({ kind: 'real', realness: 'none', parts: { evidence: 0 } });
  });

  it('scores the share of figures from evidence exactly, not rounded', () => {
    const base = { files: 3, notes: false, shaped: false, firm: 0 };
    expect(evidencePoints({ ...base, grounded: 8 / 27 })).toBe(16);
    expect(evidencePoints({ ...base, grounded: 0.3 })).toBe(20);
    expect(evidencePoints({ ...base, grounded: 25 / 42 })).toBe(20);
    expect(evidencePoints({ ...base, grounded: 0.6 })).toBe(24);
  });

  it('counts the skills of a promoted group as promoted, under the promotion\'s lead; a failed promotion does not count', () => {
    const recon = (customer: string, more: Partial<Made> = {}) => made({
      customer, title: `${customer.split(' ')[0]} bank reconciliation breaks`, process: 'Cash management',
      summary: 'Matches the bank statement lines to the ledger, explains each break and drafts the journal for the fixes.', ...more,
    });
    const lead = recon('Ormsby Hotels');
    // The other skill of the promoted group has more evidence, so it would lead were the group not promoted.
    const member = recon('Pendle Breweries', { files: 5, grounded: 0.8, firm: 3 });
    const failed = recon('Tarrant Leisure');

    const { groups } = assess({
      sources: [lead, member, failed], events: [], library, registry: real('Ormsby Hotels', 'Pendle Breweries', 'Tarrant Leisure'),
      promotions: [promotion('p_harvestgroup1', 'running', lead, [member]), promotion('p_harvestfailed', 'failed', failed)],
    });

    expect(groups).toHaveLength(1);
    const [g] = groups;
    expect(g).toMatchObject({ workshopId: lead.c.workshopId, fit: 'promoted', promotion: { id: 'p_harvestgroup1', status: 'running' } });
    expect(g.similar.map((s) => [s.workshopId, s.fit])).toEqual([[member.c.workshopId, 'promoted'], [failed.c.workshopId, expect.not.stringMatching(/promoted/)]]);
    expect(g.similar[1].promotion).toBeUndefined();
  });

  it('counts the plugin downloads and the demonstrations of a skill\'s workshop from the usage log', () => {
    const s = made({ customer: 'Kestrelmoor Freight', title: 'Kestrelmoor demurrage claim checks', summary: 'Checks vessel demurrage claims against laytime statements.' });
    const w = s.f.id;
    // Demo-server answers less than 45 minutes apart are one demonstration: two here.
    const events = [event('export.plugin', w, 0), event('export.plugin', w, 5), event('export.plugin', w, 9), event('mcp.call', w, 10), event('mcp.call', w, 20), event('mcp.call', w, 40), event('mcp.call', w, 120), event('export.plugin', 'w_other', 3)];
    const [g] = assess({ sources: [s], events, library, promotions: [], registry: real('Kestrelmoor Freight') }).groups;
    expect(g.downloads).toBe(3);
    expect(g.demos).toBe(2);
    expect(g.parts.use).toBe(6 + 3);
  });

  it('does not compare a skill written in another language with the library, which is in English', () => {
    const s = made({ customer: 'Kestrelmoor Freight', title: '滞船料の請求チェック', summary: '滞船料の請求を確認します。', locale: 'ja-JP' });
    const [g] = assess({ sources: [s], events: [], library, promotions: [], registry: real('Kestrelmoor Freight') }).groups;
    expect(g.nearest).toBeNull();
    expect(g.fit).not.toBe('covered');
    expect(g.parts.original).toBe(6 + 4);
  });
});
