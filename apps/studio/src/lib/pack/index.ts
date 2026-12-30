import type { Locale } from '@/lib/i18n/locales';
import type { T } from '@/lib/i18n/translate';
import type { Workshop } from '@/lib/model';
import { catalog, industryById, scenarioById, type Scenario } from '@/lib/scenarios/catalog';
import { packagedForScenario } from '@/lib/scenarios/packaged';
import { referenceFileName } from '@/lib/scenarios/views';
import { coworkMatches } from '@/lib/studio-mcp/discovery';
import { agentCharters, caseView, discoveryKit } from './kit';
import { planPilot } from './pilot';
import { questionBank } from './questions';
import type { LibraryView, PackData } from './types';

export * from './types';
export { agentCharters, caseView, discoveryKit, finopsChecklist, PATH_QUESTIONS, suggestedPath } from './kit';
export { nextQuestions, questionBank, DISCOVERY_AGENDA, BUILD_AGENDA } from './questions';
export { planPilot, hypothesis, type PilotInput } from './pilot';

/*
 * The workshop pack's data for one workshop, made on the server for the decks and the connector: the library scenario it rests on, the
 * discovery kit, the question bank, the agent charters and the pilot plan. Nothing here calls a model.
 */

const tidy = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The Cowork industry scenario a workshop rests on: chosen for the engagement, named by its reference-scenario evidence, or the closest match. */
export function scenarioFor(w: Workshop): { scenario: Scenario; via: NonNullable<LibraryView['via']> } | undefined {
  const chosen = w.engagement?.scenario_id ? scenarioById(w.engagement.scenario_id) : undefined;
  if (chosen) return { scenario: chosen, via: 'engagement' };
  // The evidence file's name may have been tidied on upload: compare letters and digits only.
  const names = new Set(w.evidence.map((e) => tidy(e.name)));
  const named = catalog().scenarios.find((s) => names.has(tidy(referenceFileName(s))));
  if (named) return { scenario: named, via: 'evidence' };
  const query = [w.context.process, w.storyline?.title].filter(Boolean).join(' ');
  const match = coworkMatches({ query, persona_role: w.engagement?.persona ?? w.canvases?.[0]?.persona_role }, 1)[0];
  const found = match?.fit === 'close' ? scenarioById(match.scenario_id) : undefined;
  return found ? { scenario: found, via: 'match' } : undefined;
}

/** The library scenario the workshop rests on and how it is found, its packaged skill and up to four related ones; empty when none fits. */
export function libraryView(w: Workshop): LibraryView {
  const hit = scenarioFor(w);
  if (!hit) return { next: [] };
  const s = hit.scenario;
  const p = packagedForScenario(s.id);
  const next = s.also.map((id) => scenarioById(id)).filter((x): x is Scenario => Boolean(x)).slice(0, 4).map((x) => ({
    id: x.id, work: x.work, ...(packagedForScenario(x.id)?.title ? { title: packagedForScenario(x.id)!.title } : {}), persona: x.persona, industry: industryById(x.industry)?.name ?? x.industry,
  }));
  return {
    scenario: {
      id: s.id, work: s.work, ...(p?.title ? { title: p.title } : {}), persona: s.persona, decider: s.decider, trigger: s.trigger, industry: industryById(s.industry)?.name ?? s.industry,
      today: s.today, cowork: s.cowork, inputs: s.inputs, kpi: s.kpi, ...(s.from ? { from: s.from } : {}), ...(s.to ? { to: s.to } : {}), kpis: s.kpis, seen: s.seen, team: s.team,
    },
    via: hit.via,
    ...(p ? { packaged: { skill: p.skill, title: p.title, tasks: p.tasks } } : {}),
    next,
  };
}

/** Everything the workshop-pack decks and tools draw from. `reported` is the latest usage the connector recorded for the workshop. */
export function packData(w: Workshop, t: T, locale: Locale, reported?: PackData['reported'], now = new Date()): PackData {
  const library = libraryView(w);
  const cv = caseView(w, t, locale);
  const kit = discoveryKit(w, library, cv, t, locale);
  const plan = w.engagement ?? {};
  // Until a plan is agreed (plan_pilot), the decks show the draft the engagement and the case suggest.
  const pilot = w.pilot ?? planPilot(w, kit, cv, t, {}, now);
  return {
    engagement: plan,
    kit,
    bank: questionBank(w, kit, plan, t, pilot),
    charters: agentCharters(w, cv, kit, t),
    pilot,
    ...(w.pilot ? {} : { pilotDraft: true }),
    library,
    ...(reported ? { reported } : {}),
  };
}
