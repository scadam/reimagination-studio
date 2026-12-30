import type { Key } from './i18n/translate';
import type { Diagnosis, EvidenceClass, NodeFlag, ProblemKind, Redesign } from './model';

/** The words for each kind of problem, in plain business language (never the Lean or Six Sigma term). */
export const problemKey: Record<ProblemKind, Key> = {
  waiting: 'diagnosis.kind.waiting', handoff: 'diagnosis.kind.handoff', searching: 'diagnosis.kind.searching', rekeying: 'diagnosis.kind.rekeying',
  duplication: 'diagnosis.kind.duplication', overprocessing: 'diagnosis.kind.overprocessing', unused: 'diagnosis.kind.unused',
  backlog: 'diagnosis.kind.backlog', rework: 'diagnosis.kind.rework', bottleneck: 'diagnosis.kind.bottleneck', timing: 'diagnosis.kind.timing',
  variation: 'diagnosis.kind.variation', 'late-defect': 'diagnosis.kind.lateDefect', incomplete: 'diagnosis.kind.incomplete', unnecessary: 'diagnosis.kind.unnecessary',
};
/** The words for each redesign move: what should happen to the work a problem is about. */
export const redesignKey: Record<Redesign, Key> = {
  remove: 'diagnosis.redesign.remove', prevent: 'diagnosis.redesign.prevent', delegate: 'diagnosis.redesign.delegate',
  prepare: 'diagnosis.redesign.prepare', keep: 'diagnosis.redesign.keep', control: 'diagnosis.redesign.control',
};
/** The words for how firmly a finding stands, from seen in the evidence to an assumption still to confirm. */
export const evidenceKey: Record<EvidenceClass, Key> = {
  observed: 'diagnosis.evidence.observed', statement: 'diagnosis.evidence.statement', calculated: 'diagnosis.evidence.calculated',
  hypothesis: 'diagnosis.evidence.hypothesis', assumption: 'diagnosis.evidence.assumption',
};
/** The words for what the analysis saw in a step of today's process, shown on the step in the process map. */
export const flagKey: Record<NodeFlag, Key> = {
  bottleneck: 'diagnosis.flag.bottleneck', waiting: 'diagnosis.flag.waiting', rework: 'diagnosis.flag.rework', handoff: 'diagnosis.flag.handoff',
  check: 'diagnosis.flag.check', variation: 'diagnosis.flag.variation', removable: 'diagnosis.flag.removable',
};

/** Findings that stand on the evidence, as opposed to a hypothesis or an assumption still to confirm. */
export const FIRM: EvidenceClass[] = ['observed', 'calculated', 'statement'];

/** The diagnosis as a model reads it in a later run (finding the money, writing a skill or the deck): data, in plain words. */
export function diagnosisText(d: Diagnosis | undefined): string {
  if (!d?.problems?.length) return '(none)';
  return [
    `The outcome that matters: ${d.outcome}`,
    ...d.problems.map((p) => [
      `- ${p.title} [${p.kind}; ${p.evidence.class}: ${p.evidence.text}${p.evidence.quote ? ` "${p.evidence.quote}"` : ''}]`,
      p.steps.length ? `  Steps: ${p.steps.join('; ')}` : '',
      p.cause ? `  Likely cause: ${p.cause}` : '',
      // A problem from today's process alone has no change yet: the new way decides it.
      p.change ? `  Redesign (${p.redesign}): ${p.change}` : '',
      p.outcomes.length ? `  Moves: ${p.outcomes.join('; ')}` : '',
      p.question ? `  To confirm: ${p.question}` : '',
    ].filter(Boolean).join('\n')),
    d.human.length ? `Stays with people: ${d.human.join('; ')}` : '',
    d.controls.length ? `How it is proven and kept: ${d.controls.join('; ')}` : '',
    d.practices?.length ? `Where today differs from recommended practice:\n${d.practices.map((g) => [
      `- ${g.practice} (${g.source}${g.url ? `, ${g.url}` : ''})`,
      `  Today [${g.evidence}]: ${g.today}`,
      `  Why it matters: ${g.why}`,
      g.change ? `  In the redesign: ${g.change}` : '',
      g.steps.length ? `  Steps: ${g.steps.join('; ')}` : '',
    ].filter(Boolean).join('\n')).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}
