import { randomBytes } from 'node:crypto';
import { track } from './analytics';
import { actorOf, type User } from './identity/session';
import { requestsInFlight } from './inflight';
import { shared } from './shared';
import { getJson, putJson, store } from './store';

/** Where a run stands: waiting for a free slot, running, finished or failed. */
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';
/** A long piece of work on a workshop (an analysis, a skill, a demo server, the deck…) and how it stands, in the owner's workspace. */
export type Job = {
  id: string;
  partition: string;
  kind: string;
  workshopId: string;
  target?: string;
  /** Who started the run, when a service owner runs it in a colleague's workspace (their partition): it counts against their limit. */
  by?: string;
  status: JobStatus;
  notes: string[];
  startedAt: string;
  endedAt?: string;
  error?: string;
  result?: unknown;
  /** When the replica running it last wrote its record. */
  beatAt?: string;
};

/*
 * Runs live in the memory of the replica that started them. Each also keeps a small record in the person's space —
 * status, progress notes and a heartbeat every 30 seconds — so any replica can report on it. During a deploy the old
 * replica finishes its runs (see lib/shutdown.ts) while the new one answers the page from these records; a run whose
 * heartbeat stops was ended by a restart, and is reported as such rather than left spinning.
 */
const HEARTBEAT_MS = 30_000;
const STALE_MS = 2 * 60_000;
const KEEP_MS = 60 * 60_000;
const NOTE_WRITE_MS = 3_000;
/** The error of a run a restart ended: one still going when its replica stopped, or whose heartbeat stopped. */
export const RESTARTED = 'This run stopped when the studio restarted. Run it again.';
/** Why a run cannot start while the replica is stopping for an update. */
export const RESTARTING = 'The studio is restarting for an update. Try again in a minute.';
const TOO_MANY = 'You already have three runs in progress. Wait for one to finish.';
const TOO_MANY_PROMOTIONS = 'You already have 20 promotions in progress. Wait for one to finish.';

/** Runs waiting for a slot, and how many of a pool's slots are taken. */
type Pool = { queue: Array<() => void>; running: number };
const state = shared('jobs', () => ({
  jobs: new Map<string, Job>(), queue: [] as Array<() => void>, running: 0, draining: false, writes: new Map<string, Promise<void>>(),
  library: { queue: [], running: 0 } as Pool,
}));
// A replica that started before the promotions had a pool of their own (in development, a reload) gets one now.
state.library ??= { queue: [], running: 0 };
const jobs = state.jobs;
const queue = state.queue;
const MAX_RUNNING = Number(process.env.STUDIO_MAX_JOBS ?? 8);
const PER_USER = 3;
/**
 * Promotions into the scenario library (the runs whose kind starts with "library": promoting, the movie, improving, publishing) have
 * a pool of their own, so that a service owner can run up to 20 at once without taking the slots the field's runs wait for: 20 a
 * person, and STUDIO_MAX_LIBRARY_JOBS (20 unless set) on the replica. Their heavy steps take turns inside (scenario-library/promote.ts).
 */
const LIBRARY_PER_USER = 20;
const MAX_LIBRARY_RUNNING = Number(process.env.STUDIO_MAX_LIBRARY_JOBS ?? 20);
const isLibrary = (kind: string) => kind.startsWith('library');
const poolOf = (kind: string): Pool => (isLibrary(kind) ? state.library : state);

/** The person already has as many runs going as they may, or the studio is restarting: a moment to wait, not a failure. */
export class Busy extends Error {}

const WORKSHOP_ID = /^w_[A-Za-z0-9_-]{6,40}$/;
const RUN_ID = /^[A-Za-z0-9_-]{16}$/;
/** A job id is `<workshop id>~<run id>`, so its record can be found from the id alone. */
function recordKey(partition: string, id: string): string | undefined {
  const [workshopId, run, extra] = id.split('~');
  return extra === undefined && WORKSHOP_ID.test(workshopId ?? '') && RUN_ID.test(run ?? '') ? `u/${partition}/w/${workshopId}/jobs/${run}.json` : undefined;
}
const live = (j: Job) => j.status === 'running' || j.status === 'queued';

function persist(job: Job): Promise<void> {
  const key = recordKey(job.partition, job.id);
  if (!key) return Promise.resolve();
  job.beatAt = new Date().toISOString();
  const record: Job = {
    id: job.id, partition: job.partition, kind: job.kind, workshopId: job.workshopId, target: job.target, status: job.status,
    notes: job.notes.slice(-12), startedAt: job.startedAt, endedAt: job.endedAt, error: job.error, beatAt: job.beatAt,
  };
  // One write at a time per run, in order, so a late write never replaces the final one.
  const next = (state.writes.get(job.id) ?? Promise.resolve())
    .then(() => putJson(key, record))
    .catch((error) => console.error('[job] record write failed:', (error as Error).message));
  state.writes.set(job.id, next);
  void next.then(() => { if (state.writes.get(job.id) === next) state.writes.delete(job.id); });
  return next;
}

/** A record read from storage, as it stands now: a run whose heartbeat stopped ended with its replica. */
function settle(record: Job): Job {
  if (live(record) && Date.now() - Date.parse(record.beatAt ?? record.startedAt) > STALE_MS) {
    return { ...record, status: 'failed', error: RESTARTED, endedAt: record.beatAt ?? record.startedAt };
  }
  return record;
}

function pump() {
  while (state.running < MAX_RUNNING && queue.length) queue.shift()!();
  while (state.library.running < MAX_LIBRARY_RUNNING && state.library.queue.length) state.library.queue.shift()!();
}

/** Throws Busy when the person may not start another run of this kind now: three runs, or 20 promotions into the library. */
export function assertCanStart(user: User, kind = ''): void {
  if (state.draining) throw new Busy(RESTARTING);
  const me = actorOf(user).partition;
  const library = isLibrary(kind);
  const mine = [...jobs.values()].filter((j) => (j.by ?? j.partition) === me && live(j) && isLibrary(j.kind) === library);
  if (mine.length >= (library ? LIBRARY_PER_USER : PER_USER)) throw new Busy(library ? TOO_MANY_PROMOTIONS : TOO_MANY);
}

/**
 * Starts a run on a workshop, or returns the one of the same kind and target already going (unless `unique`). Throws Busy when the
 * person has three runs going (20 promotions) or the replica is stopping. The run waits for one of STUDIO_MAX_JOBS slots (8 unless
 * set; a promotion for one of its own pool's), writes its record to storage with a heartbeat every 30 seconds, reports its progress
 * through `say`, and is counted in usage when it ends.
 */
export function startJob(user: User, kind: string, workshopId: string, work: (say: (note: string) => void) => Promise<unknown>, target?: string, options: { unique?: boolean } = {}): Job {
  // The page follows one run of a kind at a time; the Cowork connector asks for a run of its own each time (`unique`).
  const clash = options.unique ? undefined : [...jobs.values()].find((j) => j.partition === user.partition && live(j) && j.workshopId === workshopId && j.kind === kind && j.target === target);
  if (clash) return clash;
  assertCanStart(user, kind);
  const pool = poolOf(kind);
  const job: Job = {
    id: `${workshopId}~${randomBytes(12).toString('base64url')}`, partition: user.partition, kind, workshopId, target, ...(user.actor ? { by: user.actor.partition } : {}),
    status: 'queued', notes: [], startedAt: new Date().toISOString(),
  };
  jobs.set(job.id, job);
  console.log(`[job] ${kind} started`);
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  const say = (note: string) => {
    if (job.notes[job.notes.length - 1] === note) return;
    job.notes.push(note);
    if (job.notes.length > 40) job.notes.splice(0, job.notes.length - 40);
    if (!noteTimer && live(job)) {
      // A write still in flight is not queued behind: the next note or the heartbeat catches up.
      noteTimer = setTimeout(() => { noteTimer = undefined; if (live(job) && !state.writes.has(job.id)) void persist(job); }, NOTE_WRITE_MS);
      noteTimer.unref?.();
    }
  };
  // The console line tells a deploy the run is still going, whatever stage it is at (scripts/deploy.ps1).
  const heartbeat = setInterval(() => {
    if (!live(job)) return;
    console.log(`[job] ${kind} ${job.status}`);
    void persist(job);
  }, HEARTBEAT_MS);
  heartbeat.unref?.();
  void persist(job);
  pool.queue.push(() => {
    pool.running++;
    job.status = 'running';
    void persist(job);
    work(say)
      .then((result) => { job.status = 'done'; job.result = result; })
      .catch((error) => {
        job.status = 'failed';
        job.error = (error as Error).message || 'The run failed.';
        console.error(`[job] ${kind} failed: ${job.error}`);
      })
      .finally(() => {
        clearInterval(heartbeat);
        if (noteTimer) clearTimeout(noteTimer);
        job.endedAt = new Date().toISOString();
        pool.running--;
        void persist(job);
        track(user, `run.${kind}`, { w: workshopId, d: target, ms: Date.parse(job.endedAt) - Date.parse(job.startedAt), ok: job.status === 'done', err: job.error });
        pump();
      });
  });
  pump();
  // Forget finished jobs after six hours (their records are tidied by workshopJobs).
  setTimeout(() => jobs.delete(job.id), 6 * 60 * 60_000).unref?.();
  return job;
}

/** A run of this person's, from this replica's memory or from its record (another replica's, or one a restart ended). */
export async function getJob(user: User, id: string): Promise<Job | undefined> {
  const mine = jobs.get(id);
  if (mine) return mine.partition === user.partition ? mine : undefined;
  const key = recordKey(user.partition, id);
  if (!key) return undefined;
  // A read that fails is an error (the page retries), never "unknown run", which would stop it following a live run.
  const record = await getJson<Job>(key);
  return record && record.partition === user.partition && record.id === id ? settle(record) : undefined;
}

/** The workshop's runs in progress and those finished in the last minute, on any replica. */
export async function workshopJobs(user: User, workshopId: string): Promise<Job[]> {
  const recent = (j: Job) => live(j) || Date.now() - Date.parse(j.endedAt ?? j.startedAt) < 60_000;
  const old = (j: Job) => !live(j) && Date.now() - Date.parse(j.endedAt ?? j.startedAt) > KEEP_MS;
  const out = [...jobs.values()].filter((j) => j.partition === user.partition && j.workshopId === workshopId);
  if (!WORKSHOP_ID.test(workshopId)) return out.filter(recent);
  const prefix = `u/${user.partition}/w/${workshopId}/jobs/`;
  try {
    const found = await Promise.all((await store().list(prefix)).filter((k) => k.endsWith('.json')).map(async (key) => {
      const id = `${workshopId}~${key.slice(prefix.length, -'.json'.length)}`;
      const local = jobs.get(id);
      const job = local ?? (await getJson<Job>(key).catch(() => null).then((r) => (r && r.partition === user.partition ? settle(r) : null)));
      if (job && old(job)) void store().delete(key).catch(() => undefined);
      return local ? null : job;
    }));
    for (const job of found) if (job) out.push(job);
  } catch (error) {
    console.error('[job] records unavailable:', (error as Error).message);
  }
  return out.filter(recent);
}

/**
 * Stop taking new runs, and wait for the runs and requests in progress (a replica being stopped). Runs still going at
 * the limit are recorded as ended by the restart, so the page says so at once. Returns how many that was.
 */
export async function drain(limitMs: number, settleMs = 3_000): Promise<number> {
  state.draining = true;
  const start = Date.now();
  const end = start + limitMs;
  const going = () => [...jobs.values()].filter(live);
  // A moment for requests that arrived just before the signal, then until runs and requests are done.
  while ((Date.now() - start < Math.min(settleMs, limitMs) || going().length || requestsInFlight()) && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const left = going();
  for (const job of left) {
    job.status = 'failed';
    job.error = RESTARTED;
    job.endedAt = new Date().toISOString();
    void persist(job);
  }
  await Promise.all([...state.writes.values()]);
  return left.length;
}

/** Whether this replica is stopping: it starts no runs, and a model turn that goes quiet is ended (lib/copilot/run.ts). */
export const draining = () => state.draining;

/** What the page is shown of a run: its status, its last eight notes and any error; not whose it is, nor its result. */
export const publicJob = (j: Job) => ({
  id: j.id, kind: j.kind, target: j.target, status: j.status, notes: j.notes.slice(-8), startedAt: j.startedAt, endedAt: j.endedAt, error: j.error,
});
