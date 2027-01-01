import { byPerson, categoryOf, isHandoff, isShared, type UsageEvent } from './events';
import { pluginSkill } from '../model';
import { nameKey, sectorOf, themeOf } from './names';
import { patternsOf, resolveCommentary, type PatternInput, type StoredCommentary } from './patterns';
import type { Facts } from './portfolio';
import { resolve, themeKey, type Registry } from './registry';
import {
  STAGES, type ActionRow, type ActivityId, type Confidence, type Contributor, type CurrencyValue, type CustomerRow, type DayRow, type Impact, type Insight, type Kind,
  type PersonRow, type RecentRow, type Report, type RunRow, type Sector, type Split, type SplitPair, type Stage, type VerdictBy, type WindowStats, type WorkshopRow,
} from './types';

const DAY = 86_400_000;
/** Calls to a demo server less than this far apart belong to one demonstration. */
const SESSION_GAP = 45 * 60_000;
/** A workshop that was analysed but has not been touched for this long, and not for more than STALLED_UNTIL, has gone quiet. */
const STALLED_AFTER = 14 * DAY;
const STALLED_UNTIL = 120 * DAY;
/** How long a model's "could not tell" holds before it is asked about the same organisation again. */
const ASK_AGAIN = 12 * 3_600_000;

type Row = WorkshopRow & {
  by: VerdictBy; reason?: string; confidence?: Confidence; canonical?: string; modelSector?: Sector;
  nameKey: string; processKey: string; facts: Facts;
};

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const quantile = (xs: number[], q: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))] : null);
const emptySplit = (): Split => ({ real: 0, demo: 0, open: 0 });
const bucketOf = (row: Row | undefined): keyof Split => (!row ? 'open' : row.kind === 'real' ? 'real' : row.kind === 'review' ? 'open' : 'demo');
const stageIndex = (s: Stage) => STAGES.indexOf(s);
const later = (a: string, b: string) => (a > b ? a : b);

/** The stages a workshop has reached, from its record and from what the log shows was done to it. */
export function reachedOf(f: Facts, events: UsageEvent[]): Stage[] {
  const did = (test: (e: UsageEvent) => boolean) => events.some(test);
  const reached = new Set<Stage>(['started']);
  if (f.files > 0 || f.notes || did((e) => e.a === 'evidence.upload')) reached.add('evidence');
  if (f.analysedAt || did((e) => e.a === 'run.analyse' && e.ok === true)) reached.add('analysed');
  if (f.refined || did((e) => e.ok !== false && (e.a === 'run.adjust' || e.a === 'case.edit' || e.a === 'question.answer'))) reached.add('refined');
  if (f.skills.length || f.servers.length || did((e) => e.ok === true && (e.a === 'run.forge' || e.a === 'run.server'))) reached.add('built');
  if (f.plugin || f.deck || did((e) => isShared(e.a))) reached.add('shared');
  return STAGES.filter((s) => reached.has(s));
}

function rowOf(f: Facts, registry: Registry, events: UsageEvent[], owner: string): Row {
  const v = resolve(f.customer, false, registry);
  const reached = reachedOf(f, events);
  const last = events.length ? events[events.length - 1].t : '';
  return {
    id: f.id, owner: f.owner, ownerName: owner, customer: f.customer, customerKey: nameKey(v.canonical ?? f.customer), process: f.process, name: f.name,
    kind: v.kind, stage: reached[reached.length - 1], reached, createdAt: f.createdAt, lastActive: later(f.updatedAt, last),
    ...(f.analysedAt ? { analysedAt: f.analysedAt } : {}),
    files: f.files, skills: f.skills.length, servers: f.servers.length, tools: f.servers.reduce((n, s) => n + s.tools, 0),
    ...(f.currency ? { currency: f.currency } : {}), ...(f.benefit !== undefined ? { benefit: f.benefit } : {}), ...(f.cost !== undefined ? { cost: f.cost } : {}),
    ...(f.roi !== undefined ? { roi: f.roi } : {}), ...(f.payback !== undefined ? { payback: f.payback } : {}), ...(f.hero ? { hero: f.hero } : {}),
    ...(f.complexity ? { complexity: f.complexity } : {}),
    by: v.by, ...(v.reason ? { reason: v.reason } : {}), ...(v.confidence ? { confidence: v.confidence } : {}), ...(v.canonical ? { canonical: v.canonical } : {}),
    ...(v.sector ? { modelSector: v.sector } : {}),
    nameKey: nameKey(f.customer), processKey: nameKey(f.process), facts: f,
  };
}

/** What the patterns need of a row: its kind of work, its sector and its digest. */
function patternInput(r: Row, registry: Registry): PatternInput {
  const sector = r.modelSector ?? sectorOf(r.facts.industry);
  const theme = registry.themes[themeKey(r.customer, r.process)]?.theme ?? themeOf(r.process, r.name);
  return {
    id: r.id, customer: r.customer, customerKey: r.customerKey, process: r.process, owner: r.owner, kind: r.kind, reached: r.reached, stage: r.stage,
    lastActive: r.lastActive, facts: r.facts, ...(sector ? { sector } : {}), ...(theme ? { theme } : {}),
  };
}

/**
 * The rows the patterns and Copilot's commentary are made from, worked out as the report works them out: the stages a workshop
 * reached (from its record and the log) and whose work it is.
 */
export function patternInputs({ events, facts, registry }: Pick<Inputs, 'events' | 'facts' | 'registry'>): PatternInput[] {
  const byWorkshop = new Map<string, UsageEvent[]>();
  for (const e of events) if (e.w) { const list = byWorkshop.get(e.w); if (list) list.push(e); else byWorkshop.set(e.w, [e]); }
  return facts.filter((f) => !f.sample).map((f) => patternInput(rowOf(f, registry, byWorkshop.get(f.id) ?? [], ''), registry));
}

/** The same fields as the row, without what the report keeps to itself. */
const plain = (r: Row): WorkshopRow => {
  const { by: _by, reason: _reason, confidence: _confidence, canonical: _canonical, modelSector: _modelSector, nameKey: _nameKey, processKey: _processKey, facts: _facts, ...row } = r;
  return row;
};

const BY_RANK: Record<VerdictBy, number> = { manual: 5, sample: 4, name: 3, model: 2, none: 1 };

type Group = { key: string; rows: Row[]; kind: Kind; by: VerdictBy; reason?: string; confidence?: Confidence; sector?: Sector; name: string; aliases: string[]; nameKeys: string[]; asked: boolean; verdict: boolean };

function groupCustomers(rows: Row[], registry: Registry, now: number): Group[] {
  const byKey = new Map<string, Row[]>();
  for (const r of rows) byKey.set(r.customerKey, [...(byKey.get(r.customerKey) ?? []), r]);
  return [...byKey.entries()].map(([key, list]) => {
    const best = [...list].sort((a, b) => BY_RANK[b.by] - BY_RANK[a.by])[0];
    const spellings = new Map<string, number>();
    for (const r of list) spellings.set(r.customer, (spellings.get(r.customer) ?? 0) + 1);
    const aliases = [...spellings.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(([n]) => n);
    const nameKeys = [...new Set(list.map((r) => r.nameKey))];
    const verdict = nameKeys.some((k) => registry.verdicts[k]);
    const recentlyAsked = nameKeys.some((k) => registry.asked[k] && now - Date.parse(registry.asked[k]) < ASK_AGAIN);
    return {
      key, rows: list, kind: best.kind, by: best.by, ...(best.reason ? { reason: best.reason } : {}), ...(best.confidence ? { confidence: best.confidence } : {}),
      ...(list.find((r) => r.modelSector)?.modelSector ? { sector: list.find((r) => r.modelSector)!.modelSector } : {}),
      name: list.find((r) => r.canonical)?.canonical ?? aliases[0], aliases: aliases.slice(0, 5), nameKeys, asked: verdict || recentlyAsked, verdict,
    };
  });
}

function customerRow(g: Group): CustomerRow {
  const money = new Map<string, number>();
  for (const r of g.rows) if (r.benefit && r.currency) money.set(r.currency, (money.get(r.currency) ?? 0) + r.benefit);
  const stage = g.rows.reduce<Stage>((s, r) => (stageIndex(r.stage) > stageIndex(s) ? r.stage : s), 'started');
  const sector = g.sector ?? g.rows.map((r) => sectorOf(r.facts.industry)).find(Boolean);
  return {
    key: g.key, nameKeys: g.nameKeys, name: g.name, aliases: g.aliases, kind: g.kind, by: g.by,
    ...(g.reason ? { reason: g.reason } : {}), ...(g.confidence ? { confidence: g.confidence } : {}), ...(sector ? { sector } : {}),
    people: [...new Set(g.rows.map((r) => r.ownerName || '—'))],
    workshops: g.rows.length, processes: new Set(g.rows.map((r) => r.processKey)).size, stage, reached: STAGES.filter((s) => g.rows.some((r) => r.reached.includes(s))),
    lastActive: g.rows.reduce((a, r) => later(a, r.lastActive), ''),
    skills: g.rows.reduce((n, r) => n + r.skills, 0), servers: g.rows.reduce((n, r) => n + r.servers, 0),
    benefit: [...money.entries()].sort((a, b) => b[1] - a[1]).map(([currency, value]) => ({ currency, value })), asked: g.asked,
  };
}

/** What the report is worked out from: the usage log, every workshop's digest, what is known of organisations, the time and the days to cover. */
export type Inputs = {
  /** Oldest first, covering at least the period and the one before it. */
  events: UsageEvent[];
  facts: Facts[];
  registry: Registry;
  now: number;
  days: number;
  /** How many reads of the log or the workshops failed, so that the numbers may be low. */
  unreadable?: number;
  /** Copilot's last commentary for scaling, as stored. */
  commentary?: StoredCommentary | null;
};

/** The headline numbers for a period of `span` days: what was worked on, and what was done, for real organisations. */
function windowStats(rows: Row[], events: UsageEvent[], rowById: Map<string, Row>, now: number, span: number): WindowStats {
  const since = new Date(now - span * DAY).toISOString();
  const touched = rows.filter((r) => r.kind === 'real' && r.lastActive >= since);
  const builders = new Set<string>();
  const done = { analyses: 0, skills: 0, servers: 0, handoffs: 0 };
  for (const e of events) {
    if (e.t < since) continue;
    const row = e.w ? rowById.get(e.w) : undefined;
    if (row?.kind !== 'real') continue;
    if (byPerson(e)) builders.add(e.u);
    if (e.a === 'run.analyse' && e.ok === true) done.analyses++;
    else if (e.a === 'run.forge' && e.ok === true) done.skills++;
    else if (e.a === 'run.server' && e.ok === true) done.servers++;
    else if (isHandoff(e.a)) done.handoffs++;
  }
  return { days: span, builders: builders.size, customers: new Set(touched.map((r) => r.customerKey)).size, workshops: touched.length, ...done };
}

/** Who each workspace belongs to, by the latest name and email the log holds for it, and when the person was first seen there. */
export function namesOf(events: UsageEvent[]): Map<string, { name: string; email: string; first: string }> {
  const names = new Map<string, { name: string; email: string; first: string }>();
  for (const e of events) {
    const p = names.get(e.u) ?? { name: '', email: '', first: '' };
    if (e.e) { p.email = e.e; p.name = e.n || p.name; }
    if ((byPerson(e) || e.a === 'visit') && (!p.first || e.t < p.first)) p.first = e.t;
    names.set(e.u, p);
  }
  return names;
}

/** A Cowork skill: one for the Cowork plugin that is not an Autopilot's (older skills may carry no target). */
const coworkSkill = (s: Facts['skills'][number]) => (s.target ?? 'cowork') === 'cowork';

/** Connector calls in which Cowork's agent checks on a run or on the Studio: logged like any call (its detail starts with the tool), but nobody's work. */
const POLLING = /^(get_job|list_jobs|get_studio_status)\b/;
const polling = (e: UsageEvent) => e.a === 'connector.call' && POLLING.test(e.d ?? '');
/** The service owners' own tools in the connector, beside their work in the browser (the Service owners category). */
const OWNERS_TOOLS = /^(get_usage_report|get_patterns|inspect_workshops)\b/;
/**
 * Work by the field, as the Impact page counts it: something a person did in the Studio or through its Cowork plugin, never a visit, a demo
 * server answering, Cowork's polling, or the service owners' own work.
 */
const fieldWork = (e: UsageEvent) => byPerson(e) && !polling(e) && categoryOf(e.a) !== 'Service owners'
  && !(e.a === 'connector.call' && OWNERS_TOOLS.test(e.d ?? ''));

/** What the Impact page's figures are worked out from: the log, the workshops and the real ones worked on in the period, who is who and the activity. */
type ImpactInput = {
  events: UsageEvent[]; rows: Row[]; rowById: Map<string, Row>; touched: Row[]; names: Map<string, { name: string; email: string }>;
  activity: Record<ActivityId, SplitPair>; now: number; days: number; since: string; prevSince: string;
};

/**
 * The Impact page's three questions (Impact in types.ts), from real organisations' work and the field's own use only. A film counts as
 * handed over when its MP4 is saved from the Studio, or the one Cowork made is downloaded from it; a deck when one is made or saved
 * (export.deck, which a demo pack made in Cowork logs too). Copilot Studio and Code count the exports the log holds for the period;
 * Cowork and Autopilot what the workshops worked on in the period hold.
 */
function impactOf({ events, rows, rowById, touched, names, activity, now, days, since, prevSince }: ImpactInput): Impact {
  const real = rows.filter((r) => r.kind === 'real');
  const realRow = (w: string | undefined) => { const r = w ? rowById.get(w) : undefined; return r?.kind === 'real' ? r : undefined; };

  // The trend: a step a day for two weeks or less, else whole weeks, the last one ending today.
  const unit = days <= 14 ? 1 : 7;
  const count = unit === 1 ? days : Math.max(1, Math.round(days / 7));
  const span = count * unit;
  const trendDays = Array.from({ length: span }, (_, i) => new Date(now - (span - 1 - i) * DAY).toISOString().slice(0, 10));
  const stepOf = new Map(trendDays.map((day, i) => [day, Math.floor(i / unit)]));
  const steps = Array.from({ length: count }, () => ({ active: new Set<string>(), cowork: new Set<string>(), customers: new Set<string>() }));

  const people = { now: new Set<string>(), prev: new Set<string>(), building: new Set<string>() };
  const cowork = { now: new Set<string>(), prev: new Set<string>() };
  const studio = new Set<string>(), code = new Set<string>();
  const rehearsed = new Set<string>(), shown = new Set<string>(), agreed = new Set<string>(), measured = new Set<string>();
  let films = 0;
  for (const e of events) {
    const row = realRow(e.w);
    const work = fieldWork(e);
    const throughCowork = work && e.a === 'connector.call';
    const k = work ? stepOf.get(e.t.slice(0, 10)) : undefined;
    if (k !== undefined) {
      steps[k].active.add(e.u);
      if (throughCowork) steps[k].cowork.add(e.u);
      if (row) steps[k].customers.add(row.customerKey);
    }
    if (e.t < prevSince) continue;
    const inNow = e.t >= since;
    if (work) {
      (inNow ? people.now : people.prev).add(e.u);
      if (inNow && row) people.building.add(e.u);
      if (throughCowork) (inNow ? cowork.now : cowork.prev).add(e.u);
    }
    if (!inNow || !row) continue;
    if (e.a === 'demo.rehearsed') rehearsed.add(row.facts.id);
    if (e.a === 'demo.shown') {
      const { id, pilotAgreed, pilotMeasured } = row.facts;
      shown.add(id);
      const elapsed = pilotAgreed ? Date.parse(pilotAgreed) - Date.parse(e.t) : NaN;
      if (elapsed >= 0 && elapsed <= 30 * DAY && Date.parse(e.t) + elapsed <= now) {
        agreed.add(id);
        if (pilotMeasured) measured.add(id);
      }
    }
    if (e.a === 'export.film' || (e.a === 'files.download' && e.d === 'video')) films++;
    else if (e.a === 'export.studio') studio.add(row.customerKey);
    else if (e.a === 'export.cmr-app') code.add(row.customerKey);
  }

  const pipeline = { workshops: 0, records: 0, written: 0, revenue: 0, writtenRevenue: 0 };
  for (const r of real) {
    const p = r.facts.pipeline;
    if (!p || p.records <= 0) continue;
    pipeline.workshops++;
    pipeline.records += p.records; pipeline.written += p.written; pipeline.revenue += p.revenue; pipeline.writtenRevenue += p.writtenRevenue;
  }

  // Each colleague's real organisations, and the Cowork skills made for them.
  const byOwner = new Map<string, { customers: Set<string>; skills: number }>();
  for (const r of real) {
    const mine = byOwner.get(r.owner) ?? { customers: new Set<string>(), skills: 0 };
    mine.customers.add(r.customerKey);
    mine.skills += r.facts.skills.filter(coworkSkill).length;
    byOwner.set(r.owner, mine);
  }
  const contributors: Contributor[] = [...byOwner.entries()].map(([owner, c]) => ({
    owner, name: names.get(owner)?.name ?? '', email: names.get(owner)?.email ?? '', customers: c.customers.size, skills: c.skills,
  })).sort((a, b) => b.skills - a.skills || b.customers - a.customers || (a.name || a.email).localeCompare(b.name || b.email));

  const analysed = touched.filter((r) => r.reached.includes('analysed'));
  const reached = new Map<string, Set<Stage>>();
  for (const r of touched) reached.set(r.customerKey, new Set([...(reached.get(r.customerKey) ?? []), ...r.reached]));
  const customersWith = (test: (r: Row) => boolean) => new Set(touched.filter(test).map((r) => r.customerKey)).size;
  return {
    people: { active: { now: people.now.size, prev: people.prev.size }, building: people.building.size },
    cowork: { now: cowork.now.size, prev: cowork.prev.size },
    pipeline,
    trend: {
      step: unit === 1 ? 'day' : 'week',
      steps: steps.map((s, k) => ({ from: trendDays[k * unit], to: trendDays[k * unit + unit - 1], active: s.active.size, cowork: s.cowork.size, customers: s.customers.size })),
    },
    skills: { total: contributors.reduce((n, c) => n + c.skills, 0), people: contributors.filter((c) => c.skills > 0).length },
    library: { started: real.filter((r) => r.facts.scenario || (r.facts.reference ?? 0) > 0).length, workshops: real.length },
    contributors,
    discovery: {
      analysed: analysed.length, own: analysed.filter((r) => r.facts.files - (r.facts.reference ?? 0) > 0).length,
      problems: analysed.reduce((n, r) => n + (r.facts.diagnosis?.problems ?? 0), 0), firm: analysed.reduce((n, r) => n + (r.facts.diagnosis?.firm ?? 0), 0),
    },
    demos: { sessions: activity.sessions.now.real, films, decks: activity.decks.now.real },
    proof: { rehearsed: rehearsed.size, shown: shown.size, agreed: agreed.size, measured: measured.size },
    products: {
      cowork: customersWith((r) => r.facts.plugin || r.facts.skills.some(coworkSkill)), studio: studio.size,
      autopilot: customersWith((r) => r.facts.skills.some((s) => s.target === 'autopilot')), code: code.size,
    },
    journey: { base: reached.size, stages: STAGES.map((stage) => ({ stage, count: [...reached.values()].filter((s) => s.has(stage)).length })) },
  };
}

/**
 * The Usage view's report: the last `days` days beside the days before them, from the usage log, every workshop's digest and what is known
 * about which organisations are real. Sample workshops count as demonstration work; only real organisations' work counts as real.
 */
export function buildReport({ events, facts, registry, now, days, unreadable, commentary }: Inputs): Report {
  const sinceMs = now - days * DAY, prevMs = now - 2 * days * DAY;
  const since = new Date(sinceMs).toISOString(), prevSince = new Date(prevMs).toISOString();
  const inNow = (t: string) => t >= since;
  const inPrev = (t: string) => t >= prevSince && t < since;

  // ---- who is who: names from the log
  const names = namesOf(events);

  // ---- workshops, each with the stages it reached
  const byWorkshop = new Map<string, UsageEvent[]>();
  for (const e of events) if (e.w) { const list = byWorkshop.get(e.w); if (list) list.push(e); else byWorkshop.set(e.w, [e]); }
  const rows = facts.filter((f) => !f.sample).map((f) => rowOf(f, registry, byWorkshop.get(f.id) ?? [], names.get(f.owner)?.name ?? ''));
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const samples = new Map(facts.filter((f) => f.sample).map((f) => [f.id, f]));
  // Work on the built-in sample is demonstration work, not work for an organisation nobody has decided on.
  const bucketFor = (w: string | undefined): keyof Split => (w && samples.has(w) ? 'demo' : bucketOf(w ? rowById.get(w) : undefined));
  const sampleCustomers = new Set(facts.filter((f) => f.sample).map((f) => `${f.owner}/${f.customerId}`)).size;
  const groups = groupCustomers(rows, registry, now);
  const real = rows.filter((r) => r.kind === 'real');
  const touched = real.filter((r) => r.lastActive >= since);

  // ---- what was done, for whom
  const zero = (): SplitPair => ({ now: emptySplit(), prev: emptySplit() });
  const activity = Object.fromEntries((['analyses', 'adjustments', 'uploads', 'skills', 'servers', 'decks', 'handoffs', 'calls', 'sessions', 'failures'] as ActivityId[]).map((id) => [id, zero()])) as Record<ActivityId, SplitPair>;
  const count = (id: ActivityId, e: UsageEvent, by = 1) => {
    const side = inNow(e.t) ? 'now' : inPrev(e.t) ? 'prev' : undefined;
    if (side) activity[id][side][bucketFor(e.w)] += by;
  };
  const lastCall = new Map<string, number>();
  const peopleNow = new Set<string>(), peoplePrev = new Set<string>(), buildersNow = new Set<string>(), buildersPrev = new Set<string>();
  for (const e of events) {
    if (e.t < prevSince) continue;
    if (byPerson(e)) {
      const row = e.w ? rowById.get(e.w) : undefined;
      if (inNow(e.t)) { peopleNow.add(e.u); if (row?.kind === 'real') buildersNow.add(e.u); }
      else if (inPrev(e.t)) { peoplePrev.add(e.u); if (row?.kind === 'real') buildersPrev.add(e.u); }
    }
    const ok = e.ok !== false;
    if (e.a === 'run.analyse' && e.ok === true) count('analyses', e);
    else if ((e.a === 'run.adjust' && e.ok === true) || e.a === 'case.edit' || e.a === 'question.answer') count('adjustments', e);
    else if (e.a === 'evidence.upload') count('uploads', e, e.k ?? 1);
    else if (e.a === 'run.forge' && e.ok === true) count('skills', e);
    else if (e.a === 'run.server' && e.ok === true) count('servers', e);
    else if (e.a === 'export.deck') count('decks', e);
    else if (isHandoff(e.a)) count('handoffs', e);
    else if (e.a === 'mcp.call') {
      count('calls', e);
      const key = e.w ?? e.u, t = Date.parse(e.t), prev = lastCall.get(key);
      if (prev === undefined || t - prev > SESSION_GAP) count('sessions', e);
      lastCall.set(key, t);
    }
    if (e.a.startsWith('run.') && !ok) count('failures', e);
  }

  // ---- people
  const joined = new Map<string, string>();
  for (const f of facts) if (!f.sample) joined.set(f.owner, joined.has(f.owner) ? (joined.get(f.owner)! < f.customerCreatedAt ? joined.get(f.owner)! : f.customerCreatedAt) : f.customerCreatedAt);
  const everyone = new Set<string>([...names.keys(), ...facts.map((f) => f.owner)]);
  let newNow = 0, newPrev = 0;
  for (const p of everyone) {
    const first = [names.get(p)?.first, joined.get(p)].filter(Boolean).sort()[0];
    if (!first) continue;
    if (inNow(first)) newNow++; else if (inPrev(first)) newPrev++;
  }
  const activeHere = new Set(peopleNow);
  const quietPeople = new Set(rows.filter((r) => !activeHere.has(r.owner)).map((r) => r.owner));

  // ---- organisations
  const kindCount = (k: Kind) => groups.filter((g) => g.kind === k).length;
  const realGroups = groups.filter((g) => g.kind === 'real');
  const firstSeen = (g: Group) => g.rows.reduce((a, r) => (r.facts.customerCreatedAt < a ? r.facts.customerCreatedAt : a), '9999');
  const touchedKeys = new Set(touched.map((r) => r.customerKey));

  // ---- the journey of the real workshops worked on in the period
  const funnel = { base: touched.length, stages: STAGES.map((stage) => ({ stage, count: touched.filter((r) => r.reached.includes(stage)).length })) };

  // ---- the cases
  const cases = touched.filter((r) => r.facts.currency !== undefined && r.analysedAt);
  const money = cases.filter((r) => (r.benefit ?? 0) > 0);
  const perCurrency = new Map<string, { benefit: number; cost: number; cases: number; rois: number[] }>();
  for (const r of money) {
    const c = perCurrency.get(r.currency!) ?? { benefit: 0, cost: 0, cases: 0, rois: [] };
    c.benefit += r.benefit!; c.cost += r.cost ?? 0; c.cases++;
    if (r.roi !== undefined) c.rois.push(r.roi);
    perCurrency.set(r.currency!, c);
  }
  const currencies: CurrencyValue[] = [...perCurrency.entries()].sort((a, b) => b[1].benefit - a[1].benefit).map(([currency, c]) => ({ currency, benefit: c.benefit, cost: c.cost, cases: c.cases, roiMedian: median(c.rois) }));
  const groundedAll = cases.map((r) => r.facts.grounded).filter((g): g is number => g !== undefined);
  const value: Report['value'] = {
    cases: cases.length, withMoney: money.length, currencies,
    complexity: { low: cases.filter((r) => r.complexity === 'low').length, medium: cases.filter((r) => r.complexity === 'medium').length, high: cases.filter((r) => r.complexity === 'high').length },
    constraint: { capacity: cases.filter((r) => r.facts.constraint === 'capacity').length, budget: cases.filter((r) => r.facts.constraint === 'budget').length, none: cases.filter((r) => r.facts.constraint === 'none').length },
    goals: { revenue: cases.filter((r) => r.facts.goals.revenue).length, cost: cases.filter((r) => r.facts.goals.cost).length, risk: cases.filter((r) => r.facts.goals.risk).length },
    grounded: groundedAll.length ? groundedAll.reduce((a, b) => a + b, 0) / groundedAll.length : null,
  };

  // ---- what is being built
  const sectorCount = new Map<string, Set<string>>();
  let unsortedCustomers = 0;
  for (const key of touchedKeys) {
    const mine = touched.filter((r) => r.customerKey === key);
    const sector = mine.find((r) => r.modelSector)?.modelSector ?? mine.map((r) => sectorOf(r.facts.industry)).find(Boolean);
    if (!sector) { unsortedCustomers++; continue; }
    sectorCount.set(sector, (sectorCount.get(sector) ?? new Set()).add(key));
  }
  const themeCount = new Map<string, Set<string>>();
  let unsortedProcesses = 0;
  for (const r of touched) {
    const theme = registry.themes[themeKey(r.customer, r.process)]?.theme ?? themeOf(r.process, r.name);
    const id = `${r.customerKey}|${r.processKey}`;
    if (!theme) { unsortedProcesses++; continue; }
    themeCount.set(theme, (themeCount.get(theme) ?? new Set()).add(id));
  }
  const rank = (m: Map<string, Set<string>>) => [...m.entries()].map(([name, set]) => ({ name, count: set.size })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 7);
  const skillsNow = touched.flatMap((r) => r.facts.skills.map((s) => ({ ...s, customer: r.customer })));
  const checked = skillsNow.filter((s) => s.errors !== null);
  const analysedTouched = touched.filter((r) => r.reached.includes('analysed'));
  const systems = new Map<string, number>();
  for (const r of touched) for (const s of r.facts.servers) if (s.kind === 'demo' && s.system) { const k = s.system.trim(); systems.set(k, (systems.get(k) ?? 0) + 1); }
  const demoed = new Set<string>();
  for (const e of events) if (e.a === 'mcp.call' && inNow(e.t) && e.w && rowById.get(e.w)?.kind === 'real') demoed.add(rowById.get(e.w)!.customerKey);
  const build: Report['build'] = {
    sectors: rank(sectorCount).map(({ name, count }) => ({ name, customers: count })),
    themes: rank(themeCount).map(({ name, count }) => ({ name, processes: count })),
    unsorted: { customers: unsortedCustomers, processes: unsortedProcesses },
    skills: {
      total: skillsNow.length,
      perWorkshop: analysedTouched.length ? skillsNow.length / analysedTouched.length : null,
      cowork: skillsNow.filter(pluginSkill).length,
      studio: skillsNow.filter((s) => s.target === 'copilot-studio').length,
      clean: checked.length ? checked.filter((s) => s.errors === 0).length / checked.length : null,
      planned: touched.reduce((n, r) => n + r.facts.planned.total, 0),
      workiq: touched.reduce((n, r) => n + r.facts.planned.workiq, 0),
      mcp: touched.reduce((n, r) => n + r.facts.planned.mcp, 0),
      recent: skillsNow.filter((s) => s.updatedAt >= since).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5).map((s) => ({ name: s.name, title: s.title, customer: s.customer, at: s.updatedAt })),
    },
    tools: {
      servers: touched.reduce((n, r) => n + r.facts.servers.filter((s) => s.kind === 'demo').length, 0),
      tools: touched.reduce((n, r) => n + r.facts.servers.filter((s) => s.kind === 'demo').reduce((m, s) => m + s.tools, 0), 0),
      views: touched.reduce((n, r) => n + r.facts.servers.reduce((m, s) => m + s.views, 0), 0),
      connected: touched.reduce((n, r) => n + r.facts.servers.filter((s) => s.kind === 'connected').length, 0),
      systems: [...systems.entries()].map(([name, c]) => ({ name, count: c })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 6),
      customersDemoed: demoed.size,
    },
  };

  // ---- what needs a person
  const reviewGroups = groups.filter((g) => g.kind === 'review').sort((a, b) => b.rows.reduce((x, r) => later(x, r.lastActive), '').localeCompare(a.rows.reduce((x, r) => later(x, r.lastActive), '')));
  const pending = reviewGroups.filter((g) => !g.asked).length;
  const unsure = reviewGroups.filter((g) => g.verdict).length;
  const stalled = real.filter((r) => (r.stage === 'analysed' || r.stage === 'refined') && now - Date.parse(r.lastActive) > STALLED_AFTER && now - Date.parse(r.lastActive) < STALLED_UNTIL)
    .sort((a, b) => b.lastActive.localeCompare(a.lastActive));
  const spotlight = [...touched].sort((a, b) => stageIndex(b.stage) - stageIndex(a.stage) || b.lastActive.localeCompare(a.lastActive)).slice(0, 6);

  // ---- the log: by day, by run, by action, the latest, and each person
  const dayList = Array.from({ length: days }, (_, i) => new Date(now - (days - 1 - i) * DAY).toISOString().slice(0, 10));
  const dayMap = new Map<string, DayRow>(dayList.map((day) => [day, { day, real: 0, demo: 0, open: 0, cats: {} }]));
  const actionCount = new Map<string, number>();
  const runMap = new Map<string, { runs: number; ok: number; ms: number[] }>();
  const peopleMap = new Map<string, { name: string; email: string; first: string; last: string; days: Set<string>; counts: Record<string, number>; failures: number; forge: number[] }>();
  for (const e of events) {
    if (!inNow(e.t)) continue;
    const day = dayMap.get(e.t.slice(0, 10));
    const cat = categoryOf(e.a), n = e.k ?? 1;
    if (day) {
      day.cats[cat] = (day.cats[cat] ?? 0) + n;
      if (byPerson(e) && e.w) day[bucketFor(e.w)] += n;
    }
    actionCount.set(e.a, (actionCount.get(e.a) ?? 0) + n);
    if (e.a.startsWith('run.')) {
      const kind = e.a.slice(4), r = runMap.get(kind) ?? { runs: 0, ok: 0, ms: [] };
      r.runs++; if (e.ok) r.ok++; if (e.ms) r.ms.push(e.ms);
      runMap.set(kind, r);
    }
    const known = names.get(e.u);
    if (!byPerson(e) && e.a !== 'visit') {
      const p = peopleMap.get(e.u);
      if (p) p.counts[cat] = (p.counts[cat] ?? 0) + n;
      continue;
    }
    const p = peopleMap.get(e.u) ?? { name: known?.name ?? '', email: known?.email ?? '', first: e.t, last: e.t, days: new Set<string>(), counts: {}, failures: 0, forge: [] };
    p.last = later(p.last, e.t); p.first = p.first < e.t ? p.first : e.t; p.days.add(e.t.slice(0, 10));
    p.counts[cat] = (p.counts[cat] ?? 0) + n;
    if (e.a.startsWith('run.') && e.ok === false) p.failures++;
    if (e.a === 'run.forge' && e.ok && e.ms) p.forge.push(e.ms);
    peopleMap.set(e.u, p);
  }
  const peopleRows: PersonRow[] = [...peopleMap.entries()].map(([u, p]) => {
    const mine = rows.filter((r) => r.owner === u);
    const mineReal = mine.filter((r) => r.kind === 'real');
    return {
      name: p.name, email: p.email, first: p.first, last: p.last, activeDays: p.days.size, counts: p.counts, failures: p.failures,
      real: new Set(mineReal.map((r) => r.customerKey)).size, touched: new Set(touched.filter((r) => r.owner === u).map((r) => r.customerKey)).size, workshops: mine.length,
      stage: mineReal.length ? mineReal.reduce<Stage>((s, r) => (stageIndex(r.stage) > stageIndex(s) ? r.stage : s), 'started') : null,
      forgeMedianMs: median(p.forge),
    };
  }).sort((a, b) => b.last.localeCompare(a.last));
  // Cowork's polling would crowd out what people did.
  const recent: RecentRow[] = events.filter((e) => inNow(e.t) && e.a !== 'visit' && !polling(e)).slice(-60).reverse().map((e) => {
    const row = e.w ? rowById.get(e.w) : undefined;
    const sample = e.w && !row ? samples.get(e.w) : undefined;
    const who = names.get(e.u);
    return { t: e.t, who: who?.name || e.n || '', email: who?.email || e.e, action: e.a, ...(e.d ? { detail: e.d } : {}), ...(e.ok !== undefined ? { ok: e.ok } : {}), ...(e.ms ? { ms: e.ms } : {}), ...(row ? { customer: row.customer, kind: row.kind } : sample ? { customer: sample.customer, kind: 'sample' as const } : {}) };
  });
  const runs: RunRow[] = [...runMap.entries()].map(([kind, r]) => ({ kind, runs: r.runs, ok: r.ok, medianMs: median(r.ms), p90Ms: quantile(r.ms, 0.9) })).sort((a, b) => b.runs - a.runs);
  const actions: ActionRow[] = [...actionCount.entries()].sort((a, b) => b[1] - a[1]).map(([action, c]) => ({ action, count: c, category: categoryOf(action) }));

  const customerRows = groups.map(customerRow).sort((a, b) => b.lastActive.localeCompare(a.lastActive));
  const inputs = rows.map((r) => patternInput(r, registry));
  const inputById = new Map(inputs.map((i) => [i.id, i]));
  const report: Report = {
    generatedAt: new Date(now).toISOString(), days, since, prevSince,
    people: {
      active: { now: peopleNow.size, prev: peoplePrev.size }, building: { now: buildersNow.size, prev: buildersPrev.size },
      newcomers: { now: newNow, prev: newPrev }, total: everyone.size,
      quiet: { people: quietPeople.size, workshops: rows.filter((r) => quietPeople.has(r.owner)).length },
    },
    customers: {
      real: realGroups.length, touched: touchedKeys.size,
      new: { now: realGroups.filter((g) => inNow(firstSeen(g))).length, prev: realGroups.filter((g) => inPrev(firstSeen(g))).length },
      demo: kindCount('demo'), sample: sampleCustomers, review: kindCount('review'),
    },
    workshops: { touched: touched.length, new: { now: real.filter((r) => inNow(r.createdAt)).length, prev: real.filter((r) => inPrev(r.createdAt)).length } },
    windows: [7, 30, 90].map((span) => windowStats(rows, events, rowById, now, span)),
    activity, funnel, value, build,
    attention: { review: { total: reviewGroups.length, pending, items: reviewGroups.slice(0, 8).map(customerRow) }, stalled: stalled.slice(0, 6).map(plain) },
    spotlight: spotlight.map(plain), insights: [],
    workshopRows: [...rows].sort((a, b) => b.lastActive.localeCompare(a.lastActive)).slice(0, 1000).map((r) => {
      const i = inputById.get(r.id);
      return { ...plain(r), ...(i?.theme ? { theme: i.theme } : {}), ...(i?.sector ? { sector: i.sector } : {}) };
    }),
    customerRows: customerRows.slice(0, 1000), peopleRows, daily: dayList.map((d) => dayMap.get(d)!), runs, actions, recent,
    classifier: { pending, unsure, ...(registry.lastRunAt ? { lastRunAt: registry.lastRunAt } : {}) },
    impact: impactOf({ events, rows, rowById, touched, names, activity, now, days, since, prevSince }),
    patterns: patternsOf(inputs),
    commentary: resolveCommentary(commentary ?? null, inputs),
    data: { events: events.length, workshops: rows.length, partitions: new Set(facts.map((f) => f.owner)).size, ...(unreadable ? { unreadable } : {}) },
  };
  report.insights = insightsOf(report, stalled.length);
  return report;
}

const sum = (s: Split) => s.real + s.demo + s.open;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** The few things worth saying about the period, from the numbers alone. Each is an id and its values; the page words them. */
export function insightsOf(r: Report, stalledTotal: number): Insight[] {
  const out: Insight[] = [];
  const a = r.activity;
  const realWork = (s: SplitPair['now']) => s.real;
  if (r.customers.touched > 0) out.push({ id: 'customers', tone: 'good', vars: { count: r.customers.touched, days: r.days, new: r.customers.new.now } });

  const nowReal = ['analyses', 'adjustments', 'uploads', 'skills', 'servers', 'decks', 'handoffs'].reduce((n, id) => n + realWork(a[id as ActivityId].now), 0);
  const prevReal = ['analyses', 'adjustments', 'uploads', 'skills', 'servers', 'decks', 'handoffs'].reduce((n, id) => n + realWork(a[id as ActivityId].prev), 0);
  if (prevReal >= 3 && Math.abs(nowReal - prevReal) / prevReal >= 0.1) {
    const up = nowReal > prevReal;
    out.push({ id: 'momentum', tone: up ? 'good' : 'watch', vars: { percent: Math.round((Math.abs(nowReal - prevReal) / prevReal) * 100), direction: up ? 'up' : 'down', days: r.days } });
  }

  const lead = r.value.currencies[0];
  if (lead) out.push({ id: 'value', tone: 'good', vars: { amount: Math.round(lead.benefit), currency: lead.currency, cases: lead.cases, more: Math.max(0, r.value.currencies.length - 1) } });
  if (a.handoffs.now.real > 0) out.push({ id: 'handoffs', tone: 'good', vars: { count: a.handoffs.now.real, days: r.days } });

  const deepest = r.spotlight.find((w) => w.stage === 'shared') ?? r.spotlight.find((w) => w.stage === 'built');
  if (deepest) out.push({ id: 'deepest', tone: 'info', vars: { customer: deepest.customer, process: deepest.process, stage: deepest.stage } });

  if (a.sessions.now.real > 0) out.push({ id: 'demos', tone: 'good', vars: { sessions: a.sessions.now.real, customers: r.build.tools.customersDemoed, calls: a.calls.now.real } });
  if (r.people.newcomers.now > 0) out.push({ id: 'newcomers', tone: 'good', vars: { count: r.people.newcomers.now, active: r.people.active.now } });

  const theme = r.build.themes[0];
  if (theme && theme.processes > 1) out.push({ id: 'theme', tone: 'info', vars: { theme: theme.name, count: theme.processes } });
  const sector = r.build.sectors[0];
  if (sector && sector.customers > 1) out.push({ id: 'sector', tone: 'info', vars: { sector: sector.name, count: sector.customers } });
  const system = r.build.tools.systems[0];
  if (system && system.count > 1) out.push({ id: 'system', tone: 'info', vars: { system: system.name, count: system.count } });
  if (r.value.grounded !== null && r.value.cases >= 2) out.push({ id: 'grounded', tone: r.value.grounded < 0.4 ? 'watch' : 'info', vars: { percent: Math.round(r.value.grounded * 100) } });

  const analyses = sum(a.analyses.now);
  if (analyses >= 4 && pct(a.analyses.now.demo, analyses) >= 50) out.push({ id: 'demoShare', tone: 'watch', vars: { percent: pct(a.analyses.now.demo, analyses), days: r.days } });
  if (stalledTotal > 0) out.push({ id: 'stalled', tone: 'watch', vars: { count: stalledTotal, days: STALLED_AFTER / DAY } });
  if (r.attention.review.total > 0) out.push({ id: 'review', tone: 'watch', vars: { count: r.attention.review.total } });

  const analyse = r.runs.find((x) => x.kind === 'analyse');
  if (analyse && analyse.runs >= 3) {
    const percent = pct(analyse.ok, analyse.runs);
    out.push({ id: 'reliability', tone: percent >= 90 ? 'good' : 'watch', vars: { percent, minutes: analyse.medianMs ? Math.round(analyse.medianMs / 60_000) : 0 } });
  }
  return out.slice(0, 12);
}
