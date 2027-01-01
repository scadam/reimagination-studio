import { catalog, industryById, type Scenario as CoworkScenario } from '../scenarios/catalog';
import { libraryCatalog } from '../scenario-library/catalog';
import { industryOf } from '../scenario-library/gallery';
import type { Scenario } from './types';

/*
 * How closely a scenario fits what someone asked for (find_scenarios, contract 2.7.0), across the Studio's scenario library and the Copilot
 * Cowork scenario library's skills (contract 2.16.0; before it, the Cowork industry scenarios, which the workshop pack still matches): by
 * the meaningful words asked that the scenario shares. Close when it shares most of them, related when it shares some or is in the
 * industry asked for, loose otherwise. When nothing fits closely the connector says so, and the plugin offers to build a new
 * scenario of their own rather than stretching the nearest one.
 */

/** How closely a scenario fits what was asked. */
export type Fit = 'close' | 'related' | 'loose';
const RANK: Record<Fit, number> = { close: 2, related: 1, loose: 0 };

/** Words that say nothing about the work: how people ask ("find a demo for my organisation"), and fillers. */
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'our', 'their', 'your', 'my', 'its', 'this', 'that', 'what', 'which', 'who',
  'how', 'can', 'want', 'need', 'needs', 'find', 'show', 'build', 'make', 'create', 'get', 'help', 'give', 'scenario', 'scenarios', 'demo', 'demos',
  'customer', 'customers', 'client', 'cowork', 'copilot', 'process', 'processes', 'work', 'team', 'something', 'about', 'like', 'some', 'any',
  'use', 'case', 'cases', 'new', 'existing', 'example', 'please']);
/** Two-letter words that do name work. */
const SHORT = new Set(['hr', 'ap', 'ar', 'po', 'qa', 'pr', 'ux', 'ai']);

/** The meaningful words of a text: lower case, without accents, roughly singular. */
export function askWords(text: string): string[] {
  const all = text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}&]+/gu) ?? [];
  return [...new Set(all
    .filter((w) => (w.length >= 3 || SHORT.has(w)) && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)))];
}

/** How closely a scenario's words fit the words asked: most of them shared is close; some, or the industry asked for, related. */
export function fitOf(ask: string[], hay: ReadonlySet<string>, industry: boolean): { fit: Fit; matched: string[]; coverage: number } {
  const matched = ask.filter((w) => hay.has(w));
  const coverage = ask.length ? matched.length / ask.length : 0;
  const fit: Fit = ask.length && matched.length >= Math.min(2, ask.length) && coverage >= 0.5 ? 'close' : matched.length || industry ? 'related' : 'loose';
  return { fit, matched, coverage };
}

/** What someone asked find_scenarios for: words, an industry and a persona. */
export type Query = { query?: string; industry?: string; persona_role?: string };
const askOf = (q: Query) => askWords(`${q.query ?? ''} ${q.persona_role ?? ''}`);

/** A library scenario with how closely it fits. */
export function libraryFit(s: Pick<Scenario, 'title' | 'summary' | 'industry' | 'persona_role'>, q: Query) {
  const hay = new Set(askWords(`${s.title} ${s.summary} ${s.persona_role ?? ''} ${s.industry}`));
  const industry = Boolean(q.industry && s.industry.toLowerCase().includes(q.industry.trim().toLowerCase()));
  return fitOf(askOf(q), hay, industry);
}

/** A Cowork industry scenario that matches what was asked: its persona, industry, function, headline KPI, benefit a year in USD and fit. */
export type CoworkMatch = {
  scenario_id: string; title: string; persona: string; industry: string; function: string; hero_kpi: string; benefit_usd_a_year: number;
  fit: Fit; matched: string[];
};

/**
 * The Cowork industry scenarios that share words with what was asked, or are in the industry asked for, closest first. The workshop pack
 * (lib/pack) finds the scenario a workshop rests on with it; find_scenarios searches the library's skills instead (libraryMatches).
 */
export function coworkMatches(q: Query, limit = 5): (CoworkMatch & { coverage: number })[] {
  const ask = askOf(q);
  const want = q.industry?.trim().toLowerCase();
  const out = catalog().scenarios.map((s: CoworkScenario) => {
    const industry = industryById(s.industry);
    const hay = new Set(askWords(`${s.work} ${s.persona} ${s.kindName} ${s.fn} ${industry?.name ?? ''} ${s.trigger}`));
    const inIndustry = Boolean(want && (s.industry.toLowerCase() === want || (industry?.name ?? '').toLowerCase().includes(want)));
    const f = fitOf(ask, hay, inIndustry);
    return { s, industry, ...f, score: f.matched.length * 2 + f.coverage * 3 + (inIndustry ? 1 : 0) };
  }).filter((x) => x.matched.length > 0 || (!ask.length && x.fit === 'related'))
    .sort((a, b) => b.score - a.score || b.s.seen - a.s.seen);
  return out.slice(0, limit).map(({ s, industry, fit, matched, coverage }) => ({
    scenario_id: s.id, title: s.work, persona: s.persona, industry: industry?.name ?? s.industry, function: s.fn, hero_kpi: s.kpi,
    benefit_usd_a_year: s.benefit, fit, matched, coverage,
  }));
}

/**
 * A skill of the Copilot Cowork scenario library that matches what was asked: its name and scenario_id, the prompt that is its title, who
 * it is for, its industry and function, what it does, its movie's length, and how closely it fits.
 */
export type SkillMatch = {
  skill: string; scenario_id: string; title: string; persona: string; industry: string; function: string; summary: string; movie_length: string;
  fit: Fit; matched: string[];
};

/** A skill's description without what it says it is not for ("Do NOT use for …"), so that a skill is not found by the work it sends elsewhere. */
const forWords = (description: string) => description.split(/\s+Do not use\b/i)[0]!;

/**
 * The library's skills that share words with what was asked (in their prompts, role, function, industry and description), or are in the
 * industry asked for, closest first; a tie keeps the library's order.
 */
export async function libraryMatches(q: Query, limit = 5): Promise<(SkillMatch & { coverage: number })[]> {
  const ask = askOf(q);
  const want = q.industry?.trim().toLowerCase();
  const lib = await libraryCatalog();
  const out = lib.catalog.skills.map((s, order) => {
    const industry = industryOf(s.industry);
    const hay = new Set(askWords(`${s.title} ${s.prompts.join(' ')} ${s.persona} ${s.function} ${industry.name} ${forWords(s.description)}`));
    const inIndustry = Boolean(want && (industry.id === want || industry.name.toLowerCase().includes(want)));
    const f = fitOf(ask, hay, inIndustry);
    return { s, industry, order, ...f, score: f.matched.length * 2 + f.coverage * 3 + (inIndustry ? 1 : 0) };
  }).filter((x) => x.matched.length > 0 || (!ask.length && x.fit === 'related'))
    .sort((a, b) => b.score - a.score || a.order - b.order);
  return out.slice(0, limit).map(({ s, industry, fit, matched, coverage }) => ({
    skill: s.skill, scenario_id: s.scenario_id, title: s.title, persona: s.persona, industry: industry.name, function: s.function, summary: s.summary,
    movie_length: s.movie_length, fit, matched, coverage,
  }));
}

/** The closest scenario found, in the Studio's scenario library or the Copilot Cowork scenario library (`cowork`, with its skill), and how closely it fits. */
export type BestFit = { source: 'library' | 'cowork'; scenario_id: string; title: string; fit: Fit; skill?: string };

type Found = { scenario_id: string; title: string; fit: Fit; coverage: number; skill?: string };

/** The closest of all the results (a library scenario first when both fit as closely: it is reviewed and ready to personalise). */
export function bestFit(library: Found[], cowork: Found[]): BestFit | null {
  const all = [...library.map((x) => ({ ...x, source: 'library' as const })), ...cowork.map((x) => ({ ...x, source: 'cowork' as const }))];
  const top = all.sort((a, b) => RANK[b.fit] - RANK[a.fit] || b.coverage - a.coverage || (a.source === b.source ? 0 : a.source === 'library' ? -1 : 1))[0];
  if (!top || top.fit === 'loose') return null;
  return { source: top.source, scenario_id: top.scenario_id, title: top.title, fit: top.fit, ...(top.source === 'cowork' && top.skill ? { skill: top.skill } : {}) };
}

/** What to do with what was found, for the model to follow. */
export function nextStep(best: BestFit | null): string {
  if (best?.fit === 'close' && best.source === 'library') {
    return `The library scenario "${best.title}" fits closely: show it to the user and, if it is right, personalise it for their account (personalise_scenario with scenario_id ${best.scenario_id}).`;
  }
  if (best?.fit === 'close') {
    const skill = best.skill ?? best.scenario_id;
    return `The Copilot Cowork scenario library's skill "${best.title}" fits closely: show it (browse_cowork_scenarios with skill ${skill}: its movie, sample files and `
      + `what it makes) and, if it is right, call prepare_cowork_demo with skill ${skill} and the organisation.`;
  }
  if (best) {
    return `Nothing fits closely; the nearest is "${best.title}" (${best.source === 'library' ? 'the Studio\'s scenario library' : 'the Copilot Cowork scenario library'}). Tell the user so and offer two ways on: `
      + 'adapt that scenario, or build a new scenario of their own from the user’s description of a recurring task. Before discovery, use an illustrative brief and synthetic inputs, not invented facts about the organisation.';
  }
  return 'Nothing in the Studio\'s scenario library or the Copilot Cowork scenario library fits. Offer to build a new scenario of their own from a concrete description of the recurring task. '
    + 'Before discovery, use an illustrative brief with synthetic inputs. Ask for any missing task details, not pilot commitments.';
}