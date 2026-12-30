import { existsSync, readFileSync } from 'node:fs';
import { repoPath } from '../env';

/**
 * The Cowork industry scenarios (config/scenarios): work that suits Cowork, by industry and by function. Each scenario has its persona
 * and work, its reusable skills, a value case in US dollars where the catalogue holds one (this one does not: the figures are 0), and
 * a concept film, which is not a video file: the film engine (config/scenarios/app/film-engine.js) draws it as page elements in step with
 * its sound track. Read once and kept in memory; the media are served by /api/scenarios/media with signed links.
 */
export type Tone = 'violet' | 'emerald' | 'blue' | 'amber' | 'orange' | 'cyan' | 'teal' | 'rose' | 'slate' | 'pink';
/** The type of file a scenario's output is: a document, a sheet, slides or a mail. */
export type OutputType = 'doc' | 'sheet' | 'slides' | 'mail';
/** One step of a reusable skill, and who takes it: a person or Cowork. */
export type SkillStep = { text: string; by: 'person' | 'cowork' };
/** A reusable Cowork skill: what it does, when to use it, its inputs, steps and outputs, and its SKILL.md when one was written for it. */
export type Skill = { name: string; title: string; summary: string; when: string[]; inputs: string[]; steps: SkillStep[]; outputs: string[]; md?: string };
/** One scenario: the persona and the work, today's way and Cowork's, the hero KPI, the value case in US dollars, its skills and film. */
export type Scenario = {
  id: string; industry: string; kind: string; kindName: string; tone: Tone; icon: string; video: string;
  fn: string; persona: string; decider: string; work: string; trigger: string; pain: string;
  inputs: string[]; outputs: { label: string; type: OutputType }[]; today: string[]; cowork: string[];
  kpi: string; from?: string; to?: string; gain?: string;
  seen: number; cost: number; benefit: number; payback: number; team: number;
  fieldCase: boolean; field: string; skills: string[]; also: string[]; fnGroup: string;
  goal: 'revenue' | 'cost' | 'risk'; basis: { name: string; working: string; value: number }[]; kpis: { name: string; move: string }[];
  ladder: { verbs: string[]; people: number; higher: string; pf?: string; pt?: string; pu?: string; hours?: string };
};
/** An industry or a business function, as a way into the scenarios, with its count of accounts and its scenarios. */
export type Lens = { id: string; name: string; icon: string; see: string; accounts: number; scenarios: string[] };
/** The catalogue's counts: scenarios, industries, accounts, field cases, skills and videos. */
export type Meta = { industryAccounts: number; fieldCases: number; scenarios: number; industries: number; accounts: number; skills: number; videos: number };
/** The catalogue as config/scenarios/catalog.json holds it: its counts, industries, functions, scenarios and skills by name. */
export type Catalog = { meta: Meta; industries: Lens[]; functions: Lens[]; scenarios: Scenario[]; skills: Record<string, Skill> };
/** A concept film: its length in seconds and the spec the film engine draws it from. */
export type Film = { seconds: number; spec: Record<string, unknown> };

type Loaded = Catalog & { films: Record<string, Film>; byId: Map<string, Scenario>; industryById: Map<string, Lens>; functionById: Map<string, Lens> };
let loaded: Loaded | undefined;

/** A path under config/scenarios. */
export const scenariosDir = (...parts: string[]) => repoPath('config', 'scenarios', ...parts);

function load(): Loaded {
  if (loaded) return loaded;
  const catalog = JSON.parse(readFileSync(scenariosDir('catalog.json'), 'utf8')) as Catalog;
  const films = JSON.parse(readFileSync(scenariosDir('films.json'), 'utf8')) as Record<string, Film>;
  loaded = {
    ...catalog, films,
    byId: new Map(catalog.scenarios.map((s) => [s.id, s])),
    industryById: new Map(catalog.industries.map((l) => [l.id, l])),
    functionById: new Map(catalog.functions.map((l) => [l.id, l])),
  };
  return loaded;
}

/** The catalogue, read once and kept. */
export const catalog = (): Catalog => load();
/** A scenario by its id. */
export const scenarioById = (id: string): Scenario | undefined => load().byId.get(id);
/** An industry by its id. */
export const industryById = (id: string): Lens | undefined => load().industryById.get(id);
/** A business function by its id. */
export const functionById = (id: string): Lens | undefined => load().functionById.get(id);
/** A film by its video name (a scenario's `video`), from config/scenarios/films.json. */
export const filmOf = (video: string): Film | undefined => load().films[video];
/** A reusable skill by its name. */
export const skillByName = (name: string): Skill | undefined => load().skills[name];

/** The description Cowork reads to decide when to use a skill: what it does, then the asks that trigger it (at most 1,000 characters). */
export function skillDescription(skill: Skill): string {
  let text = skill.summary;
  const asks: string[] = [];
  for (const ask of skill.when) {
    const next = `${skill.summary} Use when asked ${[...asks, `“${ask}”`].join(', ')}.`;
    if (next.length > 1000) break;
    asks.push(`“${ask}”`);
    text = next;
  }
  return text;
}

/** The skill as a SKILL.md file: the one written for it, or one drawn from its parts. */
export function skillMarkdown(skill: Skill): string {
  if (skill.md) return skill.md;
  return [
    '---', `name: ${skill.name}`, `description: ${JSON.stringify(skillDescription(skill))}`, '---', '',
    `# ${skill.title}`, '', skill.summary, '',
    ...(skill.when.length ? ['## When to use', ...skill.when.map((ask) => `- "${ask}"`), ''] : []),
    ...(skill.inputs.length ? ['## Inputs', ...skill.inputs.map((input) => `- ${input}`), ''] : []),
    '## Steps', ...skill.steps.map((step, i) => `${i + 1}. ${step.by === 'person' ? '(Person) ' : ''}${step.text}`), '',
    '## Outputs', ...skill.outputs.map((output) => `- ${output}`),
  ].join('\n');
}

/** Every amount in the scenarios is in US dollars: US$51K, US$16.0M. */
export function money(value: number): string {
  if (value >= 999_500) return `US$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1_000) return `US$${Math.round(value / 1_000)}K`;
  return `US$${Math.round(value)}`;
}

/** The kinds of media the scenarios serve: sound tracks, stills, the films' fonts and the skills' SKILL.md files. */
export type MediaKind = 'sound' | 'stills' | 'fonts' | 'skills';
/** Every media kind: the only ones a signed media link may name. */
export const MEDIA_KINDS: readonly MediaKind[] = ['sound', 'stills', 'fonts', 'skills'];
const MEDIA: Record<Exclude<MediaKind, 'skills'>, { ext: string; mime: string }> = {
  sound: { ext: '.m4a', mime: 'audio/mp4' },
  stills: { ext: '.jpg', mime: 'image/jpeg' },
  fonts: { ext: '.ttf', mime: 'font/ttf' },
};
/** The six fonts the films are set in, as the engine names them. */
export const FONT_FACES = [
  { family: 'Rubik', weight: '700', style: 'normal', file: 'Rubik-Bold.ttf' },
  { family: 'Noto', weight: '400', style: 'normal', file: 'NotoSans-Regular.ttf' },
  { family: 'Noto', weight: '700', style: 'normal', file: 'NotoSans-Bold.ttf' },
  { family: 'Noto', weight: '400', style: 'italic', file: 'NotoSans-Italic.ttf' },
  { family: 'NotoSerif', weight: '400', style: 'normal', file: 'NotoSerif-Regular.ttf' },
  { family: 'NotoSerif', weight: '700', style: 'normal', file: 'NotoSerif-Bold.ttf' },
] as const;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;

/** What a medium is served from: a file on disk with its type, or text with its type and the name it downloads as (a SKILL.md). */
export type MediaBody = { path: string; mime: string } | { text: string; mime: string; download: string };

/** A media file the scenarios serve: its path and type (or, for a skill, its SKILL.md), or undefined for any other name. */
export function mediaFile(kind: MediaKind, name: string): MediaBody | undefined {
  if (!NAME.test(name) || name.includes('..')) return undefined;
  if (kind === 'skills') {
    const skill = name.endsWith('.md') ? skillByName(name.slice(0, -3)) : undefined;
    return skill ? { text: `${skillMarkdown(skill)}\n`, mime: 'text/markdown; charset=utf-8', download: `${skill.name}.SKILL.md` } : undefined;
  }
  const m = MEDIA[kind];
  if (!m || !name.endsWith(m.ext)) return undefined;
  const stem = name.slice(0, -m.ext.length);
  const known = kind === 'fonts' ? FONT_FACES.some((f) => f.file === name) : Boolean(load().films[stem]);
  if (!known) return undefined;
  const path = scenariosDir('media', kind, name);
  return existsSync(path) ? { path, mime: m.mime } : undefined;
}
