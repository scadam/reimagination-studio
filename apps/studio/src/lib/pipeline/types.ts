/*
 * The pipeline a workshop proposes for the CRM, and the journal of what an approved proposal wrote there. Types only: the workshop record
 * (lib/model.ts) carries the journal, and the browser may read it.
 */

/** What a CRM record is: an opportunity, or a milestone under one. */
export type PipelineKind = 'opportunity' | 'milestone';

/** One opportunity or milestone the Studio proposes, from the case's rollout. Money is USD, as Copilot Credits are priced. */
export type PipelineLine = {
  /**
   * The stable reconciliation key: rs:<workshop ID>:opportunity, or rs:<workshop ID>:<wave ID> for a milestone. It is written into the
   * record's description ("Ref: <key>"), so a later read of the CRM finds the record again, whatever it is called by then.
   */
  key: string;
  kind: PipelineKind;
  name: string;
  /** A milestone's opportunity, by its key. */
  parent?: string;
  /** yyyy-mm-dd: the milestone's date, or the opportunity's estimated close (its first milestone's date). */
  due: string;
  /** Consumption a month at full use, at the low end of the case's cost (the floor to commit to), in USD. */
  monthly: number;
  /** The opportunity only: consumption in its first 12 months, in USD. */
  revenue?: number;
  /** Copilot Credits a month at full use, at the low end. */
  credits: number;
  /** The people the wave adds (a milestone), or all of them (the opportunity). */
  users: number;
  workload: string;
  /** Uncommitted: the organisation has not committed to it yet. */
  commitment: 'Uncommitted';
  /** The text for the record's description, ending with "Ref: <key>". */
  description: string;
};

/** A record the CRM already holds, as the user's CRM tool read it (Dynamics 365 Sales, for example, or the account position's milestones). */
export type ExistingRecord = {
  kind: PipelineKind;
  id?: string;
  /** The record's number, e.g. 7-0000000000, when the CRM gives one. */
  number?: string;
  name: string;
  /** A milestone's opportunity: its ID, number or name. */
  parent?: string;
  /** yyyy-mm-dd. */
  due?: string;
  monthly?: number;
  workload?: string;
  status?: string;
  commitment?: string;
  /** The description or comments: where the Studio's reference is found. */
  text?: string;
};

/**
 * How a proposed line stands against the CRM: new (nothing like it there), update (the record with its key differs), covered (the record
 * with its key already says this) or conflict (a record that may be the same work, or a closed one: the user decides).
 */
export type LineState = 'new' | 'update' | 'covered' | 'conflict';
/** A proposed line with how it stands against the CRM, the record it matched and, for update and conflict, why in a sentence. */
export type ReconciledLine = PipelineLine & { state: LineState; match?: ExistingRecord; why?: string };

/** An approved operation's state: committed (the CRM has it), unresolved (the write failed or did not say), outstanding (not tried yet). */
export type OperationState = 'committed' | 'unresolved' | 'outstanding';
/** One write an approved proposal asks of the CRM: the line to create or update, and how it went. */
export type PipelineOperation = {
  key: string;
  kind: PipelineKind;
  action: 'create' | 'update';
  /** The line as approved. */
  line: PipelineLine;
  /** The record to update, or the one the write made. */
  record?: { id?: string; number?: string };
  /** A milestone's opportunity in the CRM, when it already had one at approval. */
  parent?: { id?: string; number?: string };
  state: OperationState;
  attempts: number;
  /** The CRM tool that wrote it (Dynamics 365 Sales, for example), and what went wrong when it did not. */
  tool?: string;
  error?: string;
  /** When its state last changed. */
  at?: string;
};
/** A proposal the user approved, with its operations; the lines already in the CRM and those left to the user, by key. */
export type ApprovedProposal = {
  id: string;
  approvedAt: string;
  operations: PipelineOperation[];
  covered: string[];
  conflicts: string[];
};
/** The journal a workshop keeps of its approved proposals, oldest first. */
export type PipelineJournal = { proposals: ApprovedProposal[] };

/** What the CRM tool reports for one operation: ok with the record it made or changed, or not, with the error. */
export type OperationResult = { key: string; ok: boolean; id?: string; number?: string; error?: string; tool?: string };
