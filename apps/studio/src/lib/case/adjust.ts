import { z } from 'zod';
import { researchText } from '../analysis/research';
import { CaseArgs } from '../analysis/schemas';
import { listModels, defaultModel } from '../copilot/client';
import { runAgent, structuredTool, type Progress } from '../copilot/run';
import { getWorkshop, readSettings, updateWorkshop } from '../data';
import { diagnosisText } from '../diagnosis';
import { evidenceBundle, evidenceText } from '../evidence';
import { githubToken } from '../github';
import { guide } from '../guide';
import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE, languageInstruction } from '../i18n/locales';
import type { User } from '../identity/session';
import type { Case } from '../model';
import { compute, mapSources, markChanged, mergeOutcomes, normaliseCase, withTerms } from './index';

// The outcomes list defaults to empty when a whole case is saved; a change leaves it out to keep the outcomes as they are.
export const Changes = CaseArgs.partial().extend({
  outcomes: CaseArgs.shape.outcomes.unwrap().optional(),
  note: z.string().default('').describe('One sentence describing what changed.'),
});
/** The changes a model returns for a case: only the parts that change, each whole, with a sentence saying what changed. */
export type CaseChanges = z.output<typeof Changes>;

/** The case as the model sees it: everything, ids included, so it can return exactly what changes. */
export const view = (c: Case) => JSON.stringify({
  headline: c.headline ?? '', challenge: c.challenge ?? '', solution: c.solution ?? '', complexity: c.complexity ?? null,
  currency: c.currency, team: c.team, work: c.work, outcomes: c.outcomes, riskAdjustment: c.riskAdjustment, rampMonths: c.rampMonths, cost: c.cost, notes: c.notes,
}, null, 1);

/** What the "update to the latest terms" run asks for: new words around the same figures. */
const TERMS_INSTRUCTION = 'Bring this case up to date with the latest terms, changing no figure. For every outcome add the goal ' +
  '(revenue, cost or risk, by where its money lands), a strategy in a few words, whether it is a lagging or a leading ' +
  'indicator (at least one leading), and the skill that moves it, and write its link as "<tactic> by <enabler>". Add the ' +
  'business challenge, the solution overview and the complexity of delivering it, with its reason. Keep every name, unit, ' +
  'kind and figure exactly as it is, and leave the risk adjustment and the months to full benefit as they are.';

type Options = { termsOnly?: boolean };

/** The model picked for the case runs: the person's choice when it is available to them, else the default. */
export async function caseModel(user: User, chosen: string | undefined): Promise<string> {
  const models = await listModels(await githubToken(user));
  const model = chosen && models.some((m) => m.id === chosen) ? chosen : defaultModel(models);
  if (!model) throw new Error('No model is available to this account.');
  return model;
}

/** Change the case in plain English. The result is applied immediately and can be undone. */
export async function adjustCase(user: User, workshopId: string, instruction: string, say: Progress, options: Options = {}): Promise<{ note: string; changed: string[] }> {
  const { termsOnly = false } = options;
  const workshop = await getWorkshop(user, workshopId);
  const settings = await readSettings(user);
  // An adjustment edits the case in the language it was written in (analyses before languages existed are English).
  const locale = workshop.locale ?? (workshop.analysedAt ? DEFAULT_LOCALE : settings.language ?? DEFAULT_LOCALE);
  const t = tFor(locale);
  const current = normaliseCase(workshop.case, t);
  const model = await caseModel(user, settings.analysisModel);
  const bundle = await evidenceBundle(user, workshop, 0);
  const r = compute(current);
  let result: CaseChanges | undefined;
  const tool = structuredTool('apply_changes', 'Apply the requested changes to the case.', Changes, (v) => {
    if (v.outcomes && !v.outcomes.some((o) => o.name)) return 'Not saved: the case needs at least one outcome.';
    result = v;
    return 'Applied.';
  });
  await runAgent({
    user, model, effort: 'high',
    system: (termsOnly
      ? 'You bring an existing outcome case up to the latest terms. Return the whole outcomes list (every outcome kept, with its ' +
        'id) carrying the new goal, strategy, indicator, skill and link, and the challenge, solution and complexity. A figure, ' +
        'name, unit or kind you return is ignored, so copy them as they are. '
      : 'You adjust an outcome case exactly as the user asks, keeping everything else unchanged. Return only the parts ' +
        'that change, each complete: the whole team, work or cost object when any field in it changes, and the whole outcomes ' +
        'list (every outcome kept, with its id, unless the user asks to remove it) when any outcome changes. ') +
      'Percentages are 0-100, and so is the risk adjustment (15 means 15%). Follow the outcome case rules: outcomes the team ' +
      'answers for, a cash route to money for each KPI unless it is too far-fetched to believe, people\'s time never priced as ' +
      'money. Use the evidence when the user refers to it. Respond only by calling apply_changes once.\n\n' +
      `${languageInstruction(locale)}\nThe case is written in that language: write new labels and the note in it too.`,
    prompt: `# Instruction\n${instruction}\n\n# Current case\n${view(current)}\n\n` +
      `# Computed now\n${JSON.stringify({ moneyAYear: r.money, moneyAYearBeforeRiskAdjustment: r.gross, costAYear: r.year, creditsAMonth: r.credits, hoursFreedAMonth: r.hoursFreed })}\n\n` +
      `# The outcome case rules\n${guide('outcome-measures.md').split('## 2.')[1]?.split('## 3.')[0] ?? ''}\n\n` +
      `# Skills\n${workshop.suggestions.map((s) => `- ${s.name}: ${s.title}`).join('\n') || '(none yet)'}\n\n` +
      `# Diagnosis of today's process\n${diagnosisText(workshop.diagnosis)}\n\n` +
      `# Outcome research\n${researchText(workshop.research)}\n\n` +
      `# Evidence\n${bundle.chars < 400_000 ? evidenceText(bundle) : '(large; summary only)'}\n\n# Summary\n${workshop.summary?.headline ?? ''}`,
    tools: [tool],
    onProgress: say,
    until: () => (result ? undefined : 'Call apply_changes now.'),
    maxTurns: 2,
  });
  if (!result) throw new Error('The change could not be applied. Try rephrasing.');
  const { note, ...changes } = result;
  const changed = await applyChanges(user, workshopId, changes, termsOnly ? { mode: 'terms' } : { mode: 'instruction', instruction }, t);
  return { note, changed };
}

/** How changes from a model reach the case. */
export type Apply =
  | { mode: 'terms' }
  /** The person asked for it: the figures it changes become theirs. */
  | { mode: 'instruction'; instruction: string }
  | {
    /**
     * The model proposed it unasked: each figure keeps the basis and source it gave, a figure the person typed is never
     * replaced, an outcome the person added stays as they wrote it, and the star stays where it was.
     */
    mode: 'proposal';
    /** Change only this outcome (and add new ones). */
    focus?: string;
    /** Takes web addresses out of the sources: the pass that found the money passes in what it saw. */
    keepSeen?: (text: string) => string;
  };

type Translate = ReturnType<typeof tFor>;

/** Apply a model's changes to the stored case, keeping the previous case so that Undo can bring it back. */
export async function applyChanges(user: User, workshopId: string, changes: Omit<CaseChanges, 'note'>, apply: Apply, t: Translate): Promise<string[]> {
  const changed: string[] = [];
  await updateWorkshop(user, workshopId, (w) => {
    // Applied again if another replica saved the workshop meanwhile: start from what is stored now.
    changed.length = 0;
    const base = normaliseCase(w.case, t);
    const outcomes = changes.outcomes ? mergeOutcomes(base, changes.outcomes, apply.mode === 'proposal' ? { proposal: true, focus: apply.focus } : { proposal: false }) : undefined;
    // Updating the terms adds words only: every figure stays exactly as stored, whatever the model returned.
    const next = apply.mode === 'terms' ? withTerms(base, changes, t) : normaliseCase({
      ...base,
      ...(changes.headline !== undefined ? { headline: changes.headline } : {}),
      ...(changes.challenge !== undefined ? { challenge: changes.challenge } : {}),
      ...(changes.solution !== undefined ? { solution: changes.solution } : {}),
      ...(changes.complexity ? { complexity: changes.complexity } : {}),
      ...(changes.currency ? { currency: changes.currency } : {}),
      ...(changes.team ? { team: changes.team } : {}),
      ...(changes.work ? { work: changes.work } : {}),
      ...(changes.riskAdjustment ? { riskAdjustment: changes.riskAdjustment } : {}),
      ...(changes.rampMonths ? { rampMonths: changes.rampMonths } : {}),
      ...(changes.cost ? { cost: changes.cost } : {}),
      ...(changes.notes ? { notes: changes.notes } : {}),
      ...(outcomes ? { outcomes } : {}),
      legacy: base.legacy && !outcomes && !changes.team,
    }, t);
    const marked = apply.mode === 'proposal'
      ? markChanged(next, base, t('case.proposed'), true)
      : markChanged(next, base, t('case.adjusted', { instruction: apply.mode === 'instruction' ? apply.instruction.slice(0, 160) : '' }));
    changed.push(...marked.changed);
    w.caseHistory = [w.case ?? base, ...(w.caseHistory ?? [])].slice(0, 10);
    w.case = apply.mode === 'proposal' && apply.keepSeen ? mapSources(marked.c, apply.keepSeen) : marked.c;
  });
  return changed;
}

/** Add the latest terms to a case made before them (goal, strategy, indicator, challenge, solution, complexity), keeping every figure. */
export const updateCaseTerms = (user: User, workshopId: string, say: Progress) => adjustCase(user, workshopId, TERMS_INSTRUCTION, say, { termsOnly: true });

/** Undo: brings back the case as it was before its last change (up to ten are kept); false when there is nothing to undo. */
export async function undoCase(user: User, workshopId: string): Promise<boolean> {
  return updateWorkshop(user, workshopId, (w) => {
    const [previous, ...rest] = w.caseHistory ?? [];
    if (!previous) return false;
    w.case = previous;
    w.caseHistory = rest;
    return true;
  });
}
