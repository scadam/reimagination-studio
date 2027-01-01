import { z } from 'zod';
import { fitText, longTextMessage, refusesLongText } from '../text-fit';

/** Lenient schemas for model output: coerce and default rather than reject. */
/**
 * Text over its limit is never cut off: while the tool still refuses long text the model is asked to write it again, shorter; after that
 * it keeps its whole sentences (lib/text-fit.ts). The limit is in the tool's schema, so the model sees it first.
 */
const text = (max = 2000) => z.preprocess((v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v.replace(/\\(["“”'])/g, '$1') : String(v)),
  z.string().meta({ maxLength: max })).transform((s, ctx) => {
  const t = s.trim();
  if (t.length <= max) return t;
  if (refusesLongText()) {
    ctx.issues.push({ code: 'custom', message: longTextMessage(t.length, max), input: s });
    return z.NEVER;
  }
  return fitText(t, max);
});
const list = (max = 40, each = 600) => z.preprocess((v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]),
  z.array(text(each))).transform((a) => a.filter(Boolean).slice(0, max));
export { list as listArg, text as textArg, number as numberArg };
const number = z.preprocess((v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v;
  const n = Number(String(v).replace(/[^0-9.\-eE]/g, ''));
  return Number.isFinite(n) ? n : null;
}, z.number().nullable());

const Question = z.preprocess((v) => (typeof v === 'string' ? { text: v } : v), z.object({
  text: text(600),
  affects: z.preprocess((v) => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]),
    z.array(z.enum(['case', 'skills', 'tools']).catch('case'))).default([]),
}));

/** The workshop summary (save_summary): a headline, the findings, up to five open questions and the Cowork built-ins it relies on. */
export const SummaryArgs = z.object({
  headline: text(800).describe('Two or three sentences (under 600 characters): what the work is, where the effort goes today, and what would help, if anything.'),
  bullets: list(8, 900).describe('3-6 short findings from the evidence.'),
  questions: z.preprocess((v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]), z.array(Question))
    .transform((a) => a.filter((q) => q.text).slice(0, 5))
    .describe('At most 5 open questions, only those whose answer would change today\'s process, the case figures, a skill\'s behaviour or which tools are needed. ' +
      'Something you had to assume about today\'s process is asked here, so the user can confirm it. ' +
      'Each: text starting with a short topic and a colon ("Baseline: …") and ending with who can answer in brackets ("(Owners: …)") when known; ' +
      'affects: which of case, skills, tools the answer changes. Never repeat a question that has been answered. Return none when nothing material is open.'),
  builtins: list(30, 80).describe('Built-in Cowork / Work IQ capabilities the to-be process relies on, e.g. SearchM365, ReadFileContent, Word, Excel, Email.'),
});

const LaneArgs = z.object({
  id: text(60),
  label: text(80),
  kind: z.enum(['user', 'role', 'skill', 'workiq', 'system', 'file', 'connector']).catch('role'),
});
const NodeArgs = z.object({
  id: text(60),
  lane: text(60),
  kind: z.enum(['step', 'decision', 'skill', 'workiq', 'connector', 'mcp', 'file', 'user', 'system']).catch('step')
    .describe('Today\'s process: step, decision, system or file. With Cowork: user (the person\'s request, or their decision or answer), skill (one of a skill\'s own steps), workiq, connector or mcp (information a step reads), file (an input, or what the skill hands back), decision (one a skill at most).'),
  label: text(140).describe('A short verb phrase, under 32 characters; a skill\'s step as the person would say it and its welcome card will name it ("Matches order and receipt").'),
  detail: text(600).optional().describe('Today\'s process: any return not drawn as an edge, in the step that sends the work back, with how often ("Sends about 1 in 3 back to the planner for the figures"). With Cowork: what the step does, in a sentence.'),
  skill: text(80).optional().describe('Skill name (kebab-case), exactly as save_skills names it, for a skill\'s steps, the information they read and a decision the skill itself makes.'),
  tool: text(80).optional().describe('Tool name for workiq or mcp nodes (e.g. SearchM365 or search_accounts); the plugin name for connector nodes (e.g. Dynamics 365 Sales).'),
  flags: z.preprocess((v) => (v === null || v === undefined ? undefined : Array.isArray(v) ? v : [v]),
    z.array(z.enum(['bottleneck', 'waiting', 'rework', 'handoff', 'check', 'variation', 'removable']).catch('check' as const)).optional())
    .transform((a) => (a?.length ? [...new Set(a)].slice(0, 3) : undefined))
    .describe('Today\'s process only, from the diagnosis: bottleneck (work queues here), waiting (delay before or after it), rework (work comes back here), handoff (the work changes hands), check (a review or approval), variation (people do it differently or it takes very different times), removable (it need not exist). At most three; leave out when none apply.'),
  source: text(160).optional().describe('Today\'s process only: the evidence file this step comes from, by its name exactly as listed ("Notes from the room" for the notes, "Task canvas" and its title for a canvas). Leave out for a step you inferred.'),
  quote: text(240).optional().describe('Today\'s process only: a few exact words from that file that show the step (20 words at most), copied word for word. Leave out when no words fit.'),
});
const EdgeArgs = z.object({ from: text(60), to: text(60), label: text(80).optional() });

/** A process map in lanes, boxes and connections: today's process (save_as_is) or the process with Cowork (save_to_be). */
export const DiagramArgs = z.object({
  lanes: z.array(LaneArgs).default([]),
  nodes: z.array(NodeArgs).default([]).describe('6-14 boxes, listed in the order the work happens.'),
  edges: z.array(EdgeArgs).default([]).describe('The connections in order, labelled in a few words where it helps ("yes", "no: returned"). A return to an earlier step is an edge back to it: only the two that cost most in today\'s process, and at most one a skill with Cowork. A source of information has one edge, to the step that reads it, never a call out and back.'),
});

/** A number with where it comes from; a bare number is accepted as an assumption. */
const Fig = (what: string) => z.preprocess((v) => (typeof v === 'number' || typeof v === 'string' ? { value: v } : v ?? {}), z.object({
  value: number.optional().describe('The number, or null when unknown.'),
  basis: z.enum(['evidence', 'research', 'assumption']).catch('assumption')
    .describe('evidence: stated in the organisation\'s evidence (give the document and an exact quote). research: a published source or well-established industry knowledge (name the source and year, or the page read). assumption: your reasoned estimate (say why).'),
  source: text(400).optional().describe('The document and section, the published source, or the reasoning behind the assumption.'),
  quote: text(400).optional().describe('Exact words from the evidence, when the basis is evidence.'),
})).describe(what);
const Lab = (what: string) => z.preprocess((v) => (typeof v === 'number' || typeof v === 'string' ? { value: v } : v ?? {}), z.object({
  value: number.optional(),
  label: text(120).describe('What the number counts, in a few words (eight at most) that read after it, e.g. "at-risk orders a year", "margin kept per order".'),
  basis: z.enum(['evidence', 'research', 'assumption']).catch('assumption'),
  source: text(400).optional(),
  quote: text(400).optional(),
})).describe(what);
/** What an outcome puts at stake: money a year, or only words when it cannot be priced honestly. A bare string is the words. */
const Stake = z.preprocess((v) => (typeof v === 'number' ? { value: v } : typeof v === 'string' ? { label: v } : v ?? {}), z.object({
  value: number.optional().describe('Money a year, in the case currency: convert another currency at a rate you state in the source. Never a count of items (papers, orders, cases, people): counts belong in the scale. Leave out when it cannot be priced honestly.'),
  label: text(160).describe('With a figure: what the money is, reading after it, e.g. "fees a year in one $100m mandate". Without one: what is at stake, in words, e.g. "the cost to the Board of a decision taken late because a paper is missing, or taken on incomplete information". Never a note about another currency or about not converting: convert it, or leave the figure out and say it in words.'),
  basis: z.enum(['evidence', 'research', 'assumption']).catch('assumption'),
  source: text(400).optional(),
  quote: text(400).optional(),
})).describe('What the outcome protects that the team does not control alone: money, or only words when it cannot be priced honestly. Context only, never added to the value.');

const OutcomeArgs = z.object({
  id: text(60).optional().describe('When changing a case: the id of the existing outcome, kept as it is. Leave out for a new outcome.'),
  name: text(120).describe('The outcome in the team\'s words, e.g. "DDQs submitted on time", "At-risk orders cancelled".'),
  measure: text(160).describe('What the KPI counts, reading after the number, e.g. "of DDQs submitted by the deadline", "briefs that miss their forum a month".'),
  unit: z.enum(['%', 'number', 'days', 'hours', 'minutes', 'money']).catch('number'),
  better: z.enum(['up', 'down']).catch('up').describe('Whether a higher number is better.'),
  baseline: Fig('The KPI today.'),
  target: Fig('The KPI the team would commit to with the agent. Size it from the mechanism, not as a token improvement: when share and effect are given the studio works the target out from them (baseline moved by share × effect of the shortfall), so give the same figure.'),
  kind: z.enum(['cash', 'value', 'kpi']).catch('kpi')
    .describe('Make every KPI cashable unless the route to money is too far-fetched to believe. value: money the work earns, keeps or protects, modelled as change × a year × money for each (margin on orders recovered or extra work done, customers kept, penalties, fines and losses avoided). cash: external spend that stops (agency, contractor or outsourced fees, bought-in overtime), naming the budget line. kpi: only when no believable route to money exists, and then say why in noMoney. Never price people\'s time.'),
  scale: Lab('How many times a year the change counts: the items a year for a % (e.g. 17,400 at-risk orders a year), 12 for a monthly count, and 1 (labelled "a year") when the KPI is already a yearly total.').optional(),
  worth: Lab('For cash and value outcomes that are not already money: the money for each unit counted, e.g. 179 "margin kept per order" or 450 "expected fee lost per late bid" (the chance of the loss × the amount). Prefer margin to revenue, the organisation\'s own figure to a benchmark, a published benchmark (source and year) to an assumption.').optional(),
  atStake: Stake.optional(),
  noMoney: text(240).optional().describe('Only for kind kpi: one short clause on why no believable route from this KPI to money was found, written to read after "No money is claimed:", e.g. "the only route to money runs through win rates, which many other factors decide". Name another outcome by its name, never by its id. Leave out for cash and value.'),
  why: text(420).optional().describe('Why this KPI moves, as one chain a sceptic can follow (at most 400 characters): the process problem behind today\'s figure (from save_diagnosis), what the redesigned work does about it, and how that changes the KPI. E.g. "Six in ten send-backs are for missing appendices; the pack check makes every pack complete before review, so those send-backs stop."'),
  share: Fig('Sizing the change from the mechanism, in percent (0-100): the share of today\'s shortfall that the process problem in "why" accounts for. For a rate that should rise (on time 61%) the shortfall is the gap to 100 (39 points late; share = the percent of those late because of the problem). For a rate, time, count or spend that should fall (send-back rate 25%, cycle time 10 days, exceptions 400 a month), it is the part of today\'s figure the problem causes (the percent of send-backs that are for missing information; the percent of the cycle time spent waiting). From the evidence first (a quote), then process benchmarks, then a reasoned assumption. Leave out for a KPI that should rise and is not a percentage.').optional(),
  effect: Fig('How much of that the redesign removes, in percent (0-100). Where the agent removes the cause outright (missing information, a wait for a lookup, re-keying, a check made before review) it is usually high (60-90); where it prepares evidence for a person\'s judgement it is lower. Give the reason or the comparable redesign it rests on. With share and effect, the target follows from them.').optional(),
  link: text(400).describe('One sentence of at most 200 characters, as "<tactic> by <enabler>": how this work moves the KPI, obviously and immediately, e.g. "Recover more orders on time by finding a free bike in Stockline and booking the van before the cut-off".'),
  goal: z.enum(['revenue', 'cost', 'risk']).optional().catch(undefined)
    .describe('The goal this KPI serves, by where the money lands (or would land): revenue = Increase Revenue (more or better sales, retention, throughput); cost = Reduce Costs (spend and effort that stops); risk = Manage Risks (fewer errors, breaches, penalties, late or missed commitments).'),
  strategy: text(120).optional().describe('The strategy in a few words, e.g. "Improve customer retention" or "Streamline store coordination".'),
  indicator: z.enum(['lagging', 'leading']).optional().catch(undefined)
    .describe('lagging: the business result, slow to show (on-time rate, cancellations, send-backs). leading: an early signal that moves first (adviser minutes per order, share of customers told in time). The headline is usually lagging; include at least one leading KPI.'),
  skill: text(64).optional().describe('The name (kebab-case) of the skill, as in save_skills, that moves this KPI. Leave out when none does.'),
  owner: text(200).optional().describe('Who answers for this KPI.'),
  headline: z.boolean().optional().describe('True for the one headline outcome.'),
});

/** The outcome case (save_case, and changes to it): the team, the work, the outcomes and their KPIs, and what the skills cost to run. */
export const CaseArgs = z.object({
  headline: text(400).optional().describe('One sentence: why the headline outcome matters to the business — never time saved. E.g. "Every DDQ submitted on time, with fewer clarification rounds, so no mandate is put at risk by a late answer."'),
  challenge: text(400).optional().describe('The business challenge, in one or two sentences: the pain today and what it causes, in the team\'s words, e.g. "High manual effort chasing stock by phone causes late customer updates and 14% cancellations." Pain points, inefficiencies, risks or gaps; not the solution.'),
  solution: text(400).optional().describe('The solution overview, in one or two sentences: what the solution does and how the workflow changes, e.g. "An agent works the morning list: it checks stock, reserves the bike and drafts the customer message for review." No KPIs, no architecture, no implementation steps.'),
  complexity: z.object({
    level: z.enum(['low', 'medium', 'high']).catch('medium'),
    reason: text(300).describe('One sentence on the delivery effort, not the value: what makes it hard or easy to put in place, such as the systems to connect, how much the way of working changes, the state of the data, governance and the timeline.'),
  }).optional(),
  riskAdjustment: Fig('The allowance for uncertainty taken off the money outcomes, as a percentage: 15 means 15%. Use 15, a planning convention, unless the evidence gives the organisation\'s own.').optional(),
  rampMonths: Fig('Months for the benefit to build to its full rate as the team adopts the skill (about 3).').optional(),
  currency: text(3).transform((s) => s.toUpperCase() || 'GBP'),
  team: z.object({
    role: text(160).describe('The team that does the work, e.g. "DDQ writers in institutional client service".'),
    owner: text(200).describe('The role that leads the team and holds the budget. For a pre-workshop example leave empty if unknown; put the question in discovery, not in the role name.'),
    industry: text(160).describe('The industry and the business context, e.g. "Asset management: a DDQ comes before every mandate".'),
    constraint: z.enum(['capacity', 'budget', 'none']).catch('none').describe('capacity: the team is at capacity, so work waits or deadlines slip. budget: it buys in external help it would rather not pay for. none: neither holds it back.'),
    note: text(400).describe('One sentence: the evidence for the constraint.'),
    use: text(300).optional().describe('What the team does with the time freed, whenever the work saves time: more of the same work, or work it does not do today, and the outcome that drives (more at-risk orders recovered, every SLA met, the backlog cleared, a check made that was never made). The time itself is never priced: the outcome it drives is.'),
  }),
  work: z.object({
    item: text(60).describe('One unit of the work, singular: "DDQ", "at-risk order", "decision brief".'),
    items: text(60).describe('The plural.'),
    perMonth: Fig('Items a month.'),
    hoursToday: Fig('People\'s hours per item today, all hands-on time including rework (0.25 for 15 minutes).'),
    hoursWithAgent: Fig('People\'s hours per item with the agent: reviewing, deciding, finishing.'),
    people: Fig('How many people in the team do this work.'),
  }),
  outcomes: z.array(OutcomeArgs).default([]).describe('3-6 outcomes for the role; exactly one headline.'),
  cost: z.object({
    pricePerCredit: Fig('Price of one Copilot Credit in the case currency (USD 0.01 list unless a negotiated price is known; convert and say so).'),
    run: z.object({ low: Fig('Credits a run of the finished skill, low end.'), high: Fig('Credits a run of the finished skill, high end.') }),
    buildRun: z.object({ low: Fig('Credits a run while building and testing, low end.'), high: Fig('Credits a run while building and testing, high end.') }),
    runsPerItem: Fig('Runs for each item, including re-runs and review passes.'),
    builders: z.object({ people: Fig('People who build and tune the skill (usually 1-3).'), runs: Fig('Runs a month each while building (about 60).'), months: Fig('Months of building in the first year (about 2): after that the skill is maintained, not rebuilt.').optional() }),
    earlyAdopters: z.object({ people: Fig('People who test it on their own work first.'), runs: Fig('Runs a month each (about 20).'), months: Fig('Months of testing before the team runs it (about 3): after that their runs are part of the team\'s.').optional() }),
    app: z.object({
      label: text(80).describe('What the app is, in a few words, e.g. "Recovery board app".'),
      users: Fig('People who use the app.'),
      calls: Fig('Runtime API calls a user makes in a month (each screen load, save or lookup is a call; a few hundred for a daily-use app).'),
      rate: Fig('Copilot Credits per runtime API call on Copilot Managed Runtime: 0.1 (Microsoft\'s Copilot Credits licensing guidance) unless a negotiated rate is known.'),
      workiqCalls: Fig('Work IQ Tools API calls a user makes in a month through the app (0 when the app does not use Work IQ).'),
      workiqRate: Fig('Copilot Credits per Work IQ Tools API call: 0.1 (Microsoft\'s Copilot Credits licensing guidance).'),
    }).optional().describe('Only when a skill\'s output is an app that is deployed to people (built with Cowork\'s app builder and hosted on Copilot Managed Runtime): its runtime and its Work IQ API calls are billed in credits. Running a skill in Cowork itself has no separate Work IQ charge: leave this out then.'),
    other: Lab('Any other running cost a month that the outcome itself brings (for example courier spend on the extra orders recovered); leave out when there is none.').optional(),
    oneOff: Lab('A cost paid once, such as enablement for the team or building the workflows; leave out when the evidence names none.').optional(),
    drivers: z.object({
      model: text(300).describe('Which models the work needs and where a standard model will do.'),
      context: text(300).describe('How much the agent reads per run: documents, pages, rows.'),
      reasoning: text(300).describe('How deep the reasoning must be, step by step.'),
      tools: text(300).describe('The tool calls per run (Work IQ, MCP, scripts).'),
      iterations: text(300).describe('Re-runs and review passes per item.'),
    }).describe('What moves the credits, in this case\'s terms.'),
  }),
  notes: list(10, 400).describe('Anything a reader needs to trust the numbers: what is left out, what is double-checked, what to measure first.'),
});

/** What the outcome research finds for the role and industry, from public sources and industry knowledge. */
export const ResearchArgs = z.object({
  role: text(160).describe('The team that most likely owns this work.'),
  industry: text(160),
  outcomes: z.array(z.object({
    name: text(120).describe('An outcome this kind of team answers for.'),
    kpi: text(200).describe('How it is measured.'),
    why: text(300).describe('Why the budget owner would invest to move it.'),
    link: text(300).describe('How doing this work better or sooner moves it, directly and immediately.'),
    goal: z.enum(['revenue', 'cost', 'risk']).optional().catch(undefined)
      .describe('Where the money behind it lands: revenue (more or kept sales, retention, throughput), cost (spend that stops) or risk (penalties, fines, losses, late or missed commitments avoided).'),
    cash: text(400).optional().describe('How the KPI becomes money: what one unit is worth and how many a year there are, with where the figure comes from (its source and year). Where the link is indirect, say so and give the share this work could credibly claim.'),
    benchmark: text(300).optional().describe('A typical figure for the KPI or for the money behind it, with its year.'),
    source: text(200).optional().describe('The named source of the benchmark.'),
    url: text(500).optional().describe('The page you read it on, or the address a search gave for it.'),
  })).default([]).describe('5-8 outcomes, most important first.'),
  avoid: list(6, 300).describe('Claims a sceptical finance director would not believe for this role, each with its reason. Not the claims that are merely indirect: those get a cautious share in "cash".'),
  company: z.array(z.object({
    fact: text(300).describe('One published fact about this organisation that sizes the case, with its figure and year: revenue or margin, the volumes this process handles (orders, claims, cases, tenders), customers, people in the function, a stated target or programme.'),
    source: text(200).optional().describe('The named source (annual report, results announcement, regulator filing).'),
    url: text(500).optional().describe('The page you read it on.'),
  })).default([]).describe('3-8 facts from the organisation\'s own published figures, most useful for sizing first. Leave out what you cannot source.'),
  benchmarks: z.array(z.object({
    kpi: text(160).describe('A KPI of this process, e.g. "first-time-right rate of supplier invoices", "days to close the month".'),
    typical: text(160).optional().describe('How the process typically performs, with the figure.'),
    best: text(160).optional().describe('How the best performers do.'),
    improvement: text(240).optional().describe('What a comparable redesign or automation of this process achieved (the change in the KPI), and where.'),
    source: text(200).optional(),
    url: text(500).optional(),
  })).default([]).describe('2-6 process benchmarks (for example APQC, industry bodies, published case studies of comparable redesigns), each with its source. They size how far the KPIs can realistically move.'),
});

const AUTHORITIES = ['regulator', 'government', 'standards', 'professional', 'vendor', 'academic', 'industry', 'other'] as const;
const DATA_KINDS = ['export', 'report', 'form', 'record', 'message', 'document', 'dataset'] as const;
/** A claim's source, by its number in the list of sources (1 = the first). */
const sourceNo = z.preprocess((v) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9]/g, '') || NaN);
  return Number.isInteger(n) && n >= 1 && n <= 40 ? n : undefined;
}, z.number().optional()).describe('The number of its source in "sources" (1 = the first).');

/** How one kind of process works, in general, from authoritative public sources: the grounding of an analysis, a demo and its skills. */
export const PrimerArgs = z.object({
  process: text(160).describe('The process in general words, with its setting, e.g. "Cancer multidisciplinary team (MDT) meetings in the NHS", "Microsoft 365 licence and usage cost management (FinOps)".'),
  aliases: list(8, 120).describe('Other names practitioners use for the same process.'),
  industry: text(120),
  region: text(120).describe('Where the rules and practice described apply: a country or a regulator\'s area, e.g. "England (NHS)", or "General".'),
  summary: text(600).describe('What the process is for and how it runs, in two or three sentences.'),
  stages: z.array(z.object({
    name: text(80).describe('The stage, in practitioners\' words.'),
    what: text(300).describe('What happens at it.'),
    who: text(120).describe('The roles that do it.'),
    outputs: list(4, 120).describe('What it produces.'),
    source: sourceNo,
  })).default([]).describe('4-12 stages in the order the work happens.'),
  roles: z.array(z.object({ role: text(100), does: text(240) })).default([]).describe('3-10 roles involved and what each does.'),
  terms: z.array(z.object({ term: text(80), means: text(240) })).default([]).describe('5-15 terms and abbreviations practitioners use, with what they mean.'),
  rules: z.array(z.object({ rule: text(300), source: sourceNo })).default([]).describe('0-8 rules that govern the process: regulation, national guidance, standards, professional codes, a product\'s limits.'),
  data: z.array(z.object({
    name: text(120).describe('The document or data set, e.g. "MDT outcome form", "Microsoft 365 active users report (CSV export)".'),
    kind: z.enum(DATA_KINDS).catch('document'),
    system: text(120).optional().describe('The system it usually comes from, where there is a usual one.'),
    fields: list(40, 80).describe('Its real fields (a report\'s or export\'s columns, a form\'s sections or boxes) with their exact names, as the source writes them, in their real order. Leave empty when no source you read gives them.'),
    format: text(160).optional().describe('e.g. "CSV, one row per user", "a PDF form, one per patient".'),
    source: sourceNo,
  })).default([]).describe('1-8 documents and data the process uses, the ones a demo of it would show first.'),
  practices: z.array(z.object({
    practice: text(240).describe('What the guidance or the product\'s maker recommends.'),
    why: text(300),
    source: sourceNo,
  })).default([]).describe('2-8 recommended practices.'),
  measures: z.array(z.object({ kpi: text(160), typical: text(160).optional().describe('A published typical value, with its year.'), source: sourceNo })).default([]).describe('2-8 measures the process is judged by.'),
  sources: z.array(z.object({
    title: text(200),
    url: text(500).optional().describe('The page you read it on, or the address a search gave for it.'),
    publisher: text(160).optional(),
    authority: z.enum(AUTHORITIES).catch('other').describe('regulator, government, standards (a standards body), professional (a professional body or royal college), vendor (the maker of the product, e.g. Microsoft Learn), academic, industry (an industry body or analyst), other.'),
    year: text(20).optional(),
  })).default([]).describe('The sources, numbered from 1 in this order, the most authoritative first.'),
});

const EVIDENCE_CLASSES = ['observed', 'statement', 'calculated', 'hypothesis', 'assumption'] as const;
const REDESIGNS = ['remove', 'prevent', 'delegate', 'prepare', 'keep', 'control'] as const;
const PROBLEM_KINDS = ['waiting', 'handoff', 'searching', 'rekeying', 'duplication', 'overprocessing', 'unused', 'backlog',
  'rework', 'bottleneck', 'timing', 'variation', 'late-defect', 'incomplete', 'unnecessary'] as const;

/**
 * How everything the analysis writes for people is worded, so a reader whose first language is not English sees at once who does what
 * and what goes wrong. The analysis's instructions and the diagnosis schema both carry this one text, so they always say the same.
 */
export const PLAIN_WORDS = `Write it as somebody in the team would say it to a colleague, in plain global English (plain words in any other language):
- Sentences of 15 words or fewer, in the active voice, with everyday words a non-native speaker knows. Use the organisation's own names for roles, documents and systems.
- No idioms, and no abbreviation without its meaning the first time, unless the organisation always uses it.
- Say who does what and what goes wrong: "The analyst fills in page one last, so the paper goes back to her", never "Late-stage rework arises from sequencing gaps".
- A problem's title says the problem as a person in the team would: "Papers go back and forth because page one is filled in late".
- A change says who does what and what the person still decides. Name Cowork only where it helps: "Cowork fills in page one from the figures. The analyst checks it and signs the paper off".
- No consultant or AI words: leverage, streamline, orchestrate, seamless, robust, holistic, synergy, friction, pain point, bottleneck (say who or what the work waits for), value stream, the names of waste types (muda, overproduction, overprocessing, motion, transportation, inventory), DMAIC, lean, six sigma, optimise, empower, unlock, enhance, facilitate, utilise, end-to-end, cutting-edge, game-changer.`;

const outcomeArg = text(300).describe('The outcome that matters, in one plain sentence in the team\'s terms.');
/** What a problem in today's process is, as the evidence shows it: its kind, title, steps, evidence and likely cause. */
const problemFacts = {
  kind: z.enum(PROBLEM_KINDS).catch('waiting').describe('The kind of problem, a category for the studio and never a word for the text: waiting (delay between steps), handoff (unnecessary changes of hands), searching (looking for the same information again), rekeying (copying or re-typing information), duplication (the same work done twice), overprocessing (review stages or detail nobody needs), unused (output nobody uses), backlog (too much work in progress), rework (work that comes back or is redone), bottleneck (the step that limits how much gets done), timing (work done too early or too late), variation (people do it differently, or times and decisions vary widely), late-defect (quality problems found late), incomplete (inputs arrive incomplete), unnecessary (a step that need not exist).'),
  title: text(160).describe('The problem as a person in the team would say it: what goes wrong and why, in one short sentence, e.g. "Papers go back and forth because page one is filled in late", "Orders wait a day because stock is checked by phone".'),
  steps: list(6, 140).describe('The labels of the steps in save_as_is that it concerns.'),
  evidence: z.object({
    class: z.enum(EVIDENCE_CLASSES).catch('hypothesis').describe('observed (seen in the evidence: logs, data, documents), statement (what the team said), calculated (worked out from figures in the evidence), hypothesis (a reasoned explanation), assumption (to confirm).'),
    text: text(400).describe('What supports it, in one or two short sentences. Never more precise than the evidence allows: "two review rounds appear in most of the sample packs", not "38% of the time is wasted" unless the evidence gives the numbers.'),
    source: text(200).optional().describe('The document, or the reasoning.'),
    quote: text(300).optional().describe('Exact words from the evidence, when there are some.'),
  }),
  cause: text(300).optional().describe('Why it happens, in one short sentence that says who does what.'),
};
/** What the new way does about a problem: the redesign move, the change and the case outcomes it moves. */
const problemChange = {
  redesign: z.enum(REDESIGNS).catch('delegate').describe('What should happen to the work, asking first whether it should exist at all: remove (stop doing it), prevent (change something earlier so it is not needed), delegate (Cowork does it), prepare (Cowork prepares the evidence and a person decides), keep (it stays with a person), control (add a check).'),
  change: text(400).describe('What changes and what the person still decides, in one or two short sentences, e.g. "Cowork fills in page one from the figures. The analyst checks it and signs the paper off". Stop the problem happening rather than handling it faster where you can.'),
  outcomes: list(4, 120).describe('The names of the case outcomes (save_case) this moves.'),
};
const questionArg = text(300).optional().describe('Only when the evidence is too thin to rely on: the question that would settle it, as you would ask it in the room.');
const practiceArgs = {
  practice: text(240).describe('The recommended practice, in plain words.'),
  today: text(300).describe('What is done today instead, as the evidence shows it.'),
  why: text(300).describe('Why the difference matters, in plain words.'),
};
const practiceSource = {
  source: text(200).describe('The named source of the practice: one of the grounding\'s sources, a Microsoft Learn article, a regulator\'s guidance.'),
  url: text(500).optional().describe('Its address, only as given in the grounding or by Microsoft Learn.'),
  evidence: z.enum(EVIDENCE_CLASSES).catch('hypothesis').describe('How firmly what is said about today stands: observed, statement, calculated, hypothesis, assumption.'),
  steps: list(6, 140).describe('The labels of the steps in save_as_is that it concerns.'),
};
const practiceChange = text(300).describe('How the team takes the practice up, and what the person still decides.');
const humanArg = list(6, 240).describe('What stays with people, one plain sentence each: the judgements, approvals and accountabilities that must remain human.');
const controlsArg = list(6, 300).describe('How the improvement is proven and kept, one plain sentence each: who owns it, the measure and the level that would trigger action, the evaluation cases the skill is checked against, what is watched, and what happens when something unusual comes up.');
const PRACTICES = '0-5 places where today\'s process differs from recommended practice (from the grounding, or Microsoft\'s on Microsoft Learn), each with its named source. Leave empty when there is no real difference or no source for the practice.';

/**
 * Today's process alone (save_diagnosis when only today is analysed): what goes wrong, why and how firmly each finding stands, and where it
 * differs from recommended practice; what changes comes once the user has confirmed today.
 */
export const TodayDiagnosisArgs = z.object({
  outcome: outcomeArg,
  problems: z.array(z.object({ ...problemFacts, question: questionArg })).default([]).describe('3-8 problems, the most consequential first.'),
  practices: z.array(z.object({ ...practiceArgs, ...practiceSource })).default([]).describe(PRACTICES),
}).describe(`Today's process: what goes wrong and why. ${PLAIN_WORDS}`);

/** What the new way changes for each problem already found in today's process (save_diagnosis once today is settled), by its id. */
export const ChangesArgs = z.object({
  problems: z.array(z.object({ id: text(12).describe('The id of the problem in today\'s process: p1, p2…'), ...problemChange })).default([])
    .describe('One for each problem in today\'s process, by its id.'),
  practices: z.array(z.object({ id: text(12).describe('The id of the practice gap in today\'s process: g1, g2…'), change: practiceChange })).default([])
    .describe('One for each practice gap in today\'s process, by its id.'),
  human: humanArg,
  controls: controlsArg,
}).describe(`What changes for each problem in today's process. ${PLAIN_WORDS}`);

/** Today's process found out as a process engineer would, and said as the team would say it, with how firmly each finding stands. */
export const DiagnosisArgs = z.object({
  outcome: outcomeArg,
  problems: z.array(z.object({ ...problemFacts, ...problemChange, question: questionArg })).default([]).describe('3-8 problems, the most consequential first.'),
  human: humanArg,
  controls: controlsArg,
  practices: z.array(z.object({ ...practiceArgs, change: practiceChange, ...practiceSource })).default([]).describe(PRACTICES),
}).describe(`Today's process: what goes wrong, why, and what changes. ${PLAIN_WORDS}`);

/** What the evidence says about each idea the user expected to find (save_verdicts): yes, partly or no, why, and what it changes. */
export const VerdictsArgs = z.object({
  verdicts: z.array(z.object({
    idea: text(300).describe('The idea, exactly as the user wrote it.'),
    verdict: z.enum(['yes', 'partly', 'no']).catch('partly').describe('yes: the evidence agrees. partly: it agrees with part of it. no: the evidence does not support it, or shows the opposite.'),
    why: text(400).describe('Why, in one or two short sentences, from the evidence. When the idea is wrong, say plainly what the evidence shows instead.'),
    evidence: text(300).optional().describe('The file it rests on and a few exact words from it.'),
    effect: text(300).optional().describe('What it changes in the design of the new way, in one short sentence.'),
  })).default([]).describe('One for each idea, in the order given.'),
});

/** One step of a skill's work: what it does, and what does it (Work IQ, Cowork, an MCP tool, a person or their judgement). */
export const StepArgs = z.object({
  text: text(300),
  uses: z.enum(['workiq', 'cowork', 'mcp', 'human', 'judgement']).catch('judgement'),
  tool: text(80).optional(),
});

/** Where a skill can run, as an analysis may plan it: Cowork, an Office app skill, an app on Copilot Managed Runtime, or an Autopilot. */
const ROUTINGS = ['cowork', 'app', 'cmr', 'autopilot'] as const;

/** A skill's name as the plan keeps it: lower-case letters and digits in words joined by hyphens, at most 64 characters. */
export const skillName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);

/** One proposed skill: a kebab-case name, its job, where it runs, why this work, other work it could take on, its triggers, inputs, outputs and steps. */
export const SkillArgs = z.object({
  name: text(64).transform(skillName),
  title: text(100).describe('The piece of work in the person\'s own words, as they would ask for it ("Reply to a supplier who asks why their invoice is not paid"), never the name of a process step.'),
  job: text(500),
  routing: z.preprocess((v) => typeof v === 'string' ? v.trim().toLowerCase() || 'cowork' : v ?? 'cowork', z.enum(ROUTINGS))
    .describe('cowork for a recurring job a person requests and checks; app for a reusable skill inside Word, Excel or PowerPoint; cmr for a shared web app on Copilot Managed Runtime; autopilot for recurring work that starts on its own. Never put a no-skill route here.'),
  why: text(300).optional().describe('Why this work and this route: what the evidence shows about the role, repeat work, checks and outcome, and how easy it is to build.'),
  alternatives: z.preprocess((v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]), z.array(z.object({
    title: text(100).describe('The other part of the work, in a few words.'),
    job: text(300).describe('The job the skill would do instead, in one sentence.'),
    why: text(300).describe('Why it is a good choice, and what it gives up, in one sentence.'),
  }))).transform((a) => a.filter((x) => x.title && x.job).slice(0, 3))
    .describe('0-3 other parts of the work this skill could take on instead, best first, so the user can choose. Leave empty when there is no real choice.'),
  triggers: list(8, 200),
  inputs: list(12, 300).describe('Each input and where the user says to find it, including the document, folder, mailbox or system, its selection rule, fields and period. Never invent a location.'),
  routine: z.object({
    trigger: text(300).describe('The requested schedule or event, including local time and time zone when stated.'),
    delivery: text(300).optional().describe('What to prepare for which group or role, where, and whose approval is needed before sending.'),
    followUp: text(400).optional().describe('What to monitor, how to recognise and count responses, and the reporting cadence and recipient.'),
    stop: text(200).optional().describe('The end date, duration or stop rule for this run and its follow-up.'),
  }).optional().describe('Only for a scheduled or event-driven job supported by evidence. This is a proposal, not a configured automation.'),
  outputs: list(10, 300).describe('What the person gets, each in the form they would use it and who uses it next: an answer in the chat, a draft email or Teams message, a Word document, a deck only when they present it, a workbook only when the work is a calculation or a list they keep working in, or an update to a file they already work in. At most two files; often one, sometimes none.'),
  steps: z.array(StepArgs).default([]).describe('What the skill does, in order, under the work\'s own steps (as the person would name them), specific to this job: the skill is built from them. Each says what it does with the organisation\'s own documents and systems, tagged with what does it and the tool where there is one.'),
  conversion: z.object({ owner: text(200), measure: text(300), period: text(100) }).optional()
    .describe('Pilot owner, measure and review period. Before discovery, mark proposals to confirm or omit if unknown. Not a prerequisite for an illustrative demo.'),
  builtins: list(20, 80),
  tools: list(20, 80),
  canvas: z.preprocess((v) => (v === null || v === '' || Number.isNaN(Number(v)) ? undefined : v), z.coerce.number().int().min(1).max(12).optional().catch(undefined))
    .transform((n) => (typeof n === 'number' ? n - 1 : undefined))
    .describe('Only when the workshop has task canvases: the number of the canvas this skill serves (the index in its tag). Leave out otherwise.'),
});

/** An empty list is a result only when the model explicitly explains why there is no skill to build. */
export const SkillsArgs = z.object({
  skills: z.array(SkillArgs).describe('The plans that qualify. Give [] only with a qualification.'),
  qualification: z.object({
    route: z.enum(['chat', 'clarify', 'person', 'copilot-studio']),
    reason: z.string().trim().min(1).max(600).describe('Name the evidence (notes, canvas or file) and the fact or gap that rules out a skill.'),
    next: z.string().trim().min(1).max(400).describe('One usable next step: a prompt, the question to settle, the responsible role’s action or a process hand-off.'),
  }).optional().describe('Only when no work qualifies: ordinary Copilot Chat, missing task definition, human judgement or a process better served by Copilot Studio. Unconfirmed pilot terms alone do not disqualify a pre-workshop demo.'),
}).refine(({ skills, qualification }) => qualification ? !skills.length : skills.some((s) => s.name && s.job), {
  message: 'Give named skills with jobs, or skills: [] and a qualification with route, evidence-based reason and next step. Never both.',
});

/** The systems that need MCP tools (save_tools): why each does, any alternative, and its tools, read-only unless the model says not. */
export const ToolsArgs = z.object({
  systems: z.array(z.object({
    system: text(100),
    why: text(500),
    alternative: text(400).optional(),
    tools: z.array(z.object({
      name: text(64).transform((s) => s.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '')),
      description: text(400),
      readOnly: z.preprocess((v) => (typeof v === 'string' ? v !== 'false' : v ?? true), z.boolean()),
      app: z.enum(['collect', 'review', 'present', 'record']).optional().catch(undefined)
        .describe('The MCP App this tool opens when a person needs more than chat at that moment: collect (pick from many records), review (approve proposed changes), present (a dashboard of the results), record (one record in depth). Leave out otherwise.'),
    })).default([]),
  })).default([]),
});
