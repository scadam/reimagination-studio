import { serialise } from '../data';
import { shared } from '../shared';
import { getJson, rewriteJson } from '../store';
import { nameKey, nameSignal } from './names';
import type { Confidence, Sector, Theme, Verdict } from './types';

/**
 * What the owners and the model have said about organisations: which are real and which are made up, a sector for each and a
 * kind of work for each process. One record for the whole studio, keyed by the organisation's normalised name, so a decision
 * about "Larkfield" holds for everyone who has an organisation by that name.
 */
export type Decision = { kind: 'real' | 'demo'; at: string; by: string };
/** What a model said of an organisation: real, demo or unsure, how sure and why, its usual name and sector when real, and which model when. */
export type ModelVerdict = { kind: 'real' | 'demo' | 'unsure'; confidence: Confidence; reason: string; name?: string; sector?: Sector; at: string; model: string };
/**
 * The registry itself (analytics/registry.json): owners' decisions and models' verdicts by organisation key, the kinds of work by process,
 * and when a model was last asked about each organisation.
 */
export type Registry = {
  version: 1;
  decisions: Record<string, Decision>;
  verdicts: Record<string, ModelVerdict>;
  /** By organisation key and process key: `${nameKey(organisation)}|${nameKey(process)}`. */
  themes: Record<string, { theme: Theme; at: string }>;
  /** When a model was last asked about an organisation, so one it could not settle is not asked again at once. */
  asked: Record<string, string>;
  lastRunAt?: string;
};

const KEY = 'analytics/registry.json';
/** A registry with nothing in it: what is read before anything has been stored. */
export const emptyRegistry = (): Registry => ({ version: 1, decisions: {}, verdicts: {}, themes: {}, asked: {} });

const cache = shared('insights-registry', () => ({ at: 0, value: undefined as Registry | undefined }));
const TTL = 15_000;

/** The registry as stored, cached for fifteen seconds unless `fresh` is asked for; a record missing or unreadable reads as empty. */
export async function readRegistry(fresh = false): Promise<Registry> {
  if (!fresh && cache.value && Date.now() - cache.at < TTL) return cache.value;
  const stored = await getJson<Registry>(KEY).catch(() => null);
  const value: Registry = { ...emptyRegistry(), ...(stored ?? {}) };
  cache.value = value;
  cache.at = Date.now();
  return value;
}

function change<T>(work: (r: Registry) => T): Promise<T> {
  return serialise(KEY, async () => {
    const result = await rewriteJson<Registry, T>(KEY, emptyRegistry, (r) => {
      r.decisions ??= {}; r.verdicts ??= {}; r.themes ??= {}; r.asked ??= {};
      return work(r);
    });
    cache.value = undefined;
    return result;
  });
}

/** The owner's decision about an organisation; `null` takes it back so the checks decide again. */
export const decide = (key: string, kind: 'real' | 'demo' | null, who: string) => change((r) => {
  if (kind === null) delete r.decisions[key];
  else r.decisions[key] = { kind, at: new Date().toISOString(), by: who };
});

/** Stores a check's verdicts, noting each organisation as asked, and the kinds of work it gave their processes; writes go one at a time. */
export const recordChecks = (checks: { key: string; verdict: ModelVerdict }[], themes: { key: string; theme: Theme }[], at: string) => change((r) => {
  for (const c of checks) { r.verdicts[c.key] = c.verdict; r.asked[c.key] = at; }
  for (const t of themes) r.themes[t.key] = { theme: t.theme, at };
  r.lastRunAt = at;
});

/** Note that a model was asked about these organisations, even if it settled none of them. */
export const noteAsked = (keys: string[], at: string) => change((r) => { for (const k of keys) r.asked[k] = at; r.lastRunAt = at; });

/** The key a process's kind of work is kept under: the organisation's and the process's normalised names, as "larkfield|supplier onboarding". */
export const themeKey = (customer: string, process: string) => `${nameKey(customer)}|${nameKey(process)}`;

/** An organisation's verdict as the report uses it, with the sector a model gave and, when a model settled it, the usual full name. */
export type Resolved = Verdict & { sector?: Sector; canonical?: string };

/** Whose work an organisation is, by the strongest thing known about it: the owner's decision, the sample flag, its name, a model's check. */
export function resolve(name: string, sample: boolean, registry: Registry): Resolved {
  if (sample) return { kind: 'sample', by: 'sample' };
  const key = nameKey(name);
  const decision = registry.decisions[key];
  if (decision) return { kind: decision.kind, by: 'manual' };
  const signal = nameSignal(name);
  if (signal?.kind === 'demo') return { kind: 'demo', by: 'name', reason: signal.reason };
  const v = registry.verdicts[key];
  if (v && v.kind !== 'unsure' && v.confidence !== 'low') {
    return { kind: v.kind, by: 'model', reason: v.reason, confidence: v.confidence, ...(v.sector ? { sector: v.sector } : {}), ...(v.name ? { canonical: v.name } : {}) };
  }
  return {
    kind: 'review', by: 'none',
    ...(v ? { reason: v.reason, confidence: v.confidence } : signal?.kind === 'hint' ? { reason: `hint:${signal.word}` } : {}),
    ...(v?.sector ? { sector: v.sector } : {}),
  };
}
