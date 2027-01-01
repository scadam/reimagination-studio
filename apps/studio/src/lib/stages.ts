import { kitFresh } from './kit/basis';
import { buildStatus } from './links';
import type { Workshop } from './model';

/**
 * The stages of a piece of work, in the order a person goes through them; they are the workshop page's tabs. Goal: what success looks
 * like (the outcome the organisation wants and how it is measured), signed off. Evidence: the organisation's documents and notes. Today: today's
 * process and its problems, confirmed. Design (shown as "With agent"): the new way of working and its case. Build: the skills and what
 * they connect to. Demo, then Downloads.
 */
export const STAGES = ['goal', 'evidence', 'today', 'design', 'build', 'demo', 'downloads'] as const;
export type Stage = (typeof STAGES)[number];

type Parts = Pick<Workshop, 'brief' | 'evidence' | 'notes' | 'canvases' | 'asIs' | 'toBe' | 'todayAt' | 'todayConfirmedAt' | 'analysedAt' | 'analysisDepth' | 'skills' | 'demoKit'>;

/** A full analysis has saved the new way (a quick one, from the connector, makes no maps and no case). */
const fullAnalysis = (w: Parts) => Boolean(w.analysedAt && w.analysisDepth !== 'quick');

/** When today's process was last drawn: its own time, or for work analysed before the stages, the last full analysis. */
export const todayTime = (w: Parts): string | undefined => w.todayAt ?? (fullAnalysis(w) ? w.analysedAt : undefined);

/** Today was drawn again after the new way was made: the new way, its case and its skills plan no longer follow it. */
export const designStale = (w: Parts): boolean => fullAnalysis(w) && Boolean(w.todayAt && w.analysedAt && w.todayAt > w.analysedAt);

/** Today's process is there to build the new way on: a map an analysis drew (or a full analysis from before the stages). */
export const hasToday = (w: Parts): boolean => Boolean(w.asIs?.nodes.length && todayTime(w));

/**
 * The planned skills the With agent picture does not draw: plans that become a Cowork, Autopilot or Office app skill with no task on
 * the map. A skill the person described after the new way was made, or one a run left out of the picture, is one of these; it would
 * still be built, and named to the other skills, so the tab says which.
 */
export function undrawnSkills(suggestions: Workshop['suggestions'], toBe: Workshop['toBe']): Workshop['suggestions'] {
  if (!toBe) return [];
  const drawn = new Set(toBe.nodes.map((n) => n.skill).filter(Boolean));
  return suggestions.filter((s) => (s.routing === 'cowork' || s.routing === 'app' || s.routing === 'autopilot') && !drawn.has(s.name));
}

/**
 * Which stages are done. Work analysed before the stages counts its goal and today as done, so nothing is asked again of it and no
 * sign-off is made up. Downloads is never done: it is always there to use.
 */
export function stagesDone(w: Workshop): Record<Stage, boolean> {
  const legacy = fullAnalysis(w) && !w.todayAt;
  return {
    goal: Boolean(w.brief?.signedOffAt) || legacy,
    evidence: w.evidence.length > 0 || Boolean(w.notes.trim()) || Boolean(w.canvases?.length),
    today: Boolean(w.asIs && todayTime(w)) && (Boolean(w.todayConfirmedAt) || legacy),
    design: Boolean(w.toBe) && fullAnalysis(w) && !designStale(w),
    build: buildStatus(w).complete,
    demo: Boolean(w.demoKit && (!w.demoKit.basis || kitFresh(w, w.demoKit.locale))),
    downloads: false,
  };
}

/**
 * The next stage to work on: the first one not done after the furthest one that is, so the way only leads forward (a goal or a
 * confirmation the user went past is not asked for again); the goal for new work; Downloads once everything before it is done.
 */
export function nextStage(w: Workshop): Stage {
  const done = stagesDone(w);
  if (designStale(w)) return done.today ? 'design' : 'today';
  if (w.qualification && !w.suggestions.length) return 'build';
  if (!done.build && (w.skills.length || w.suggestions.length) && (done.design || w.demoKit || w.skills.length)) return 'build';
  if (w.demoKit && !done.demo) return 'demo';
  const furthest = STAGES.reduce((at, s, i) => (done[s] ? i : at), -1);
  return STAGES.find((s, i) => i > furthest && !done[s]) ?? 'downloads';
}
