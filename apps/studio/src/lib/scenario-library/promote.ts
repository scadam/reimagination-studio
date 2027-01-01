import { readFileSync } from 'node:fs';
import { isLibraryPromoter, track } from '../analytics';
import { workshopBrand } from '../brand';
import { defaultModel, listModels } from '../copilot/client';
import type { Progress } from '../copilot/run';
import { chooseReviewer, familyOf } from '../copilot/reviewer';
import { getWorkshop, keys, newId, readSettings, readTree } from '../data';
import { repoPath } from '../env';
import { evidenceBudget, evidenceText, fitEvidence, type EvidenceBundle } from '../evidence';
import { extract } from '../extract';
import { isBinary } from '../forge/assets';
import { checkSkill, frontMatter, mustFix, PACK_MODEL, SAMPLE_FILES, WELCOME_CARD } from '../forge/check';
import { kitFiles, KIT_PATHS } from '../forge/kit';
import { githubToken } from '../github';
import { guide } from '../guide';
import { BadRequest } from '../http';
import { LIBRARY_PARTITION, spaceOf } from '../identity/library';
import { actorOf, type User } from '../identity/session';
import { startJob, type Job } from '../jobs';
import type { SkillFile, Workshop } from '../model';
import { shared } from '../shared';
import { slots } from '../slots';
import { getJson, store } from '../store';
import {
  blocksPublishing, entryText, findNames, fixGeneric, improvementProblems, openPoints, packageProblems, packageScan, reviewGeneric, verdictAsks, verdictPassed,
  verdictProblems, writeGeneric, type AuthorContext, type EntryDraft, type ReviewInput, type Session, type Verdict,
} from './author';
import { buildWithKit, KitBuildError, skillZipFiles, unzipFiles, zipFiles, type KitBuild, type NamedFile } from './build';
import { libraryCatalog, libraryRepo, type LoadedLibrary } from './catalog';
import { librarySkillText } from './files';
import { buildDenyList, formatFindings, mergeDenyLists, scan, vocabulary, words, type DenyList, type DenyTerm, type Finding, type ScanFile } from './denylist';
import { kebab, libraryUrls, movieLength, sampleInputs, scenarioIdFor, skillReadme, type PackModelLite, type SampleSpec } from './format';
import { functionByWords } from './gallery';
import { orderedEntry } from './patch';
import {
  createPromotion, deletePromotion, getPromotionFile, listPromotions, putPromotionFile, readPromotion, STEPS, updatePromotion,
  type Promotion, type PromotionSource, type PullRequest, type ReviewRecord, type StepId, type StepState,
} from './promotions';
import { publishBlocker, publishPromotion, PublishRefused, pullRequestState } from './publish';
import type { LibrarySkill, Movie, MovieSource } from './types';

/**
 * Promoting a Cowork skill a person forged in an organisation workshop into the Copilot Cowork scenario library, for a service owner:
 * read the skill and what the Studio holds about its organisation, make the deny-list, have a model write a generic skill in the library's
 * style that runs on made-up sample files, build its sample files and example output with the kit's own scripts, then the two gates
 * (a deterministic deny-list scan of everything, with up to three rounds of fixes, and a second model's review, with one round), the
 * movie and poster, the README and the catalogue entry. A group of skills alike (the harvest's kind of skill) is promoted as one: its
 * lead, the most grounded in real evidence, is the base and wins wherever they differ, the others add what recurs, and every
 * skill's organisation, people, systems and identifiers go on one merged deny-list. Publishing (./publish.ts) needs gate 1, gate 2's safety
 * and running answers and the movie; only advisory points are left for the library's maintainer. "Improve and review
 * again" runs one more round of fixes, gate 1 and a fresh review, at most three times, and keeps the new version unless it does worse.
 * Everything is kept in the Studio's store. Each promotion, improvement and publication is recorded in the usage log by who, the
 * workshop and the new skill's name.
 */

/** How many rounds of fixes gate 1 allows before the promotion fails. */
export const SCAN_ROUNDS = 3;
/** How many times "Improve and review again" can run for one promotion. */
export const IMPROVE_TIMES = 3;
/** The most other skills a promotion folds in with its lead: eight skills in all. */
export const MOST_MEMBERS = 7;
/** The longest the movie generator may take, in milliseconds. */
const MOVIE_MS = 10 * 60_000;
/**
 * Up to 20 promotions can run at once (lib/jobs.ts). Their model steps all go ahead together; the kit's build (Python) and the movie
 * (a Chromium each) take turns, so that many promotions together never exhaust the replica's memory.
 */
const kitTurn = shared('library-kit-turns', () => slots(4));
const movieTurn = shared('library-movie-turns', () => slots(3));
const WAIT_BUILD = 'Waiting to build the sample files: other promotions are building theirs';
const WAIT_MOVIE = 'Waiting to make the movie: other promotions are making theirs';
/** A running promotion that has not moved for this long, with no run behind it, was ended by a restart. */
const STALE_MS = 3 * 60_000;
const RESTARTED = 'This promotion stopped when the Studio restarted. Discard it and promote the skill again.';

/** The latest progress note of each running promotion, held in memory: the page shows it under the step in progress. */
const notes = shared('library-notes', () => new Map<string, string>());
/** What each promotion is doing on this replica (its run, its movie, its publication or an improvement), so two never overlap. */
const busy = shared('library-busy', () => new Map<string, 'promote' | 'movie' | 'publish' | 'improve'>());

/** Claims a promotion for one kind of work, or says what it is busy with; the same kind again is left to the job runner, which returns the run going. */
function claim(id: string, kind: 'movie' | 'publish' | 'improve'): void {
  const doing = busy.get(id);
  if (doing && doing !== kind) throw new BadRequest('The promotion is busy. Wait for what it is doing to finish.');
  busy.set(id, kind);
}

const PARTITION = /^[0-9a-f]{32}$/;
/** The workspace a skill is read from, with the service owner as the actor: reading never writes there. */
function workspace(owner: string, admin: User): User {
  const me = actorOf(admin);
  if (owner === me.partition) return me;
  if (!PARTITION.test(owner) || owner === LIBRARY_PARTITION) throw new Error('That workspace is not known.');
  return { ...spaceOf(owner), actor: me };
}

async function setStep(id: string, step: StepId, state: StepState, note?: string): Promise<void> {
  await updatePromotion(id, (p) => {
    const s = p.steps.find((x) => x.id === step);
    if (!s) return;
    s.state = state;
    if (note !== undefined) s.note = note;
  });
}

/** The model a service owner writes with: their author model from Settings when it is on offer, else the default. */
async function authorModel(user: User): Promise<string> {
  const settings = await readSettings(user);
  const models = await listModels(await githubToken(user));
  const model = settings.authorModel && models.some((m) => m.id === settings.authorModel) ? settings.authorModel : defaultModel(models);
  if (!model) throw new Error('No model is available to this account.');
  return model;
}

/** The second model: Settings → Reviewer, else one of another family than the author's. A promotion is always reviewed. */
async function reviewerModel(user: User, author: string): Promise<string> {
  const chosen = await chooseReviewer(user, author).catch(() => undefined);
  if (chosen) return chosen;
  const models = await listModels(await githubToken(user));
  const others = models.filter((m) => m.id !== author);
  const cross = others.filter((m) => familyOf(m.id) !== familyOf(author));
  return defaultModel(cross.length ? cross : others, 'reviewer') ?? author;
}

/** The words of config/scenario-library/promote/vocabulary.txt (scripts/library-vocabulary.mts), read once: names keep their capital. */
let shipped: string[] | undefined;
const shippedWords = () => {
  if (!shipped) {
    try { shipped = readFileSync(repoPath('config', 'scenario-library', 'promote', 'vocabulary.txt'), 'utf8').split(/\r?\n/).map((w) => w.trim()).filter(Boolean); } catch { shipped = []; }
  }
  return shipped;
};
/** The vocabulary's words that are only ever names ("Priya", "Fabrikam"): an organisation's or a person's name is denied by them all the same. */
const shippedNames = () => new Set(shippedWords().filter((w) => /^\p{Lu}/u.test(w)).map((w) => w.toLowerCase()));

/** The generic vocabulary: the library's own words, the authoring guides' and the shipped list, so that no common word goes on the deny-list. */
function genericWords(lib: LoadedLibrary): Set<string> {
  const library = lib.catalog.skills.map((s) => [s.title, s.prompts.join(' '), s.description, s.summary, s.tasks.join(' '), s.outputs.join(' '), s.inputs.join(' '), s.persona, s.function, s.industry].join(' '));
  const guides = ['house-style.md', 'experience-frame.md', 'skill-creator.md', 'm365-capabilities.md', 'outcome-measures.md', 'advanced-patterns.md', 'plugin-limits.md', 'examples/example-cowork-SKILL.md', 'examples/example-references-rules.md']
    .map((g) => { try { return guide(g); } catch { return ''; } });
  return vocabulary([...library, ...guides, shippedWords().join(' ')]);
}

const STOP = new Set(['help', 'me', 'my', 'our', 'the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'with', 'in', 'on', 'from', 'by', 'at', 'it', 'this', 'that', 'use', 'when', 'asked']);
const bag = (text: string) => new Set(words(text).filter((w) => w.length > 2 && !STOP.has(w)));
/** The library skill whose work is closest to a text, by the words they share; undefined when none shares enough. */
export function nearestSkill(text: string, catalogue: LibrarySkill[]): LibrarySkill | undefined {
  const mine = bag(text);
  let best: { s: LibrarySkill; score: number } | undefined;
  for (const s of catalogue) {
    const theirs = bag([s.title, s.summary, s.tasks.join(' '), s.function, s.persona, s.skill.replace(/-/g, ' ')].join(' '));
    const shared = [...mine].filter((w) => theirs.has(w)).length;
    const score = shared / Math.sqrt(Math.max(1, mine.size) * Math.max(1, theirs.size));
    if (!best || score > best.score) best = { s, score };
  }
  return best && best.score >= 0.12 ? best.s : undefined;
}

/** The version most of the library's skills carry, which a promoted skill carries too. */
function libraryVersion(lib: LoadedLibrary): string {
  const counts = new Map<string, number>();
  for (const s of lib.catalog.skills) if (s.version) counts.set(s.version, (counts.get(s.version) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '1.0.0';
}

const parse = <T>(body: string | undefined): T | undefined => { try { return body ? JSON.parse(body) as T : undefined; } catch { return undefined; } };

/** The PACK MODEL in the library's own look: no brand accent or palette, so the kit uses the library's blue. */
function libraryLook(files: Map<string, string>): void {
  const model = parse<{ meta?: Record<string, unknown> }>(files.get(PACK_MODEL));
  if (!model?.meta || (!('accent' in model.meta) && !('palette' in model.meta))) return;
  delete model.meta.accent;
  delete model.meta.palette;
  files.set(PACK_MODEL, `${JSON.stringify(model, null, 1)}\n`);
}

/** The text of a built file for the scan: an Office file's or a page's words, a text file as it is. */
async function textOf(file: NamedFile): Promise<string> {
  if (/\.(json|md|csv|txt|eml)$/i.test(file.name)) return file.bytes.toString('utf8');
  const got = await extract(file.name, file.bytes);
  return got.text;
}

/** Everything gate 1 reads: the package's text files, the catalogue entry, the sample files, the outputs, the result card and the pages' markup. */
async function scanAll(files: Map<string, string>, entry: EntryDraft, built: KitBuild, deny: DenyList): Promise<{ findings: Finding[]; files: number }> {
  const extra: ScanFile[] = [];
  for (const f of built.samples) extra.push({ path: `sample-files/${f.name}`, text: await textOf(f) });
  for (const f of built.outputs) {
    extra.push({ path: `example-output/${f.name}`, text: await textOf(f) });
    if (/\.html?$/i.test(f.name)) extra.push({ path: `example-output/${f.name} (markup)`, text: f.bytes.toString('utf8'), markup: true });
  }
  extra.push({ path: 'example-output/result-card.json', text: JSON.stringify(built.card, null, 1) });
  const findings = [...packageScan(files, entry, deny), ...scan(extra, deny)];
  return { findings, files: [...files.keys()].filter((p) => !isBinary(files.get(p)!)).length + 1 + extra.length };
}

/** What the example run built, as the reviewer reads it: the files and their sizes, the result card's words and the page's text. */
async function builtText(built: KitBuild): Promise<string> {
  const words: string[] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>;
      if (typeof o.text === 'string') words.push(o.text);
      for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
    }
  };
  walk(built.card);
  const page = built.page ? (await textOf(built.page)).slice(0, 8000) : '';
  return `Sample files: ${built.samples.map((f) => `${f.name} (${Math.round(f.bytes.length / 1024)} KB)`).join(', ')}
Outputs: ${built.outputs.map((f) => `${f.name} (${Math.round(f.bytes.length / 1024)} KB)`).join(', ')}
Result card: ${words.join(' | ').slice(0, 6000)}
"What Cowork did" page: ${page}`;
}

/** The catalogue entry of the generic skill, in the repository's pattern: its links, the library's version and no earlier name. */
export function catalogueEntry(lib: LoadedLibrary, files: Map<string, string>, draft: EntryDraft, scenarioId: string, version: string, length: string): LibrarySkill {
  const fm = frontMatter(files.get('SKILL.md') ?? '').data ?? {};
  const name = String(fm.name ?? '');
  const model = parse<{ meta?: { steps?: unknown[] } }>(files.get(PACK_MODEL));
  const samples = parse<SampleSpec>(files.get(SAMPLE_FILES)) ?? {};
  return orderedEntry({
    skill: name, scenario_id: scenarioId, title: draft.title, prompt: draft.title, prompts: draft.prompts, industry: draft.industry,
    function: draft.function, persona: draft.persona, summary: draft.summary, description: String(fm.description ?? '').replace(/\s+/g, ' ').trim(),
    tasks: (model?.meta?.steps ?? []).map(String), outputs: [...draft.outputs.map((o) => o.name), 'What Cowork did'], inputs: sampleInputs(samples),
    urls: libraryUrls(lib.catalog.base, lib.catalog.pages, name, libraryRepo().branch), version, renamed_from: null, movie_length: length,
  });
}

/** The movie of a generic skill from the Studio's movie generator, loaded when needed so that the Studio runs without it. */
async function makeMovie(source: MovieSource): Promise<Movie> {
  const generator = (await import('./movie')) as unknown as { buildMovie?: (s: MovieSource) => Promise<Movie> };
  if (typeof generator.buildMovie !== 'function') throw new Error('The movie generator is not in this build of the Studio.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      generator.buildMovie(source),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('The movie took longer than ten minutes.')), MOVIE_MS); }),
    ]);
  } finally { clearTimeout(timer); }
}

/** A movie's source from a promotion's kept files: the package, the example run's outputs and result card, and the sample files' names. */
async function movieSource(p: Promotion): Promise<MovieSource> {
  const [pkg, output, samples] = await Promise.all([getPromotionFile(p.id, 'skill-files.json'), getPromotionFile(p.id, 'example-output.zip'), getPromotionFile(p.id, 'sample-files.zip')]);
  if (!pkg || !output || !samples || !p.entry) throw new Error('The promotion\'s files are missing: discard it and promote the skill again.');
  const files = new Map(Object.entries(JSON.parse(pkg.toString('utf8')) as Record<string, string>));
  const out = await unzipFiles(output);
  const card = out.find((f) => f.name === 'result-card.json');
  return {
    entry: p.entry,
    welcomeCard: parse<Record<string, unknown>>(files.get(WELCOME_CARD)) ?? {},
    resultCard: card ? JSON.parse(card.bytes.toString('utf8')) as Record<string, unknown> : {},
    outputs: out.filter((f) => f.name !== 'result-card.json').map((f) => ({ name: f.name, bytes: f.bytes })),
    ...(parse<Record<string, unknown>>(files.get(PACK_MODEL)) ? { packModel: parse<Record<string, unknown>>(files.get(PACK_MODEL)) } : {}),
    sampleFiles: (await unzipFiles(samples)).map((f) => f.name),
    company: p.company ?? '',
    ...(p.person ? { personName: p.person } : {}),
  };
}

/**
 * Makes the movie and poster of a promotion from its kept files, checks the movie against the deny-list, keeps them and writes the
 * README and the catalogue entry again with the movie's length. Failing leaves the promotion without a movie, saying why.
 */
async function movieFor(p: Promotion, deny: DenyList | undefined, say: Progress): Promise<Promotion> {
  try {
    // The ten minutes the movie may take start once its turn comes.
    const movie = await movieTurn(async () => { say('Making the movie'); return makeMovie(await movieSource(p)); }, () => say(WAIT_MOVIE));
    const found = deny ? scan([{ path: 'movie.html', text: movie.html, markup: true }], deny).filter((f) => f.kind !== 'url') : [];
    if (found.length) throw new Error(`The movie names something on the deny-list (${found[0]!.match}).`);
    await putPromotionFile(p.id, 'movie.html', Buffer.from(movie.html, 'utf8'));
    await putPromotionFile(p.id, 'poster.png', movie.poster);
    return await updatePromotion(p.id, (x) => {
      x.movie = { length: movie.length || movieLength(movie.seconds), seconds: movie.seconds, at: new Date().toISOString() };
      delete x.movieError;
      if (x.entry) x.entry = { ...x.entry, movie_length: x.movie.length };
      for (const f of ['movie.html', 'poster.png']) if (!x.files.includes(f)) x.files.push(f);
    });
  } catch (error) {
    const message = (error as Error).message || 'The movie could not be made.';
    console.warn('[library] no movie:', message);
    return updatePromotion(p.id, (x) => { x.movieError = message; });
  }
}

/** The README of the promotion's skill folder, written again from its kept package and entry (after a new movie, for its length). */
async function writeReadme(p: Promotion): Promise<void> {
  const pkg = await getPromotionFile(p.id, 'skill-files.json');
  if (!pkg || !p.entry || !p.group || !p.outputs) return;
  const files = new Map(Object.entries(JSON.parse(pkg.toString('utf8')) as Record<string, string>));
  const model = parse<PackModelLite>(files.get(PACK_MODEL)) ?? {};
  // Who decides and the metric come from the example run when the entry was recorded without them (before the README showed them);
  // "You" (the person decides for themselves) is not a job title.
  const line = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const runDecider = line(model.meta?.decider);
  const decider = p.about?.decider || (/^you$/i.test(runDecider) ? '' : runDecider);
  const kpi = p.about?.kpi || line(model.meta?.kpi?.label);
  const readme = skillReadme({
    entry: p.entry, group: p.group, outputs: p.outputs, samples: parse<SampleSpec>(files.get(SAMPLE_FILES)) ?? {},
    model, notes: [...files.keys()].filter((f) => /^references\/.+\.md$/.test(f)).length,
    about: { ...(p.about?.problem ? { problem: p.about.problem } : {}), ...(decider ? { decider } : {}), ...(kpi ? { kpi } : {}) },
    ...(p.movie ? { seconds: p.movie.seconds } : {}),
  });
  await putPromotionFile(p.id, 'README.md', Buffer.from(readme, 'utf8'));
  await putPromotionFile(p.id, 'catalog-entry.json', Buffer.from(`${JSON.stringify(p.entry, null, 2)}\n`, 'utf8'));
  await updatePromotion(p.id, (x) => { for (const f of ['README.md', 'catalog-entry.json']) if (!x.files.includes(f)) x.files.push(f); });
}

/** What the promotion learns about one of its skills, its workshop and its organisation, read once at the start. */
type Read = {
  workshop: Workshop;
  files: Map<string, string>;
  evidence: EvidenceBundle;
  customer: string;
  otherNames: string[];
  businessUnit?: string;
  tpid?: number;
  account?: { msx_account_id?: string; msx_opportunity_numbers?: string[]; engagement_hub_id?: string };
  colours: string[];
};

/** Reads one of the promotion's skills (every file), its workshop's evidence text, the organisation's names and identifiers and its brand, without writing. */
async function readSource(source: PromotionSource, admin: User): Promise<Read> {
  const owner = workspace(source.owner, admin);
  const workshop = await getWorkshop(owner, source.workshopId);
  const version = await getJson<{ files: SkillFile[] }>(keys.skillVersion(owner, workshop.id, source.skillId, source.version));
  if (!version?.files?.length) throw new Error('The skill\'s files could not be read.');
  const files = new Map(version.files.map((f) => [f.path, f.body]));
  const tree = await readTree(owner);
  const customer = tree.customers.find((c) => c.id === workshop.customerId);
  const process = tree.processes.find((x) => x.id === workshop.processId);
  const tpid = customer?.tpid ?? process?.account?.tpid;
  const otherNames = tree.customers.filter((c) => c.id !== customer?.id && tpid !== undefined && c.tpid === tpid).map((c) => c.name);
  const documents: EvidenceBundle['documents'] = [];
  for (const e of workshop.evidence) {
    if (!e.chars) continue;
    const text = (await store().getBytes(keys.evidence(owner, workshop.id, e.id, 'text.txt')).catch(() => null))?.toString('utf8') ?? '';
    documents.push({ id: e.id, name: e.name, note: e.note, status: e.status, text });
  }
  const brand = await workshopBrand(owner, workshop).catch(() => null);
  const model = parse<{ meta?: { accent?: unknown; palette?: unknown } }>(files.get(PACK_MODEL));
  const colours = [brand?.accent, ...(brand?.palette ?? []), model?.meta?.accent, ...(Array.isArray(model?.meta?.palette) ? model!.meta!.palette as unknown[] : [])]
    .filter((c): c is string => typeof c === 'string');
  return {
    workshop, files, customer: customer?.name ?? workshop.context.customer, otherNames, tpid, account: process?.account, colours,
    ...(process?.businessUnit ? { businessUnit: process.businessUnit } : {}),
    evidence: { documents, images: [], chars: documents.reduce((n, d) => n + d.text.length, 0) },
  };
}

/** A skill's text files without the kit's own, as the author reads them. */
const authored = (files: Map<string, string>) => new Map([...files].filter(([path, b]) => !isBinary(b) && !KIT_PATHS.has(path)));

/**
 * The deny-list of one of the promotion's skills, from its own workshop: its organisation and the organisation's other names, account number and
 * account, the workshop, process and business unit, the people and names a model found, the addresses in its evidence and package,
 * its demo servers, brand colours and pictures. The words of its own job (its name and title) and of the lead's job stay off it: the
 * generic skill is written from the lead's job, and skills of a group share the words of their work. An organisation's own name is always on it.
 */
function denyListOf(r: Read, source: PromotionSource, named: DenyTerm[], generic: Set<string>, names: ReadonlySet<string>, lead: PromotionSource): DenyList {
  return buildDenyList({
    customer: r.customer, otherNames: r.otherNames, tpid: r.tpid,
    account: { msxAccountId: r.account?.msx_account_id, opportunityNumbers: r.account?.msx_opportunity_numbers, engagementHubId: r.account?.engagement_hub_id },
    workshop: r.workshop.name, process: r.workshop.context.process, businessUnit: r.businessUnit,
    people: named.filter((n) => n.kind === 'person').map((n) => n.term), named: named.filter((n) => n.kind !== 'person'),
    texts: [...r.evidence.documents.map((d) => d.text), ...[...r.files].filter(([, b]) => !isBinary(b)).map(([, b]) => b)],
    servers: r.workshop.servers.map((s) => ({ url: s.url, token: s.token })), colours: r.colours,
    files: [...r.files].filter(([, b]) => isBinary(b)).map(([path]) => path),
    job: [...new Set([source.skill.replace(/-/g, ' '), source.title, lead.skill.replace(/-/g, ' '), lead.title])],
  }, generic, names);
}

/** Where a promotion's skills came from, as only the reviewer reads it. */
type Origin = Pick<ReviewInput, 'customer' | 'process' | 'workshop' | 'summary' | 'workshops'>;
/** Where they came from, from each skill's workshop (`key`): every organisation, team or process and workshop once, every summary, and how many workshops when more than one. */
function origin(parts: { key: string; customer: string; process: string; workshop: string; summary: string }[]): Origin {
  const each = (values: string[]) => [...new Set(values.filter(Boolean))];
  const workshops = new Set(parts.map((x) => x.key)).size;
  return {
    customer: each(parts.map((x) => x.customer)).join('; '), process: each(parts.map((x) => x.process)).join('; '),
    workshop: each(parts.map((x) => x.workshop)).join('; '), summary: each(parts.map((x) => x.summary)).join('\n\n'),
    ...(workshops > 1 ? { workshops } : {}),
  };
}
/** A skill's workshop, as `origin` tells two apart. */
const workshopKey = (s: Pick<PromotionSource, 'owner' | 'workshopId'>) => `${s.owner}/${s.workshopId}`;

/** A gate that did not pass: the promotion fails with what it found. */
class GateFailed extends Error {}

/** How a step is marked: a promotion's first run shows its steps; an improvement shows only its progress notes. */
type StepMark = (s: StepId, state: StepState, note?: string) => Promise<void>;
/** A version of the generic skill that passed gate 1: its package and entry, what the kit built from it, how many files the scan read and how many rounds of fixes it took. */
type Version = { s: Session; built: KitBuild; files: number; rounds: number };
/** What gate 1 left of a version: the version as the fixes left it, what the kit built, and anything the scan still finds. */
type GateOne = { s: Session; built?: KitBuild; findings: Finding[]; files: number; rounds: number };

/**
 * Gate 1 over a version of the generic skill: build it with the kit, run the forge's and the library's checks, scan everything it
 * holds and builds, and send whatever is found back to the author, at most `budget` times. A version the kit cannot build, or that
 * fails its checks after the last round, is an error; what the scan still finds is returned.
 */
async function gateOne(ctx: AuthorContext, start: Session, budget: number, mark: StepMark, tell: Progress): Promise<GateOne> {
  let s = start;
  let rounds = 0;
  for (;;) {
    libraryLook(s.files);
    await mark('build', 'running');
    let problem = '';
    let built: KitBuild | undefined;
    try { built = await kitTurn(() => buildWithKit(s.files.get(SAMPLE_FILES) ?? '{}', s.files.get(PACK_MODEL) ?? '{}'), () => tell(WAIT_BUILD)); } catch (error) {
      if (!(error instanceof KitBuildError)) throw error;
      problem = `- The kit could not build the files from assets/sample-files.json and examples/pack-model.json: ${error.message}`;
    }
    const report = await checkSkill(new Map([...s.files, ...kitFiles()]), { frame: 'require' });
    const problems = [...mustFix(report).map((e) => `- check_skill: ${e}`), ...packageProblems(s.files, s.entry, ctx).map((e) => `- ${e}`)];
    if (built) await mark('build', 'done', `${built.samples.length} sample files · ${built.outputs.length} outputs`);
    await mark('scan', 'running');
    const result = built ? await scanAll(s.files, s.entry!, built, ctx.deny) : { findings: packageScan(s.files, s.entry, ctx.deny), files: s.files.size };
    if (!problem && !problems.length && !result.findings.length) return { s, built, ...result, rounds };
    if (rounds >= budget) {
      if (result.findings.length) return { s, built, ...result, rounds };
      throw new Error(problem ? problem.slice(2) : `The generic skill does not pass its checks: ${problems.slice(0, 3).join(' ')}`);
    }
    rounds++;
    tell(`Fixing what was found (round ${rounds} of ${budget})`);
    await mark('scan', 'running', `${result.findings.length} found · round ${rounds} of ${budget}`);
    s = await fixGeneric(ctx, s.files, s.entry!, [problem, formatFindings(result.findings), ...problems].filter(Boolean).join('\n'));
  }
}

/** What a round of fixes on a reviewed version came to: the new version and its verdict when it is kept, else why it is not. */
type Revision =
  | { kept: true; version: Version; verdict: Verdict }
  | { kept: false; verdict?: Verdict; found?: number; reason: 'scan' | 'checks' | 'review' };

/**
 * One round of fixes on a reviewed version: the author fixes what is listed, gate 1 runs again (with its own rounds of fixes) and the
 * second model reviews the new version. The new version is kept unless gate 1 still finds something, it no longer passes its checks,
 * or it does worse on what publishing needs (safety and running) than the version before: a promotion never loses a version it could
 * publish.
 */
async function revise(ctx: AuthorContext, current: { s: Session; verdict: Verdict }, problems: string, review: (v: Version) => Promise<Verdict>, mark: StepMark, tell: Progress): Promise<Revision> {
  const fixed = await fixGeneric(ctx, current.s.files, current.s.entry!, problems);
  let g: GateOne;
  try { g = await gateOne(ctx, fixed, SCAN_ROUNDS, mark, tell); } catch (error) {
    console.warn('[library] a new version was not kept:', (error as Error).message);
    return { kept: false, reason: 'checks' };
  }
  if (g.findings.length || !g.built) return { kept: false, reason: 'scan', found: g.findings.length };
  const version: Version = { s: g.s, built: g.built, files: g.files, rounds: g.rounds };
  const verdict = await review(version);
  if (verdictPassed(current.verdict) && !verdictPassed(verdict)) return { kept: false, verdict, reason: 'review' };
  return { kept: true, version, verdict };
}

/** A review as the promotion's history keeps it: when, by whom, after what, its verdict and whether its version was kept. */
function reviewRecord(v: Verdict, model: string, after: ReviewRecord['after'], improvement?: number): ReviewRecord {
  return {
    at: new Date().toISOString(), after, ...(improvement ? { improvement } : {}), model,
    safe: v.identifiable.answer === 'no', runs: v.runsOnSamples.answer === 'yes', asGood: v.asGood.answer === 'yes', passed: verdictPassed(v),
    blocking: v.findings.filter(blocksPublishing).length, open: openPoints(v).length, kept: true,
  };
}
/** A round of fixes as the history keeps it: its review, if it got that far, and why its version was not kept. */
function revisionRecord(r: Revision, model: string, after: ReviewRecord['after'], improvement?: number): ReviewRecord {
  if (r.kept) return reviewRecord(r.verdict, model, after, improvement);
  const base: ReviewRecord = r.verdict ? reviewRecord(r.verdict, model, after, improvement) : { at: new Date().toISOString(), after, ...(improvement ? { improvement } : {}), kept: false };
  return { ...base, kept: false, reason: r.reason, ...(r.found ? { found: r.found } : {}) };
}

/** Adds a review to a promotion's history. */
const addReview = (id: string, record: ReviewRecord) => updatePromotion(id, (x) => { x.reviews = [...(x.reviews ?? []), record]; });
/** How many things the deny-list holds: terms, identifiers and colours. */
const denyCount = (deny: DenyList) => deny.terms.length + deny.digits.length + deny.colours.length;
/** The workshop summary as the reviewer reads it: the headline and its points. */
const summaryText = (summary: Workshop['summary'] | undefined) => (summary ? `${summary.headline}\n${summary.bullets.map((b) => `- ${b}`).join('\n')}` : '');

/** Every name the library holds, its earlier names too, with what holds it. */
function takenNames(lib: LoadedLibrary): Map<string, string> {
  const taken = new Map<string, string>();
  for (const s of lib.catalog.skills) taken.set(s.skill, s.title);
  for (const [old, now] of Object.entries(lib.catalog.renamed)) taken.set(old, `the earlier name of ${now}`);
  return taken;
}
/** Every name and scenario id the library holds, which a new scenario id must not be. */
const takenIds = (lib: LoadedLibrary) => new Set([...lib.catalog.skills.flatMap((x) => [x.skill, x.scenario_id]), ...Object.keys(lib.catalog.renamed)]);
/** The generic skill's name, from its SKILL.md. */
const nameOf = (s: Session) => String(frontMatter(s.files.get('SKILL.md') ?? '').data?.name ?? kebab(s.entry!.title));

/**
 * Keeps a version's files as the skill's folder holds them (the package, its zip, the sample files, the example output and the "What
 * Cowork did" page) and its catalogue entry on the record, without a movie: the movie is made from these files next. All the files are
 * written before the record changes.
 */
async function packageVersion(id: string, lib: LoadedLibrary, v: Version, scenarioId: string, model: string): Promise<Promotion> {
  const draft = v.s.entry!;
  const name = nameOf(v.s);
  const entry = catalogueEntry(lib, v.s.files, draft, scenarioId, libraryVersion(lib), '');
  const files: [string, Buffer][] = [
    ['skill-files.json', Buffer.from(JSON.stringify(Object.fromEntries(v.s.files)), 'utf8')],
    [`${name}.zip`, await zipFiles(skillZipFiles(v.s.files))],
    ['sample-files.zip', await zipFiles(v.built.samples)],
    ['example-output.zip', await zipFiles([...v.built.outputs, { name: 'result-card.json', bytes: Buffer.from(`${JSON.stringify(v.built.card, null, 1)}\n`, 'utf8') }])],
  ];
  if (v.built.page) files.push(['what-cowork-did.html', v.built.page.bytes]);
  for (const [file, bytes] of files) await putPromotionFile(id, file, bytes);
  return updatePromotion(id, (x) => {
    // A movie made from the version before no longer shows this one, and a renamed skill's earlier zip is not its folder's.
    const stale = new Set(['movie.html', 'poster.png', 'what-cowork-did.html', ...(x.skill && x.skill !== name ? [`${x.skill}.zip`] : [])]);
    x.skill = name; x.entry = entry; x.group = draft.group; x.outputs = draft.outputs; x.company = draft.company; x.person = draft.person; x.model = model;
    const about = { ...(draft.problem ? { problem: draft.problem } : {}), ...(draft.decider ? { decider: draft.decider } : {}), ...(draft.kpi ? { kpi: draft.kpi } : {}) };
    if (Object.keys(about).length) x.about = about; else delete x.about;
    delete x.movie;
    delete x.movieError;
    x.files = [...new Set([...x.files.filter((f) => !stale.has(f)), ...files.map(([f]) => f)])];
  });
}

/** Writes the README and the catalogue entry, then scans them once more: a README naming anything on the deny-list fails the promotion for good. */
async function finishFiles(p: Promotion, deny: DenyList, draft: EntryDraft): Promise<void> {
  await writeReadme(p);
  const readme = (await getPromotionFile(p.id, 'README.md'))?.toString('utf8') ?? '';
  const late = scan([{ path: 'README.md', text: readme }, { path: 'catalog-entry.json', text: entryText(draft) }], deny).filter((f) => f.kind !== 'url');
  if (late.length) {
    await updatePromotion(p.id, (x) => { x.gates.scan = { ...x.gates.scan!, passed: false, findings: late }; });
    throw new GateFailed('The README names something on the deny-list. This promotion can never be published.');
  }
}

/**
 * Runs a promotion from the workshop's skill (and the other skills of its group) to a generic skill ready to publish, step by step;
 * a failure is kept on the record.
 */
async function runPromotion(id: string, admin: User, say: Progress): Promise<void> {
  const me = actorOf(admin);
  let current: StepId = 'read';
  const step: StepMark = async (s, state, note) => { if (state === 'running') current = s; await setStep(id, s, state, note); };
  const tell: Progress = (note) => { notes.set(id, note); say(note); };
  try {
    let p = (await readPromotion(id))!;
    await step('read', 'running');
    const sources = [p.source, ...(p.members ?? [])];
    const read: Read[] = [];
    for (const [i, s] of sources.entries()) {
      try { read.push(await readSource(s, admin)); } catch (error) {
        throw i === 0 ? error : new Error(`The group's skill “${s.title}” could not be read. ${(error as Error).message}`);
      }
    }
    const src = read[0]!;
    const count = (n: (r: Read) => number) => read.reduce((sum, r) => sum + n(r), 0);
    await step('read', 'done', `${read.length > 1 ? `${read.length} skills · ` : ''}${count((r) => r.files.size)} files · ${count((r) => r.evidence.documents.length)} evidence files`);

    // A deny-list from each skill's own workshop, the names found by a model run for each, two at a time; then one list of them all.
    await step('names', 'running');
    const lib = await libraryCatalog();
    const model = await authorModel(me);
    const models = await listModels(await githubToken(me));
    const budget = evidenceBudget(models.find((m) => m.id === model)?.promptTokens, 220_000);
    const [generic, names] = [genericWords(lib), shippedNames()];
    const lists: DenyList[] = [];
    for (let i = 0; i < read.length; i += 2) {
      await Promise.all(read.slice(i, i + 2).map(async (r, j) => {
        const { bundle } = fitEvidence(r.evidence, budget);
        const named = await findNames({ user: me, model, say: tell }, {
          customer: r.customer, process: r.workshop.context.process, workshop: r.workshop.name, files: new Map([...r.files].filter(([, b]) => !isBinary(b))), evidence: evidenceText(bundle),
        });
        lists[i + j] = denyListOf(r, sources[i + j]!, named, generic, names, sources[0]!);
      }));
    }
    const deny = mergeDenyLists(lists);
    await putPromotionFile(id, 'deny.json', Buffer.from(JSON.stringify(deny), 'utf8'));
    await step('names', 'done', `${denyCount(deny)} terms on the deny-list${read.length > 1 ? ` from ${read.length} skills` : ''}`);

    await step('write', 'running');
    const sourceTitle = p.source.title;
    const near = nearestSkill([sourceTitle, p.source.skill.replace(/-/g, ' '), frontMatter(src.files.get('SKILL.md') ?? '').data?.description ?? ''].join(' '), lib.catalog.skills);
    const benchmarkText = near ? await librarySkillText(near.skill) : undefined;
    const ctx: AuthorContext = {
      user: me, model, deny, version: libraryVersion(lib), taken: takenNames(lib), catalogue: lib.catalog.skills,
      ...(near && benchmarkText ? { benchmark: { skill: near.skill, text: benchmarkText } } : {}),
      source: { title: sourceTitle, name: p.source.skill, files: authored(src.files) },
      ...(read.length > 1 ? { variants: read.slice(1).map((r, i) => ({ title: sources[i + 1]!.title, name: sources[i + 1]!.skill, files: authored(r.files) })) } : {}),
      say: tell,
    };
    const written = await writeGeneric(ctx);
    if (!written.files.has('SKILL.md') || !written.entry) throw new Error('The model did not write the generic skill. Try again.');
    await step('write', 'done', `${written.files.size} files`);

    // Gate 1 over everything the generic skill holds and builds; what it finds goes back to the author, at most three times.
    const keepScan = async (r: { findings: Finding[]; files: number; rounds: number }) => {
      const passed = r.findings.length === 0;
      await updatePromotion(id, (x) => { x.gates.scan = { passed, terms: denyCount(deny), files: r.files, rounds: r.rounds, findings: r.findings.slice(0, 100), at: new Date().toISOString() }; });
      await step('scan', passed ? 'done' : 'failed', passed ? 'Nothing found' : `${r.findings.length} found`);
    };
    const g = await gateOne(ctx, written, SCAN_ROUNDS, step, tell);
    await keepScan(g);
    if (g.findings.length || !g.built) throw new GateFailed(`The scan still finds ${g.findings.length === 1 ? '1 thing' : `${g.findings.length} things`} that could identify the organisation after ${SCAN_ROUNDS} rounds of fixes. This promotion can never be published.`);
    let version: Version = { s: g.s, built: g.built, files: g.files, rounds: g.rounds };

    // Gate 2: the second model, which reads every organisation, team or process and workshop the skills came from. What it asks for goes
    // back to the author once; the fixed version is kept unless it does worse.
    await step('review', 'running');
    const reviewer = await reviewerModel(me, model);
    const from = origin(read.map((r, i) => ({ key: workshopKey(sources[i]!), customer: r.customer, process: r.workshop.context.process, workshop: r.workshop.name, summary: summaryText(r.workshop.summary) })));
    const review = async (v: Version): Promise<Verdict> => reviewGeneric(me, reviewer, {
      ...from, files: v.s.files, entry: v.s.entry!, ...(ctx.benchmark ? { benchmark: ctx.benchmark } : {}), built: await builtText(v.built),
    }, tell);
    let verdict = await review(version);
    await addReview(id, reviewRecord(verdict, reviewer, 'write'));
    let reviews = 1;
    if (verdictAsks(verdict)) {
      await step('review', 'running', 'Fixing what the reviewer found');
      const r = await revise(ctx, { s: version.s, verdict }, verdictProblems(verdict), review, step, tell);
      await addReview(id, revisionRecord(r, reviewer, 'fixes'));
      if (r.verdict) reviews = 2;
      if (r.kept) ({ version, verdict } = r);
      await step('build', 'done', `${version.built.samples.length} sample files · ${version.built.outputs.length} outputs`);
      await keepScan({ findings: [], files: version.files, rounds: version.rounds });
    }
    const passed = verdictPassed(verdict);
    await updatePromotion(id, (x) => {
      x.gates.review = { passed, model: reviewer, rounds: reviews, at: new Date().toISOString(), ...verdict };
      if (ctx.benchmark) x.benchmark = ctx.benchmark.skill;
    });
    await step('review', passed ? 'done' : 'failed', passed ? 'Passed' : 'Not passed');

    // The catalogue entry, the files of the skill's folder, the movie and the README.
    await step('package', 'running');
    p = await packageVersion(id, lib, version, scenarioIdFor(version.s.entry!.title, takenIds(lib)), model);
    await step('package', 'done', `${p.skill}.zip`);

    await step('movie', 'running');
    p = await movieFor(p, deny, tell);
    await step('movie', p.movie ? 'done' : 'failed', p.movie ? p.movie.length : 'No movie yet');
    await finishFiles(p, deny, version.s.entry!);
    await updatePromotion(id, (x) => { x.status = 'ready'; });
    track(me, 'library.promoted', { w: p.source.workshopId, d: p.skill, ok: passed });
  } catch (error) {
    const message = (error as Error).message || 'The promotion failed.';
    await updatePromotion(id, (x) => {
      x.status = 'failed';
      x.error = message;
      const s = x.steps.find((y) => y.id === current);
      if (s && s.state !== 'done') s.state = 'failed';
    }).catch(() => undefined);
    track(me, 'library.promoted', { w: (await readPromotion(id).catch(() => null))?.source.workshopId, ok: false, err: error instanceof GateFailed ? 'gate' : 'error' });
    throw error;
  } finally {
    notes.delete(id);
  }
}

/** A skill to promote as the page names it: its workspace (partition), its workshop and its name. */
export type SkillPick = { owner: string; workshopId: string; skill: string };

/** The newest Cowork skill of that name in a workshop of any workspace, as a promotion records it, with where it was forged. */
async function resolveSource(admin: User, pick: SkillPick): Promise<PromotionSource> {
  const owner = workspace(pick.owner, admin);
  const workshop = await getWorkshop(owner, pick.workshopId);
  const ref = workshop.skills.filter((k) => k.name === pick.skill && (k.target ?? 'cowork') === 'cowork').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!ref) throw new Error('That Cowork skill is not in the workshop.');
  const tree = await readTree(owner);
  const customer = tree.customers.find((c) => c.id === workshop.customerId);
  return {
    owner: owner.partition, workshopId: workshop.id, skillId: ref.id, skill: ref.name, title: ref.title, customer: customer?.name ?? workshop.context.customer,
    process: workshop.context.process, sample: Boolean(workshop.sample || customer?.sample), version: ref.version,
  };
}

/**
 * Starts promoting one Cowork skill of a workshop (in any workspace) as a service owner, or a group of skills alike as one: the lead
 * and up to MOST_MEMBERS others, the best first, each read as the lead is. A sample skill is promoted on its own. The record is kept at
 * once and the work runs as a job of the owner's. The usage log records who, the workshop, how many skills and, once known, the new
 * skill's name; never the organisation's content.
 */
export async function startPromotion(admin: User, input: SkillPick & { members?: SkillPick[] }): Promise<{ promotion: Promotion; job: Job }> {
  if (!isLibraryPromoter(admin)) throw new Error('Only the library\'s promoters can promote a skill.');
  if ((input.members?.length ?? 0) > MOST_MEMBERS) throw new BadRequest(`A promotion takes at most ${MOST_MEMBERS + 1} skills.`);
  const me = actorOf(admin);
  const source = await resolveSource(admin, input);
  const members: PromotionSource[] = [];
  for (const m of input.members ?? []) {
    try { members.push(await resolveSource(admin, m)); } catch (error) {
      throw new BadRequest(`The group's skill “${m.skill}” cannot be read. ${(error as Error).message}`);
    }
  }
  if (members.length && [source, ...members].some((s) => s.sample)) throw new BadRequest('A sample skill is promoted on its own.');
  const now = new Date().toISOString();
  const promotion: Promotion = {
    id: newId('p_'), status: 'running', createdAt: now, updatedAt: now, by: me.name || me.email, source, ...(members.length ? { members } : {}),
    steps: STEPS.map((s) => ({ id: s, state: 'pending' })), gates: {}, files: [],
  };
  await createPromotion(promotion);
  busy.set(promotion.id, 'promote');
  let job: Job;
  try {
    job = startJob(me, 'library', source.workshopId, (say) => runPromotion(promotion.id, admin, say).finally(() => busy.delete(promotion.id)), promotion.id, { unique: true });
  } catch (error) {
    busy.delete(promotion.id);
    await deletePromotion(promotion.id);
    throw error;
  }
  track(me, 'library.promote', { w: source.workshopId, k: 1 + members.length });
  return { promotion: await updatePromotion(promotion.id, (p) => { p.jobId = job.id; }), job };
}

/** Makes a promotion's movie again (the "Make the movie" button), as a job, then its README and entry with the new length. */
export async function remakeMovie(admin: User, id: string): Promise<Job> {
  const me = actorOf(admin);
  const p = await readPromotion(id);
  if (!p) throw new Error('Promotion not found.');
  if (p.status !== 'ready' || p.improving) throw new BadRequest('Only a promotion that is ready can have its movie made again.');
  claim(id, 'movie');
  try {
    return startJob(me, 'library-movie', p.source.workshopId, async (say) => {
      notes.set(id, 'Making the movie');
      try {
        await setStep(id, 'movie', 'running');
        const deny = await getPromotionFile(id, 'deny.json').then((b) => (b ? JSON.parse(b.toString('utf8')) as DenyList : undefined));
        const next = await movieFor(p, deny, say);
        await setStep(id, 'movie', next.movie ? 'done' : 'failed', next.movie ? next.movie.length : 'No movie yet');
        await writeReadme(next);
        return { movie: Boolean(next.movie) };
      } finally { notes.delete(id); busy.delete(id); }
    }, id);
  } catch (error) { busy.delete(id); throw error; }
}

/** Removes a promotion and its files, unless its run, its movie, an improvement or its publication is still going. */
export async function discardPromotion(admin: User, id: string): Promise<void> {
  const p = await readPromotion(id);
  if (!p) return;
  if (busy.has(id)) throw new BadRequest('The promotion is still working. Wait for it to finish.');
  await deletePromotion(id);
  track(actorOf(admin), 'library.discard', { w: p.source.workshopId, ...(p.skill ? { d: p.skill } : {}) });
}

/**
 * Every promotion, newest first, for the page: one whose run or improvement a restart ended is marked so (a run as failed, an
 * improvement as no longer going), so the page never waits on it, and the pull request of a published one still open is read again
 * (open, merged or closed) when it was last read over a minute ago, or now when the service owner asks (`recheck`, the Refresh button).
 * The skills of one batch share their pull request, so it is read once. A ready promotion whose own skill (its name and title) the live
 * library already has, merged by hand from its branch, is marked published. The Studio runs on one replica, so work not going here is
 * not going at all.
 */
export async function promotionsFor(_admin: User, o: { recheck?: boolean } = {}): Promise<Promotion[]> {
  const [all, lib] = await Promise.all([listPromotions(), libraryCatalog().catch(() => undefined)]);
  const inLibrary = new Map((lib?.catalog.skills ?? []).map((s) => [s.skill, s.title]));
  const reads = new Map<number, Promise<PullRequest['state'] | undefined>>();
  const stateOf = (pr: PullRequest) => {
    if (!reads.has(pr.number)) reads.set(pr.number, pullRequestState(pr).catch(() => undefined));
    return reads.get(pr.number)!;
  };
  return Promise.all(all.map(async (p) => {
    if (p.pr?.state === 'open' && (o.recheck || Date.now() - Date.parse(p.pr.checkedAt) > 60_000)) {
      const state = await stateOf(p.pr);
      return updatePromotion(p.id, (x) => { if (x.pr) { x.pr.checkedAt = new Date().toISOString(); if (state) x.pr.state = state; } }).catch(() => p);
    }
    if (busy.has(p.id)) return p;
    if (p.improving && Date.now() - Date.parse(p.improving.at) > 60_000) return updatePromotion(p.id, (x) => { delete x.improving; }).catch(() => p);
    if (p.status === 'ready' && !p.pr && !p.improving && p.skill && p.entry && inLibrary.get(p.skill) === p.entry.title) {
      return updatePromotion(p.id, (x) => { if (x.status === 'ready' && !x.pr) { x.status = 'published'; x.publishedAt ??= new Date().toISOString(); } }).catch(() => p);
    }
    if (p.status !== 'running' || Date.now() - Date.parse(p.updatedAt) < STALE_MS) return p;
    return updatePromotion(p.id, (x) => { if (x.status === 'running') { x.status = 'failed'; x.error = RESTARTED; } }).catch(() => p);
  }));
}

/** Publishes a ready promotion as one pull request on the library's repository, as a job; refused unless it can be published now. */
export function startPublish(admin: User, p: Promotion): Job {
  const blocker = publishBlocker(p);
  if (blocker) throw new PublishRefused(blocker);
  const me = actorOf(admin);
  claim(p.id, 'publish');
  try {
    return startJob(me, 'library-publish', p.source.workshopId, async (say) => {
      notes.set(p.id, 'Publishing');
      try {
        const pr = await publishPromotion(p, { say });
        await updatePromotion(p.id, (x) => { x.status = 'published'; x.pr = pr; x.publishedAt = new Date().toISOString(); });
        track(me, 'library.publish', { w: p.source.workshopId, d: `${p.skill} #${pr.number}` });
        return { pr };
      } catch (error) {
        track(me, 'library.publish', { w: p.source.workshopId, d: p.skill, ok: false, err: (error as Error).message });
        throw error;
      } finally { notes.delete(p.id); busy.delete(p.id); }
    }, p.id);
  } catch (error) { busy.delete(p.id); throw error; }
}

/** Why "Improve and review again" cannot run now: the promotion is working, published or failed, has used its three, or has nothing open. */
export type ImproveBlocker = 'running' | 'published' | 'failed' | 'used' | 'nothing';
const IMPROVE_REFUSALS: Record<ImproveBlocker, string> = {
  running: 'The promotion is still working. Wait for it to finish.',
  published: 'This promotion is already published.',
  failed: 'The promotion failed, so it cannot be improved.',
  used: `"Improve and review again" has already run ${IMPROVE_TIMES} times for this promotion.`,
  nothing: 'The review left nothing open to improve.',
};

/** What stops "Improve and review again" now, or null: it needs a ready promotion with a review that left something open, at most three times. */
export function improveBlocker(p: Promotion): ImproveBlocker | null {
  if (p.status === 'published' || p.pr) return 'published';
  if (p.status === 'running' || p.improving) return 'running';
  if (p.status === 'failed') return 'failed';
  if ((p.improvements ?? 0) >= IMPROVE_TIMES) return 'used';
  const r = p.gates.review;
  return r && (verdictAsks(r) || r.findings.length > 0) ? null : 'nothing';
}

/** The catalogue fields the author wrote, from a promotion's record, for a round of fixes. */
function draftOf(p: Promotion): EntryDraft {
  const e = p.entry!;
  const nearest = /\(use ([a-z0-9-]+) instead\)/.exec(e.description)?.[1];
  return {
    title: e.title, prompts: e.prompts, industry: e.industry, group: p.group ?? functionByWords(e.function), function: e.function, persona: e.persona,
    summary: e.summary, outputs: p.outputs ?? [], company: p.company ?? '', person: p.person ?? '', ...(nearest ? { nearest } : {}), ...p.about,
  };
}

/** The library skill the reviewer compares a promotion with: the one it was compared with before, else the closest in its work. */
async function benchmarkFor(p: Promotion, lib: LoadedLibrary): Promise<{ skill: string; text: string } | undefined> {
  const name = p.benchmark ?? (p.entry ? nearestSkill([p.entry.title, p.entry.summary, p.entry.function].join(' '), lib.catalog.skills)?.skill : undefined);
  const text = name ? await librarySkillText(name) : undefined;
  return name && text ? { skill: name, text } : undefined;
}

/**
 * "Improve and review again": one more round of fixes on everything the last review left open, gate 1 again (with its own rounds of
 * fixes) and a fresh review by the second model. The new version replaces the current one, with a new movie and README, unless it does
 * worse (see revise); either way the review is in the promotion's history and the improvement is counted.
 */
async function improvePromotion(id: string, admin: User, round: number, say: Progress): Promise<{ kept: boolean }> {
  const me = actorOf(admin);
  const tell: Progress = (note) => { notes.set(id, note); say(note); };
  const quiet: StepMark = async () => undefined;
  try {
    tell('Improving and reviewing again');
    let p = (await readPromotion(id))!;
    const deny = parse<DenyList>((await getPromotionFile(id, 'deny.json'))?.toString('utf8'));
    const pkg = parse<Record<string, string>>((await getPromotionFile(id, 'skill-files.json'))?.toString('utf8'));
    const last = p.gates.review;
    if (!deny || !pkg || !p.entry || !last) throw new Error('The promotion\'s files are missing: discard it and promote the skill again.');
    const lib = await libraryCatalog();
    const model = await authorModel(me);
    const benchmark = await benchmarkFor(p, lib);
    const ctx: AuthorContext = {
      user: me, model, deny, version: libraryVersion(lib), taken: takenNames(lib), catalogue: lib.catalog.skills, ...(benchmark ? { benchmark } : {}),
      source: { title: p.source.title, name: p.source.skill, files: new Map() }, say: tell,
    };
    const reviewer = await reviewerModel(me, model);
    // A workshop may have gone since: the reviewer then reads only its organisation's and its process's names.
    const from = origin(await Promise.all([p.source, ...(p.members ?? [])].map(async (s) => {
      const workshop = await Promise.resolve().then(() => getWorkshop(workspace(s.owner, admin), s.workshopId)).catch(() => null);
      return { key: workshopKey(s), customer: s.customer, process: s.process, workshop: workshop?.name ?? s.process, summary: summaryText(workshop?.summary) };
    })));
    const review = async (v: Version): Promise<Verdict> => reviewGeneric(me, reviewer, {
      ...from, files: v.s.files, entry: v.s.entry!, ...(benchmark ? { benchmark } : {}), built: await builtText(v.built),
    }, tell);
    const r = await revise(ctx, { s: { files: new Map(Object.entries(pkg)), entry: draftOf(p), finished: true }, verdict: last }, improvementProblems(last), review, quiet, tell);
    const record = revisionRecord(r, reviewer, 'improve', round);
    if (!r.kept) {
      await updatePromotion(id, (x) => { x.reviews = [...(x.reviews ?? []), record]; x.improvements = round; });
      track(me, 'library.improve', { w: p.source.workshopId, ...(p.skill ? { d: p.skill } : {}), ok: false, err: r.reason });
      return { kept: false };
    }
    const v = r.version;
    const scenarioId = p.entry && nameOf(v.s) === p.skill ? p.entry.scenario_id : scenarioIdFor(v.s.entry!.title, takenIds(lib));
    p = await packageVersion(id, lib, v, scenarioId, model);
    const now = new Date().toISOString();
    p = await updatePromotion(id, (x) => {
      x.gates.scan = { passed: true, terms: denyCount(deny), files: v.files, rounds: v.rounds, findings: [], at: now };
      x.gates.review = { passed: verdictPassed(r.verdict), model: reviewer, rounds: 1, at: now, ...r.verdict };
      x.reviews = [...(x.reviews ?? []), record];
      x.improvements = round;
      if (benchmark) x.benchmark = benchmark.skill;
    });
    p = await movieFor(p, deny, tell);
    await finishFiles(p, deny, v.s.entry!);
    track(me, 'library.improve', { w: p.source.workshopId, d: p.skill, ok: true });
    return { kept: true };
  } catch (error) {
    // A README naming the organisation fails the promotion for good, as in its first run; any other error leaves it as it was.
    if (error instanceof GateFailed) await updatePromotion(id, (x) => { x.status = 'failed'; x.error = error.message; }).catch(() => undefined);
    throw error;
  } finally {
    notes.delete(id);
    // Free before the record says so, so that the next improvement, started as soon as the page sees this one end, is never refused.
    busy.delete(id);
    await updatePromotion(id, (x) => { delete x.improving; }).catch(() => undefined);
  }
}

/**
 * Starts "Improve and review again" on a ready promotion, as a job: refused while it is working, once it is published or failed, after
 * three, or when the last review left nothing open. The usage log records who, the workshop and the skill's name.
 */
export async function startImprove(admin: User, id: string): Promise<Job> {
  const me = actorOf(admin);
  const p = await readPromotion(id);
  if (!p) throw new Error('Promotion not found.');
  const blocker = improveBlocker(p);
  if (blocker) throw new BadRequest(IMPROVE_REFUSALS[blocker]);
  claim(id, 'improve');
  const round = (p.improvements ?? 0) + 1;
  try {
    await updatePromotion(id, (x) => { x.improving = { round, at: new Date().toISOString(), jobId: '' }; });
    // Never the run of a finished improvement still closing: the record's `improving` already keeps two from overlapping.
    const job = startJob(me, 'library-improve', p.source.workshopId, (say) => improvePromotion(id, admin, round, say), id, { unique: true });
    await updatePromotion(id, (x) => { if (x.improving) x.improving.jobId = job.id; });
    return job;
  } catch (error) {
    busy.delete(id);
    await updatePromotion(id, (x) => { delete x.improving; }).catch(() => undefined);
    throw error;
  }
}

/**
 * A promotion as the admin page shows it: the record, the latest note of its work, what stops it being published now, and whether
 * "Improve and review again" can run, with how many are left.
 */
export const promotionView = (p: Promotion) => ({
  ...p, note: notes.get(p.id), blocker: publishBlocker(p), canImprove: improveBlocker(p) === null, improvementsLeft: Math.max(0, IMPROVE_TIMES - (p.improvements ?? 0)),
});

/** One zip of everything a promotion made: the skill's folder (skills/<name>/…) and its catalogue entry, to download. */
export async function promotionPackage(p: Promotion): Promise<{ name: string; bytes: Buffer }> {
  if (!p.skill || !p.entry) throw new Error('The promotion has no package yet.');
  const names = [`${p.skill}.zip`, 'sample-files.zip', 'example-output.zip', 'movie.html', 'poster.png', 'what-cowork-did.html', 'README.md'].filter((n) => p.files.includes(n));
  const files: NamedFile[] = [];
  for (const n of names) {
    const bytes = await getPromotionFile(p.id, n);
    if (bytes) files.push({ name: `skills/${p.skill}/${n}`, bytes });
  }
  files.push({ name: 'catalog-entry.json', bytes: Buffer.from(`${JSON.stringify(p.entry, null, 2)}\n`, 'utf8') });
  return { name: `${p.skill}-library-package.zip`, bytes: await zipFiles(files) };
}
