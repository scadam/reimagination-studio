import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tool } from '@github/copilot-sdk';
import { partitionOf, type User } from '../identity/session';
import type { Grounding, Primer, Workshop } from '../model';
import { approvePrimer, coverage, customerNames, deletePrimer, groundWorkshop, listPrimers, pickPrimer, primerInput, primerKey, primerText, primerWords, readPrimer, withoutNames, type PrimerEntry } from './primer';
import { PrimerArgs } from './schemas';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-primer-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const runs: { prompt: string; web?: boolean; learn?: boolean }[] = [];
let answer: Record<string, unknown> = {};
const PRIMER = {
  process: 'Cancer multidisciplinary team (MDT) meetings in the NHS', aliases: ['MDT meeting', 'Tumour board'], industry: 'Healthcare', region: 'England (NHS)',
  summary: 'Specialists meet weekly to agree a treatment recommendation for each patient (https://www.england.nhs.uk/cancer/mdt).',
  stages: [
    { name: 'Referral and listing', what: 'Patients are added to the MDT list.', who: 'MDT coordinator', outputs: ['MDT list'], source: 1 },
    { name: 'Preparation', what: 'Imaging and pathology are reviewed before the meeting.', who: 'Radiologist, pathologist', outputs: ['Case summaries'], source: 1 },
    { name: 'Discussion', what: 'The team agrees a recommendation.', who: 'MDT members', outputs: ['MDT outcome'], source: 9 },
  ],
  roles: [{ role: 'MDT coordinator', does: 'Runs the list and records outcomes.' }],
  terms: [{ term: 'MDT', means: 'Multidisciplinary team' }],
  rules: [{ rule: 'Streamline MDT discussions using standards of care.', source: 1 }],
  data: [{ name: 'MDT outcome form', kind: 'form', fields: ['Patient', 'Diagnosis', 'Recommendation', 'Recommendation'], source: 2 }],
  practices: [{ practice: 'Use a standard of care for routine cases.', why: 'More time for complex cases.', source: 1 }],
  measures: [{ kpi: 'Time from referral to first treatment', typical: '62 days', source: 1 }],
  sources: [
    { title: 'Streamlining MDT meetings', publisher: 'NHS England', authority: 'government', year: '2020', url: 'https://www.england.nhs.uk/cancer/mdt' },
    { title: 'Invented page', authority: 'other', url: 'https://example.com/never-seen' },
  ],
};

vi.mock('../copilot/client', async (original) => ({
  ...(await original<typeof import('../copilot/client')>()),
  listModels: async () => [{ id: 'test-model', name: 'Test', efforts: [], promptTokens: 1_000_000, outputTokens: 100_000, vision: false }],
}));
vi.mock('../copilot/run', async (original) => ({
  ...(await original<typeof import('../copilot/run')>()),
  runAgent: async (run: { tools?: Tool[]; prompt: string; web?: boolean; learn?: boolean; onToolResult?: (name: string, text: string) => void }) => {
    runs.push({ prompt: run.prompt, web: run.web, learn: run.learn });
    run.onToolResult?.('web_search', 'NHS England guidance: https://www.england.nhs.uk/cancer/mdt');
    await run.tools!.find((t) => t.name === 'save_primer')!.handler!(answer, {} as never);
    return { text: '', turns: 1, model: 'test-model', searches: ['NHS cancer MDT guidance'], searchUnavailable: false, learned: [] };
  },
}));

const ann: User = { ownerKey: 'ann', partition: partitionOf('ann'), name: 'Ann', email: 'ann@contoso.com', local: false };
const say = () => undefined;
const workshop = (customer: string, process: string, name = process): Workshop => ({
  id: `w_${customer.length}${process.length}`, customerId: 'c', processId: 'p', name, createdAt: '', updatedAt: '', context: { customer, process }, notes: '',
  evidence: [], suggestions: [], toolNeeds: [], servers: [], skills: [],
});

describe('the process primer', () => {
  beforeEach(() => { runs.length = 0; answer = PRIMER; });

  it('is asked about the kind of process only, with the organisation\'s name taken out', () => {
    expect(customerNames('Harwell Teaching Hospitals NHS Trust (HTHT)')).toEqual(['Harwell Teaching Hospitals NHS Trust (HTHT)', 'Harwell Teaching Hospitals NHS Trust', 'Harwell Teaching', 'Harwell', 'HTHT']);
    expect(customerNames('Royal Free London')).toEqual(['Royal Free London', 'Royal Free']);
    expect(withoutNames('Harwellville and Harwell\'s MDT', customerNames('Harwell Teaching Hospitals NHS Trust'))).toBe('Harwellville and MDT');
    expect(withoutNames('Stanmere\'s M365 FinOps – licence review', customerNames('Stanmere plc'))).toBe('M365 FinOps – licence review');
    const input = primerInput(workshop('Stanmere plc', 'Stanmere M365 FinOps', 'Stanmere licence and usage review'), { industry: 'Energy', summary: 'Stanmere wants to cut unused licences.' });
    expect(input).toEqual({ process: 'M365 FinOps', workshop: 'licence and usage review', summary: 'wants to cut unused licences.', industry: 'Energy', region: '' });
    expect(primerInput(workshop('Contoso', 'Contoso'))).toBeUndefined();
  });

  it('finds the same kind of process again, by its words, the language and the industry', () => {
    expect(primerWords('The MDT meetings process')).toEqual(['mdt', 'meeting']);
    expect(primerKey('MDT meetings', 'en-GB')).toBe(primerKey('meeting MDT', 'en-GB'));
    expect(primerKey('MDT meetings', 'en-GB')).not.toBe(primerKey('MDT meetings', 'fr-FR'));
    expect(coverage(['mdt', 'meeting', 'preparation'], ['mdt', 'meeting'])).toBeCloseTo(2 / 3);
    const at = Date.parse('2026-06-01T00:00:00Z');
    const entry = (over: Partial<PrimerEntry>): PrimerEntry => ({
      id: 'pr_0000000000000000', key: primerKey('MDT meetings', 'en-GB'), asked: { process: 'MDT meetings', industry: 'Healthcare' }, process: 'Cancer MDT meetings',
      aliases: ['MDT meeting preparation'], industry: 'Healthcare', region: 'England', locale: 'en-GB', version: 1, createdAt: '2026-05-20T00:00:00Z', uses: 1,
      counts: { stages: 5, data: 2, sources: 3 }, ...over,
    });
    const fresh = entry({});
    const stale = entry({ createdAt: '2026-01-01T00:00:00Z' });
    expect(pickPrimer([fresh], { process: 'meetings MDT', industry: 'Healthcare' }, 'en-GB', true, at)).toBe(fresh);
    // A month on, a primer nobody approved is written again when the web may be used, and still serves when it may not.
    expect(pickPrimer([stale], { process: 'MDT meetings', industry: '' }, 'en-GB', true, at)).toBeUndefined();
    expect(pickPrimer([stale], { process: 'MDT meetings', industry: '' }, 'en-GB', false, at)).toBe(stale);
    // Another industry's process of the same name is another primer.
    expect(pickPrimer([fresh], { process: 'MDT meetings', industry: 'Retail' }, 'en-GB', true, at)).toBeUndefined();
    // An approved primer serves a process of another name that its names cover, of any age.
    const approved = entry({ key: primerKey('Cancer MDT meetings', 'en-GB'), createdAt: '2025-01-01T00:00:00Z', approved: { at: '2025-01-02T00:00:00Z', by: 'owner@contoso.com' } });
    expect(pickPrimer([approved], { process: 'MDT meeting preparation', industry: 'Healthcare' }, 'en-GB', true, at)).toBe(approved);
    expect(pickPrimer([{ ...approved, approved: undefined }], { process: 'MDT meeting preparation', industry: 'Healthcare' }, 'en-GB', true, at)).toBeUndefined();
    expect(pickPrimer([approved], { process: 'Discharge planning', industry: 'Healthcare' }, 'en-GB', true, at)).toBeUndefined();
  });

  it('writes a primer with the web and Microsoft Learn, keeps only addresses it saw, and shares it with the next workshop of the kind', async () => {
    const first = await groundWorkshop(ann, workshop('Harwell Teaching Hospitals NHS Trust', 'Harwell cancer MDT meetings'), 'test-model', 'en-GB', say, { web: true, process: { industry: 'Healthcare' } });
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ web: true, learn: true });
    expect(runs[0].prompt).toBe('Process: cancer MDT meetings\nIndustry: Healthcare');
    expect(first?.reused).toBe(false);
    const p = first!.primer;
    expect(p.sources.map((s) => s.url)).toEqual(['https://www.england.nhs.uk/cancer/mdt', undefined]);
    expect(p.summary).toContain('https://www.england.nhs.uk/cancer/mdt');
    // A source number past the list is dropped; a field listed twice is kept once.
    expect(p.stages[2].source).toBeUndefined();
    expect(p.data[0].fields).toEqual(['Patient', 'Diagnosis', 'Recommendation']);
    const listed = await listPrimers();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ id: first!.primerId, uses: 1, asked: { process: 'cancer MDT meetings', industry: 'Healthcare' }, counts: { stages: 3, data: 1, sources: 2 } });
    expect((await readPrimer(first!.primerId))?.searches).toEqual(['NHS cancer MDT guidance']);

    const again = await groundWorkshop(ann, workshop('Royal Free London', 'Royal Free cancer MDT meetings'), 'test-model', 'en-GB', say, { web: true, process: { industry: 'Healthcare' } });
    expect(runs).toHaveLength(1);
    expect(again).toMatchObject({ primerId: first!.primerId, reused: true, approved: false });
    expect((await listPrimers())[0].uses).toBe(2);
  });

  it('keeps a primer that names the organisation to its own workshop', async () => {
    answer = { ...PRIMER, summary: 'How Fabrikam Health runs its pathology reporting.' };
    const g = await groundWorkshop(ann, workshop('Fabrikam Health', 'Pathology reporting'), 'test-model', 'en-GB', say, { web: true });
    expect(g?.primer.summary).toContain('Fabrikam Health');
    expect((await listPrimers()).some((e) => e.asked.process === 'Pathology reporting')).toBe(false);
  });

  it('does not search the web without leave: the library or the workshop\'s own grounding serve', async () => {
    const w = workshop('Contoso Bank', 'Contoso trade finance checks');
    expect(await groundWorkshop(ann, w, 'test-model', 'en-GB', say, { web: false })).toBeUndefined();
    const own = { primer: { ...PRIMER, data: [], sources: [] } as never, primerId: 'pr_1111111111111111', locale: 'en-GB' as const, at: '', reused: false, approved: false };
    expect(await groundWorkshop(ann, { ...w, grounding: own }, 'test-model', 'en-GB', say, { web: false })).toBe(own);
    expect(await groundWorkshop(ann, { ...w, grounding: own }, 'test-model', 'fr-FR', say, { web: false })).toBeUndefined();
    expect(runs).toHaveLength(0);
  });

  it('lets a service owner approve a primer, so it serves other names of the same process, and remove it', async () => {
    const [entry] = (await listPrimers()).filter((e) => e.asked.process === 'cancer MDT meetings');
    expect(await approvePrimer(entry.id, 'owner@contoso.com', true)).toMatchObject({ approved: { by: 'owner@contoso.com' } });
    const other = await groundWorkshop(ann, workshop('St Elsewhere', 'MDT meeting'), 'test-model', 'en-GB', say, { web: true, process: { industry: 'Healthcare' } });
    expect(runs).toHaveLength(0);
    expect(other).toMatchObject({ primerId: entry.id, reused: true, approved: true });
    expect(await approvePrimer('pr_ffffffffffffffff', 'owner@contoso.com', true)).toBeNull();
    expect(await deletePrimer(entry.id)).toBe(true);
    expect(await readPrimer(entry.id)).toBeNull();
    expect(await deletePrimer('../../etc')).toBe(false);
  });

  it('reads as a brief for later runs, each claim with its source by number', async () => {
    const g = await groundWorkshop(ann, workshop('Northwind', 'Northwind cancer MDT meetings'), 'test-model', 'en-GB', say, { web: true, process: { industry: 'Healthcare' } });
    const text = primerText(g);
    expect(text).toContain('Process: Cancer multidisciplinary team (MDT) meetings in the NHS (England (NHS)); industry: Healthcare; also called MDT meeting, Tumour board');
    expect(text).toContain('1. Referral and listing: Patients are added to the MDT list. (MDT coordinator; produces MDT list) [1]');
    expect(text).toContain('- MDT outcome form (form): Patient | Diagnosis | Recommendation [2]');
    expect(text).toContain('[1] Streamlining MDT meetings, NHS England, 2020 (government) <https://www.england.nhs.uk/cancer/mdt>');
    expect(primerText(undefined)).toBe('');
  });
});

/**
 * The golden primers: the real primer, run live on 17 November 2026 (GPT-6.1 Sol, web research and Microsoft Learn), for the two cases a
 * colleague's testing of plugin 2.3.0 found thin: an NHS cancer MDT, whose film missed how MDTs work, and a Microsoft 365 licence review,
 * whose demo data should follow the real usage report exports. Kept in fixtures/grounding, they hold the primer's shape and what it must
 * carry for those cases.
 */
describe('the golden primers', () => {
  const golden = (file: string) => JSON.parse(readFileSync(path.join(import.meta.dirname, '..', '..', '..', '..', '..', 'fixtures', 'grounding', file), 'utf8')) as Primer;
  const grounding = (primer: Primer): Grounding => ({ primer, primerId: 'pr_golden', locale: 'en-GB', at: '2026-11-17T00:00:00Z', reused: false, approved: false });
  const cases = [
    { file: 'nhs-cancer-mdt.json', customer: 'Harwell Teaching Hospitals NHS Trust', authorities: ['regulator', 'government', 'professional', 'standards'] },
    { file: 'm365-licence-usage-review.json', customer: 'Stanmere plc', authorities: ['vendor'] },
  ];

  it('keep the primer\'s shape: stages in order, real data with cited sources, and no organisation named', () => {
    for (const c of cases) {
      const p = golden(c.file);
      expect(PrimerArgs.safeParse(p).success, c.file).toBe(true);
      expect(p.stages.length, c.file).toBeGreaterThanOrEqual(4);
      expect(p.stages.length, c.file).toBeLessThanOrEqual(12);
      for (const x of [...p.stages, ...p.data, ...p.rules, ...p.practices, ...p.measures]) {
        if (x.source !== undefined) expect(x.source, `${c.file}: ${JSON.stringify(x).slice(0, 80)}`).toBeLessThanOrEqual(p.sources.length);
      }
      expect(p.sources.filter((s) => c.authorities.includes(s.authority)).length, c.file).toBeGreaterThanOrEqual(3);
      expect(p.sources.every((s) => !s.url || s.url.startsWith('https://')), c.file).toBe(true);
      const text = primerText(grounding(p));
      expect(withoutNames(text, customerNames(c.customer)), c.file).toBe(text);
    }
  });

  it('know how an NHS cancer MDT works: its roles, streamlining to a standard of care, the checked outcome and the COSD record', () => {
    const p = golden('nhs-cancer-mdt.json');
    const text = primerText(grounding(p));
    expect(text).toMatch(/co-?ordinator/i);
    expect(text).toMatch(/Standard of Care/);
    expect(text).toMatch(/chair/i);
    expect(text).toContain('Multidisciplinary Team Meeting Discussion Type');
    expect(p.sources.some((s) => /england\.nhs\.uk|digital\.nhs\.uk/.test(s.url ?? ''))).toBe(true);
  });

  it('know the Microsoft 365 reports a licence review reads, with their real columns, from Microsoft Learn', () => {
    const p = golden('m365-licence-usage-review.json');
    const report = p.data.find((d) => /active.user/i.test(d.name))!;
    expect(report.fields.slice(0, 2)).toEqual(['Report Refresh Date', 'User Principal Name']);
    expect(p.data.some((d) => d.fields.includes('consumedUnits') && d.fields.includes('prepaidUnits'))).toBe(true);
    expect(p.sources.filter((s) => s.authority === 'vendor' && s.url?.startsWith('https://learn.microsoft.com/')).length).toBeGreaterThanOrEqual(4);
  });
});
