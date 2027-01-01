import { randomBytes } from 'node:crypto';
import { GithubRequired } from '../github';
import { actorOf } from '../identity/session';
import { Busy, startJob as startStudioJob } from '../jobs';
import { shared } from '../shared';
import { getJson, putJson, store } from '../store';
import { CODES, ToolError } from './errors';
import type { Job, JobContext, JobKind, Principal, ToolErrorInfo } from './types';

/*
 * Long work runs as a job: the starting tool answers at once with a job id and the caller polls get_job. A job runs through the studio's
 * own job runner (so it counts towards the person's three runs, is waited for when a replica stops, and appears in the usage log like the
 * same run from the web interface) and keeps its own record in the person's space (`mcp/jobs/<id>.json`, with the result beside it), so
 * that any replica can answer for it and a record survives a restart. A run whose heartbeat stopped was ended by a restart and is
 * reported as failed, with a remedy, rather than left running.
 */
const STUDIO_KIND: Record<JobKind, string> = {
  analysis: 'analyse', forge: 'forge', mcp_build: 'server', presentation: 'deck', plugin_export: 'export', personalise: 'personalise',
  case_review: 'adjust', case_adjust: 'adjust', production: 'produce', goal: 'brief',
};
const HEARTBEAT_MS = 30_000;
const NOTE_WRITE_MS = 3_000;
const STALE_MS = 2 * 60_000;
const KEEP_DAYS = 30;
const KEEP_LIVE_MS = 60 * 60_000;
/** The error message of a job whose heartbeat stopped: the Studio restarted while it ran. */
export const RESTARTED = 'This job stopped when the Studio restarted.';
/** The shape of a job ID, job_ with the time it was created in base 36 and 12 random hex digits: any other ID is never looked up. */
export const JOB_ID = /^job_[0-9a-z]{8}[0-9a-f]{12}$/;

type LiveJob = Job & { partition: string; startedMs: number; estimateSeconds: number; timer?: ReturnType<typeof setTimeout>; beat?: ReturnType<typeof setInterval>; writing?: Promise<void> };
const live = shared('mcp-jobs', () => new Map<string, LiveJob>());
const swept = shared('mcp-jobs-swept', () => new Map<string, number>());

const dir = (partition: string) => `u/${partition}/mcp/jobs/`;
const summaryKey = (partition: string, id: string) => `${dir(partition)}${id}.json`;
const resultKey = (partition: string, id: string) => `${dir(partition)}${id}.result.json`;
const newId = () => `job_${Date.now().toString(36).padStart(8, '0')}${randomBytes(6).toString('hex')}`;
/** When a job was created, read from its ID, in milliseconds since 1970. */
export const jobTime = (id: string) => parseInt(id.slice(4, 12), 36);
const isLive = (j: Pick<Job, 'status'>) => j.status === 'queued' || j.status === 'running';

const summaryOf = (j: Job): Job => ({
  job_id: j.job_id, kind: j.kind, owner_oid: j.owner_oid, workshop_id: j.workshop_id,
  ...(j.customer_name ? { customer_name: j.customer_name } : {}), ...(j.tpid ? { tpid: j.tpid } : {}),
  status: j.status, progress: j.progress, step: j.step, created_at: j.created_at,
  ...(j.started_at ? { started_at: j.started_at } : {}), ...(j.finished_at ? { finished_at: j.finished_at } : {}),
  ...(j.error ? { error: j.error } : {}), ...(j.beat_at ? { beat_at: j.beat_at } : {}),
});

async function persist(job: LiveJob, withResult = false): Promise<void> {
  job.beat_at = new Date().toISOString();
  const record = summaryOf(job);
  const result = job.result;
  // One write at a time per job, in order, so a late progress write never replaces the final one.
  const next = (job.writing ?? Promise.resolve()).then(async () => {
    if (withResult && result !== undefined) await putJson(resultKey(job.partition, job.job_id), result);
    await putJson(summaryKey(job.partition, job.job_id), record);
  }).catch((error) => console.error('[mcp] job record write failed:', (error as Error).message));
  job.writing = next;
  await next;
}

function schedule(job: LiveJob) {
  if (job.timer || !isLive(job)) return;
  job.timer = setTimeout(() => { job.timer = undefined; if (isLive(job)) void persist(job); }, NOTE_WRITE_MS);
  job.timer.unref?.();
}

/** How far along a model run probably is, from how long it has run against how long it usually takes: never quite done until it is. */
const estimated = (job: LiveJob) => Math.min(95, Math.round(95 * (1 - Math.exp(-((Date.now() - job.startedMs) / 1000) / Math.max(20, job.estimateSeconds)))));

const SAFE = /^[^\n]{1,300}$/;
const LEAKY = /\bat\s+\S+\s*\(|[A-Za-z]:\\|\/(?:app|home|usr|var|tmp|node_modules|repo)\/|ENOENT|ECONN|EACCES/;

/**
 * A failure as a job reports it to the caller: a ToolError as it is, a missing or expired GitHub Copilot connection with its remedy, and
 * anything else as JOB_FAILED, quoting its message only when it is one plain line that gives away no file path, stack or system error.
 */
export function errorInfo(error: unknown): ToolErrorInfo {
  if (error instanceof ToolError) return { code: error.code, message: error.message, remediation: error.remediation, ...(error.retryAfterSeconds ? { retry_after_seconds: error.retryAfterSeconds } : {}) };
  if (error instanceof GithubRequired) {
    return { code: CODES.GITHUB_NOT_CONNECTED, message: 'Your GitHub Copilot connection, which runs the Studio\'s models, is not connected.', remediation: 'Call set_up_studio so that the user can connect it in a card in the conversation (or in the Studio: Settings, Connect), then run the step again.' };
  }
  const message = error instanceof Error ? error.message : '';
  if (/\b401\b|bad credentials|token.*(expired|revoked)|unauthori[sz]ed/i.test(message)) {
    return { code: CODES.GITHUB_TOKEN_EXPIRED, message: 'Your GitHub Copilot connection has expired.', remediation: 'Call set_up_studio so that the user can connect GitHub Copilot again in a card in the conversation (or in the Studio: Settings, Connect), then run the step again.' };
  }
  const plain = SAFE.test(message) && !LEAKY.test(message) ? ` ${message}` : '';
  return { code: CODES.JOB_FAILED, message: `The Studio could not complete this step.${plain}`, remediation: 'Retry once; if it fails again, open the workshop in the Studio to see the detail.' };
}

/** How a connector job is started: how long the work usually takes, the caller's quota of live jobs, and the organisation it is for. */
export type JobOptions = {
  /** About how long the work takes, for the progress estimate. */
  estimateSeconds: number;
  /** The most jobs the person may have queued or running (the connector's quota). */
  maxActive: number;
  customer_name?: string;
  tpid?: number;
};

/** How many of a person's connector jobs are queued or running on this replica. */
export const activeJobs = (partition: string) => [...live.values()].filter((j) => j.partition === partition && isLive(j)).length;

/**
 * Starts long work for a connector tool and answers at once. It is refused beyond the caller's quota of live jobs; it runs through the
 * Studio's own job runner (counted with the person's runs) and keeps its record in the caller's space, where any replica can read it.
 */
export async function startMcpJob(p: Principal, kind: JobKind, workshopId: string, work: (ctx: JobContext) => Promise<unknown>, options: JobOptions): Promise<Job> {
  // The record and the limit are the caller's, also when a service owner works in a colleague's workspace (the run itself is in it).
  const partition = actorOf(p.user).partition;
  if (activeJobs(partition) >= options.maxActive) {
    throw new ToolError(CODES.RATE_LIMITED, `You already have ${options.maxActive} Studio jobs queued or running.`, 'Wait for one to finish (list_jobs shows them), then try again.', 30);
  }
  const job: LiveJob = {
    job_id: newId(), kind, owner_oid: p.oid, workshop_id: workshopId, status: 'queued', progress: 0, step: 'Queued', created_at: new Date().toISOString(),
    ...(options.customer_name ? { customer_name: options.customer_name } : {}), ...(options.tpid ? { tpid: options.tpid } : {}),
    partition, startedMs: Date.now(), estimateSeconds: options.estimateSeconds,
  };
  live.set(job.job_id, job);
  const finish = () => {
    if (job.timer) clearTimeout(job.timer);
    if (job.beat) clearInterval(job.beat);
    job.finished_at = new Date().toISOString();
    const forget = setTimeout(() => live.delete(job.job_id), KEEP_LIVE_MS);
    forget.unref?.();
  };
  try {
    startStudioJob(p.user, STUDIO_KIND[kind], workshopId, async (studioSay) => {
      job.status = 'running';
      job.started_at = new Date().toISOString();
      job.startedMs = Date.now();
      job.step = 'Starting';
      void persist(job);
      job.beat = setInterval(() => { if (isLive(job)) void persist(job); }, HEARTBEAT_MS);
      job.beat.unref?.();
      const ctx: JobContext = {
        setWorkshop: (id) => { job.workshop_id = id; schedule(job); },
        report: (progress, step) => { job.progress = Math.max(job.progress, Math.min(99, Math.round(progress))); job.step = step; schedule(job); },
        say: (note) => { studioSay(note); job.step = note.slice(0, 200); job.progress = Math.max(job.progress, estimated(job)); schedule(job); },
      };
      try {
        job.result = await work(ctx);
        job.status = 'succeeded';
        job.progress = 100;
        job.step = 'Done';
      } catch (error) {
        job.status = 'failed';
        job.step = 'Failed';
        job.error = errorInfo(error);
        finish();
        await persist(job);
        throw error;
      }
      finish();
      await persist(job, true);
      return undefined;
    }, job.job_id, { unique: true });
  } catch (error) {
    live.delete(job.job_id);
    if (error instanceof Busy) throw new ToolError(CODES.RATE_LIMITED, error.message, 'Wait for a run to finish, then try again.', 30);
    throw error;
  }
  await persist(job);
  // A job that finished while its record was written (one with no model to wait for) answers with its result at once.
  return { ...summaryOf(job), ...(job.status === 'succeeded' && job.result !== undefined ? { result: job.result } : {}) };
}

/** A record read from storage as it stands now: a job whose heartbeat stopped was ended by a restart. */
function settle(record: Job): Job {
  if (isLive(record) && Date.now() - Date.parse(record.beat_at ?? record.started_at ?? record.created_at) > STALE_MS) {
    return {
      ...record, status: 'failed', step: 'Failed', finished_at: record.beat_at ?? record.created_at,
      error: { code: CODES.JOB_FAILED, message: RESTARTED, remediation: 'Start the step again.' },
    };
  }
  return record;
}

/** One of this person's jobs, with its result when it succeeded; undefined when there is no such job. */
export async function getMcpJob(p: Principal, id: string): Promise<Job | undefined> {
  if (!JOB_ID.test(id)) return undefined;
  const partition = actorOf(p.user).partition;
  const mine = live.get(id);
  if (mine) return mine.partition === partition ? { ...summaryOf(mine), ...(mine.result !== undefined ? { result: mine.result } : {}) } : undefined;
  const record = await getJson<Job>(summaryKey(partition, id));
  if (!record || record.owner_oid !== p.oid) return undefined;
  const settled = settle(record);
  if (settled.status !== 'succeeded') return settled;
  const result = await getJson<unknown>(resultKey(partition, id));
  return result === undefined || result === null ? settled : { ...settled, result };
}

/** The longest a call waits for a job: Copilot Cowork gives a tool call less than 30 seconds. */
export const MAX_WAIT_SECONDS = 25;

/**
 * A job as it stands after waiting up to `seconds` for it to finish, so that a client polls a long job a few times rather than every few
 * seconds (Copilot Cowork has no MCP Tasks). A job on this replica is looked at every second; one running on another, every three.
 */
export async function waitForMcpJob(p: Principal, id: string, seconds: number, signal?: AbortSignal): Promise<Job | undefined> {
  const until = Date.now() + Math.max(0, Math.min(MAX_WAIT_SECONDS, seconds)) * 1000;
  let job = await getMcpJob(p, id);
  while (job && isLive(job) && Date.now() < until && !signal?.aborted) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(live.has(id) ? 1000 : 3000, Math.max(50, until - Date.now()))));
    job = await getMcpJob(p, id);
  }
  return job;
}

/** What list_jobs filters a person's jobs by: status, kind, created since, workshop or account number, up to a limit. */
export type JobQuery = { status?: string; kind?: string; since?: string; workshop_id?: string; tpid?: number; limit?: number };

/** The person's jobs, newest first, as summaries (results stay behind get_job so that a brief stays small). */
export async function listMcpJobs(p: Principal, q: JobQuery): Promise<Job[]> {
  const partition = actorOf(p.user).partition;
  const limit = q.limit ?? 25;
  const since = q.since ? Date.parse(q.since) : 0;
  const keys = (await store().list(dir(partition))).filter((k) => k.endsWith('.json') && !k.endsWith('.result.json'));
  const ids = keys.map((k) => k.slice(dir(partition).length, -'.json'.length)).filter((id) => JOB_ID.test(id)).sort().reverse();
  void sweep(partition, ids);
  const wanted = (j: Job) => (!q.status || j.status === q.status) && (!q.kind || j.kind === q.kind) && Date.parse(j.created_at) >= since
    && (!q.workshop_id || j.workshop_id === q.workshop_id) && (!q.tpid || j.tpid === q.tpid);
  const out: Job[] = [];
  const candidates = ids.filter((id) => jobTime(id) >= since - 1000);
  for (let i = 0; i < candidates.length && out.length < limit && i < 300; i += 20) {
    const batch = await Promise.all(candidates.slice(i, i + 20).map(async (id) => {
      const fresh = live.get(id);
      if (fresh) return fresh.partition === partition ? summaryOf(fresh) : null;
      const record = await getJson<Job>(summaryKey(partition, id)).catch(() => null);
      return record && record.owner_oid === p.oid ? settle(record) : null;
    }));
    for (const job of batch) if (job && wanted(job) && out.length < limit) out.push(job);
  }
  return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Old records are tidied now and then (at most once an hour for a person). */
async function sweep(partition: string, ids: string[]): Promise<void> {
  if (Date.now() - (swept.get(partition) ?? 0) < 3_600_000) return;
  swept.set(partition, Date.now());
  const cutoff = Date.now() - KEEP_DAYS * 86_400_000;
  for (const id of ids.filter((x) => jobTime(x) < cutoff).slice(0, 50)) {
    await store().delete(summaryKey(partition, id)).catch(() => undefined);
    await store().delete(resultKey(partition, id)).catch(() => undefined);
  }
}

/** How many seconds a caller should wait before asking about a job again: none once it has ended, longer for the longer kinds of work. */
export function pollAfter(job: Pick<Job, 'status' | 'kind'>): number {
  if (!isLive(job)) return 0;
  return job.kind === 'analysis' || job.kind === 'forge' || job.kind === 'personalise' ? 20 : 10;
}

/** What a tool returns for a job: no owner, no heartbeat, and when to look again (at once when the caller waits on the call). */
export function jobView(job: Job, waits = false) {
  const { owner_oid: _owner, beat_at: _beat, ...rest } = job;
  return { ...rest, poll_after_seconds: waits && isLive(job) ? 0 : pollAfter(job) };
}

/** Whether a job is still queued or running. */
export const jobIsLive = (job: Pick<Job, 'status'>) => isLive(job);
