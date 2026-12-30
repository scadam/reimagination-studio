import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { TERMS } from '../terms';
import { normaliseCase } from '../case';
import type { Case, Workshop } from '../model';
import { PIPELINE_COLUMNS, pipelineWorkbook } from './excel';
import { approve, keysIn, pending, pipelineKey, pipelineProposal, reconcile, recordResults, settle } from './proposal';
import type { ExistingRecord } from './types';

const fig = (value: number | null) => ({ value, basis: 'assumption' as const });
const ID = 'w_test123456';
const key = (part: string) => pipelineKey(ID, part);

/** Six people work 1,450 orders a month at 200 credits a run: a pilot of two from January 2027, the other four from April. */
function workshop(rollout: Partial<NonNullable<Case['rollout']>> = {}): Workshop {
  return {
    id: ID, customerId: 'c_1', processId: 'p_1', name: 'Workshop', createdAt: '2026-12-01', updatedAt: '2026-12-01',
    context: { customer: 'Contoso', process: 'Order recovery' }, notes: '', evidence: [], suggestions: [], toolNeeds: [], servers: [], skills: [],
    case: normaliseCase({
      currency: 'GBP', work: { item: 'order', items: 'orders', perMonth: fig(1450), people: fig(6) },
      cost: { pricePerCredit: fig(0.01), run: { low: fig(200), high: fig(400) }, runsPerItem: fig(1) },
      rollout: { start: '2027-01', ramp: 0, waves: [{ id: 'pilot', name: 'Pilot', users: 2, start: 1 }, { id: 'wave-1', name: 'Wave 1', users: 4, start: 4 }], ...rollout },
    }),
  };
}

describe('the pipeline proposal', () => {
  it('keys each line by its workshop and wave, and writes the key into the record, so a renamed wave keeps its key', () => {
    const p = pipelineProposal(workshop());
    expect(p.lines.map((l) => [l.kind, l.key, l.due, l.state])).toEqual([
      ['opportunity', key('opportunity'), '2027-01-01', 'new'], ['milestone', key('pilot'), '2027-01-01', 'new'], ['milestone', key('wave-1'), '2027-04-01', 'new'],
    ]);
    for (const l of p.lines) expect(keysIn(l.description)).toEqual([l.key]);
    // Two people at 1,450 ÷ 6 runs of 200 credits, at the list price of USD 0.01 a credit.
    expect(p.lines[1]).toMatchObject({ credits: 96_667, monthly: 967, users: 2, parent: key('opportunity'), workload: 'Copilot Credits (Cowork)' });
    expect(p.lines[0]).toMatchObject({ monthly: 967 + 1933, users: 6 });
    expect(p.rate_from).toBe('list');
    const renamed = pipelineProposal(workshop({ waves: [{ id: 'pilot', name: 'First users', users: 2, start: 1 }, { id: 'wave-1', name: 'Wave 1', users: 4, start: 4 }] }));
    expect(renamed.lines.map((l) => l.key)).toEqual(p.lines.map((l) => l.key));
    expect(pipelineProposal(workshop()).proposal_id).toBe(p.proposal_id);
    expect(pipelineProposal(workshop({ start: '2027-02' })).proposal_id).not.toBe(p.proposal_id);
  });

  it('reconciles with the CRM: covered, update, conflict and new', () => {
    const lines = pipelineProposal(workshop()).lines;
    const [opportunity, pilot] = lines;
    const existing: ExistingRecord[] = [
      { kind: 'opportunity', id: 'opp-1', name: 'Renamed in the CRM', due: opportunity.due, text: `Planned in Reimagination Studio. Ref: ${opportunity.key}` },
      { kind: 'milestone', id: 'ms-1', name: 'Pilot', due: '2027-02-15', monthly: pilot.monthly, text: `Ref: ${pilot.key}` },
      { kind: 'milestone', number: '7-0000000009', name: 'Order recovery – wave 1' },
      { kind: 'milestone', name: 'Order recovery: Wave 1', text: 'Ref: rs:w_other12345:wave-1' },
    ];
    const r = reconcile(lines, existing);
    expect(r.map((l) => l.state)).toEqual(['covered', 'update', 'conflict']);
    expect(r[1].why).toMatch(/its date is 2027-02-15, not 2027-01-01/);
    expect(r[2]).toMatchObject({ match: { number: '7-0000000009' } });
    expect(r[2].why).toMatch(/may be the same work/);
    // Another workshop's record, keyed as its own, is not this one's.
    expect(reconcile(lines, [existing[3]]).map((l) => l.state)).toEqual(['new', 'new', 'new']);
    const closed = reconcile(lines, [{ ...existing[1], status: 'Completed' }]);
    expect(closed[1].state).toBe('conflict');
  });

  it('journals an approved proposal: outstanding, then committed or unresolved, and settled by a later read of the CRM', () => {
    const lines = reconcile(pipelineProposal(workshop()).lines, [
      { kind: 'opportunity', id: 'opp-1', name: 'Order recovery', text: `Ref: ${key('opportunity')}` },
      { kind: 'milestone', id: 'ms-1', name: 'Pilot', due: '2027-03-01', text: `Ref: ${key('pilot')}` },
    ]);
    const { journal, entry } = approve(undefined, 'p_1', lines, '2026-12-10T10:00:00Z');
    expect(entry.covered).toEqual([key('opportunity')]);
    expect(entry.operations.map((o) => [o.key, o.action, o.state, o.record, o.parent])).toEqual([
      [key('pilot'), 'update', 'outstanding', { id: 'ms-1' }, undefined], [key('wave-1'), 'create', 'outstanding', undefined, { id: 'opp-1' }],
    ]);
    expect(approve(journal, 'p_1', lines, 'later').journal.proposals).toHaveLength(1);

    const done = recordResults(entry, [{ key: key('pilot'), ok: true }, { key: key('wave-1'), ok: false, error: 'Timed out.' }, { key: key('nope'), ok: true }], 'now');
    expect(done.entry.operations.map((o) => [o.state, o.error])).toEqual([['committed', undefined], ['unresolved', 'Timed out.']]);
    expect(done.unknown).toEqual([key('nope')]);
    expect(pending(done.entry).map((o) => o.key)).toEqual([key('wave-1')]);

    const settled = settle(done.entry, [{ kind: 'milestone', id: 'ms-2', number: '7-0000000010', name: 'Wave 1', text: `… Ref: ${key('wave-1')}` }], 'then');
    expect(settled.changed).toBe(true);
    expect(settled.entry.operations[1]).toMatchObject({ state: 'committed', record: { id: 'ms-2', number: '7-0000000010' } });
    expect(settled.entry.operations[1].error).toBeUndefined();
  });

  it('puts each new milestone under the opportunity the proposal created, once the CRM has it', () => {
    const lines = pipelineProposal(workshop()).lines;
    const { entry } = approve(undefined, 'p_2', lines, 'now');
    expect(pending(entry).map((o) => o.parent)).toEqual([undefined, undefined, undefined]);
    const made = recordResults(entry, [{ key: key('opportunity'), ok: true, id: 'opp-9', number: '7-OPP' }], 'now').entry;
    expect(pending(made).map((o) => [o.key, o.parent])).toEqual([[key('pilot'), { id: 'opp-9', number: '7-OPP' }], [key('wave-1'), { id: 'opp-9', number: '7-OPP' }]]);
  });

  it('writes an Excel sheet with columns ready for the CRM and each line’s state', async () => {
    const w = workshop();
    const shown = pipelineProposal(w);
    const { journal, entry } = approve(undefined, shown.proposal_id, shown.lines, 'now');
    const recorded = recordResults(entry, [{ key: key('opportunity'), ok: true, number: '7-OPP' }, { key: key('pilot'), ok: false, error: 'No access.' }], 'now').entry;
    const p = pipelineProposal({ ...w, pipeline: { proposals: [...journal.proposals.slice(0, -1), recorded] } });
    const zip = await JSZip.loadAsync(await pipelineWorkbook(p));
    const sheet = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
    const text = (xml: string) => [...xml.matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map((m) => m[1]);
    const cells = text(sheet);
    expect(cells.slice(0, PIPELINE_COLUMNS.length)).toEqual([...PIPELINE_COLUMNS]);
    expect(cells).toEqual(expect.arrayContaining(['Opportunity', 'Milestone', 'Copilot Cowork: Order recovery', 'Order recovery: Pilot', key('pilot'), `Saved in ${TERMS.crm}`, `Not confirmed: check ${TERMS.crm}`, 'Not saved yet', '7-OPP', 'No access.']));
    expect(cells.some((c) => c.endsWith(`Ref: ${key('wave-1')}`))).toBe(true);
    expect(await zip.file('xl/workbook.xml')!.async('string')).toMatch(/name="Pipeline".*name="How to use it"/);
  });
});
