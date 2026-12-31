import type { Workshop, WorkshopReview } from '../model';
import { isAccountProcess } from './customer';
import { briefingPersonas, lowerFirst, playsFor, positionSummary, type AccountPosition, type Persona } from './index';
import { STAGE_NAMES, STAGE_SKILL, STAGES, WORK_STAGES, type Stage } from './format';

export { STAGE_NAMES, STAGE_SKILL, STAGES, WORK_STAGES, type Stage };

/*
 * The journey of each workshop, from what the Studio already holds: the account position, the demo, the decks made (their styles), the
 * evidence and the moment each piece comes from, and the pilot. The account is planned once (its position, the play and the teams' work
 * suggested, in the account briefing); each of its other workshops is one team's work, in four moments (contract 2.14.0): the first version
 * (demo: the plugin with its skills, or a demo with its deck), then more evidence, which refines the case and the skills: Workshop 1's, Workshop 2's real
 * examples (after which the customer tests the plugin on their own) and the pilot's findings. The first moment not done is the next
 * step, with a message the person can send to take it. Nothing is asked of anyone and nothing calls a model.
 */

/** A deck made for a workshop: its style, its variant and when it was made. */
export type DeckMade = { style: string; variant?: string; created_at: string };
/** One moment of a workshop's journey, and whether it is done. */
export type JourneyStep = { stage: Stage; name: string; done: boolean };
/** The next step: its moment, what the person can say in Cowork to take it, the plugin skill that takes it, and why. */
export type JourneyNext = { stage: Stage; name: string; say: string; skill: string; why: string };
/** Where one workshop is on the journey: its kind, its moments and the current one, the next step, its decks and latest review. */
export type WorkshopJourney = {
  workshop_id: string; title: string; process: string;
  /** account: the account's position and briefing; engagement: an engagement for a persona; demo: a demo made before. */
  kind: 'account' | 'engagement' | 'demo';
  steps: JourneyStep[]; current: Stage; next: JourneyNext; decks: DeckMade[]; updated_at: string;
  /** The latest monthly review of this piece of work (record_review), when there is one. */
  review?: WorkshopReview;
  /** The workshop's page in the Studio (added where the Studio's address is known). */
  web_url?: string;
};

const day = (d: Date) => d.toISOString().slice(0, 10);

/** What the customer's journey knows of the account: the first team's work its plan suggests. */
export type AccountContext = { lead?: Persona };

/** Where one workshop is on the journey, and the next step. */
export function workshopJourney(w: Workshop, decks: DeckMade[], now = new Date(), account: AccountContext = {}): WorkshopJourney {
  const e = w.engagement ?? {};
  const d = e.dates ?? {};
  const today = day(now);
  const styles = new Set(decks.map((x) => x.style));
  const has = (style: string) => styles.has(style);
  const past = (iso?: string) => Boolean(iso && iso.slice(0, 10) <= today);
  // The account workshop is the one under the account plan process (ACCOUNT_PROCESS). A position kept on an engagement's own workshop (the
  // one the person was working in) leaves it an engagement: its journey goes on from where it is.
  const kind: WorkshopJourney['kind'] = isAccountProcess(w.context.process) ? 'account'
    : e.play !== undefined || e.scenario_id || e.sponsor_role || e.path || w.pilot || ['discovery', 'build', 'pilot', 'readout', 'account_plan'].some(has) ? 'engagement' : 'demo';

  if (kind === 'account') {
    // The account workshop plans the account; once its briefing is made, its next moment is a team's demo, in a workshop of its own.
    const planned = Boolean(w.position && has('account_briefing'));
    return {
      workshop_id: w.id, title: w.name, process: w.context.process, kind, steps: [{ stage: 'plan', name: STAGE_NAMES.plan, done: planned }],
      current: planned ? 'demo' : 'plan', next: accountNext(w, planned, account.lead),
      decks: decks.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)), updated_at: w.updatedAt,
      ...(w.reviews?.length ? { review: w.reviews.at(-1) } : {}),
    };
  }
  // Each moment is done once its evidence is in (add_evidence names the moment), or once what follows it is; workshops from before 2.14.0
  // also count the dates, decks and pilot they kept.
  const moments = new Set(w.evidence.map((x) => x.moment).filter(Boolean));
  const pilot = moments.has('pilot') || has('readout') || (w.pilot?.kpis ?? []).some((k) => k.actual) || past(w.pilot?.readout);
  const workshop_2 = pilot || moments.has('workshop_2') || Boolean(w.pilot?.agreed_at) || has('pilot') || (has('build') && past(d.workshop_2));
  // Workshop 1 also counts as done for an older workshop analysed on or after its date (today's process alone counts too).
  const w1 = d.workshop_1 ?? e.planned_date;
  const analysed = [w.analysedAt, w.todayAt].filter((x): x is string => Boolean(x)).sort().at(-1);
  const workshop_1 = workshop_2 || moments.has('workshop_1') || has('build') || e.stage === 'post_workshop'
    || Boolean(w1 && past(w1) && analysed && analysed.slice(0, 10) >= w1.slice(0, 10));
  const demo = workshop_1 || Boolean(w.demoKit) || w.skills.length > 0 || Boolean(w.plugin) || ['executive', 'workshop', 'customer_pre_read', 'discovery'].some(has);
  const done: Record<(typeof WORK_STAGES)[number], boolean> = { demo, workshop_1, workshop_2, pilot };
  const steps = WORK_STAGES.map((stage) => ({ stage, name: STAGE_NAMES[stage], done: done[stage] }));
  // Once the pilot's findings are in, more of them is still the next step: each refines the case and the plugin again.
  const current: Stage = WORK_STAGES.find((s) => !done[s]) ?? 'pilot';
  return {
    workshop_id: w.id, title: w.name, process: w.context.process, kind, steps, current, next: nextFor(w, current, pilot),
    decks: decks.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)), updated_at: w.updatedAt,
    ...(w.reviews?.length ? { review: w.reviews.at(-1) } : {}),
  };
}

function accountNext(w: Workshop, planned: boolean, lead?: Persona): JourneyNext {
  const c = w.context.customer;
  // Once the account plan is made, each team's work starts with its demo, in a workshop of its own.
  if (planned) {
    return {
      stage: 'demo', name: STAGE_NAMES.demo, say: lead ? `Build a demo for ${c}: ${lowerFirst(lead.work)}` : `Build a demo for ${c}`, skill: 'reimagination-studio-build-demo',
      why: `The account plan is made: the deck, the plugin and the sample data for ${lead ? `the first team's work it suggests (${lead.persona})` : 'the team\'s work you choose'}. Each team's work is a workshop of its own.`,
    };
  }
  return {
    stage: 'plan', name: STAGE_NAMES.plan, say: `Plan the account for ${c}`, skill: STAGE_SKILL.plan,
    why: 'The account plan, once: the play from its figures, the teams\' work to target and why, in the account plan deck. People already enabled go to Launchpad.',
  };
}

function nextFor(w: Workshop, stage: Stage, findings: boolean): JourneyNext {
  const c = w.context.customer;
  const at = (say: string, why: string): JourneyNext => ({ stage, name: STAGE_NAMES[stage], say, skill: STAGE_SKILL[stage], why });
  switch (stage) {
    case 'workshop_1': return at(`Add the evidence from Workshop 1 for ${c}`,
      'The notes, the recording and the canvases from Workshop 1 refine the case and the skills; the plugin comes back up to date, with the deck when there is one.');
    case 'workshop_2': return at(`Add the real examples from Workshop 2 for ${c}`,
      'The customer\'s real examples refine the skills: the plugin comes back ready for the customer to test on their own, with the deck when there is one.');
    case 'pilot': return at(`Add the pilot's findings for ${c}`, findings
      ? 'More of what the customer measured: each finding updates the case (the cost and benefit) and the plugin again.'
      : 'What the customer measured in the pilot updates the case (the cost and benefit) and the plugin.');
    default: return at(`Reimagine ${lowerFirst(w.context.process)} for ${c}`,
      'From the team\'s own material: today\'s process, the new way, and a plugin with its skills. With no material yet, a demo shows a made-up example first.');
  }
}

/** A customer's journey: its name and account number, its newest account position summarised, and each of its workshops' journeys. */
export type CustomerJourney = {
  customer_name: string; tpid?: number;
  position?: ReturnType<typeof positionSummary> & { workshop_id: string; play?: string };
  workshops: WorkshopJourney[];
};

/**
 * A customer's journey: the newest account position among its workshops (summarised, with the teams' work it suggests) and each
 * workshop's journey, newest first.
 */
export function customerJourney(name: string, tpid: number | undefined, workshops: { w: Workshop; decks: DeckMade[] }[], now = new Date()): CustomerJourney {
  const withPosition = workshops.filter((x) => x.w.position).sort((a, b) => b.w.position!.as_at.localeCompare(a.w.position!.as_at))[0];
  const pos = withPosition?.w.position as AccountPosition | undefined;
  const suggested = pos ? briefingPersonas(pos, workshops.map((x) => x.w)) : [];
  const position = withPosition && pos ? (() => {
    const lead = playsFor(pos)[0];
    return { ...positionSummary(pos, suggested), workshop_id: withPosition.w.id, ...(lead ? { play: `Play ${lead.play}: ${lead.name}` } : {}) };
  })() : undefined;
  return {
    customer_name: name, ...(tpid ? { tpid } : {}), ...(position ? { position } : {}),
    workshops: workshops.map((x) => workshopJourney(x.w, x.decks, now, { lead: suggested[0] })).sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
  };
}
