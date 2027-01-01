import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';
import { taskFit } from '../analysis/storyline';
import { track } from '../analytics';
import { createCustomerProcess, createWorkshop, getWorkshop, keys, NotFound, now, readSettings, readTree, remove, updateWorkshop } from '../data';
import { repoPath } from '../env';
import { withoutPhones } from '../export/scenario';
import { readVersion } from '../forge';
import { isBinary } from '../forge/assets';
import { KIT_PATHS, kitBody } from '../forge/kit';
import { DEFAULT_LOCALE, type Locale } from '../i18n/locales';
import { LIBRARY_USER, spaceOf } from '../identity/library';
import type { User } from '../identity/session';
import { hostedId } from '../mcp/hosting';
import { demoUrl, newToken, readDemoServer, revokeDemoServer, saveDemoServer } from '../mcp/servers';
import type { DemoServer } from '../mcp/types';
import type { Process, ServerRef, SkillRef, Workshop } from '../model';
import { populateWorkshop, readFixture, type SampleWorkshop } from '../sample';
import { getJson, putJson, rewriteJson, store } from '../store';
import { type StoredArtifact, readIndex, listForWorkshop } from './artifacts';
import { findCandidate } from './candidates';
import { mcpConfig } from './config';
import { CODES, ToolError } from './errors';
import { makeDeck, makePlugin, namesIn } from './packs';
import type { AccountLinks, JobContext, PersonaliseAccount, Principal, Scenario, ScenarioStats, Segment, TestStatus } from './types';
import { workshopUrl } from './views';

/*
 * The scenario library: reviewed, de-identified demonstration packs that can be reused across accounts. Each scenario is a workshop in the
 * library's own space (so every service that works on a person's workshop works on it), with a pre-read deck and a scenario plugin
 * that carry their own build tags, and demo servers that last a year. The starting scenarios come from the Adventure Works fixtures
 * (config/library/seed.yaml); curators add more by publishing a de-identified copy of a colleague's reviewed pack. Statistics (uses,
 * accounts reached, plugin downloads, accounts using Cowork afterwards, outcomes) are kept per scenario in one small record.
 */
const DAY = 86_400_000;
const TESTS = ['suits_cowork', 'has_number', 'has_budget_owner', 'designed_by_few_run_by_many'] as const;
const Status = z.enum(['met', 'likely', 'unknown', 'not_met']);
const Tests = z.object({ suits_cowork: Status.default('unknown'), has_number: Status.default('unknown'), has_budget_owner: Status.default('unknown'), designed_by_few_run_by_many: Status.default('unknown') });
const Seed = z.object({
  version: z.string(),
  scenarios: z.array(z.object({
    id: z.string(), fixture: z.string(), title: z.string(), industry: z.string(), persona_role: z.string().optional(), segment: z.enum(['enterprise', 'smec']).default('enterprise'),
    summary: z.string(), neutral_name: z.string().default('Adventure Works'), tests: Tests.default(() => Tests.parse({})),
  })),
});

/** A scenario in the library's catalogue: what it is for, its four tests and version, and the library workshop that holds its pack. */
export type ScenarioRecord = {
  scenario_id: string; title: string; industry: string; persona_role?: string; segment: Segment; summary: string; tests: Scenario['tests'];
  library_version: number; updated_at: string; workshop_id: string; source: 'seed' | 'published';
  /** What stands for the organisation in the pack's words; personalising swaps it for each account's name. */
  neutral_name: string;
};
/** How a scenario has been used, as stored: accounts reached and those using Cowork are listed (by account number or name), so each counts once. */
export type Stats = { times_used: number; accounts: string[]; plugin_downloads: number; with_use: string[]; outcomes: number };
type Catalogue = { version: 1; seedVersion?: string; scenarios: ScenarioRecord[] };

const CATALOGUE = 'library/scenarios.json';
const STATS = 'library/stats.json';
const emptyCatalogue = (): Catalogue => ({ version: 1, scenarios: [] });
const blank = (): Stats => ({ times_used: 0, accounts: [], plugin_downloads: 0, with_use: [], outcomes: 0 });
const statsView = (s: Stats): ScenarioStats => ({ times_used: s.times_used, accounts_reached: s.accounts.length, plugin_downloads: s.plugin_downloads, accounts_with_cowork_use: s.with_use.length, outcomes: s.outcomes });
const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
const messageOf = (error: unknown) => (error instanceof ToolError || error instanceof NotFound || error instanceof Error ? error.message : 'The Studio could not complete this step.');

function seedFile(): z.infer<typeof Seed> | null {
  const file = repoPath('config', 'library', 'seed.yaml');
  return existsSync(file) ? Seed.parse(parse(readFileSync(file, 'utf8'))) : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Words: an organisation's name swapped for another, in every text of a pack

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Replaces each name (any case) with its stand-in, longest name first. Names of fewer than three letters are left alone. */
export function swapper(pairs: [from: string, to: string][]): (text: string) => string {
  const live = pairs.map(([f, t]) => [f.trim(), t] as [string, string]).filter(([f]) => f.length >= 3);
  if (!live.length) return (s) => s;
  const re = new RegExp(live.map(([f]) => escapeRe(f)).sort((a, b) => b.length - a.length).join('|'), 'gi');
  const to = new Map(live.map(([f, t]) => [f.toLowerCase(), t]));
  return (s) => s.replace(re, (m) => to.get(m.toLowerCase()) ?? m);
}

function deepSwap<T>(value: T, swap: (s: string) => string): T {
  const walk = (v: unknown): unknown => (typeof v === 'string' ? swap(v)
    : Array.isArray(v) ? v.map(walk)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
  return walk(value) as T;
}

/** The ways an organisation's name is likely to be written: as given and without a legal ending. */
export function nameVariants(name: string): string[] {
  const trimmed = name.replace(/\s+/g, ' ').trim();
  const plain = trimmed.replace(/\s*\([^)]*\)\s*$/, '').replace(/[,\s]+(ltd\.?|limited|plc|inc\.?|incorporated|corp\.?|corporation|llc|gmbh|ag|sa|nv|bv|group|holdings)$/i, '').trim();
  return [...new Set([trimmed, plain].filter((n) => n.length >= 3))];
}

// ---------------------------------------------------------------------------------------------------------------
// Copying a pack: skills, plan, process maps and demo servers, from one workshop to another

type CopyOptions = {
  swap: (s: string) => string;
  serverDays: number;
  /** Where the pack's demo servers are made: their new tokens belong to the target's space. */
  note: string;
};

/**
 * The reusable part of a workshop: its skills (the current version of each, as text), the plan and tool needs, the two process maps, and fresh
 * copies of its demo servers (own token, own data, own expiry) so that nothing one account does reaches another. Evidence, notes, the case, the
 * summary and the deck story hold an organisation's own words and figures, so they are never copied. Logos and templates are left out of skills.
 */
async function copyPack(from: User, fromId: string, to: User, toId: string, o: CopyOptions): Promise<void> {
  const source = await getWorkshop(from, fromId);
  const skills: SkillRef[] = [];
  const servers: ServerRef[] = [];
  try {
    for (const ref of source.skills) {
      const version = await readVersion(from, fromId, ref.id, ref.version);
      // The Studio's own kit files are code: they are never rewritten, and travel as the Studio's current copy.
      const files = version.files.filter((f) => !isBinary(f.body)).map((f) => ({ path: f.path, body: KIT_PATHS.has(f.path) ? kitBody(f.path) ?? f.body : o.swap(f.body) }));
      await putJson(keys.skillVersion(to, toId, ref.id, 1), { files, createdAt: now(), note: o.note, ...(version.report ? { report: version.report } : {}), ...(version.model ? { model: version.model } : {}) });
      skills.push({ ...deepSwap(ref, o.swap), version: 1, updatedAt: now() });
    }
    for (const ref of source.servers) {
      // A live system the workshop is connected to goes as it is: its address and sign-in reference are the same for every copy.
      if (ref.kind === 'connected') {
        servers.push({ ...ref, name: o.swap(ref.name), ...(ref.system ? { system: o.swap(ref.system) } : {}) });
        continue;
      }
      if (ref.kind !== 'demo' || !ref.token) continue;
      const demo = await readDemoServer(ref.token);
      if (!demo || demo.revoked) continue;
      const token = newToken();
      const at = now();
      const expiresAt = new Date(Date.now() + o.serverDays * DAY).toISOString();
      const copy: DemoServer = deepSwap(structuredClone(demo), o.swap);
      delete copy.revoked;
      if (copy.brand) delete copy.brand.logo;
      await saveDemoServer({ ...copy, token, partition: to.partition, workshopId: toId, createdAt: at, expiresAt, calls: 0, data: structuredClone(copy.seed) });
      servers.push({ ...deepSwap(ref, o.swap), token, url: demoUrl(token), createdAt: at, expiresAt });
    }
    await updateWorkshop(to, toId, (w) => {
      w.suggestions = deepSwap(source.suggestions, o.swap);
      w.toolNeeds = deepSwap(source.toolNeeds, o.swap);
      if (source.asIs) w.asIs = deepSwap(source.asIs, o.swap);
      if (source.toBe) w.toBe = deepSwap(source.toBe, o.swap);
      w.skills = skills;
      w.servers = servers;
      w.analysedAt = now();
      w.analysisModel = 'library';
      w.analysisDepth = 'full';
    });
  } catch (error) {
    // The copies belong to no workshop until the last step, so removing the workshop would not take them down: they stop here.
    await Promise.all(servers.filter((s) => s.token).map((s) => revokeDemoServer(s.token!).catch(() => undefined)));
    throw error;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The catalogue and the starting scenarios

let building: Promise<void> | undefined;
let failure: { at: number; message: string } | undefined;
const RETRY_AFTER_MS = 60_000;

/** A library workshop's pack: the pre-read and the scenario plugin, built the way an organisation would receive them. */
async function packLibraryWorkshop(workshopId: string, neutral: string, title: string, scenarioId: string, forbidNames: string[] = [], scanLinks?: AccountLinks): Promise<StoredArtifact[]> {
  const w = await getWorkshop(LIBRARY_USER, workshopId);
  const deck = await makeDeck(LIBRARY_USER, w, { displayCustomer: neutral, style: 'customer_pre_read', variant: 'customer', locale: DEFAULT_LOCALE, scenarioId, forbidNames, scanLinks });
  const plugin = await makePlugin(LIBRARY_USER, w, {
    displayCustomer: neutral, displayName: title, version: '1.0.0', audience: 'customer', includeConnectors: true, includeTaskFinder: true, locale: DEFAULT_LOCALE, scenarioId, forbidNames, scanLinks,
  });
  if (!plugin.validation.passed) throw new ToolError(CODES.VALIDATION_FAILED, `The plugin for the library scenario "${title}" did not pass validation: ${plugin.validation.errors.join(' ')}`);
  return [deck.artifact, plugin.artifact];
}

async function removeLibraryWorkshop(workshopId: string): Promise<void> {
  const tree = await readTree(LIBRARY_USER);
  const ref = tree.workshops.find((w) => w.id === workshopId);
  if (!ref) return;
  // Every scenario has a process of its own, which goes with its workshop.
  const alone = tree.workshops.filter((w) => w.processId === ref.processId).length === 1;
  await (alone ? remove(LIBRARY_USER, 'process', ref.processId) : remove(LIBRARY_USER, 'workshop', workshopId)).catch(() => undefined);
}

async function buildSeedWorkshop(fixture: SampleWorkshop, s: z.infer<typeof Seed>['scenarios'][number]): Promise<string> {
  const { process } = await createCustomerProcess(LIBRARY_USER, `${s.industry} library`, s.title, { industry: s.industry });
  const workshop = await createWorkshop(LIBRARY_USER, process.id, s.title, { scenario: { id: s.id, title: s.title, version: 1 }, engagement: { stage: 'self_serve' } });
  try {
    // The sample's case and summary hold its own figures, and its research, diagnosis, slides and demo design its own name: the pack
    // leaves them out, as it does for every scenario.
    await populateWorkshop(LIBRARY_USER, workshop.id, withoutStandInPhones({
      ...fixture, case: undefined, summary: undefined, questions: undefined, research: undefined, grounding: undefined, diagnosis: undefined, deck: undefined, demoKit: undefined, film: undefined,
    }), { serverDays: mcpConfig().hosting.library_days, note: 'Library' });
    await packLibraryWorkshop(workshop.id, s.neutral_name, s.title, s.id);
  } catch (error) {
    await removeLibraryWorkshop(workshop.id);
    throw error;
  }
  return workshop.id;
}

/** A sample's stand-in telephone numbers must not reach an organisation: a placeholder takes their place in the skills' text. */
function withoutStandInPhones(fixture: SampleWorkshop): SampleWorkshop {
  return {
    ...fixture,
    skills: fixture.skills.map((k) => ({ ...k, files: k.files.map((f) => (isBinary(f.body) ? f : { ...f, body: withoutPhones(f.body, '{service phone number}') })) })),
  };
}

/**
 * The starting scenarios are built once, and again when seed.yaml changes its version; scenarios curators published are kept. Another replica may
 * write the catalogue while this one builds (the same start-up, or a curator's publication): then this build is thrown away and tried again on
 * what that replica wrote, so the library is never reported ready without its starting scenarios.
 */
async function buildSeeds(): Promise<void> {
  const seed = seedFile();
  if (!seed) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await buildSeedsOnce(seed)) return;
  }
  throw new Error('The catalogue kept changing while the starting scenarios were built.');
}

/** One attempt. True when the catalogue is current, built here or by another replica; false when it changed under this build. */
async function buildSeedsOnce(seed: z.infer<typeof Seed>): Promise<boolean> {
  const current = await store().read(CATALOGUE);
  const catalogue: Catalogue = current ? JSON.parse(current.bytes.toString('utf8')) as Catalogue : emptyCatalogue();
  if (catalogue.seedVersion === seed.version) return true;
  const made: string[] = [];
  let kept = false;
  try {
    const built: ScenarioRecord[] = [];
    for (const s of seed.scenarios) {
      const workshopId = await buildSeedWorkshop(readFixture(s.fixture), s);
      made.push(workshopId);
      built.push({
        scenario_id: s.id, title: s.title, industry: s.industry, ...(s.persona_role ? { persona_role: s.persona_role } : {}), segment: s.segment, summary: s.summary,
        tests: s.tests, library_version: (catalogue.scenarios.find((x) => x.scenario_id === s.id)?.library_version ?? 0) + 1, updated_at: now(), workshop_id: workshopId, source: 'seed',
        neutral_name: s.neutral_name,
      });
    }
    const next: Catalogue = { version: 1, seedVersion: seed.version, scenarios: [...built, ...catalogue.scenarios.filter((x) => x.source === 'published')] };
    kept = await store().putIf(CATALOGUE, Buffer.from(JSON.stringify(next), 'utf8'), current?.tag ?? null, 'application/json');
    if (kept) for (const old of catalogue.scenarios.filter((x) => x.source === 'seed')) await removeLibraryWorkshop(old.workshop_id);
  } finally {
    if (!kept) for (const id of made) await removeLibraryWorkshop(id);
  }
  return kept;
}

const notReady = (message: string) => new ToolError(CODES.NOT_READY, `The scenario library could not be prepared: ${message}`, 'Try again in a minute; if it persists, tell the Studio owner.', 60);

/** Prepares the library once for this process. A failure is remembered for a minute and always reaches the caller as NOT_READY, whatever went wrong inside. */
export function ensureLibrary(): Promise<void> {
  if (building) return building;
  if (failure && Date.now() - failure.at < RETRY_AFTER_MS) return Promise.reject(notReady(failure.message));
  building = buildSeeds().then(() => { failure = undefined; }, (error) => {
    failure = { at: Date.now(), message: messageOf(error).slice(0, 300) };
    building = undefined;
    console.error('[library] could not be prepared:', (error as Error)?.message);
    throw notReady(failure.message);
  });
  return building;
}

/** For a tool call, which must answer in seconds: the library is prepared in the background, and a call that comes too early is told to retry. */
export async function libraryReady(timeoutMs = 8000): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ToolError(CODES.NOT_READY, 'The scenario library is being prepared.', 'Try again in a minute.', 30)), timeoutMs);
    timer.unref?.();
  });
  try { await Promise.race([ensureLibrary(), late]); } finally { clearTimeout(timer); }
}

/** At start-up, so that the first person to ask finds it ready. Never throws. */
export function warmLibrary(): void {
  ensureLibrary().catch(() => undefined);
}

const catalogue = async () => (await getJson<Catalogue>(CATALOGUE))?.scenarios ?? [];

/** A scenario in the catalogue by its ID, or undefined. */
export async function scenarioById(id: string): Promise<ScenarioRecord | undefined> {
  return (await catalogue()).find((s) => s.scenario_id === id);
}

const allStats = async () => (await getJson<Record<string, Stats>>(STATS)) ?? {};

/** Changes one scenario's statistics and returns them as the connector shows them. */
export async function updateStats(scenarioId: string, change: (s: Stats) => void): Promise<ScenarioStats> {
  return rewriteJson<Record<string, Stats>, ScenarioStats>(STATS, () => ({}), (all) => {
    const s = (all[scenarioId] ??= blank());
    change(s);
    return statsView(s);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Finding scenarios

/** What find_scenarios asks the library for: words, an industry, a persona, a segment, whether to count use, and how many at most. */
export type ScenarioSearch = { query?: string; industry?: string; persona_role?: string; segment?: Segment; include_stats?: boolean; limit?: number };
/** A scenario found, with its current pack files, its live demo servers and, unless left out, how it has been used. */
export type ScenarioHit = { record: ScenarioRecord; artifacts: StoredArtifact[]; servers: Scenario['demo_servers']; stats?: ScenarioStats };

const wordsOf = (s: string) => s.toLowerCase().split(/\W+/).filter((x) => x.length > 2);

/** Scenarios that meet the filters and share a word with the query, if any (most shared first), with their packs, servers and use. */
export async function findScenarios(q: ScenarioSearch): Promise<ScenarioHit[]> {
  const all = await catalogue();
  const words = wordsOf(q.query ?? '');
  const stats = q.include_stats === false ? undefined : await allStats();
  const hits = all.map((record) => {
    const hay = `${record.title} ${record.summary} ${record.persona_role ?? ''} ${record.industry}`.toLowerCase();
    return { record, score: words.filter((w) => hay.includes(w)).length };
  }).filter(({ record, score }) => (!words.length || score > 0)
    && (!q.industry || record.industry.toLowerCase().includes(q.industry.toLowerCase()))
    && (!q.persona_role || (record.persona_role ?? '').toLowerCase().includes(q.persona_role.toLowerCase()))
    && (!q.segment || record.segment === q.segment))
    .sort((a, b) => b.score - a.score).slice(0, q.limit ?? 10);
  const library = await readIndex(LIBRARY_USER);
  const out: ScenarioHit[] = [];
  for (const { record } of hits) {
    const workshop = await getJson<Workshop>(keys.workshop(LIBRARY_USER, record.workshop_id));
    const servers = (await Promise.all((workshop?.servers ?? []).filter((s) => s.token).map(async (s) => {
      const demo = await readDemoServer(s.token!);
      return demo && !demo.revoked ? { server_id: hostedId(s.token!), name: demo.name, endpoint_url: demoUrl(s.token!), expires_at: demo.expiresAt } : null;
    }))).filter((s): s is NonNullable<typeof s> => Boolean(s));
    out.push({ record, artifacts: library.filter((a) => a.workshop_id === record.workshop_id && !a.superseded_by), servers, ...(stats ? { stats: statsView(stats[record.scenario_id] ?? blank()) } : {}) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Personalising a scenario for accounts

/** One account a scenario was personalised for: the workshop made for it, and the pre-read and plugin made there. */
export type PersonalisedAccount = {
  customer_name: string; tpid?: number; workshop_id: string; web_url: string;
  artifacts: { kind: 'presentation' | 'cowork_plugin'; artifact_id: string; file_name: string; build_tag?: string; validation?: StoredArtifact['validation'] }[];
};

/** The process for the account under the organisation of that name, reused when the same scenario was made for the same account before. */
async function processFor(user: User, acc: PersonaliseAccount, scenario: ScenarioRecord, account: AccountLinks) {
  const tree = await readTree(user);
  const customer = (acc.tpid ? tree.customers.find((c) => !c.sample && c.tpid === acc.tpid) : undefined) ?? tree.customers.find((c) => !c.sample && same(c.name, acc.customer_name));
  const existing: Process | undefined = customer && tree.processes.find((p) => p.customerId === customer.id && same(p.name, scenario.title) && (p.account?.tpid ?? 0) === (account.tpid ?? 0));
  if (customer && existing) return { process: existing, customerId: customer.id, fresh: false, newCustomer: false };
  const made = await createCustomerProcess(user, acc.customer_name, scenario.title, { industry: scenario.industry, account, summary: scenario.summary });
  return { process: made.process, customerId: made.customer.id, fresh: true, newCustomer: made.newCustomer };
}

async function personaliseOne(user: User, scenario: ScenarioRecord, acc: PersonaliseAccount, outputs: string[], pluginVersion: string, locale: Locale): Promise<PersonalisedAccount> {
  const account: AccountLinks = {
    ...(acc.tpid ? { tpid: acc.tpid } : {}), ...(acc.msx_opportunity_number ? { msx_opportunity_numbers: [acc.msx_opportunity_number] } : {}),
    ...(acc.engagement_hub_id ? { engagement_hub_id: acc.engagement_hub_id } : {}), segment: acc.segment ?? scenario.segment,
  };
  const target = await processFor(user, acc, scenario, account);
  let workshopId: string | undefined;
  try {
    const workshop = await createWorkshop(user, target.process.id, `${scenario.title} - self-serve pack`, {
      scenario: { id: scenario.scenario_id, title: scenario.title, version: scenario.library_version },
      engagement: { stage: 'self_serve', ...((acc.persona_role ?? scenario.persona_role) ? { persona: acc.persona_role ?? scenario.persona_role } : {}), ...(acc.hook ? { objective: acc.hook } : {}) },
    });
    workshopId = workshop.id;
    await copyPack(LIBRARY_USER, scenario.workshop_id, user, workshop.id, {
      swap: swapper([[scenario.neutral_name, acc.customer_name]]), serverDays: mcpConfig().hosting.default_days, note: 'Personalised',
    });
    const w = await getWorkshop(user, workshop.id);
    const artifacts: PersonalisedAccount['artifacts'] = [];
    const where = { displayCustomer: acc.customer_name, customerName: acc.customer_name, links: account, scenarioId: scenario.scenario_id, locale };
    if (outputs.includes('customer_pre_read')) {
      const deck = await makeDeck(user, w, { ...where, style: 'customer_pre_read', variant: 'customer' });
      artifacts.push({ kind: 'presentation', artifact_id: deck.artifact.artifact_id, file_name: deck.artifact.file_name, build_tag: deck.artifact.build_tag });
    }
    if (outputs.includes('cowork_plugin')) {
      const plugin = await makePlugin(user, w, { ...where, version: pluginVersion, audience: 'customer', includeConnectors: true, includeTaskFinder: true });
      artifacts.push({ kind: 'cowork_plugin', artifact_id: plugin.artifact.artifact_id, file_name: plugin.artifact.file_name, build_tag: plugin.artifact.build_tag, validation: plugin.validation });
    }
    const key = String(acc.tpid ?? acc.customer_name.toLowerCase());
    await updateStats(scenario.scenario_id, (s) => { s.times_used += 1; if (!s.accounts.includes(key)) s.accounts.push(key); });
    return { customer_name: acc.customer_name, ...(acc.tpid ? { tpid: acc.tpid } : {}), workshop_id: workshop.id, web_url: workshopUrl(workshop.id), artifacts };
  } catch (error) {
    // Nothing half-made is left behind: the pack, and the process and organisation made for it.
    if (target.newCustomer) await remove(user, 'customer', target.customerId).catch(() => undefined);
    else if (target.fresh) await remove(user, 'process', target.process.id).catch(() => undefined);
    else if (workshopId) await remove(user, 'workshop', workshopId).catch(() => undefined);
    throw error;
  }
}

/** One library scenario made for up to 50 accounts in one job: a process and workshop linked to each account, a pre-read and a plugin, each with its own build tag. */
export async function personaliseScenario(p: Principal, scenarioId: string, accounts: PersonaliseAccount[], outputs: string[], pluginVersion: string, ctx: JobContext): Promise<Record<string, unknown>> {
  await ensureLibrary();
  const scenario = await scenarioById(scenarioId);
  if (!scenario) throw new ToolError(CODES.NOT_FOUND, `Scenario ${scenarioId} was not found.`, 'Find scenarios with find_scenarios.');
  const locale = (await readSettings(p.user)).language ?? DEFAULT_LOCALE;
  const done: PersonalisedAccount[] = [];
  const failed: { customer_name: string; error: string }[] = [];
  let firstError: unknown;
  for (const [i, acc] of accounts.entries()) {
    ctx.report((i / accounts.length) * 100, `Personalising for ${acc.customer_name}`);
    try {
      done.push(await personaliseOne(p.user, scenario, acc, outputs, pluginVersion, locale));
    } catch (error) {
      firstError ??= error;
      failed.push({ customer_name: acc.customer_name, error: error instanceof ToolError ? error.message : 'The Studio could not personalise this account.' });
    }
  }
  if (!done.length) throw firstError;
  track(p.user, 'library.personalise', { d: scenario.title, k: done.length });
  return { scenario_id: scenarioId, accounts: done, failed };
}

// ---------------------------------------------------------------------------------------------------------------
// Publishing a reviewed pack

const RANK: Record<TestStatus, number> = { met: 3, likely: 2, unknown: 1, not_met: 0 };

/** The best status each of the four tests reaches across the workshop's canvases (as the kit left it, or as the canvases read). */
function testsOf(w: Workshop): Scenario['tests'] {
  const fits = taskFit(w);
  const out: Record<string, TestStatus> = {};
  for (const t of TESTS) out[t] = fits.reduce<TestStatus>((best, f) => (RANK[f.tests[t] ?? 'unknown'] > RANK[best] ? f.tests[t] ?? 'unknown' : best), w.skills.length && t === 'suits_cowork' ? 'likely' : 'unknown');
  return out as Scenario['tests'];
}

/** What publish_scenario takes: the reviewed workshop to copy, and how the library is to describe the scenario. */
export type PublishInput = { workshop_id: string; title: string; industry: string; persona_role?: string; segment?: Segment; summary?: string };

/**
 * A curator publishes a de-identified copy of a reviewed pack. The curator may reach a colleague's workshop for this purpose only, by its id and
 * only when an organisation pack was made for it; the workshop records that, so its owner can see it. The copy replaces the organisation's name with the
 * industry, leaves out canvases, summaries, account links, logos and the case, and is checked: a library file that still names the organisation
 * is refused.
 */
export async function publishScenario(p: Principal, input: PublishInput): Promise<{ scenario_id: string; library_version: number }> {
  // A republished title keeps its scenario and goes up a version.
  const previous = (await catalogue()).find((s) => s.source === 'published' && same(s.title, input.title) && same(s.industry, input.industry));
  const scenarioId = previous?.scenario_id ?? `scn_${randomBytes(6).toString('hex')}`;
  const version = (previous?.library_version ?? 0) + 1;

  let owner: User = p.user;
  let workshop: Workshop | undefined;
  try { workshop = await getWorkshop(p.user, input.workshop_id); } catch (error) { if (!(error instanceof NotFound)) throw error; }
  if (!workshop) {
    const candidate = await findCandidate(input.workshop_id);
    if (candidate && candidate.partition !== p.user.partition) {
      owner = spaceOf(candidate.partition);
      // The note on the workshop is written in the same step that reads it: a curator sees a colleague's workshop only once it says so, and
      // the note stays when the publication then fails, because the workshop was opened all the same.
      workshop = await updateWorkshop(owner, input.workshop_id, (w) => {
        w.curatorAccess = [...(w.curatorAccess ?? []), { at: now(), by: p.user.name || 'a library curator', scenario_id: scenarioId }].slice(-20);
        return structuredClone(w);
      }).catch((error) => { if (error instanceof NotFound) return undefined; throw error; });
    }
  }
  if (!workshop) throw new ToolError(CODES.NOT_FOUND, `Workshop ${input.workshop_id} was not found.`, 'Check the workshop ID, and that a pre-read and a plugin for the organisation\'s tenant were made for it.');
  const tree = await readTree(owner);
  const process = tree.processes.find((x) => x.id === workshop!.processId);
  const customerName = tree.customers.find((c) => c.id === process?.customerId)?.name ?? workshop.context.customer;
  const names = nameVariants(customerName);

  const artifacts = await listForWorkshop(owner, workshop.id);
  const deck = artifacts.filter((a) => a.kind === 'presentation' && a.audience === 'customer').pop();
  const plugin = artifacts.filter((a) => a.kind === 'cowork_plugin' && a.audience === 'customer' && a.validation?.passed && a.validation.customer_safe !== false).pop();
  if (!deck || !plugin) {
    throw new ToolError(CODES.NOT_READY, 'The workshop needs a pre-read deck and a plugin for the organisation\'s tenant, exported and validated.',
      'Run create_presentation with variant customer and export_cowork_plugin with audience customer first.');
  }
  if (namesIn(`${input.title} ${input.summary ?? ''} ${input.persona_role ?? ''} ${input.industry}`, names).length) {
    throw new ToolError(CODES.VALIDATION_FAILED, 'The scenario text names the organisation. Use a title and summary without names of organisations.');
  }
  for (const ref of workshop.skills) {
    const files = (await readVersion(owner, workshop.id, ref.id, ref.version)).files;
    if (files.some((f) => isBinary(f.body))) {
      throw new ToolError(CODES.VALIDATION_FAILED, `The skill ${ref.name} contains a logo or a template, which could identify the organisation.`, 'Remove the logos and templates from the skill, export the plugin for the organisation\'s tenant again, then publish.');
    }
  }

  const neutral = `A ${input.industry.trim().toLowerCase()} organisation`;
  let libraryProcess: string | undefined;
  let replaced: ScenarioRecord | undefined;
  try {
    const { process: libProcess } = await createCustomerProcess(LIBRARY_USER, `${input.industry.trim()} library`, input.title, { industry: input.industry.trim() });
    libraryProcess = libProcess.id;
    const libWorkshop = await createWorkshop(LIBRARY_USER, libProcess.id, input.title, { scenario: { id: scenarioId, title: input.title, version }, engagement: { stage: 'self_serve' } });
    await copyPack(owner, workshop.id, LIBRARY_USER, libWorkshop.id, {
      swap: swapper(names.map((n) => [n, neutral] as [string, string])), serverDays: mcpConfig().hosting.library_days, note: 'Library',
    });
    await packLibraryWorkshop(libWorkshop.id, neutral, input.title, scenarioId, names, process?.account);
    const record: ScenarioRecord = {
      scenario_id: scenarioId, title: input.title, industry: input.industry.trim(), ...(input.persona_role ? { persona_role: input.persona_role } : {}), segment: input.segment ?? 'enterprise',
      summary: input.summary ?? input.title, tests: testsOf(workshop), library_version: version, updated_at: now(), workshop_id: libWorkshop.id, source: 'published', neutral_name: neutral,
    };
    replaced = await rewriteJson<Catalogue, ScenarioRecord | undefined>(CATALOGUE, emptyCatalogue, (c) => {
      const old = c.scenarios.find((s) => s.scenario_id === scenarioId);
      c.scenarios = [...c.scenarios.filter((s) => s.scenario_id !== scenarioId), record];
      return old;
    });
  } catch (error) {
    // Nothing half-made stays in the library: removing the process takes its workshop, files and demo servers with it.
    if (libraryProcess) await remove(LIBRARY_USER, 'process', libraryProcess).catch(() => undefined);
    throw error;
  }
  if (replaced) await removeLibraryWorkshop(replaced.workshop_id);
  track(p.user, 'library.publish', { w: workshop.id, d: scenarioId });
  return { scenario_id: scenarioId, library_version: version };
}
