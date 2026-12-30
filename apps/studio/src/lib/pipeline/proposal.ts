import { normaliseCase } from '../case';
import { againstTarget, computeRollout, rolloutFor } from '../case/rollout';
import type { AccountLinks, Case, RolloutWave, Workshop } from '../model';
import type { AccountPosition } from '../position';
import { positionRecords, ratePerCredit, targetTotals, usd, type TargetTotals } from '../position/format';
import { capital, TERMS } from '../terms';
import type {
  ApprovedProposal, ExistingRecord, LineState, OperationResult, OperationState, PipelineJournal, PipelineLine, PipelineOperation, ReconciledLine,
} from './types';

/*
 * The pipeline a workshop proposes for the CRM, from its case's rollout: an opportunity for the work, and a milestone for each wave with its
 * date and its consumption a month. Each line has a stable key, written into the CRM record's description, so the proposal can be
 * reconciled with what the CRM holds: new, update, covered or conflict. Cowork writes nothing until the seller approves; the approved
 * proposal becomes a journal of operations, each committed, unresolved or outstanding. Nothing here reads or writes storage.
 */

/** The workload a Cowork milestone is recorded under. */
export const WORKLOAD = 'Copilot Credits (Cowork)';
/** How many approved proposals a workshop keeps. */
const KEEP = 10;
const NAME_MAX = 100;

/** The reconciliation key of a workshop's opportunity (part `opportunity`) or of one of its milestones (part: its wave's ID). */
export const pipelineKey = (workshopId: string, part: string) => `rs:${workshopId}:${part}`;
const KEY = /rs:w_[A-Za-z0-9_-]{6,40}:[a-z0-9][a-z0-9-]{0,39}/g;
/** The Studio keys a CRM record's name or text carries. */
export const keysIn = (text?: string): string[] => [...new Set((text ?? '').match(KEY) ?? [])];
const keysOf = (e: ExistingRecord) => keysIn(`${e.name} ${e.text ?? ''}`);

/** Why a pipeline cannot be proposed or recorded, with what to do about it. */
export class PipelineError extends Error {
  constructor(message: string, readonly remedy: string) { super(message); }
}

/** USD a credit for the pipeline: the account's own rate, else the case's price when the case is in dollars, else the list price. */
export function usdPerCredit(c: Case, p?: AccountPosition): { rate: number; from: 'account' | 'case' | 'list' } {
  if (p) return { rate: ratePerCredit(p), from: 'account' };
  const price = c.cost.pricePerCredit.value;
  return c.currency === 'USD' && price !== null && price > 0 ? { rate: price, from: 'case' } : { rate: 0.01, from: 'list' };
}

const cut = (s: string, max = NAME_MAX) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);
const whole = (n: number) => Math.round(n);

/**
 * The lines for a workshop's rollout: its opportunity first, then a milestone for each wave in date order. Money is the low end of the
 * case's credits (the floor to commit to) at `perCredit` USD a credit; each description ends with "Ref: <key>".
 */
export function pipelineLines(input: { workshopId: string; customer: string; process: string; result: NonNullable<ReturnType<typeof computeRollout>>; perCredit: number }): PipelineLine[] {
  const { workshopId, customer, process, result, perCredit } = input;
  const opportunity = pipelineKey(workshopId, 'opportunity');
  const milestones: PipelineLine[] = result.milestones.map((m) => {
    const key = pipelineKey(workshopId, m.id);
    const credits = whole(m.credits.low);
    return {
      key, kind: 'milestone', name: cut(`${process}: ${m.name}`), parent: opportunity, due: m.due, monthly: whole(credits * perCredit), credits, users: m.users,
      workload: WORKLOAD, commitment: 'Uncommitted',
      description: `${m.name}: ${m.users} more people use Copilot Cowork for ${process} from ${m.due}, about ${credits.toLocaleString('en-GB')} credits a month at full use. Planned in Reimagination Studio. Ref: ${key}`,
    };
  });
  if (!milestones.length) return [];
  const users = milestones.reduce((n, m) => n + m.users, 0), credits = milestones.reduce((n, m) => n + m.credits, 0);
  const firstYear = result.months.slice(0, 12).reduce((n, m) => n + m.credits.low * perCredit, 0);
  return [{
    key: opportunity, kind: 'opportunity', name: cut(`Copilot Cowork: ${process}`), due: milestones[0].due,
    monthly: milestones.reduce((n, m) => n + m.monthly, 0), revenue: whole(firstYear), credits, users, workload: WORKLOAD, commitment: 'Uncommitted',
    description: `Copilot Cowork for ${process} at ${customer}: ${users} people in ${milestones.length} ${milestones.length === 1 ? 'wave' : 'waves'} from ${milestones[0].due}, about ${credits.toLocaleString('en-GB')} credits a month at full use. Planned in Reimagination Studio. Ref: ${opportunity}`,
  }, ...milestones];
}

const words = (s: string) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((w) => w.length > 1 && !GENERIC.has(w)));
const GENERIC = new Set(['the', 'and', 'for', 'with', 'of', 'to', 'in', 'on', 'copilot', 'cowork', 'microsoft', 'agent', 'agents']);
/** Whether two names say the same thing: most of their words in common, leaving out the product's own names. */
export function alike(a: string, b: string): boolean {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return false;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both) >= 0.6;
}
const CLOSED = /complet|cancel|lost|won|closed|inactive/i;

/** What a keyed record says differently from the line: its date (by month) and its consumption a month (by more than 5%). */
function differences(line: PipelineLine, e: ExistingRecord): string[] {
  const out: string[] = [];
  if (e.due && e.due.slice(0, 7) !== line.due.slice(0, 7)) out.push(`its date is ${e.due.slice(0, 10)}, not ${line.due}`);
  if (e.monthly !== undefined && Math.abs(e.monthly - line.monthly) > Math.max(1, line.monthly * 0.05)) out.push(`its monthly use is ${usd(e.monthly)}, not ${usd(line.monthly)}`);
  return out;
}

/**
 * How each line stands against the CRM's records. A record carrying the line's key is the line: covered when it says the same, an update
 * when it does not, a conflict when it is closed. Otherwise a record of the same kind, without any Studio key, whose name says the same
 * may be the same work, entered by hand: a conflict for the seller to decide. Anything else is new.
 */
export function reconcile(lines: PipelineLine[], existing: ExistingRecord[]): ReconciledLine[] {
  const keyed = new Map<string, ExistingRecord>();
  for (const e of existing) for (const k of keysOf(e)) if (!keyed.has(k)) keyed.set(k, e);
  const loose = existing.filter((e) => !keysOf(e).length);
  return lines.map((line): ReconciledLine => {
    const match = keyed.get(line.key);
    const named = (e: ExistingRecord) => `"${e.name}"${e.number ? ` (${e.number})` : ''}`;
    if (match) {
      const diff = differences(line, match);
      if (!diff.length) return { ...line, state: 'covered', match };
      if (CLOSED.test(match.status ?? '')) return { ...line, state: 'conflict', match, why: `${capital(TERMS.crm)} has ${named(match)} as ${match.status}, so it cannot be changed: ${diff.join(' and ')}. The seller decides.` };
      return { ...line, state: 'update', match, why: `${capital(TERMS.crm)} has ${named(match)}, but ${diff.join(' and ')}.` };
    }
    const like = loose.find((e) => e.kind === line.kind && alike(e.name, line.name));
    if (like) return { ...line, state: 'conflict', match: like, why: `${capital(TERMS.crm)} has ${named(like)}, which may be the same work. The seller decides.` };
    return { ...line, state: 'new' };
  });
}

/** A short, stable ID for what the seller is shown: the same lines in the same states give the same ID. */
function digest(text: string): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 0x01000193);
    b = Math.imul(b ^ ch, 0x5bd1e995);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
export const proposalId = (lines: ReconciledLine[]) => `p_${digest(JSON.stringify(lines.map((l) => [l.key, l.state, l.due, l.monthly, l.users, l.credits, l.match?.id ?? l.match?.number ?? ''])))}`;

const COUNT_STATES: LineState[] = ['new', 'update', 'covered', 'conflict'];
const OP_STATES: OperationState[] = ['committed', 'unresolved', 'outstanding'];
/** How many operations of an approved proposal are committed, unresolved and outstanding. */
export const journalCounts = (entry: ApprovedProposal) => Object.fromEntries(OP_STATES.map((s) => [s, entry.operations.filter((o) => o.state === s).length])) as Record<OperationState, number>;

/** What get_pipeline_proposal returns: the lines reconciled with the CRM, the totals against the account's target, and the latest approval. */
export type PipelineProposal = {
  proposal_id: string;
  workshop_id: string;
  customer: string;
  process: string;
  account: { name: string; tpid?: number; msx_account_id?: string; opportunity_numbers?: string[] };
  /** The rollout the lines come from; `filled` when it is the Studio's, not yet confirmed by the seller. */
  rollout: { start: string; ramp: number; waves: RolloutWave[]; filled: boolean };
  usd_per_credit: number;
  rate_from: 'account' | 'case' | 'list';
  lines: ReconciledLine[];
  existing: ExistingRecord[];
  /** Where the existing records came from: the CRM tool's read, the account position's milestones, or none. */
  existing_from: 'crm' | 'position' | 'none';
  counts: Record<LineState, number>;
  /** USD: a month at full use and in the first 12 months; with a position, the account's target and what this adds to it. */
  totals: { monthly: number; first_year: number } & TargetTotals;
  /** The latest approved proposal, with each operation's state. */
  approved?: { proposal_id: string; approved_at: string; current: boolean; counts: Record<OperationState, number>; operations: PipelineOperation[] };
};

/**
 * The proposal for a workshop: its case's rollout (as set, or as the Case tab fills it in) as an opportunity and a milestone for each
 * wave, reconciled with the CRM's records (`existing`, else the account position's milestones), with the totals against the account's
 * target when there is a position. Throws PipelineError when the workshop has no case, or the case cannot be rolled out.
 */
export function pipelineProposal(
  w: Workshop, existing?: ExistingRecord[], ctx: { position?: AccountPosition; links?: AccountLinks; tpid?: number; today?: Date } = {},
): PipelineProposal {
  if (!w.case) throw new PipelineError('This workshop has no case yet.', 'Analyse the workshop first: the pipeline comes from its case.');
  const c = normaliseCase(w.case);
  const { rollout, filled } = rolloutFor(c, undefined, ctx.today);
  const result = computeRollout(c, rollout);
  if (!result) throw new PipelineError('The case does not say how many people do the work, or how much of it there is.', 'Add the team\'s people and work a month on the Case tab, then ask again.');
  const position = ctx.position ?? w.position;
  const rate = usdPerCredit(c, position);
  const lines = pipelineLines({ workshopId: w.id, customer: w.context.customer, process: w.context.process, result, perCredit: rate.rate });
  if (!lines.length) throw new PipelineError('The rollout has nobody in it.', 'Add people to a wave of the rollout on the Case tab, then ask again.');
  const records = existing ?? positionRecords(position);
  const from = existing ? 'crm' : records.length ? 'position' : 'none';
  const reconciled = reconcile(lines, records);
  const id = proposalId(reconciled);
  const fit = position ? againstTarget(result, position) : undefined;
  const latest = w.pipeline?.proposals.at(-1);
  const links = ctx.links ?? {};
  const tpid = ctx.tpid ?? links.tpid ?? position?.account.tpid;
  return {
    proposal_id: id, workshop_id: w.id, customer: w.context.customer, process: w.context.process,
    account: {
      name: position?.account.name ?? w.context.customer, ...(tpid ? { tpid } : {}), ...(links.msx_account_id ? { msx_account_id: links.msx_account_id } : {}),
      ...(links.msx_opportunity_numbers?.length ? { opportunity_numbers: links.msx_opportunity_numbers } : {}),
    },
    rollout: { ...rollout, filled }, usd_per_credit: rate.rate, rate_from: rate.from,
    lines: reconciled, existing: records, existing_from: from,
    counts: Object.fromEntries(COUNT_STATES.map((s) => [s, reconciled.filter((l) => l.state === s).length])) as Record<LineState, number>,
    totals: {
      monthly: lines[0].monthly, first_year: lines[0].revenue ?? 0, ...(fit ? targetTotals(fit) : {}),
    },
    ...(latest ? { approved: { proposal_id: latest.id, approved_at: latest.approvedAt, current: latest.id === id, counts: journalCounts(latest), operations: latest.operations } } : {}),
  };
}

/**
 * The journal with a proposal approved: an outstanding operation for each line to create (new, and any conflict the seller chose to create
 * anyway, by key in `include`) or update. A milestone goes under the opportunity the CRM already has when the opportunity line matched one.
 * Approving the same proposal again changes nothing; the journal keeps the last ten.
 */
export function approve(journal: PipelineJournal | undefined, id: string, lines: ReconciledLine[], at: string, include: string[] = []): { journal: PipelineJournal; entry: ApprovedProposal } {
  const proposals = journal?.proposals ?? [];
  const known = proposals.find((p) => p.id === id);
  if (known) return { journal: { proposals }, entry: known };
  const ids = (e?: ExistingRecord) => (e?.id || e?.number ? { ...(e.id ? { id: e.id } : {}), ...(e.number ? { number: e.number } : {}) } : undefined);
  const opportunity = lines.find((l) => l.kind === 'opportunity');
  const create = (l: ReconciledLine) => l.state === 'new' || (l.state === 'conflict' && include.includes(l.key));
  const parent = opportunity && !create(opportunity) ? ids(opportunity.match) : undefined;
  const operations: PipelineOperation[] = lines.filter((l) => create(l) || l.state === 'update').map((l) => {
    const { state: _s, match: _m, why: _w, ...line } = l;
    const action = create(l) ? 'create' as const : 'update' as const;
    const record = action === 'update' ? ids(l.match) : undefined;
    return {
      key: line.key, kind: line.kind, action, line, ...(record ? { record } : {}),
      ...(line.kind === 'milestone' && action === 'create' && parent ? { parent } : {}), state: 'outstanding' as const, attempts: 0,
    };
  });
  const entry: ApprovedProposal = {
    id, approvedAt: at, operations,
    covered: lines.filter((l) => l.state === 'covered').map((l) => l.key),
    conflicts: lines.filter((l) => l.state === 'conflict' && !include.includes(l.key)).map((l) => l.key),
  };
  return { journal: { proposals: [...proposals, entry].slice(-KEEP) }, entry };
}

/**
 * The operations still to do, in order (the opportunity first), each milestone to create with the record of its opportunity once the CRM
 * has it: the one it matched at approval, or the one this proposal created.
 */
export function pending(entry: ApprovedProposal): PipelineOperation[] {
  const made = entry.operations.find((o) => o.kind === 'opportunity' && o.action === 'create');
  return entry.operations.filter((o) => o.state !== 'committed').map((o) => {
    if (o.kind !== 'milestone' || o.action !== 'create' || o.parent || made?.state !== 'committed' || !made.record) return o;
    return { ...o, parent: made.record };
  });
}

/**
 * The journal entry with what the CRM tool reported: an operation that worked is committed, with the record it made or changed; one that
 * failed is unresolved, with the error, unless it was committed before. Results for keys the entry does not have are returned as unknown.
 */
export function recordResults(entry: ApprovedProposal, results: OperationResult[], at: string): { entry: ApprovedProposal; unknown: string[] } {
  const byKey = new Map(results.map((r) => [r.key, r]));
  const unknown = results.filter((r) => !entry.operations.some((o) => o.key === r.key)).map((r) => r.key);
  const operations = entry.operations.map((o): PipelineOperation => {
    const r = byKey.get(o.key);
    if (!r) return o;
    const { error: _e, ...rest } = o;
    const tool = r.tool ? { tool: r.tool.slice(0, 80) } : {};
    if (r.ok) {
      const record = { ...(o.action === 'update' ? o.record : {}), ...(r.id ? { id: r.id.slice(0, 120) } : {}), ...(r.number ? { number: r.number.slice(0, 60) } : {}) };
      return { ...rest, ...tool, ...(Object.keys(record).length ? { record } : {}), state: 'committed', attempts: o.attempts + 1, at };
    }
    return { ...rest, ...tool, state: o.state === 'committed' ? 'committed' : 'unresolved', attempts: o.attempts + 1, error: (r.error || 'The CRM tool did not say whether it worked.').slice(0, 400), at };
  });
  return { entry: { ...entry, operations }, unknown };
}

/**
 * The journal entry settled against what the CRM shows now: an operation not yet committed whose record now carries its key is committed
 * (a create as soon as the record is there; an update once its date and consumption match), with the record's ID and number.
 */
export function settle(entry: ApprovedProposal, existing: ExistingRecord[], at: string): { entry: ApprovedProposal; changed: boolean } {
  let changed = false;
  const operations = entry.operations.map((o): PipelineOperation => {
    if (o.state === 'committed') return o;
    const e = existing.find((x) => keysOf(x).includes(o.key));
    if (!e || (o.action === 'update' && differences(o.line, e).length)) return o;
    changed = true;
    const { error: _e, ...rest } = o;
    return { ...rest, record: { ...(e.id ? { id: e.id } : {}), ...(e.number ? { number: e.number } : {}) }, state: 'committed', at };
  });
  return { entry: changed ? { ...entry, operations } : entry, changed };
}
