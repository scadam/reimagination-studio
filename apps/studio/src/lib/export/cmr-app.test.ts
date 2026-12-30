import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-cmr-app-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
process.env.STUDIO_ANALYTICS = 'off';

const { cmrAppFiles, cmrAppPackage } = await import('./cmr-app');
const { tFor } = await import('../i18n/catalogs');
import type { Workshop } from '../model';

/** A workshop whose plan is an app for many people: the claims board. */
const workshop = (extra: Partial<Workshop> = {}): Workshop => ({
  id: 'w1', context: { customer: 'Contoso', process: 'Expense claims' }, locale: 'fr-FR',
  suggestions: [{
    id: 's_app', name: 'claims-board', title: 'Claims board', job: 'Shows every open claim and who must act on it.', routing: 'cmr',
    triggers: ['show me the open claims'], inputs: ['Claim form', 'Receipts'], outputs: ['Weekly claims summary'],
    steps: [{ text: 'Check each claim against the policy', uses: 'cowork' }, { text: 'Approve claims over 500', uses: 'human' }],
    builtins: ['SearchM365'], tools: ['list_claims'], why: 'Claims wait for days because nobody sees the queue.',
    conversion: { owner: 'Finance lead', measure: 'Claims paid within 5 days', period: 'Q1' },
  }],
  toBe: {
    lanes: [{ id: 'l1', label: 'Claimant', kind: 'user' }, { id: 'l2', label: 'Finance approver', kind: 'role' }, { id: 'l3', label: 'Claims board', kind: 'skill' }],
    nodes: [{ id: 'n1', lane: 'l1', kind: 'user', label: 'Submits a claim' }, { id: 'n2', lane: 'l2', kind: 'step', label: 'Approves large claims' }, { id: 'n3', lane: 'l3', kind: 'skill', label: 'Checks the claim' }],
    edges: [],
  },
  grounding: { primer: { data: [{ name: 'Expense claim', kind: 'form', system: 'Concur', fields: ['Claim ID', 'Amount', 'Cost centre'] }] } },
  toolNeeds: [{ id: 'n_1', system: 'Concur', why: 'Claims live in Concur.', tools: [{ name: 'list_claims', description: 'List open claims.', readOnly: true }, { name: 'approve_claim', description: 'Approve a claim.', readOnly: false }] }],
  servers: [{ id: 'srv', kind: 'demo', name: 'Concur demo', system: 'Concur', url: '', token: 't', toolNames: ['list_claims', 'approve_claim'], needId: 'n_1', createdAt: '' }],
  case: {
    version: 2, currency: 'GBP', work: { item: 'claim', items: 'claims' },
    outcomes: [{ id: 'o1', name: 'Claims paid on time', measure: 'of claims paid within 5 days', unit: '%', better: 'up', baseline: { value: 60, basis: 'evidence' }, target: { value: 90, basis: 'input' }, kind: 'kpi', link: 'Pay on time by the claims board', skill: 'claims-board' }],
  },
  demoKit: {
    locale: 'en-GB',
    documents: [
      { file: 'open-claims.csv', kind: 'csv', title: 'Open claims', purpose: 'The queue', sheets: [{ name: 'Claims', columns: ['Claim ID', 'Amount'], rows: [['C-1', 120], ['C-2', 640]] }] },
      { file: 'policy.md', kind: 'md', title: 'Expenses policy', purpose: 'The rules', blocks: [{ kind: 'paragraph', text: 'Claims over 500 need approval.' }] },
    ],
  },
  ...extra,
} as unknown as Workshop);

const text = (files: Awaited<ReturnType<typeof cmrAppFiles>>, p: string) => String(files.find((f) => f.path === p)?.body ?? '');

describe('the app package of a plan that is an app (Copilot Managed Runtime)', () => {
  it('is written from what the workshop holds: users, screens, data, connections, governance and measures', async () => {
    const t = tFor('en-GB');
    const files = await cmrAppFiles(workshop(), 's_app', 'en-GB');
    expect(files.map((f) => f.path)).toEqual(['README.md', 'app-brief.md', 'prompt.md', 'sample-data/open-claims.csv', 'sample-data/policy.md']);
    const readme = text(files, 'README.md');
    expect(readme).toContain(t('cmrApp.publishCmr'));
    expect(readme).toContain(t('cmrApp.fileSamples'));
    const brief = text(files, 'app-brief.md');
    expect(brief).toContain('- **Claimant**: Submits a claim');
    expect(brief).toContain('- **Finance approver**: Approves large claims');
    expect(brief).not.toContain('**Claims board**:');
    expect(brief).toContain(t('cmrApp.screenList', { item: 'claim' }));
    expect(brief).toContain(t('cmrApp.screenDecide', { decisions: 'Approve claims over 500' }));
    expect(brief).toContain('- **Expense claim** (Concur): Claim ID, Amount, Cost centre');
    expect(brief).toContain(`- **Concur**: ${t('tools.labelDemo')} · ${t('tools.permWrite')}. Claims live in Concur.`);
    expect(brief).toContain(t('cmrApp.m365'));
    expect(brief).toMatch(/\*\*Claims paid on time\*\*: 60\s?% → 90\s?% of claims paid within 5 days/);
    expect(brief).toContain('Claims paid within 5 days (Finance lead, Q1)');
    // The prompt is ready for the app builder, and asks for the app in the language of the workshop.
    const prompt = text(files, 'prompt.md');
    expect(prompt).toContain('# Build this app: Claims board');
    expect(prompt).toContain('Copilot Managed Runtime');
    expect(prompt).toContain('Write every word people see in French (France)');
    expect(prompt).toContain('sample-data/ (open-claims.csv, policy.md)');
    expect(text(files, 'sample-data/open-claims.csv')).toContain('C-2,640');
  });

  it('says what is not known yet, and leaves out sample data when the demo is not designed', async () => {
    const t = tFor('en-GB');
    const files = await cmrAppFiles(workshop({ grounding: undefined, demoKit: undefined, toolNeeds: [], servers: [], case: undefined }), 's_app', 'en-GB');
    expect(files.map((f) => f.path)).toEqual(['README.md', 'app-brief.md', 'prompt.md']);
    expect(text(files, 'README.md')).not.toContain(t('cmrApp.fileSamples'));
    expect(text(files, 'app-brief.md')).toContain(t('cmrApp.dataNone'));
    expect(text(files, 'app-brief.md')).toContain(t('cmrApp.screenList', { item: t('case.defaultItem') }));
    expect(text(files, 'prompt.md')).toContain('Make a few made-up records');
  });

  it('zips the same files the same way each time, named after the plan', async () => {
    const one = await cmrAppPackage(workshop(), 's_app');
    const two = await cmrAppPackage(workshop(), 's_app');
    expect(one.fileName).toBe('claims-board-app-package.zip');
    expect(one.zip.equals(two.zip)).toBe(true);
    expect(Object.keys((await JSZip.loadAsync(one.zip)).files)).toContain('app-brief.md');
    await expect(cmrAppPackage(workshop(), 's_gone')).rejects.toThrow('Skill not found.');
  });
});
