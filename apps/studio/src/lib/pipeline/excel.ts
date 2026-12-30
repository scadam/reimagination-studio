import { makeXlsx } from '../office/xlsx';
import { TERMS } from '../terms';
import type { PipelineProposal } from './proposal';
import type { LineState, OperationState, PipelineOperation } from './types';

/**
 * The columns of the pipeline sheet, as the CRM names its fields: one row for the opportunity and one for each milestone, with the reference
 * to paste into the description, how each line stands, and the CRM's record once there is one.
 */
export const PIPELINE_COLUMNS = [
  'Type', 'Opportunity', 'Milestone', 'Account', TERMS.accountNumberLabel, `${TERMS.crmLabel} account ID`, 'Workload', 'Date', 'Monthly use (USD)', 'Estimated revenue (USD)',
  'Commitment', 'Credits a month', 'People', 'Description', 'Reference', 'State', `${TERMS.crmLabel} record`, 'Note',
];

/** Each state as the sheet says it: how a line stands against the CRM, or how its approved operation went. */
export const STATE_WORDS: Record<LineState | OperationState, string> = {
  new: 'New', update: 'Update', covered: `Already in ${TERMS.crm}`, conflict: 'Check first',
  committed: `Saved in ${TERMS.crm}`, unresolved: `Not confirmed: check ${TERMS.crm}`, outstanding: 'Not saved yet',
};

/**
 * The proposal as a workbook the seller can enter in the CRM by hand when Cowork could not: the opportunity first, then each milestone, each
 * line with its state (its operation's, when the proposal was approved, else how it stands against the CRM), and a short sheet on how to use it.
 */
export async function pipelineWorkbook(p: PipelineProposal): Promise<Buffer> {
  const ops = new Map<string, PipelineOperation>(p.approved?.current ? p.approved.operations.map((o) => [o.key, o]) : []);
  const opportunity = p.lines.find((l) => l.kind === 'opportunity');
  const rows = p.lines.map((l) => {
    const op = ops.get(l.key);
    const record = op?.record ?? l.match;
    const msx = [record?.number, record?.id].filter(Boolean).join(' · ');
    return [
      l.kind === 'opportunity' ? 'Opportunity' : 'Milestone', opportunity?.name ?? '', l.kind === 'milestone' ? l.name : '',
      p.account.name, p.account.tpid ?? null, p.account.msx_account_id ?? '', l.workload, l.due, l.monthly, l.revenue ?? null,
      l.commitment, l.credits, l.users, l.description, l.key, STATE_WORDS[op?.state ?? l.state], msx, op?.error ?? l.why ?? '',
    ];
  });
  const about: (string | number | null)[][] = [
    ['Enter the opportunity first, then each milestone under it.'],
    ['Paste each description as it is: its reference lets the Studio find the record again.'],
    ['Monthly use is the low end of the case’s cost, at full use, in US dollars.'],
    [`USD ${p.usd_per_credit} a credit (${p.rate_from === 'account' ? 'the account’s own rate' : p.rate_from === 'case' ? 'the case’s price' : 'list price'}).`],
    [`Proposal ${p.proposal_id}, for ${p.customer}: ${p.process}.`],
  ];
  return makeXlsx({
    title: `Pipeline for ${p.customer}: ${p.process}`,
    sheets: [
      { name: 'Pipeline', columns: [...PIPELINE_COLUMNS], rows, widths: [12, 34, 34, 24, 10, 16, 24, 12, 12, 14, 14, 12, 8, 60, 34, 22, 20, 48] },
      { name: 'How to use it', columns: ['How to use it'], rows: about, widths: [100] },
    ],
  });
}
