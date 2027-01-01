import { isAdmin, readUsageCounted } from '../analytics';
import { directory, type DirectoryEntry } from '../identity/directory';
import type { User } from '../identity/session';
import type { UsageEvent } from '../insights/events';
import { nameKey, sectorOf } from '../insights/names';
import { readPortfolio } from '../insights/portfolio';
import { readRegistry, resolve, type Registry } from '../insights/registry';
import type { Kind, Sector } from '../insights/types';
import { libraryCatalog } from './catalog';
import { candidateSources, listPromotions, type Candidate, type CandidateSource, type Promotion, type PromotionStatus } from './promotions';
import type { LibrarySkill } from './types';

/**
 * What to promote next. Hundreds of Cowork skills are forged in the Studio. The strongest for the Copilot Cowork scenario library are
 * those built on a real organisation's own evidence; the weakest were drafted by AI for a made-up organisation, or lightly customised from a
 * library scenario. Each skill is weighed out of 100, without a model, on what the Studio already knows:
 * - real evidence (40): the organisation's own evidence files (the library's reference scenarios are not theirs), meeting notes, a
 *   person who shaped the analysis, case figures that come from evidence, and problems backed by firm evidence;
 * - built and used with the team (25): the skill brought back from Cowork as it was built with the team, the workshop's
 *   plugin downloaded, its demo servers answering in demonstrations, a case with money, and a CRM pipeline proposal approved;
 * - original, not a copy (20): how alike it is to the closest library skill, by the words they share, each weighted by how rare it is;
 *   whether the work started from the organisation rather than from a library scenario; and whether a person made the skill their own;
 * - asked for again (10): how many organisations (not demo or sample ones) have a skill alike, and how many people built them;
 * - ready (5): its checks passed, and the library has few skills for its industry.
 * Evidence and use count in full for a real organisation, half for one not decided yet and not at all for a demo organisation or the sample.
 * Skills alike are grouped under the best of them, the most real leading, so that the list is of kinds of skill rather than copies and a
 * group can be promoted as one. Every number behind a score is returned with it, so that the page can say why.
 */

/**
 * At or above this likeness a library skill already does the work, and the skill is shown as in the library. Measured on the 59
 * packaged skills whose rewrites are today's library: each is most alike its own rewrite (0.41 to 0.85, median 0.61, all but one at
 * 0.45 or more), while no other library skill reaches 0.41 and nine in ten stay under 0.28 (harvest.test.ts).
 */
export const COVERED = 0.45;
/** Below this likeness a skill is new to the library; from it up to COVERED it is close to a library skill (related work). */
export const CLOSE = 0.3;
/** Skills at least this alike are the same kind of skill, grouped under the best of them; different work stayed under 0.39 above. */
export const ALIKE = 0.45;
/** From these scores (out of 100) a skill is one to promote, or one worth a look; below, it is early. */
export const PROMOTE = 60;
export const CONSIDER = 40;
/** A demo server's answers less than this far apart are one demonstration. */
const SESSION_GAP = 45 * 60_000;
/** How far back the usage log is read for downloads and demonstrations. */
const LOG_DAYS = 365;

/** How a skill stands for the library: one to promote, worth a look, early, already promoted, already in the library, or the sample's. */
export type HarvestFit = 'promote' | 'consider' | 'early' | 'promoted' | 'covered' | 'sample';
/** The points behind a score: real evidence (40), built and used with the team (25), original (20), asked for again (10) and ready (5). */
export type HarvestParts = { evidence: number; use: number; original: number; demand: number; ready: number };
/**
 * How real a skill looks: built on the organisation's own evidence (real), on some of it (some), started from a library scenario (library),
 * or with little or no organisation evidence behind it, as when AI drafted it (none).
 */
export type Realness = 'real' | 'some' | 'library' | 'none';
/**
 * The organisation evidence behind a skill's workshop: the organisation's own evidence files, meeting notes, a person who shaped the analysis
 * (answered its questions, described a skill or changed the case), the share of the case's figures that come from evidence (0 to 1),
 * and the problems of today's process backed by firm evidence.
 */
export type EvidenceFacts = { files: number; notes: boolean; shaped: boolean; grounded?: number; firm: number };

/** One forged Cowork skill as the harvest weighs it. */
export type HarvestItem = Candidate & {
  /** Out of 100: how much promoting it would add to the library, real evidence first. */
  score: number;
  parts: HarvestParts;
  fit: HarvestFit;
  /** What the skill does, as its summary says, when it has one. */
  summary?: string;
  /**
   * The closest library skill, how alike they are (0 to 1) and so whether the skill is new to the library, close to that skill or
   * already covered by it; null when it was not compared, as it is not written in English.
   */
  nearest: { skill: string; title: string; alike: number; level: 'new' | 'close' | 'covered' } | null;
  /** Organisations (not demo or sample ones) with a skill of this kind, this one's included, and the people who built them. */
  customers: number;
  people: number;
  /** Whose work the organisation is: real, demo, sample, or not decided yet (review). */
  kind: Kind;
  /** The Microsoft employee who forged it: the owner of the workspace it was forged in, by name and email; empty when not known. */
  person: { name: string; email: string };
  realness: Realness;
  evidence: EvidenceFacts;
  /** The workshop started from the library: personalised from a library scenario, or with a reference scenario among its evidence. */
  fromLibrary: boolean;
  /** A person described the skill on the Skills tab: their own plan, not one the analysis proposed. */
  described: boolean;
  /** How many times the workshop's plugin was downloaded. */
  downloads: number;
  /** The skill came back from Cowork, as the team built it with the team. */
  imported: boolean;
  /** Demonstrations in which the workshop's demo servers answered. */
  demos: number;
  /** The case's money a year after the risk adjustment. */
  value?: { currency: string; amount: number };
  /** The seller approved a CRM pipeline proposal for the workshop. */
  pipeline: boolean;
  versions: number;
  /** The organisation's industry as the gallery names it, and how many library skills it has; undefined when not known. */
  industry?: { name: string; skills: number };
  /** A promotion of this skill, as its lead or one of its group's other skills: its ID and where it is. */
  promotion?: { id: string; status: PromotionStatus };
};

/** One kind of skill: the best of the skills alike, which leads it, with the others, best first; a group is promoted as one. */
export type HarvestGroup = HarvestItem & { similar: HarvestItem[] };

/** The harvest: the kinds of skill, best first, with how many skills they hold and how many the library already covers. */
export type Harvest = { groups: HarvestGroup[]; skills: number; covered: number; library: { version: string; skills: number } };

const STOP = new Set((
  'a an and or of for to with in on at by from as is are was were be been being it its this that these those their them they we our you '
  + 'your me my he she his her help skill skills cowork use used uses using when asked ask asks do does done not no nor than then so such into '
  + 'onto over under each every any all also more most other some can could may might must should would will just only own same very via per '
  + 'both how what which who whom whose why where there here up out about after before again new one two three four five'
).split(' '));
/** A word without its plural ending, so that "invoices" and "invoice" are one word. */
const stem = (w: string) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && /[^s]s$/.test(w) && !/(us|is)$/.test(w) ? w.slice(0, -1) : w);
/** The words of a name, as termsOf finds them, for leaving an organisation's own name out of what its skills are compared by. */
export const nameTerms = (name: string) => new Set(termsOf(name));

/** The distinct words of a text that carry meaning, lightly stemmed, without those in `drop` (an organisation's own name). */
export function termsOf(text: string, drop: ReadonlySet<string> = new Set()): string[] {
  const words = text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b([a-z]{1,2})&([a-z]{1,2})\b/g, '$1$2').replace(/&/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem)
    .filter((w) => !drop.has(w));
  return [...new Set(words)];
}

/**
 * Word vectors for a set of word lists, each word weighted by how rare it is among them (TF-IDF, a word counted once a text) and each
 * vector scaled to length one, so that two vectors' product says how alike their texts are.
 */
export function vectorsOf(docs: string[][]): Map<string, number>[] {
  const df = new Map<string, number>();
  for (const d of docs) for (const w of d) df.set(w, (df.get(w) ?? 0) + 1);
  return docs.map((d) => {
    const v = new Map<string, number>();
    let norm = 0;
    for (const w of d) {
      const x = Math.log((docs.length + 1) / ((df.get(w) ?? 0) + 1)) + 1;
      v.set(w, x);
      norm += x * x;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [w, x] of v) v.set(w, x / norm);
    return v;
  });
}

/** How alike two vectors of vectorsOf are: 0 when they share no word, 1 when their words are the same. */
export function alikeness(a: Map<string, number>, b: Map<string, number>): number {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [w, x] of small) {
    const y = large.get(w);
    if (y) dot += x * y;
  }
  return dot;
}

/** What a library skill is compared by: what it is called and asked for, what it does, its tasks, who it is for and its function. */
export const libraryText = (s: LibrarySkill) => [s.title, ...s.prompts, s.summary, ...s.tasks, s.persona, s.function, s.skill.replace(/-/g, ' ')].join(' ');
/** What a forged skill is compared by: its title, name and summary, and its team or process. */
export const skillText = (c: Pick<Candidate, 'title' | 'skill' | 'process'>, summary = '') => [c.title, c.skill.replace(/-/g, ' '), summary, c.process].join(' ');

/** Whether a skill is written in English, so that it can be compared with the library: by the language it was forged in, else by its title. */
const english = (locale: string | undefined, title: string) => (locale ? locale.toLowerCase().startsWith('en') : !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(title));

/** The gallery's industry for each of the Usage view's sectors; Education and research has none in the library yet. */
const INDUSTRY: Partial<Record<Sector, string>> = {
  'Financial services': 'Financial services', Insurance: 'Insurance', 'Retail & consumer': 'Retail, consumer and hospitality',
  'Healthcare & life sciences': 'Healthcare and life sciences', 'Public sector & defence': 'Public sector', 'Manufacturing & industrial': 'Manufacturing',
  'Energy & utilities': 'Energy and utilities', 'Telecoms & media': 'Telecom, media and advertising', 'Technology & software': 'Technology and IT services',
  'Professional services': 'Professional services', 'Transport & logistics': 'Transportation and logistics', 'Education & research': 'Education and research',
};

/** What weigh needs to know about a skill. */
export type Weighable = Pick<HarvestItem, 'kind' | 'evidence' | 'fromLibrary' | 'described' | 'imported' | 'downloads' | 'demos' | 'pipeline' | 'versions' | 'customers' | 'people' | 'passed'> & {
  /** How alike it is to the closest library skill, 0 to 1; null when it was not compared. */
  alike: number | null;
  /** The case has money. */
  value: boolean;
  /** How many library skills its industry has; null when the industry is not known. */
  industrySkills: number | null;
};

/** How much an organisation's evidence and use count: in full for a real organisation, half for one not decided yet, nothing for a demo or the sample. */
const KIND_FACTOR: Record<Kind, number> = { real: 1, review: 0.5, demo: 0, sample: 0 };

/** The points a skill's organisation evidence earns before its organisation's kind is applied, out of 40. */
export function evidencePoints(e: EvidenceFacts): number {
  const grounded = e.grounded ?? 0;
  return Math.min(40, (e.files >= 3 ? 16 : e.files === 2 ? 12 : e.files === 1 ? 8 : 0) + (e.notes ? 4 : 0) + (e.shaped ? 6 : 0)
    + (grounded >= 0.6 ? 8 : grounded >= 0.3 ? 4 : 0) + (e.firm >= 3 ? 6 : e.firm >= 1 ? 3 : 0));
}

/** A skill's score out of 100 and the points behind it; see the file's comment for what each part rewards. */
export function weigh(x: Weighable): { score: number; parts: HarvestParts } {
  const factor = KIND_FACTOR[x.kind];
  const evidence = Math.round(factor * evidencePoints(x.evidence));
  const use = Math.round(factor * Math.min(25,
    (x.imported ? 8 : 0) + (x.downloads >= 3 ? 6 : x.downloads >= 1 ? 4 : 0) + (x.demos >= 3 ? 5 : x.demos >= 1 ? 3 : 0) + (x.value ? 4 : 0) + (x.pipeline ? 2 : 0)));
  // New to the library earns most; close to a library skill earns less the closer it is; one the library covers earns nothing.
  const covered = x.alike !== null && x.alike >= COVERED;
  const likeness = x.alike === null ? 6 : covered ? 0 : x.alike < CLOSE ? 12 : Math.round(8 - (6 * (x.alike - CLOSE)) / (COVERED - CLOSE));
  const original = Math.min(20, likeness + (x.fromLibrary ? 0 : 4) + (x.described || x.versions > 1 || x.imported ? 4 : 0));
  const demand = Math.min(10, (x.customers >= 4 ? 9 : x.customers === 3 ? 7 : x.customers === 2 ? 5 : 0) + (x.people >= 2 ? 1 : 0));
  // A skill the library already covers fills no gap, however few skills its industry has.
  const ready = (x.passed === true ? 3 : x.passed === null ? 1 : 0) + (x.industrySkills !== null && x.industrySkills <= 2 && !covered ? 2 : 0);
  return { score: evidence + use + original + demand + ready, parts: { evidence, use, original, demand, ready } };
}

/**
 * How real a skill looks, from the points its own evidence earns (before its organisation's kind, which the score applies; a demo
 * organisation's or the sample's evidence earns none) and where its workshop started: real from 20 points, else from the library when it
 * started from a library scenario, else some from 8 points, else none.
 */
export const realnessOf = (evidence: number, fromLibrary: boolean): Realness => (evidence >= 20 ? 'real' : fromLibrary ? 'library' : evidence >= 8 ? 'some' : 'none');

/** How the page orders the kinds of skill: the ones to work on first, then those already promoted, in the library, and the sample's. */
const ORDER: Record<HarvestFit, number> = { promote: 0, consider: 0, early: 0, promoted: 1, covered: 2, sample: 3 };

/** For each workshop, how many times its plugin was downloaded and in how many demonstrations its demo servers answered. */
function usageOf(events: UsageEvent[]): { downloads: Map<string, number>; demos: Map<string, number> } {
  const downloads = new Map<string, number>();
  const calls = new Map<string, number[]>();
  for (const e of events) {
    if (!e.w) continue;
    if (e.a === 'export.plugin') downloads.set(e.w, (downloads.get(e.w) ?? 0) + 1);
    else if (e.a === 'mcp.call' && e.ok !== false) { const at = Date.parse(e.t); if (Number.isFinite(at)) calls.set(e.w, [...(calls.get(e.w) ?? []), at]); }
  }
  const demos = new Map<string, number>();
  for (const [w, times] of calls) {
    times.sort((a, b) => a - b);
    demos.set(w, times.filter((t, i) => i === 0 || t - times[i - 1] > SESSION_GAP).length);
  }
  return { downloads, demos };
}

/**
 * What assess reads: every forged Cowork skill with its workshop's digest, the usage log, the owners' decisions, the library and the
 * promotions, and the name and email of each workspace's owner by partition, when known.
 */
export type HarvestInput = {
  sources: CandidateSource[]; events: UsageEvent[]; registry: Registry; library: LibrarySkill[]; promotions: Promotion[];
  people?: Map<string, { name: string; email: string }>;
};

/** The harvest from what the Studio holds: every forged Cowork skill weighed, grouped by kind, best first. */
export function assess({ sources, events, registry, library, promotions, people: persons = new Map() }: HarvestInput): Omit<Harvest, 'library'> {
  const { downloads, demos } = usageOf(events);
  // A skill is promoted when a promotion that has not failed starts from it (its lead) or folds it in (one of its group's other skills).
  const promoted = new Map<string, { p: Promotion; lead: boolean }>();
  const mark = (p: Promotion, s: Promotion['source'], lead: boolean) => {
    const key = `${s.owner}/${s.workshopId}/${s.skill}`;
    const kept = promoted.get(key);
    if (!kept || p.updatedAt > kept.p.updatedAt) promoted.set(key, { p, lead });
  };
  for (const p of promotions) {
    if (p.status === 'failed') continue;
    mark(p, p.source, true);
    for (const m of p.members ?? []) mark(p, m, false);
  }
  const perIndustry = new Map<string, number>();
  for (const s of library) perIndustry.set(s.industry, (perIndustry.get(s.industry) ?? 0) + 1);

  // One vector space for the library and the skills, so that a word's weight reflects how rare it is in both.
  const libraryTerms = library.map((s) => termsOf(libraryText(s)));
  const skillTerms = sources.map(({ c, f, s }) => termsOf(skillText(c, s.summary), nameTerms(f.customer)));
  const vectors = vectorsOf([...libraryTerms, ...skillTerms]);
  const libraryVectors = vectors.slice(0, library.length);
  const skillVectors = vectors.slice(library.length);

  type Draft = Omit<HarvestItem, 'score' | 'parts' | 'fit' | 'customers' | 'people' | 'realness'> & {
    index: number; customerKey: string; alike: number | null; first: { score: number; evidence: number };
    /** 2 for the lead of a promotion, 1 for another skill of its group, 0 for a skill not promoted. */
    rank: number;
  };
  const drafts: Draft[] = sources.map(({ c, f, s }, index) => {
    const verdict = resolve(f.customer, f.sample, registry);
    let nearest: HarvestItem['nearest'] = null;
    let alike: number | null = null;
    if (english(s.locale, c.title)) {
      for (let i = 0; i < library.length; i++) {
        const a = alikeness(skillVectors[index], libraryVectors[i]);
        if (alike === null || a > alike) {
          alike = a;
          nearest = { skill: library[i].skill, title: library[i].title, alike: Math.round(a * 100) / 100, level: a >= COVERED ? 'covered' : a >= CLOSE ? 'close' : 'new' };
        }
      }
    }
    const sector = verdict.sector ?? sectorOf(f.industry);
    const industryName = sector ? INDUSTRY[sector] : undefined;
    const mark = promoted.get(`${c.owner}/${c.workshopId}/${c.skill}`);
    const who = persons.get(c.owner);
    // The library's reference scenarios are evidence files too, but not the organisation's own.
    const evidence: EvidenceFacts = {
      files: Math.max(0, f.files - (f.reference ?? 0)), notes: f.notes, shaped: f.refined, firm: f.diagnosis?.firm ?? 0,
      ...(typeof f.grounded === 'number' && Number.isFinite(f.grounded) ? { grounded: f.grounded } : {}),
    };
    const draft = {
      ...c, index, customerKey: nameKey(verdict.canonical ?? f.customer), kind: verdict.kind, nearest, alike, rank: mark ? (mark.lead ? 2 : 1) : 0,
      person: { name: who?.name ?? '', email: who?.email ?? '' },
      evidence, fromLibrary: Boolean(f.scenario) || (f.reference ?? 0) > 0, described: Boolean(s.described),
      ...(s.summary ? { summary: s.summary } : {}),
      downloads: Math.max(downloads.get(f.id) ?? 0, f.plugin ? 1 : 0), imported: Boolean(s.imported), demos: demos.get(f.id) ?? 0,
      ...(f.benefit && f.benefit > 0 && f.currency ? { value: { currency: f.currency, amount: Math.round(f.benefit) } } : {}),
      pipeline: (f.pipeline?.records ?? 0) > 0,
      versions: s.version,
      ...(industryName ? { industry: { name: industryName, skills: perIndustry.get(industryName) ?? 0 } } : {}),
      ...(mark ? { promotion: { id: mark.p.id, status: mark.p.status } } : {}),
    };
    // A first weighing without the group's organisations decides which skill leads a kind when the kinds are made.
    const first = weigh({ ...draft, customers: 1, people: 1, value: Boolean(draft.value), industrySkills: draft.industry?.skills ?? null });
    return { ...draft, first: { score: first.score, evidence: first.parts.evidence } };
  });

  // Kinds of skill: each skill joins the kind whose leading skill it is most alike, at least ALIKE, or leads a kind of its own. The
  // sample's skills stay on their own: they are for trying promotion, not evidence of demand.
  const order = drafts.filter((d) => !d.sample)
    .sort((a, b) => b.first.score - a.first.score || b.first.evidence - a.first.evidence || b.updatedAt.localeCompare(a.updatedAt));
  const kinds: Draft[][] = [];
  for (const d of order) {
    let joined = -1;
    let best = ALIKE;
    kinds.forEach((kind, k) => {
      const a = alikeness(skillVectors[d.index], skillVectors[kind[0].index]);
      if (a >= best) { best = a; joined = k; }
    });
    if (joined >= 0) kinds[joined].push(d); else kinds.push([d]);
  }
  for (const d of drafts) if (d.sample) kinds.push([d]);

  const groups: HarvestGroup[] = kinds.map((kind) => {
    const customers = new Set(kind.filter((d) => d.kind === 'real' || d.kind === 'review').map((d) => d.customerKey)).size;
    const people = new Set(kind.map((d) => d.owner)).size;
    const weighed = kind.map(({ index: _index, customerKey: _customerKey, alike, first: _first, rank, ...d }) => {
      const { score, parts } = weigh({ ...d, alike, customers, people, value: Boolean(d.value), industrySkills: d.industry?.skills ?? null });
      const fit: HarvestFit = d.promotion ? 'promoted' : d.sample ? 'sample' : alike !== null && alike >= COVERED ? 'covered'
        : score >= PROMOTE ? 'promote' : score >= CONSIDER ? 'consider' : 'early';
      const item: HarvestItem = { ...d, customers, people, score, parts, fit, realness: realnessOf(KIND_FACTOR[d.kind] > 0 ? evidencePoints(d.evidence) : 0, d.fromLibrary) };
      return { item, rank };
    });
    // The highest score leads, then the more evidence, then the newer, so that the most real skill leads. A kind with a promoted skill
    // is led by it, its promotion's lead first, and shows as promoted: its other skills are the same work.
    weighed.sort((a, b) => b.rank - a.rank || b.item.score - a.item.score || b.item.parts.evidence - a.item.parts.evidence
      || b.item.updatedAt.localeCompare(a.item.updatedAt));
    const [lead, ...similar] = weighed.map((w) => w.item);
    return { ...lead, similar };
  });
  groups.sort((a, b) => ORDER[a.fit] - ORDER[b.fit] || b.score - a.score || b.parts.evidence - a.parts.evidence || b.updatedAt.localeCompare(a.updatedAt));
  return { groups, skills: sources.length, covered: groups.filter((g) => g.fit === 'covered').length };
}

/**
 * The harvest for a service owner, read from every workspace, the usage log, the owners' decisions, the live library, the promotions and
 * the people directory, for who forged each skill.
 */
export async function harvest(owner: User): Promise<Harvest> {
  if (!isAdmin(owner)) return { groups: [], skills: 0, covered: 0, library: { version: '', skills: 0 } };
  const [{ facts }, { events }, registry, lib, promotions, listed] = await Promise.all([
    readPortfolio(), readUsageCounted(LOG_DAYS), readRegistry(), libraryCatalog(), listPromotions(), directory().catch(() => [] as DirectoryEntry[]),
  ]);
  const people = new Map(listed.map((p) => [p.partition, { name: p.name, email: p.email }]));
  const sources = candidateSources(facts, (owner.actor ?? owner).partition);
  const result = assess({ sources, events, registry, library: lib.catalog.skills, promotions, people });
  return { ...result, library: { version: lib.catalog.library_version, skills: lib.catalog.skills.length } };
}
