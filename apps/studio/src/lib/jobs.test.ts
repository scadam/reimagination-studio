import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-jobs-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
process.env.STUDIO_ANALYTICS = 'off';

import { partitionOf, type User } from './identity/session';
import { counted } from './inflight';
import { assertCanStart, Busy, drain, getJob, RESTARTED, RESTARTING, startJob, workshopJobs, type Job } from './jobs';
import { getJson, putJson, store } from './store';

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
const state = (globalThis as unknown as { __studio_jobs: { jobs: Map<string, Job>; draining: boolean } }).__studio_jobs;
/** What another replica sees: nothing in memory, only the records. */
const forget = (id: string) => state.jobs.delete(id);
/** Records are written in the background: read until the expected state shows (or give up after two seconds). */
async function eventually<T>(read: () => Promise<T>, ok: (value: T) => boolean): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const value = await read();
    if (ok(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return read();
}
const recordKey = (user: User, id: string) => { const [w, run] = id.split('~'); return `u/${user.partition}/w/${w}/jobs/${run}.json`; };
function gate() {
  let open!: (value: string) => void;
  const done = new Promise<string>((resolve) => { open = resolve; });
  return { done, open };
}

afterEach(() => { state.draining = false; });

describe('runs', () => {
  it('can be followed from another replica, with their progress and outcome', async () => {
    const ann = person('tenant:ann');
    const g = gate();
    const job = startJob(ann, 'forge', 'w_jobs001', async (say) => { say('Writing SKILL.md'); return g.done; }, 's_1');
    expect(job.id.startsWith('w_jobs001~')).toBe(true);
    await eventually(() => getJson<Job>(recordKey(ann, job.id)), (r) => r?.status === 'running');
    forget(job.id);
    const seen = await getJob(ann, job.id);
    expect(seen).toMatchObject({ id: job.id, kind: 'forge', target: 's_1', status: 'running', workshopId: 'w_jobs001' });
    expect((await workshopJobs(ann, 'w_jobs001')).map((j) => j.id)).toEqual([job.id]);
    // Someone else never sees it, however they ask.
    const ben = person('tenant:ben');
    expect(await getJob(ben, job.id)).toBeUndefined();
    expect(await workshopJobs(ben, 'w_jobs001')).toEqual([]);

    g.open('done');
    expect(await eventually(() => getJob(ann, job.id), (j) => j?.status === 'done')).toMatchObject({ status: 'done' });
    const record = await getJson<Job>(recordKey(ann, job.id));
    expect(record?.notes).toContain('Writing SKILL.md');
    expect(record).not.toHaveProperty('result');
  });

  it('are reported as stopped when their replica went away mid-run', async () => {
    const ann = person('tenant:ann2');
    const id = 'w_jobs002~AAAAAAAAAAAAAAAA';
    const old = new Date(Date.now() - 5 * 60_000).toISOString();
    await putJson(recordKey(ann, id), { id, partition: ann.partition, kind: 'analyse', workshopId: 'w_jobs002', status: 'running', notes: [], startedAt: old, beatAt: old });
    expect(await getJob(ann, id)).toMatchObject({ status: 'failed', error: RESTARTED });
    // Long finished: not shown, and tidied away.
    expect(await workshopJobs(ann, 'w_jobs002')).toEqual([]);
    const ended = new Date(Date.now() - 2 * 60 * 60_000).toISOString();
    await putJson(recordKey(ann, 'w_jobs002~BBBBBBBBBBBBBBBB'), { id: 'w_jobs002~BBBBBBBBBBBBBBBB', partition: ann.partition, kind: 'forge', workshopId: 'w_jobs002', status: 'done', notes: [], startedAt: ended, endedAt: ended, beatAt: ended });
    await workshopJobs(ann, 'w_jobs002');
    const left = await eventually(() => store().list(`u/${ann.partition}/w/w_jobs002/jobs/`), (keys) => keys.length === 1);
    expect(left.map((k) => k.split('/').pop())).toEqual(['AAAAAAAAAAAAAAAA.json']);
    // Ids that are not run ids never reach storage.
    expect(await getJob(ann, '../../tree')).toBeUndefined();
    expect(await getJob(ann, 'w_jobs002~../x')).toBeUndefined();
  });

  it('let a service owner run up to 20 promotions at once, in a pool of their own beside three other runs', async () => {
    const owner = person('tenant:owner');
    const g = gate();
    const promotions = Array.from({ length: 20 }, (_, i) => startJob(owner, 'library', `w_lib${String(i).padStart(4, '0')}`, () => g.done, `p_${i}`, { unique: true }));
    expect(() => startJob(owner, 'library-movie', 'w_lib9999', () => g.done, 'p_x')).toThrow('You already have 20 promotions in progress. Wait for one to finish.');
    // Their other runs are counted apart, three as before, and none waits for a slot the promotions hold.
    const runs = ['a', 'b', 'c'].map((t) => startJob(owner, 'forge', 'w_lib0100', () => g.done, t));
    expect(() => startJob(owner, 'forge', 'w_lib0100', () => g.done, 'd')).toThrow('You already have three runs in progress. Wait for one to finish.');
    expect(await eventually(async () => [...promotions, ...runs].filter((j) => j.status === 'running').length, (n) => n === 23)).toBe(23);
    g.open('ok');
    expect(await eventually(async () => [...promotions, ...runs].every((j) => j.status === 'done'), Boolean)).toBe(true);
  });

  it('finish before a stopping replica exits, which takes no new runs meanwhile', async () => {
    const cy = person('tenant:cy');
    const g = gate();
    const job = startJob(cy, 'forge', 'w_jobs003', () => g.done, 's_2');
    // A request in progress (an upload, say) is let finish too.
    let uploaded = false;
    void counted(() => new Promise<void>((resolve) => setTimeout(() => { uploaded = true; resolve(); }, 400)));
    const stopping = drain(5_000, 100);
    expect(() => assertCanStart(cy)).toThrow(RESTARTING);
    expect(() => startJob(cy, 'analyse', 'w_jobs003', async () => 'x')).toThrow(Busy);
    // The run already going is given back rather than refused.
    expect(startJob(cy, 'forge', 'w_jobs003', () => g.done, 's_2').id).toBe(job.id);
    setTimeout(() => g.open('ok'), 100);
    expect(await stopping).toBe(0);
    expect(job.status).toBe('done');
    expect(uploaded).toBe(true);
  });

  it('wait a moment for requests just arriving, even with no runs going', async () => {
    const started = Date.now();
    expect(await drain(5_000, 300)).toBe(0);
    expect(Date.now() - started).toBeGreaterThanOrEqual(290);
  });

  it('still going when the grace period ends are recorded as stopped by the restart', async () => {
    const di = person('tenant:di');
    const job = startJob(di, 'analyse', 'w_jobs004', () => new Promise<never>(() => undefined));
    expect(await drain(1_200)).toBe(1);
    forget(job.id);
    expect(await getJob(di, job.id)).toMatchObject({ status: 'failed', error: RESTARTED });
  });
});
