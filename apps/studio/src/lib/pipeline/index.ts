import { getWorkshop, readTree, updateWorkshop } from '../data';
import type { User } from '../identity/session';
import type { Workshop } from '../model';
import { customerPosition } from '../position/load';
import { pipelineWorkbook } from './excel';
import { approve, journalCounts, pending, PipelineError, pipelineProposal, type PipelineProposal, recordResults, settle } from './proposal';
import type { ApprovedProposal, ExistingRecord, OperationResult } from './types';

export * from './types';
export * from './proposal';
export { PIPELINE_COLUMNS, pipelineWorkbook, STATE_WORDS } from './excel';

/*
 * The pipeline for the MCP layer: what Cowork calls to show a workshop's proposal, approve it, record what the seller's CRM tool wrote
 * (msx-mcp or Dynamics 365 Sales; any connected one), and get the Excel sheet when the writing failed. Nothing is written to a CRM here.
 */

/** What the proposal needs besides the workshop: the account's links and number, and the newest account position for the customer. */
async function contextOf(user: User, w: Workshop) {
  const tree = await readTree(user);
  const process = tree.processes.find((p) => p.id === w.processId);
  const tpid = tree.customers.find((c) => c.id === w.customerId)?.tpid ?? process?.account?.tpid;
  const position = w.position ?? (await customerPosition(user, w.id).catch(() => ({ position: undefined }))).position;
  return { links: process?.account, ...(tpid ? { tpid } : {}), ...(position ? { position } : {}) };
}

/** An approved proposal as the MCP layer returns it: its operations, those still to do (each milestone with its opportunity), and the counts. */
function journalView(entry: ApprovedProposal) {
  return {
    proposal_id: entry.id, approved_at: entry.approvedAt, counts: journalCounts(entry), operations: entry.operations, to_do: pending(entry),
    covered: entry.covered, conflicts: entry.conflicts,
  };
}

/**
 * get_pipeline_proposal: the workshop's pipeline proposal, reconciled with `existing` (the records the seller's CRM tool read for the
 * account; without them, the account position's milestones). The latest approved proposal is first settled against `existing`: an
 * operation whose record the CRM now shows is committed, and kept so. Throws PipelineError (with a remedy) when there is no case to use.
 */
export async function getPipelineProposal(user: User, workshopId: string, existing?: ExistingRecord[]): Promise<PipelineProposal> {
  let w = await getWorkshop(user, workshopId);
  const latest = w.pipeline?.proposals.at(-1);
  if (existing?.length && latest && settle(latest, existing, '').changed) {
    const at = new Date().toISOString();
    w = await updateWorkshop(user, workshopId, (x) => {
      const list = x.pipeline?.proposals ?? [];
      if (list.length) x.pipeline = { proposals: [...list.slice(0, -1), settle(list[list.length - 1], existing, at).entry] };
      return x;
    });
  }
  return pipelineProposal(w, existing, await contextOf(user, w));
}

/**
 * approve_pipeline_proposal: the seller approved the proposal they were shown (`proposalId`), so it becomes the journal's operations, all
 * outstanding. `existing` must be what the proposal was shown with; `include` names conflicts (by key) the seller chose to create anyway.
 * A proposal that changed since it was shown is refused; approving the same one again changes nothing.
 */
export async function approvePipelineProposal(user: User, workshopId: string, proposalId: string, existing?: ExistingRecord[], include: string[] = []) {
  const w = await getWorkshop(user, workshopId);
  const proposal = pipelineProposal(w, existing, await contextOf(user, w));
  if (proposal.proposal_id !== proposalId) {
    throw new PipelineError('The proposal has changed since the seller saw it.', 'Show the proposal again with get_pipeline_proposal, and ask the seller to approve the new one.');
  }
  const at = new Date().toISOString();
  const entry = await updateWorkshop(user, workshopId, (x) => {
    const done = approve(x.pipeline, proposalId, proposal.lines, at, include);
    x.pipeline = done.journal;
    return done.entry;
  });
  return { workshop_id: workshopId, account: proposal.account, ...journalView(entry) };
}

/**
 * record_pipeline_result: what the CRM tool did with each operation of an approved proposal (the latest, unless `proposalId` names one):
 * committed with the record it made or changed, or unresolved with its error. `excel_needed` says the seller should get the Excel sheet.
 */
export async function recordPipelineResult(user: User, workshopId: string, results: OperationResult[], proposalId?: string) {
  const at = new Date().toISOString();
  const { entry, unknown } = await updateWorkshop(user, workshopId, (x) => {
    const list = x.pipeline?.proposals ?? [];
    const i = proposalId ? list.findIndex((p) => p.id === proposalId) : list.length - 1;
    if (i < 0) throw new PipelineError('This workshop has no approved pipeline proposal to record against.', 'Show the proposal with get_pipeline_proposal and ask the seller to approve it first.');
    const done = recordResults(list[i], results, at);
    x.pipeline = { proposals: list.map((p, k) => (k === i ? done.entry : p)) };
    return done;
  });
  const view = journalView(entry);
  return { workshop_id: workshopId, ...view, excel_needed: view.counts.unresolved + view.counts.outstanding > 0, ...(unknown.length ? { unknown_keys: unknown } : {}) };
}

/**
 * get_pipeline_excel: the proposal as an Excel workbook with the CRM's columns and each line's state, for the seller to enter by hand when
 * Cowork could not; named for the customer and the work.
 */
export async function pipelineExcel(user: User, workshopId: string, existing?: ExistingRecord[]): Promise<{ name: string; bytes: Buffer; proposal: PipelineProposal }> {
  const proposal = await getPipelineProposal(user, workshopId, existing);
  const safe = `${proposal.customer} - ${proposal.process}`.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { name: `Pipeline - ${safe}.xlsx`, bytes: await pipelineWorkbook(proposal), proposal };
}
