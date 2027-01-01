import { serialise } from '../data';
import type { Facts } from '../insights/portfolio';
import { deletePrefix, getJson, putJson, rewriteJson, store } from '../store';
import type { Finding } from './denylist';
import type { SkillOutput } from './format';
import type { LibrarySkill } from './types';

/**
 * Promotions into the scenario library, kept in the Studio's store under scenario-library/promotions/<id>/: the record (its status,
 * its steps, the gates' results, the generic skill's catalogue entry, the movie and the pull request) and its files. Only service
 * owners reach them. Also the skills that can be promoted: every Cowork skill forged in any workspace, the sample's once.
 */

/** The steps of a promotion, in order. */
export const STEPS = ['read', 'names', 'write', 'build', 'scan', 'review', 'package', 'movie'] as const;
/** One step of a promotion. */
export type StepId = (typeof STEPS)[number];
/** Where a step stands. */
export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'skipped';
/** A step with where it stands and a short note on what it found. */
export type Step = { id: StepId; state: StepState; note?: string };
/** Where a promotion stands: running, ready for a person to look at, failed, or published as a pull request. */
export type PromotionStatus = 'running' | 'ready' | 'failed' | 'published';

/** One answer of the second model's review: yes or no, and why. */
export type ReviewAnswer = { answer: 'yes' | 'no'; why: string };
/** What a finding of the second model is about: whether the skill is safe for every organisation, whether it runs on its sample files alone, or its quality. */
export type FindingArea = 'safety' | 'runs' | 'quality';
/** A problem the second model found: a must about safety or running blocks publication; anything else is an open point. */
export type ReviewFinding = { severity: 'must' | 'should'; area: FindingArea; file: string; issue: string; fix: string };

/** Gate 1: the deny-list scan of every text file, the sample files, the pack model and the built outputs. */
export type ScanGate = { passed: boolean; terms: number; files: number; rounds: number; findings: Finding[]; at: string };
/**
 * Gate 2: the second model's review. It passes when nobody could tell the organisation or the project, the skill runs on its sample files
 * alone, and no mandatory finding remains; whether it is as good as the library's skills, and advisory findings, are open points
 * for the library's maintainer.
 */
export type ReviewGate = {
  passed: boolean; model: string; rounds: number; at: string;
  identifiable: ReviewAnswer; runsOnSamples: ReviewAnswer; asGood: ReviewAnswer; findings: ReviewFinding[];
};
/**
 * One review in a promotion's history: when, by which model and after what (the first version, its automatic round of fixes, or an
 * "Improve and review again"), its verdict, and whether the version it judged was kept. An improvement the scan stopped has no verdict,
 * only what the scan found.
 */
export type ReviewRecord = {
  at: string;
  after: 'write' | 'fixes' | 'improve';
  /** Which "Improve and review again" it was: 1 to 3. */
  improvement?: number;
  model?: string;
  safe?: boolean;
  runs?: boolean;
  asGood?: boolean;
  passed?: boolean;
  /** How many of its findings stop publication, and how many are open points. */
  blocking?: number;
  open?: number;
  /** What the scan still found in an improved version, which was then not kept. */
  found?: number;
  /** Why an improved version was not kept: the scan still found something, it no longer passed its checks, or the review was worse. */
  reason?: 'scan' | 'checks' | 'review';
  kept: boolean;
};

/** The pull request a publication opened on the library's repository, and its state when last read. */
export type PullRequest = { number: number; url: string; branch: string; state: 'open' | 'merged' | 'closed'; checkedAt: string };

/** A skill a promotion starts from: its workspace (partition), workshop, skill and version, and where it was forged. */
export type PromotionSource = { owner: string; workshopId: string; skillId: string; skill: string; title: string; customer: string; process: string; sample: boolean; version: number };

/** A promotion of a workshop's skill, or of a group of skills alike written as one, into the library. */
export type Promotion = {
  id: string;
  status: PromotionStatus;
  createdAt: string;
  updatedAt: string;
  /** The service owner who started it. */
  by: string;
  jobId?: string;
  /** The skill it starts from, the lead of its group: the most grounded in real evidence, whose job and method the generic skill keeps. */
  source: PromotionSource;
  /**
   * The other skills of the group, the same kind of work forged with other organisations or by other people, folded into the one generic
   * skill: what any organisation would use from them is kept; where they differ from the lead, the lead wins. Absent for a single skill.
   */
  members?: PromotionSource[];
  steps: Step[];
  error?: string;
  /** The generic skill's name, catalogue entry, business function and outputs. */
  skill?: string;
  entry?: LibrarySkill;
  group?: string;
  outputs?: SkillOutput[];
  /** The made-up company the sample files are for and the made-up first name of the person in the movie. */
  company?: string;
  person?: string;
  /** What the README says about the work: what hurts today (one line), who decides (a job title) and the metric it moves, when one fits. */
  about?: { problem?: string; decider?: string; kpi?: string };
  model?: string;
  /** The library skill the reviewer compared it with, the closest in its work. */
  benchmark?: string;
  gates: { scan?: ScanGate; review?: ReviewGate };
  /** Every review of the second model, oldest first. */
  reviews?: ReviewRecord[];
  /** How many times "Improve and review again" has run; three at most. */
  improvements?: number;
  /** An "Improve and review again" in progress: which one, since when and its job. */
  improving?: { round: number; at: string; jobId: string };
  movie?: { length: string; seconds: number; at: string };
  /** Why there is no movie yet, when making it failed. */
  movieError?: string;
  /** The files kept for it, by name. */
  files: string[];
  pr?: PullRequest;
  publishedAt?: string;
};

/** A Cowork skill someone forged that a service owner can promote. */
export type Candidate = {
  owner: string;
  workshopId: string;
  skill: string;
  title: string;
  customer: string;
  process: string;
  sample: boolean;
  /** Whether its checks passed when it was last saved; null when it was never checked. */
  passed: boolean | null;
  updatedAt: string;
};

const ROOT = 'scenario-library/promotions/';
const ID = /^p_[A-Za-z0-9_-]{8,40}$/;
const recordKey = (id: string) => `${ROOT}${id}/promotion.json`;
const fileKey = (id: string, name: string) => `${ROOT}${id}/files/${name}`;
/** The names a promotion's files may have: letters, digits, dots, hyphens and underscores. */
const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;

/** Whether a string is a promotion's id. */
export const isPromotionId = (id: string) => ID.test(id);

/** A promotion, or null when there is none with that id. */
export async function readPromotion(id: string): Promise<Promotion | null> {
  return ID.test(id) ? getJson<Promotion>(recordKey(id)) : null;
}

/** Saves a new promotion. */
export async function createPromotion(p: Promotion): Promise<void> {
  if (!ID.test(p.id)) throw new Error('A promotion id is p_ and letters.');
  await putJson(recordKey(p.id), p);
}

/** Changes a promotion and saves it, one change at a time, and returns it as saved. */
export function updatePromotion(id: string, change: (p: Promotion) => void): Promise<Promotion> {
  if (!ID.test(id)) throw new Error('Promotion not found.');
  return serialise(recordKey(id), () => rewriteJson<Promotion, Promotion>(recordKey(id), () => { throw new Error('Promotion not found.'); }, (p) => {
    change(p);
    p.updatedAt = new Date().toISOString();
    return p;
  }));
}

/** Every promotion, newest first. */
export async function listPromotions(): Promise<Promotion[]> {
  const ids = (await store().children(ROOT).catch(() => [] as string[])).filter((id) => ID.test(id));
  const all = await Promise.all(ids.map((id) => getJson<Promotion>(recordKey(id)).catch(() => null)));
  return all.filter((p): p is Promotion => Boolean(p)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const MIME: Record<string, string> = { zip: 'application/zip', png: 'image/png', html: 'text/html; charset=utf-8', md: 'text/markdown; charset=utf-8', json: 'application/json' };
/** The content type a promotion's file is kept and served with. */
export const fileMime = (name: string) => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

/** Keeps one of a promotion's files. */
export async function putPromotionFile(id: string, name: string, bytes: Buffer): Promise<void> {
  if (!ID.test(id) || !FILE.test(name)) throw new Error(`${name} is not a name a promotion's file can have.`);
  await store().putBytes(fileKey(id, name), bytes, fileMime(name));
}

/** One of a promotion's files, or null. */
export async function getPromotionFile(id: string, name: string): Promise<Buffer | null> {
  if (!ID.test(id) || !FILE.test(name)) return null;
  return store().getBytes(fileKey(id, name));
}

/** Removes a promotion and every file kept for it. */
export async function deletePromotion(id: string): Promise<void> {
  if (!ID.test(id)) return;
  await deletePrefix(`${ROOT}${id}/`);
}

/** A Cowork skill someone forged, as a candidate, with the digest of its workshop and its own line of that digest. */
export type CandidateSource = { c: Candidate; f: Facts; s: Facts['skills'][number] };

/**
 * Every Cowork skill forged in any workspace, with its workshop's digest. The sample's skills, the same in every workspace, come once:
 * the service owner's own copy (`me`, a partition) when they have one.
 */
export function candidateSources(facts: Facts[], me: string): CandidateSource[] {
  const out: CandidateSource[] = [];
  const samples = new Map<string, CandidateSource>();
  for (const f of facts) {
    for (const s of f.skills) {
      if (s.target !== 'cowork') continue;
      const c: Candidate = {
        owner: f.owner, workshopId: f.id, skill: s.name, title: s.title, customer: f.customer, process: f.process, sample: f.sample,
        passed: s.errors === null ? null : s.errors === 0, updatedAt: s.updatedAt,
      };
      if (!f.sample) { out.push({ c, f, s }); continue; }
      const key = `${f.process}\u0000${s.name}`;
      const kept = samples.get(key);
      if (!kept || (c.owner === me && kept.c.owner !== me)) samples.set(key, { c, f, s });
    }
  }
  return [...out, ...samples.values()];
}
