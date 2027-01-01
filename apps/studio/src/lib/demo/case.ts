import { RUN_CREDITS } from '../case';
import { type Facts, FREQUENCY_WORDS, volumeOf } from './facts';
import type { Plan, SystemPlan } from './plan';
import { clean, fit, listText, lowerFirst, plural, theList, upperFirst } from './text';

type Unit = '%' | 'number' | 'days' | 'hours' | 'minutes' | 'money';
type Basis = 'evidence' | 'research' | 'assumption';

const fig = (value: number | null, basis: Basis, source: string) => ({ value, basis, source });
const assumed = (value: number, source: string) => fig(value, 'assumption', source);

/** The unit of a KPI, from the canvas's own words for it. */
export function unitOf(unit: string | undefined, name: string): Unit {
  const t = (unit ?? '').toLowerCase();
  const n = name.toLowerCase();
  if (/%|percent|per cent/.test(t)) return '%';
  if (/day/.test(t)) return 'days';
  if (/hour|\bhrs?\b/.test(t)) return 'hours';
  if (/min/.test(t)) return 'minutes';
  if (/[£$€]|gbp|usd|eur|money|currency|pound|dollar|euro/.test(t)) return 'money';
  if (t) return 'number';
  if (/%|percent|\brate\b|share of/.test(n)) return '%';
  if (/\bdays?\b/.test(n)) return 'days';
  if (/\bhours?\b/.test(n)) return 'hours';
  if (/\bminutes?\b/.test(n)) return 'minutes';
  return 'number';
}

const CURRENCY_SIGN = { GBP: '£', USD: '$', EUR: '€' } as const;
const PRICE_PER_CREDIT = {
  GBP: { value: 0.0075, source: 'USD 0.01 list price at an assumed 0.75 GBP to the dollar. Replace it with the negotiated price in pounds.' },
  USD: { value: 0.01, source: 'USD 0.01 list price a credit. Replace it with the negotiated price.' },
  EUR: { value: 0.0092, source: 'USD 0.01 list price at an assumed 0.92 euros to the dollar. Replace it with the negotiated price in euros.' },
} as const;

const SUSPECT = /illustrative|planning point|to be confirmed|to confirm|\btbc\b|assum|estimate|guess/i;
const TIMELY = /on.?time|deadline|\blate\b|\bsla\b|overdue|within target/i;

/** A figure the way the KPI reads: "3 days", "85%", "£1,200". */
export function figText(value: number, unit: Unit, currency: Facts['currency']): string {
  const n = Number.isInteger(value) ? value.toLocaleString('en-GB') : String(value);
  switch (unit) {
    case 'days': return `${n} ${value === 1 ? 'day' : 'days'}`;
    case 'hours': return `${n} ${value === 1 ? 'hour' : 'hours'}`;
    case 'minutes': return `${n} minutes`;
    case '%': return `${n}%`;
    case 'money': return `${CURRENCY_SIGN[currency]}${n}`;
    default: return n;
  }
}

/** The role in the plural where that reads naturally ("third-party risk analysts"), else with "team". */
export const pluralRole = (role: string) => (/ (?:of|for|in|at) |[,(]/i.test(role) ? `${role} team` : role.replace(/(\S+)$/, (w) => plural(w)));

/**
 * The outcome case a first analysis would propose: three outcomes with the headline from the canvas's own measure, money only
 * where a believable route exists (and then marked as the assumption it is), and the planning figures for the cost.
 */
export function caseFor(f: Facts, plans: Plan[], systems: SystemPlan[]): Record<string, unknown> {
  const vol = volumeOf(f);
  const main = f.canvases[0];
  const m = f.measure;
  const canvas = f.canvases.find((c) => c.measure?.name);
  const role = lowerFirst(f.persona);
  const who = lowerFirst(f.reviewer === 'reviewer' ? f.persona : f.reviewer);
  const lead = plans[0]?.name;
  const second = plans[plans.length > 1 ? 1 : 0]?.name;
  const owner = f.owner;
  const perYear = vol.perMonth * 12;
  const sources = f.sources.length ? theList(f.sources.slice(0, 4)) : 'several places';

  const name = m ? upperFirst(clean(m.name)) : `Days to complete a ${f.item}`;
  const unit: Unit = m ? unitOf(m.unit, m.name) : 'days';
  const measureSource = canvas ? `Task canvas "${canvas.title}", measure${m?.basis ? `: ${m.basis}` : ''}` : '';
  const stated: Basis = m?.basis && SUSPECT.test(m.basis) ? 'assumption' : 'evidence';
  const baseline = m?.baseline !== undefined ? fig(m.baseline, stated, measureSource) : assumed(5, 'Assumption: five working days from request to a finished item. The evidence gives no baseline, so measure one in the first week of the pilot.');
  const target = m?.target !== undefined ? fig(m.target, stated, measureSource) : assumed(2, 'Assumption: two working days with the agent. Measure it in the pilot.');
  const duration = unit === 'days' || unit === 'hours' || unit === 'minutes';
  const better = baseline.value !== null && target.value !== null ? (target.value < baseline.value ? 'down' : 'up') : duration ? 'down' : 'up';
  const withoutUnit = clean(name).replace(/^(?:days?|hours?|minutes?|percent(?:age)?)\s+/i, '');
  const measureWords = unit === '%' || !duration ? lowerFirst(name) : withoutUnit === clean(name) ? `per ${f.item}` : lowerFirst(withoutUnit);
  /** The KPI as a phrase in a sentence: "the time to complete enhanced due diligence". */
  const subject = duration && withoutUnit !== clean(name) ? `the time ${lowerFirst(withoutUnit)}` : lowerFirst(name);

  // When the headline is itself about meeting a deadline, it carries the money and the cycle time becomes the early signal.
  const timely = unit === '%' && TIMELY.test(name);
  const lateName = `${upperFirst(f.items)} finished on time`;
  const lateWorth = {
    value: 300, label: `cost of each late ${f.item}`, basis: 'assumption' as const,
    source: `Assumption, not from the evidence: a placeholder for what one late ${f.item} costs (escalation effort outside the team, expedite fees, a missed commitment). Replace it with the organisation's own figure.`,
  };
  const scale = { value: perYear, label: `${f.items} a year`, basis: 'assumption' as const, source: `${vol.perMonth.toLocaleString('en-GB')} a month × 12. ${vol.source}` };
  const outcomes = [
    timely
      ? {
        name, measure: measureWords, unit, better, baseline, target, kind: 'value', scale, worth: lateWorth, goal: 'risk', indicator: 'lagging', skill: lead, headline: true, ...(owner ? { owner } : {}),
        strategy: 'Meet every commitment on time',
        link: `Keep every ${f.item} on schedule by finding missing sources on the first day and drafting from them as soon as the request arrives`,
      }
      : {
        name, measure: measureWords, unit, better, baseline, target, kind: 'kpi', goal: 'revenue', indicator: 'lagging', skill: lead, headline: true, ...(owner ? { owner } : {}),
        strategy: 'Shorten the time to a decision',
        link: `Finish each ${f.item} sooner by gathering and cross-checking the sources automatically, so only review and decisions are left to the ${role}`,
        noMoney: `the money behind it depends on what a delay costs ${f.customer}, which the evidence does not give; it is counted once, under ${lateName}`,
      },
    timely
      ? {
        name: `Days to finish one ${f.item}`, measure: 'per item, from request to a finished draft', unit: 'days', better: 'down', baseline: assumed(5, 'Assumption: five working days from request to a finished item. Measure it in the first week of the pilot.'),
        target: assumed(2, 'Assumption: two working days with the agent. Measure it in the pilot.'), kind: 'kpi', goal: 'cost', indicator: 'leading', skill: second, ...(owner ? { owner } : {}),
        strategy: 'Shorten the time to a decision',
        link: `Finish each ${f.item} sooner by gathering and cross-checking the sources automatically, so only review and decisions are left to the ${role}`,
        noMoney: `the money for late work is counted once, under ${name}; the hours it frees are not priced`,
      }
      : {
        name: lateName, measure: `of ${f.items} finished by their deadline`, unit: '%', better: 'up', baseline: assumed(75, `Assumption: three in four ${f.items} are finished on time today. The evidence gives no rate, so measure one in the pilot baseline.`),
        target: assumed(95, 'Assumption: the target the team would commit to with the agent. Agree it with the budget owner.'), kind: 'value', scale, worth: lateWorth,
        goal: 'risk', indicator: 'lagging', skill: lead, ...(owner ? { owner } : {}),
        strategy: 'Meet every commitment on time',
        link: `Keep every ${f.item} on schedule by finding missing sources on the first day and drafting from them as soon as the request arrives`,
      },
    {
      name: `${upperFirst(f.items)} accepted at first review`, measure: `of ${f.items} accepted without being sent back`, unit: '%', better: 'up',
      baseline: assumed(60, `Assumption: six in ten ${f.items} are accepted at the first review today. Measure the real rate in the pilot baseline.`),
      target: assumed(85, 'Assumption: the target the team would commit to with the agent.'), kind: 'kpi', scale, goal: 'cost', indicator: 'leading', skill: second, ...(owner ? { owner } : {}),
      strategy: 'Get the work right before review',
      link: `Get ${f.items} right first time by checking every figure and statement against its source before the ${who} sees it`,
      why: `Most ${f.items} sent back today are missing a source or carry a figure nobody can trace; the agent checks every figure against its source before the ${who} sees it, so those send-backs stop.`,
      share: assumed(75, `Assumption: three in four send-backs are for a missing source or an untraceable figure. Count the reasons in the pilot baseline.`),
      effect: assumed(85, 'Assumption: a check of every figure against its source before review catches most of them; comparable source-checking redesigns remove 80–90% of these returns.'),
      noMoney: timely
        ? `the rework it removes is mostly people's time, which is not priced; the money for late work is counted once, under ${name}`
        : `the rework it removes is mostly people's time, which is not priced; the money for late work is counted once, under ${lateName}`,
    },
  ];

  const verb = better === 'down' ? 'Cut' : 'Raise';
  const range = baseline.value !== null && target.value !== null
    ? duration ? `from ${baseline.value.toLocaleString('en-GB')} to ${figText(target.value, unit, f.currency)}` : `from ${figText(baseline.value, unit, f.currency)} to ${figText(target.value, unit, f.currency)}`
    : '';
  const heavy = f.sources.length + (systems.length ? 2 : 0) > 5;
  const credit = PRICE_PER_CREDIT[f.currency];
  const freed = Math.round(vol.perMonth * (4 - 1.5));
  // A finished run as measured in the Cowork scenario library (about 100 credits), planned at 80–200 (lib/case RUN_CREDITS); heavy work at
  // half as much again; a run while people build and test at about twice a finished one.
  const run = heavy ? { low: RUN_CREDITS.low * 1.5, high: RUN_CREDITS.high * 1.5 } : { low: RUN_CREDITS.low, high: RUN_CREDITS.high };
  const runSource = heavy
    ? `Heavy work: the agent reads several sources and a system for each item. Planned at ${run.low} to ${run.high} credits a run. Measure it in the pilot.`
    : `Measured at about 100 credits a run in the Cowork scenario library. Planned at ${run.low} to ${run.high}. Measure it in the pilot.`;
  const buildSource = 'While people build and test, a run costs about twice a finished run. Measure it in the pilot.';
  const today = duration && baseline.value !== null ? ` Today ${subject} is ${figText(baseline.value, unit, f.currency)}.` : '';
  return {
    headline: fit(m && range
      ? `${verb} ${subject} ${range}, so that ${f.items} reach a decision when the business needs them rather than when the paperwork is finished.`
      : `Get every ${f.item} to review sooner, so that decisions are made when the business needs them rather than when the paperwork is finished.`, 390),
    challenge: fit(main
      ? `${upperFirst(pluralRole(role))} assemble each ${f.item} by hand from ${sources}. Review cannot start until the whole ${f.item} is assembled, so decisions wait on paperwork.${today}`
      : `Work on ${lowerFirst(f.process)} is assembled by hand from several places before anyone can review it, so decisions wait on paperwork and the effort goes into gathering rather than deciding.`, 390),
    solution: fit(`An agent gathers ${f.sources.length ? sources : 'the sources'} from Microsoft 365${systems.length ? ` and ${listText(systems.map((s) => s.system))}` : ''}, drafts the ${f.output} with every figure traced to its source, and flags gaps and conflicts. The ${role} reviews and decides.`, 390),
    complexity: systems.length
      ? { level: 'medium', reason: fit(`${listText(systems.map((s) => s.system))} needs a connector, so access and integration are the main effort; the skills, the review step and the run record use built-in Cowork capabilities.`, 290) }
      : { level: 'low', reason: 'Work IQ and a Word template cover the sources, with no system integration; the main effort is agreeing the review step and the run record.' },
    currency: f.currency,
    team: {
      role: `${upperFirst(pluralRole(role))} at ${f.customer}`,
      owner: owner ?? '',
      industry: f.sector ? `${f.sector}: ${lowerFirst(f.process)}` : `${f.customer}: ${lowerFirst(f.process)}`,
      constraint: main ? 'capacity' : 'none',
      note: main
        ? `${f.people ? `${f.people} people` : 'The team'} run this task ${f.frequency ? FREQUENCY_WORDS[f.frequency] : 'when it comes up'}, assembling each ${f.item} by hand from several sources, so capacity rather than budget looks to be what holds it back. Read from the task canvas; to be confirmed.`
        : 'The evidence does not say whether capacity or budget holds the team back. Confirm it in the first meeting.',
      use: fit(`The time freed goes to reviewing and deciding on each ${f.item} sooner, which is what moves ${subject}. It is capacity to put to work, not a saving, and it is not priced.`, 290),
    },
    work: {
      item: f.item, items: f.items,
      perMonth: assumed(vol.perMonth, vol.source),
      hoursToday: assumed(4, `Assumption: about four hours of hands-on time for each ${f.item} today, including rework. Time ten recent ${f.items} in the first week of the pilot to replace it.`),
      hoursWithAgent: assumed(1.5, 'Assumption: about an hour and a half with the agent, for reviewing, deciding and finishing. Measure it in the pilot.'),
      people: main?.runners ? fig(main.runners, 'evidence', `Task canvas "${main.title}", runners`) : assumed(vol.people, 'Assumption: five people do this work. Confirm the number in the first meeting.'),
    },
    outcomes,
    cost: {
      pricePerCredit: assumed(credit.value, credit.source),
      run: { low: assumed(run.low, runSource), high: assumed(run.high, runSource) },
      buildRun: { low: assumed(run.low * 2, buildSource), high: assumed(run.high * 2, buildSource) },
      runsPerItem: assumed(2, `A draft and a review pass for each ${f.item}. To be measured.`),
      builders: { people: assumed(1, 'One person builds and tunes the skill.'), runs: assumed(60, "About 60 runs a month while building: Microsoft's starting assumption for builders.") },
      earlyAdopters: { people: assumed(3, 'Three people test the skill on their own work first.'), runs: assumed(20, 'About 20 runs a month each.') },
      drivers: {
        model: `A standard model drafts; a stronger one is worth it only for the cross-checks between ${f.sources.length ? sources : 'the sources'}.`,
        context: `${f.sources.length || 3} sources of a few pages each for every run${systems.length ? `, plus records from ${listText(systems.map((s) => s.system))}` : ''}.`,
        reasoning: 'Moderate: comparing sources and flagging conflicts; low for the layout of the draft.',
        tools: `Work IQ to find and read the sources${systems.length ? `; ${listText(systems.flatMap((s) => s.tools.map((t) => t.name)).slice(0, 4))} for ${listText(systems.map((s) => s.system))}` : ''}; Word for the draft; Excel for the run record.`,
        iterations: `A draft and a review pass for each ${f.item}; more when the sources change.`,
      },
    },
    notes: [
      'All figures are planning estimates to be measured in the pilot. None is a claimed saving.',
      'Figures marked as assumptions were not in the evidence. Replace them with the organisation\'s own figures in the pilot baseline.',
      `The time freed (about ${freed.toLocaleString('en-GB')} hours a month) is capacity for review and decisions. It is not priced, and no hours are counted as saved.`,
      ...(canvas ? [`The headline measure comes from the task canvas "${canvas.title}"; its figures are to be confirmed with the team.`] : []),
    ],
  };
}
