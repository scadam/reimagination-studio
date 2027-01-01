import { z } from 'zod';
import { textArg as text } from '../analysis/schemas';
import { compute, normaliseCase } from '../case';
import { arrow, cash, type Fmt, kpi } from '../case/explain';
import { evidenceKey, FIRM } from '../diagnosis';
import type { Locale } from '../i18n/locales';
import type { T } from '../i18n/translate';
import {
  WALKTHROUGH_ITEMS, WALKTHROUGH_KINDS, type DemoDocument, type DemoKit, type NarrationBeat, type ProcessProblem, type SkillSuggestion,
  type WalkthroughItem, type WalkthroughItemKind, type WalkthroughKind, type WalkthroughScene, type Workshop,
} from '../model';
import { fitText, sentencePrefixes } from '../text-fit';
import type { ExampleRun, RunOutput } from './run';

/** The most scenes a walkthrough has: the person, the goal, four for each of at most two demo steps, why it matters and what next. */
export const MAX_SCENES = 12;
/** The longest each part of a scene may be, in characters: the screen and the talk track are read at a glance. */
export const LIMIT = { title: 80, lead: 210, item: 120, text: 210, tag: 70, file: 140, say: 340 } as const;

/** One main step of the demo as the walkthrough explains it: the ask, the files, the skill and its example run, and the issue it catches. */
export type StepFacts = {
  /** Its number in the demo (1 for the first). */
  number: number;
  title: string;
  prompt: string;
  shows: string;
  value: string;
  documents: DemoDocument[];
  /** An earlier main step showed the same files, so this one has no scene of its own for them. */
  sameFiles: boolean;
  skill?: { name: string; title: string; summary?: string; steps: SkillSuggestion['steps']; outputs: string[] };
  run?: ExampleRun;
  /** The planted issue, when this is the step at which Cowork catches it. */
  catches?: NonNullable<DemoKit['flaw']>;
};

/** What a walkthrough is made from, gathered from the workshop: the same for the model's brief and for the walkthrough made without one. */
export type WalkthroughFacts = {
  locale: Locale;
  customer: string;
  process: string;
  persona: string;
  decider: string;
  team: string;
  title: string;
  premise: string;
  /** The work today in a sentence or two: the case's business challenge, else the analysis's headline, else the demo's premise. */
  today: string;
  /** The problems of today's work that hurt most, at most three: firm evidence first, then those that move the headline outcome. */
  problems: ProcessProblem[];
  /** What success looks like: the goal's outcome, else the case's headline, else the diagnosis's outcome. */
  outcome: string;
  caseHeadline: string;
  measures: { name: string; text: string; today?: string; target?: string }[];
  steps: StepFacts[];
  flaw?: NonNullable<DemoKit['flaw']>;
  lead?: { name: string; from: string; to: string; why?: string };
  /** Money a year the case models after its allowance for risk, and that allowance in percent. */
  value?: { text: string; risk: number };
  human: string[];
  question: string;
  next: { pilot: boolean; text: string };
  /** The film's narration, by its beats, when it is in the walkthrough's language. */
  narration: Partial<Record<NarrationBeat, string>>;
  film: { steps: string[]; outputs: { type: string; name: string; cap?: string }[] };
};

/** One scene to write: its kind and, for the demo's steps, the step. */
export type Slot = { kind: WalkthroughKind; step?: number };

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
/** Text within `max` characters, whole sentences kept where they fit and never over the limit. */
const cut = (s: string | undefined, max: number) => { const c = clean(s); return c ? fitText(c, max, max) : ''; };
/** The first sentence of a text. */
const first = (s: string | undefined) => { const c = clean(s); return c ? (sentencePrefixes(c)[0] ?? c) : ''; };
/** A phrase to put inside a sentence: no full stop of its own. */
const bare = (s: string) => clean(s).replace(/[.。]+$/, '');
/** A title that starts with a role filled in mid-sentence ("person who does the work at …") starts with a capital, as titles do. */
const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
/** A sentence with its full stop. */
const stop = (s: string) => { const c = clean(s); return c && !/[.!?…。！？؟]$/.test(c) ? `${c}.` : c; };
/**
 * A planned step or output in words, as a title and the rest: the part before a dash ("recovery-run.csv — one row per order") or its
 * first sentence as the title, the rest as the text; the whole as the text when the title had to be shortened.
 */
function titled(s: string): { title: string; text?: string } {
  const c = clean(s);
  const dash = /^(.{3,90}?)\s+[—–]\s+(.+)$/.exec(c);
  if (dash) return { title: cut(dash[1], LIMIT.item), text: cut(dash[2].charAt(0).toLocaleUpperCase() + dash[2].slice(1), LIMIT.text) };
  const head = first(c);
  const title = cut(head, LIMIT.item);
  // A first sentence too long for a title is cut at a clause or a word: the text carries on from there.
  const rest = clean(c.slice(title.length)).replace(/^[\s,;:–—-]+/, '');
  return { title, ...(rest ? { text: cut(rest.charAt(0).toLocaleUpperCase() + rest.slice(1), LIMIT.text) } : {}) };
}
const same = (a: string, b: string) => clean(a).toLocaleLowerCase() === clean(b).toLocaleLowerCase();
/** Sentences joined into one talk track within its limit. */
const says = (...parts: (string | undefined)[]) => cut(parts.map((p) => stop(p ?? '')).filter(Boolean).join(' '), LIMIT.say);
const str = (v: unknown) => (typeof v === 'string' ? clean(v) : '');

/**
 * The demo's main steps, by number (at most two): the first, which runs the main task, and the step at which Cowork catches the planted
 * issue, or else the first later step that runs another skill.
 */
export function mainSteps(kit: Pick<DemoKit, 'steps' | 'flaw'>): number[] {
  const steps = kit.steps;
  if (!steps.length) return [];
  const flaw = kit.flaw && kit.flaw.step > 1 && kit.flaw.step <= steps.length ? kit.flaw.step : 0;
  const other = steps.findIndex((s, i) => i > 0 && s.skill && s.skill !== steps[0].skill) + 1;
  const second = flaw || other;
  return second > 1 ? [1, second] : [1];
}

/** At most `max` of a planned skill's steps, in order: every step a person takes or judges, then the others from the start. */
function pickSteps<S extends { uses: string }>(steps: S[], max: number): S[] {
  if (steps.length <= max) return steps;
  const keep = new Set(steps.filter((s) => s.uses === 'human' || s.uses === 'judgement').slice(0, max - 2));
  for (const s of steps) if (keep.size < max) keep.add(s);
  return steps.filter((s) => keep.has(s));
}

/** An open question as one plain question: without its topic ("Baseline: ") and its owners ("(Owners: …)"), its first question only. */
function plainQuestion(text: string): string {
  const s = clean(text).replace(/^[^:?]{1,40}:\s+/, '').replace(/\s*\((?:owners?|who)\s*:[^)]*\)\s*$/i, '');
  return sentencePrefixes(s).map((p, i, all) => (i ? p.slice(all[i - 1].length).trim() : p)).find((q) => /[?？؟]$/.test(q)) ?? first(s);
}

/**
 * What the walkthrough is made from: the persona and their problems today, the goal and its measures, the demo's main steps with their
 * files, skills and example runs (`runs`, by skill name), the case's headline outcome and value, what stays with people, a question for the
 * organisation and the next step. Undefined when the demo is not designed.
 */
export function factsFor(w: Workshop, runs: Map<string, ExampleRun>, locale: Locale, t: T): WalkthroughFacts | undefined {
  const kit = w.demoKit;
  if (!kit) return undefined;
  const c = w.case ? normaliseCase(w.case) : undefined;
  const r = c ? compute(c) : undefined;
  const fmt: Fmt = { t, locale, currency: c?.currency ?? 'GBP' };
  const head = c?.outcomes.find((o) => o.headline) ?? c?.outcomes[0];
  const film = kit.film as Record<string, unknown>;
  const numbers = mainSteps(kit);
  const firstRun = numbers.map((n) => runs.get(kit.steps[n - 1]?.skill ?? '')).find(Boolean);
  const persona = clean(kit.persona) || firstRun?.persona || clean(c?.team.role) || t('walkthrough.fb.thePerson');
  const shown = new Set<string>();
  const steps = numbers.map((n): StepFacts => {
    const s = kit.steps[n - 1];
    const documents = s.documents.map((file) => kit.documents.find((d) => same(d.file, file))).filter((d): d is DemoDocument => Boolean(d));
    const sameFiles = documents.length > 0 && documents.every((d) => shown.has(d.file));
    documents.forEach((d) => shown.add(d.file));
    const ref = s.skill ? w.skills.find((k) => k.name === s.skill) : undefined;
    const plan = s.skill ? w.suggestions.find((p) => p.name === s.skill) : undefined;
    const run = s.skill ? runs.get(s.skill) : undefined;
    return {
      number: n, title: s.title, prompt: s.prompt, shows: s.shows, value: s.value, documents, sameFiles,
      ...(ref || plan ? { skill: { name: s.skill!, title: ref?.title ?? plan!.title, summary: ref?.summary ?? plan?.job, steps: plan?.steps ?? [], outputs: plan?.outputs ?? [] } } : {}),
      ...(run ? { run } : {}),
      ...(kit.flaw && kit.flaw.step === n ? { catches: kit.flaw } : {}),
    };
  });
  const d = w.diagnosis;
  const moves = (p: ProcessProblem) => Boolean(head && p.outcomes.some((o) => same(o, head.name)));
  const problems = (d?.problems ?? []).map((p, i) => ({ p, i, score: (FIRM.includes(p.evidence.class) ? 2 : 0) + (moves(p) ? 1 : 0) }))
    .sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 3).map((x) => x.p);
  const goal = (w.brief?.measures ?? []).filter((m) => m.name).slice(0, 3).map((m) => ({
    name: m.name, ...(m.today ? { today: m.today } : {}), ...(m.target ? { target: m.target } : {}),
    text: [m.today ? t('walkthrough.fb.today', { value: m.today }) : '', m.target ? t('walkthrough.fb.target', { value: m.target }) : '', m.by ? t('walkthrough.fb.by', { value: m.by }) : ''].filter(Boolean).join(' · '),
  }));
  const fromCase = (c?.outcomes ?? []).slice().sort((a, b) => Number(Boolean(b.headline)) - Number(Boolean(a.headline))).slice(0, 3).map((o) => {
    const today = kpi(o.baseline.value, o.unit, fmt), target = kpi(o.target.value, o.unit, fmt);
    return { name: o.name, today, target, text: `${today} ${arrow(locale)} ${target}` };
  });
  const measures = goal.length ? goal : fromCase;
  const lead = head ? { name: head.name, from: kpi(head.baseline.value, head.unit, fmt), to: kpi(head.target.value, head.unit, fmt), ...(head.why || head.link ? { why: head.why || head.link } : {}) } : undefined;
  const team = clean(c?.team.role) || persona;
  const idea = (w.verdicts ?? []).find((v) => v.verdict !== 'yes');
  const open = (w.questions ?? []).find((q) => !q.answer);
  const measure = lead?.name ?? measures[0]?.name ?? w.context.process;
  const question = clean(problems.find((p) => p.question)?.question ?? d?.problems.find((p) => p.question)?.question)
    || (idea ? t('walkthrough.fb.ideaQuestion', { idea: bare(idea.idea) }) : '')
    || (open ? plainQuestion(open.text) : '')
    || t('walkthrough.fb.question', { measure });
  const pilot = Boolean(w.pilot) || (w.engagement?.stage !== 'pre_workshop' && w.skills.length > 0 && Boolean(head));
  const narration = kit.locale === locale ? Object.fromEntries(kit.narration.map((n) => [n.beat, n.text])) as Partial<Record<NarrationBeat, string>> : {};
  const filmOutputs = Array.isArray(film.outputs) ? (film.outputs as Record<string, unknown>[]).map((o) => ({ type: str(o?.type), name: str(o?.name), ...(str(o?.cap) ? { cap: str(o.cap) } : {}) })).filter((o) => o.name) : [];
  return {
    locale, customer: w.context.customer, process: w.context.process, persona,
    decider: str(film.decider) || firstRun?.decider || clean(c?.team.owner) || persona, team,
    title: kit.title, premise: kit.premise,
    today: clean(c?.challenge) || sentencePrefixes(clean(w.summary?.headline)).slice(0, 2).at(-1) || clean(kit.premise),
    problems,
    outcome: clean(w.brief?.outcome) || clean(c?.headline) || clean(d?.outcome),
    caseHeadline: clean(c?.headline) || clean(d?.outcome),
    measures, steps, ...(kit.flaw ? { flaw: kit.flaw } : {}), ...(lead ? { lead } : {}),
    ...(r && r.money > 0 ? { value: { text: cash(r.money, fmt), risk: Math.round(r.risk * 100) } } : {}),
    human: (d?.human ?? []).map(clean).filter(Boolean).slice(0, 3),
    question,
    next: {
      pilot,
      text: pilot ? t('walkthrough.fb.nextPilotText', { weeks: w.pilot?.weeks ?? 4, team, measure }) : t('walkthrough.fb.nextWorkshopText', { team }),
    },
    narration,
    film: { steps: Array.isArray(film.steps) ? (film.steps as unknown[]).map(str).filter(Boolean) : [], outputs: filmOutputs },
  };
}

/** The scenes to write, in order: at most twelve. */
export function slots(f: Pick<WalkthroughFacts, 'steps'>): Slot[] {
  const out: Slot[] = [{ kind: 'person' }, { kind: 'goal' }];
  for (const s of f.steps.slice(0, 2)) {
    out.push({ kind: 'ask', step: s.number });
    if (s.documents.length && !s.sameFiles) out.push({ kind: 'reads', step: s.number });
    out.push({ kind: 'does', step: s.number }, { kind: 'gets', step: s.number });
  }
  out.push({ kind: 'matters' }, { kind: 'next' });
  return out.slice(0, MAX_SCENES);
}

/** What kind of output a film's output, or a planned skill's output in words, is. */
const FILM_OUTPUT: Record<string, WalkthroughItemKind> = { word: 'document', excel: 'workbook', ppt: 'deck', page: 'page' };
function outputKind(text: string): WalkthroughItemKind {
  const s = text.toLowerCase();
  if (/\.xlsx|\.csv|workbook|spreadsheet|excel/.test(s)) return 'workbook';
  if (/\.pptx|deck|slides|powerpoint/.test(s)) return 'deck';
  if (/\.eml|email|e-mail|outlook|teams|message|draft to/.test(s)) return 'message';
  return 'document';
}

/** One output of an example run as the screen shows it, with who uses it next. */
function outputItem(kind: RunOutput, run: ExampleRun, f: WalkthroughFacts, t: T): WalkthroughItem {
  switch (kind) {
    case 'answer': return { kind, title: cut(run.answer?.title || t('walkthrough.out.answer'), LIMIT.item), text: cut(run.answer?.text[0] || t('walkthrough.out.answerWhy'), LIMIT.text), tag: t('walkthrough.out.answerTag') };
    case 'message': {
      const m = run.message;
      const to = m?.to || f.decider;
      return { kind, title: cut(t(m?.channel === 'teams' ? 'walkthrough.out.teams' : 'walkthrough.out.email', { to }), LIMIT.item), text: cut(m?.subject || m?.body[0] || t('walkthrough.out.messageWhy'), LIMIT.text), tag: t('walkthrough.out.messageTag') };
    }
    case 'document': return { kind, title: cut(run.documentTitle || t('walkthrough.out.document'), LIMIT.item), text: cut(t('walkthrough.out.documentWhy', { decider: f.decider }), LIMIT.text), tag: 'Word' };
    case 'deck': return { kind, title: cut(t('walkthrough.out.deck'), LIMIT.item), text: cut(t('walkthrough.out.deckWhy'), LIMIT.text), tag: 'PowerPoint' };
    default: return { kind: 'workbook', title: cut(run.workbookTitle || t('walkthrough.out.workbook'), LIMIT.item), text: cut(t('walkthrough.out.workbookWhy', { persona: f.persona }), LIMIT.text), tag: 'Excel' };
  }
}

/** What a step makes, as the screen shows it: the example run's outputs, the page and the result card; else the film's; else the plan's. */
function outputsOf(s: StepFacts, f: WalkthroughFacts, t: T): WalkthroughItem[] {
  const run = s.run;
  if (run) {
    const items = run.make.map((kind) => outputItem(kind, run, f, t));
    items.push({ kind: 'page', title: t('walkthrough.out.page'), text: cut(t(run.how.length ? 'walkthrough.out.pageHow' : 'walkthrough.out.pageWhy'), LIMIT.text) });
    const said = run.answer?.text[0] || run.message?.body[0] || run.headline;
    if (said) items.push({ kind: 'card', title: t('walkthrough.out.card'), text: cut(said, LIMIT.text), ...(run.check[0] ? { note: cut(t('walkthrough.out.checkFirst', { check: bare(run.check[0]) }), LIMIT.text) } : {}) });
    return items.slice(0, 6);
  }
  // The film shows the main task's outputs: the first main step's.
  if (f.film.outputs.length && s.number === f.steps[0]?.number) {
    return f.film.outputs.slice(0, 4).map((o) => ({ kind: FILM_OUTPUT[o.type] ?? 'document', title: cut(o.name, LIMIT.item), ...(o.cap ? { text: cut(o.cap, LIMIT.text) } : {}) }));
  }
  return (s.skill?.outputs ?? []).slice(0, 4).map((o) => ({ kind: outputKind(o), ...titled(o) }));
}

/** What a step does, as the screen shows it: how the example run did it, else its steps, else the plan's steps, else the film's. */
function stepsOf(s: StepFacts, f: WalkthroughFacts, t: T): WalkthroughItem[] {
  const run = s.run;
  if (run?.how.length) {
    return run.how.slice(0, 6).map((h) => ({
      kind: 'step' as const, title: cut(h.step, LIMIT.item), ...(h.did || h.found ? { text: cut([h.did, h.found].filter(Boolean).join(' '), LIMIT.text) } : {}),
      ...(h.read.length ? { tag: cut(h.read.join(', '), LIMIT.tag) } : {}), ...(h.left ? { note: cut(h.left, LIMIT.text) } : {}),
    }));
  }
  if (run?.steps.length) {
    return run.steps.slice(0, 6).map((x) => ({ kind: 'step' as const, title: cut(x.name, LIMIT.item), ...(x.detail ? { text: cut(x.detail, LIMIT.text) } : {}), ...(x.result ? { tag: cut(x.result, LIMIT.tag) } : {}) }));
  }
  if (f.film.steps.length && s.number === f.steps[0]?.number) return f.film.steps.slice(0, 6).map((x) => ({ kind: 'step' as const, title: cut(x, LIMIT.item) }));
  return pickSteps(s.skill?.steps ?? [], 6).map((x) => {
    const person = x.uses === 'human' || x.uses === 'judgement';
    return {
      kind: 'step' as const, ...titled(x.text),
      tag: t(`walkthrough.uses.${x.uses}`),
      ...(person ? { note: t('walkthrough.fb.leftToPerson', { persona: f.persona }) } : {}),
    };
  });
}

/** The words a file's kind goes by, for a file that stands for nothing in particular. */
const FILE_KIND = { docx: 'walkthrough.file.docx', xlsx: 'walkthrough.file.xlsx', csv: 'walkthrough.file.csv', md: 'walkthrough.file.md', eml: 'walkthrough.file.eml' } as const;
const fileItem = (d: DemoDocument, f: WalkthroughFacts, t: T): WalkthroughItem => ({
  kind: 'file', file: d.file, title: cut(d.title || d.file, LIMIT.item), ...(d.purpose ? { text: cut(d.purpose, LIMIT.text) } : {}),
  tag: cut(d.basis?.data ? t('walkthrough.fb.standsFor', { data: d.basis.data }) : t(FILE_KIND[d.kind] ?? 'walkthrough.file.md'), LIMIT.tag),
  ...(f.flaw && same(f.flaw.document, d.file) ? { note: cut(f.flaw.what, LIMIT.text) } : {}),
});

/** One scene put together from the workshop without a model, in the walkthrough's language. */
export function fallbackScene(f: WalkthroughFacts, slot: Slot, t: T): WalkthroughScene {
  const s = f.steps.find((x) => x.number === slot.step);
  // The film's narration tells the main task, so it speaks over the first main step's scenes.
  const voice = s && s.number === f.steps[0]?.number ? f.narration : {};
  const scene = (title: string, items: WalkthroughItem[], say: string, extra: Partial<WalkthroughScene> = {}): WalkthroughScene => {
    const head = cut(title, LIMIT.title) || t(`walkthrough.kind.${slot.kind}`);
    return { kind: slot.kind, ...(slot.step ? { step: slot.step } : {}), title: head, ...extra, items, say: say || cut(head, LIMIT.say) };
  };
  const leadOf = (text?: string) => (cut(text, LIMIT.lead) ? { lead: cut(text, LIMIT.lead) } : {});
  switch (slot.kind) {
    case 'person': {
      const top = f.problems[0];
      return scene(upperFirst(t('walkthrough.fb.personTitle', { persona: f.persona, customer: f.customer })),
        f.problems.map((p) => {
          const firmness = p.evidence?.class ? evidenceKey[p.evidence.class] : undefined;
          return { kind: 'problem' as const, title: cut(p.title, LIMIT.item), ...(p.evidence?.text ? { text: cut(p.evidence.text, LIMIT.text) } : {}), ...(firmness ? { tag: cut(t(firmness), LIMIT.tag) } : {}) };
        }),
        says(f.narration.today || t('walkthrough.fb.personIntro', { persona: f.persona }), top ? t('walkthrough.fb.personSay', { problem: bare(top.title) }) : f.narration.pain),
        leadOf(f.today));
    }
    case 'goal': {
      const m = f.measures[0];
      return scene(m?.today && m.target ? t('walkthrough.fb.goalTitleMeasure', { measure: bare(m.name), today: m.today, target: m.target }) : t('walkthrough.fb.goalTitle'),
        f.measures.map((x) => ({ kind: 'measure', title: cut(x.name, LIMIT.item), ...(x.text ? { text: cut(x.text, LIMIT.text) } : {}) })),
        says(t('walkthrough.fb.goalSay'), first(f.outcome), m ? t('walkthrough.fb.goalMeasure', { measure: bare(m.name) }) : ''),
        leadOf(f.outcome));
    }
    case 'ask': {
      const skill = s?.skill;
      return scene(s?.title ?? '', [
        ...(skill ? [{ kind: 'skill' as const, title: cut(skill.title, LIMIT.item), ...(skill.summary ? { text: cut(skill.summary, LIMIT.text) } : {}), tag: cut(skill.name, LIMIT.tag) }] : []),
        ...(s?.documents ?? []).map((d) => ({ kind: 'file' as const, file: d.file, title: cut(d.file, LIMIT.item) })),
      ], says(voice.ask || t('walkthrough.fb.askSay', { persona: f.persona }), skill ? t('walkthrough.fb.askSkill', { skill: bare(skill.title) }) : ''),
      { ...leadOf(s?.shows), prompt: s?.prompt ?? '' });
    }
    case 'reads': {
      const docs = s?.documents ?? [];
      return scene(t('walkthrough.fb.readsTitle', { count: docs.length, persona: f.persona }), docs.slice(0, 6).map((d) => fileItem(d, f, t)),
        says(voice.reading || t('walkthrough.fb.readsSay', { persona: f.persona })),
        leadOf(t('walkthrough.fb.readsLead', { customer: f.customer })));
    }
    case 'does': {
      const steps = s ? stepsOf(s, f, t) : [];
      return scene(steps.length ? t('walkthrough.fb.doesTitle', { count: steps.length, persona: f.persona }) : '', steps,
        says(voice.working || t('walkthrough.fb.doesSay', { persona: f.persona }), t('walkthrough.fb.doesStops')),
        leadOf(t(s?.run?.how.length ? 'walkthrough.fb.doesLeadHow' : 'walkthrough.fb.doesLead')));
    }
    case 'gets':
      return scene(t('walkthrough.fb.getsTitle'), s ? outputsOf(s, f, t) : [],
        voice.reply ? says(voice.reply, voice.output, t('walkthrough.fb.getsSay', { decider: f.decider })) : says(t('walkthrough.fb.getsIntro'), t('walkthrough.fb.getsSay', { decider: f.decider })),
        leadOf(s?.shows || s?.value));
    case 'matters': {
      const l = f.lead;
      return scene(t('walkthrough.fb.mattersTitle', { customer: f.customer }), [
        ...(l ? [{ kind: 'measure' as const, title: cut(l.name, LIMIT.item), tag: cut(`${l.from} ${arrow(f.locale)} ${l.to}`, LIMIT.tag), ...(l.why ? { text: cut(l.why, LIMIT.text) } : {}) }] : []),
        ...(f.value ? [{ kind: 'value' as const, title: cut(t('walkthrough.fb.valueTitle', { value: f.value.text }), LIMIT.item), text: cut(t('walkthrough.fb.valueText', { risk: f.value.risk }), LIMIT.text) }] : []),
        ...(f.human[0] ? [{ kind: 'people' as const, title: t('walkthrough.fb.peopleTitle'), text: cut(f.human[0], LIMIT.text) }] : []),
      ], says(l ? t('walkthrough.fb.mattersSay', { customer: f.customer, outcome: bare(l.name), from: l.from, to: l.to }) : t('walkthrough.fb.mattersSayPlain', { customer: f.customer }), t('walkthrough.fb.mattersPeople')),
      leadOf(f.caseHeadline));
    }
    default:
      return scene(t('walkthrough.fb.nextTitle'), [
        { kind: 'question', title: t('walkthrough.fb.askCustomer'), text: cut(f.question, LIMIT.text) },
        { kind: 'next', title: t(f.next.pilot ? 'walkthrough.fb.nextPilot' : 'walkthrough.fb.nextWorkshop'), text: cut(f.next.text, LIMIT.text) },
      // The whole question: one built from an idea is two short sentences, and the question is the second.
      ], says(t('walkthrough.fb.nextSay', { question: clean(f.question) }), t('walkthrough.fb.nextThen', { next: bare(first(f.next.text)) })));
  }
}

/** The walkthrough put together from the workshop without a model: the same scenes a model writes, from the same facts. */
export const fallbackScenes = (f: WalkthroughFacts, t: T): WalkthroughScene[] => slots(f).map((slot) => fallbackScene(f, slot, t));

// ---------------------------------------------------------------------------------------------------------------
// The walkthrough as a model saves it (save_walkthrough), and what the Studio keeps of it

/** Lists the model sends as one item, or not at all, are accepted. */
const many = <S extends z.ZodType>(item: S) => z.preprocess((v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]), z.array(item));
const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();
/** A whole number as the model writes it ("2", 2), or null when it is not one. */
const whole = z.preprocess((v) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').trim() || NaN); return Number.isInteger(n) ? n : null; }, z.number().nullable());

const ItemArgs = z.object({
  title: text(LIMIT.item),
  text: text(LIMIT.text).optional(),
  tag: text(LIMIT.tag).optional(),
  file: text(LIMIT.file).optional().describe('The exact file name of the demo document it is about (reads and ask).'),
  note: text(LIMIT.text).optional().describe('What to point out: the issue planted in this file (reads), or what this step leaves to the person (does).'),
  kind: z.preprocess(lower, z.enum(WALKTHROUGH_ITEMS)).optional().catch(undefined),
});
const SceneArgs = z.object({
  kind: z.preprocess(lower, z.enum(WALKTHROUGH_KINDS)).optional().catch(undefined),
  step: whole.optional().describe('For ask, reads, does and gets: the number of the demo step it explains (1 for the first).'),
  title: text(LIMIT.title).describe(`At most ${LIMIT.title} characters: the point of the scene in plain words.`),
  lead: text(LIMIT.lead).optional().describe(`One or two sentences under the title, at most ${LIMIT.lead} characters.`),
  items: many(ItemArgs).optional().describe('What the screen shows, at most six.'),
  say: text(LIMIT.say).describe(`What the presenter says over the scene: one to three short sentences, at most ${LIMIT.say} characters.`),
});
/** What the model sends to save_walkthrough: the scenes, in order. */
export const WalkthroughArgs = z.object({ scenes: many(SceneArgs).describe('Every scene listed under "The scenes to write", in that order.') });
export type SceneInput = z.output<typeof SceneArgs>;

/** What a scene to write is called in a message to the model. */
export const slotName = (slot: Slot) => `${slot.kind}${slot.step ? ` (step ${slot.step})` : ''}`;

const itemOf = (i: z.output<typeof ItemArgs>, fallback: WalkthroughItemKind): WalkthroughItem => ({
  title: i.title, ...(i.text ? { text: i.text } : {}), ...(i.tag ? { tag: i.tag } : {}), ...(i.file ? { file: i.file } : {}), ...(i.note ? { note: i.note } : {}), kind: i.kind ?? fallback,
});
const ITEM_OF: Record<WalkthroughKind, WalkthroughItemKind> = {
  person: 'problem', goal: 'measure', ask: 'skill', reads: 'file', does: 'step', gets: 'document', matters: 'measure', next: 'next',
};

/**
 * The scenes as the Studio keeps them, from what the model wrote: one for each scene to write, in order. The ask shows the prompt exactly as
 * designed with the step's files; what Cowork reads shows every file of the step by its real name, with the planted issue on its file.
 * A scene the model left out is put together from the workshop, and named in `missing`.
 */
export function tidyScenes(input: SceneInput[], f: WalkthroughFacts, t: T): { scenes: WalkthroughScene[]; missing: string[] } {
  const missing: string[] = [];
  const scenes = slots(f).map((slot): WalkthroughScene => {
    const fallback = fallbackScene(f, slot, t);
    const got = input.find((x) => x.kind === slot.kind && (slot.step === undefined || x.step === slot.step))
      ?? (slot.step === undefined ? undefined : input.find((x) => x.kind === slot.kind && (x.step === undefined || x.step === null) && f.steps.length === 1));
    if (!got || !got.title || !got.say) { missing.push(slotName(slot)); return fallback; }
    let items = (got.items ?? []).filter((i) => i.title).slice(0, 6).map((i) => itemOf(i, ITEM_OF[slot.kind]));
    const s = f.steps.find((x) => x.number === slot.step);
    if (slot.kind === 'ask') {
      // The files are the step's own, by their real names; the skill and anything else the model said stay.
      items = [...items.filter((i) => !i.file && i.kind !== 'file'), ...(s?.documents ?? []).map((d) => ({ kind: 'file' as const, file: d.file, title: d.file }))];
    }
    if (slot.kind === 'reads') {
      // Every file of the step, by its real name, in the design's words where the model said nothing of it; the planted issue stays on its file.
      items = (s?.documents ?? []).slice(0, 6).map((d) => {
        const base = fileItem(d, f, t);
        const said = items.find((i) => i.file && same(i.file, d.file)) ?? items.find((i) => same(i.title, d.file) || same(i.title, d.title));
        if (!said) return base;
        const note = said.note || base.note;
        return { ...base, ...(same(said.title, d.file) ? {} : { title: said.title }), ...(said.text ? { text: said.text } : {}), ...(said.tag ? { tag: said.tag } : {}), ...(note ? { note } : {}) };
      });
    }
    if (!items.length) items = fallback.items;
    return {
      kind: slot.kind, ...(slot.step ? { step: slot.step } : {}), title: got.title, ...(got.lead ? { lead: got.lead } : {}),
      ...(slot.kind === 'ask' ? { prompt: s?.prompt ?? '' } : {}), items, say: got.say,
    };
  });
  return { scenes, missing };
}
