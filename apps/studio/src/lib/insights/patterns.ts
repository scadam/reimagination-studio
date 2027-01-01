import type { ProblemKind, Redesign } from '../model';
import type { Facts } from './portfolio';
import { STAGES, type Commentary, type CommentaryPattern, type Kind, type PatternRow, type Patterns, type Readiness, type Stage } from './types';

/**
 * Real work grouped by the kind of work, to show leadership what recurs across organisations and what is ready to be packaged for
 * reuse, with what its value cases claim and what its diagnoses found. A pure function of the report's rows: counts, categories,
 * the organisations' and processes' names (which the Usage view already shows), never what a model wrote.
 */
export type PatternInput = {
  id: string;
  customer: string;
  /** Groups the spellings of one organisation. */
  customerKey: string;
  process: string;
  owner: string;
  kind: Kind;
  reached: Stage[];
  stage: Stage;
  lastActive: string;
  sector?: string;
  /** The kind of work, or undefined when the process has not been sorted yet. */
  theme?: string;
  facts: Facts;
};

/** The commentary as stored: the patterns name the workshops they group, so their numbers are always worked out again. */
export type StoredCommentary = Omit<Commentary, 'patterns'> & {
  version: 1;
  patterns: (Pick<CommentaryPattern, 'name' | 'why' | 'reuse' | 'readiness'> & { ids: string[] })[];
};

const median = (xs: number[]) => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const quantile = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))];
const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
const stageRank = (s: Stage) => STAGES.indexOf(s);
const has = (r: PatternInput, s: Stage) => r.reached.includes(s);
/** The `n` commonest of a count, most first, then by name. */
const top = <K extends string>(counts: Map<K, number>, n: number) => [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
const bump = <K>(m: Map<K, number>, k: K, by = 1) => m.set(k, (m.get(k) ?? 0) + by);
const READY_RANK: Record<Readiness, number> = { package: 3, emerging: 2, single: 1 };
/** The workshops listed under a kind of work, furthest along first: enough to drill into through the connector. */
const MAX_ITEMS = 60;

/** A system's short name, what comes before a colon, bracket or dash: "Orbit (OMS): order management" is "Orbit". A long one keeps its first words. */
export function systemName(system: string): string {
  const full = system.replace(/\s+/g, ' ').trim();
  const short = full.split(/\s*(?::|\(|–|—|\||\s-\s)\s*/)[0] || full;
  if (short.length <= 40) return short;
  const words = short.split(' ');
  let out = words[0];
  for (const w of words.slice(1)) { if (`${out} ${w}`.length > 40) break; out = `${out} ${w}`; }
  return out.length <= 40 ? out : short.slice(0, 40);
}

/**
 * Money a year in the currency most of the workshops' cases use: that currency, the median (typical), the highest case (best) and
 * the sum, and how many cases; the median return. Cases in another currency are left out rather than converted.
 */
function typicalValue(rows: PatternInput[]): { currency?: string; median?: number; best?: number; total?: number; cases: number; roi?: number } {
  const money = rows.filter((r) => (r.facts.benefit ?? 0) > 0 && r.facts.currency);
  const byCurrency = new Map<string, PatternInput[]>();
  for (const r of money) byCurrency.set(r.facts.currency!, [...(byCurrency.get(r.facts.currency!) ?? []), r]);
  const [currency, list] = [...byCurrency.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0] ?? [];
  if (!currency || !list) return { cases: 0 };
  const values = list.map((r) => r.facts.benefit!);
  const roi = median(list.map((r) => r.facts.roi).filter(finite));
  return {
    currency, median: median(values), best: Math.max(...values), total: values.reduce((n, v) => n + v, 0), cases: list.length,
    ...(roi !== undefined ? { roi } : {}),
  };
}

/** Whether a set of workshops is built for two or more organisations (package), seen with two or more (emerging), or with one. */
function readinessOf(rows: PatternInput[]): Readiness {
  const customers = new Set(rows.map((r) => r.customerKey)).size;
  const built = new Set(rows.filter((r) => has(r, 'built')).map((r) => r.customerKey)).size;
  return customers >= 2 && built >= 2 ? 'package' : customers >= 2 ? 'emerging' : 'single';
}

function sectorsOf(rows: PatternInput[]): string[] {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.sector || seen.has(`${r.customerKey}|${r.sector}`)) continue;
    seen.add(`${r.customerKey}|${r.sector}`);
    bump(counts, r.sector);
  }
  return top(counts, 3).map(([s]) => s);
}

function kindRow(theme: string, rows: PatternInput[]): PatternRow {
  const problems = new Map<ProblemKind, number>(), redesign = new Map<Redesign, number>(), systems = new Map<string, number>();
  const spelling = new Map<string, string>();
  for (const r of rows) {
    const d = r.facts.diagnosis;
    for (const [k, n] of Object.entries(d?.kinds ?? {}) as [ProblemKind, number][]) if (n > 0) bump(problems, k);
    for (const [m, n] of Object.entries(d?.redesign ?? {}) as [Redesign, number][]) if (n > 0) bump(redesign, m, n);
    const mine = new Set<string>();
    for (const s of r.facts.servers) {
      const name = systemName(s.system);
      const key = name.toLowerCase();
      if (!name || mine.has(key)) continue;
      mine.add(key);
      if (!spelling.has(key)) spelling.set(key, name);
      bump(systems, key);
    }
  }
  const value = typicalValue(rows);
  return {
    theme,
    customers: new Set(rows.map((r) => r.customerKey)).size,
    sectors: sectorsOf(rows),
    people: new Set(rows.map((r) => r.owner)).size,
    workshops: rows.length,
    analysed: rows.filter((r) => has(r, 'analysed')).length,
    built: rows.filter((r) => has(r, 'built')).length,
    shared: rows.filter((r) => has(r, 'shared')).length,
    ...value,
    problems: top(problems, 3).map(([kind, workshops]) => ({ kind, workshops })),
    redesign: top(redesign, 3).map(([move, count]) => ({ move, count })),
    systems: top(systems, 3).map(([key, workshops]) => ({ name: spelling.get(key) ?? key, workshops })),
    skills: rows.reduce((n, r) => n + r.facts.skills.length, 0),
    readiness: readinessOf(rows),
    lastActive: rows.reduce((a, r) => (r.lastActive > a ? r.lastActive : a), ''),
    items: [...rows].sort((a, b) => stageRank(b.stage) - stageRank(a.stage) || b.lastActive.localeCompare(a.lastActive)).slice(0, MAX_ITEMS).map((r) => ({
      id: r.id, customer: r.customer, process: r.process, stage: r.stage,
      ...(r.facts.currency && (r.facts.benefit ?? 0) > 0 ? { currency: r.facts.currency, benefit: r.facts.benefit } : {}),
    })),
  };
}

/** Real work so far by kind of work, with its value cases and its diagnoses. Work for demo, sample and undecided organisations is left out. */
export function patternsOf(all: PatternInput[]): Patterns {
  const real = all.filter((r) => r.kind === 'real');
  const analysed = real.filter((r) => has(r, 'analysed'));

  const byTheme = new Map<string, PatternInput[]>();
  for (const r of real) byTheme.set(r.theme ?? '', [...(byTheme.get(r.theme ?? '') ?? []), r]);
  const kinds = [...byTheme.entries()].map(([theme, rows]) => kindRow(theme, rows)).sort((a, b) =>
    Number(!a.theme) - Number(!b.theme) || READY_RANK[b.readiness] - READY_RANK[a.readiness] || b.customers - a.customers || b.workshops - a.workshops || a.theme.localeCompare(b.theme));
  const sorted = kinds.filter((k) => k.theme);

  // The cases of the real analysed workshops.
  const cases = analysed.filter((r) => r.facts.currency !== undefined);
  const money = cases.filter((r) => (r.facts.benefit ?? 0) > 0 && r.facts.currency);
  const byCurrency = new Map<string, PatternInput[]>();
  for (const r of money) byCurrency.set(r.facts.currency!, [...(byCurrency.get(r.facts.currency!) ?? []), r]);
  const sum = (pick: (r: PatternInput) => number) => cases.reduce((n, r) => n + pick(r), 0);

  // What their diagnoses found.
  const diagnosed = analysed.filter((r) => r.facts.diagnosis);
  const kindWorkshops = new Map<ProblemKind, number>(), kindProblems = new Map<ProblemKind, number>(), moves = new Map<Redesign, number>();
  for (const r of diagnosed) {
    const d = r.facts.diagnosis!;
    for (const [k, n] of Object.entries(d.kinds) as [ProblemKind, number][]) if (n > 0) { bump(kindWorkshops, k); bump(kindProblems, k, n); }
    for (const [m, n] of Object.entries(d.redesign) as [Redesign, number][]) if (n > 0) bump(moves, m, n);
  }

  return {
    scope: {
      workshops: real.length, analysed: analysed.length,
      customers: new Set(real.map((r) => r.customerKey)).size, people: new Set(real.map((r) => r.owner)).size,
      kinds: sorted.length, recurring: sorted.filter((k) => k.customers >= 2).length, ready: sorted.filter((k) => k.readiness === 'package').length,
    },
    kinds,
    value: {
      cases: cases.length, withMoney: money.length,
      outcomes: { cash: sum((r) => r.facts.outcomes?.cash ?? 0), value: sum((r) => r.facts.outcomes?.value ?? 0), kpi: sum((r) => r.facts.outcomes?.kpi ?? 0) },
      sized: sum((r) => r.facts.outcomes?.sized ?? 0), explained: sum((r) => r.facts.outcomes?.explained ?? 0),
      apps: cases.filter((r) => r.facts.app).length,
      currencies: [...byCurrency.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([currency, list]) => {
        const values = list.map((r) => r.facts.benefit!);
        return {
          currency, cases: list.length, median: median(values)!, low: quantile(values, 0.25), high: quantile(values, 0.75),
          roi: median(list.map((r) => r.facts.roi).filter(finite)) ?? null,
          payback: median(list.map((r) => r.facts.payback).filter(finite)) ?? null,
        };
      }),
    },
    diagnosis: {
      workshops: diagnosed.length,
      problems: diagnosed.reduce((n, r) => n + r.facts.diagnosis!.problems, 0),
      kinds: [...kindWorkshops.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([kind, workshops]) => ({ kind, workshops, problems: kindProblems.get(kind) ?? 0 })),
      redesign: top(moves, 6).map(([move, count]) => ({ move, count })),
      firm: diagnosed.reduce((n, r) => n + r.facts.diagnosis!.firm, 0),
      open: diagnosed.reduce((n, r) => n + r.facts.diagnosis!.open, 0),
      controls: diagnosed.filter((r) => r.facts.diagnosis!.controls > 0).length,
      human: diagnosed.reduce((n, r) => n + r.facts.diagnosis!.human, 0),
    },
  };
}

/**
 * The stored commentary with each pattern's numbers and readiness worked out from the workshops it groups, as they are now, by the
 * same rule as the kinds of work: a workshop that is gone or no longer real is left out, and a pattern left with none is dropped.
 * The model's words are kept as written.
 */
export function resolveCommentary(stored: StoredCommentary | null, all: PatternInput[]): Commentary | null {
  if (!stored) return null;
  const real = new Map(all.filter((r) => r.kind === 'real').map((r) => [r.id, r]));
  const patterns: CommentaryPattern[] = [];
  for (const p of stored.patterns) {
    const rows = p.ids.map((id) => real.get(id)).filter((r): r is PatternInput => Boolean(r));
    if (!rows.length) continue;
    const value = typicalValue(rows);
    const ready = readinessOf(rows);
    patterns.push({
      name: p.name, why: p.why, reuse: p.reuse, readiness: ready === 'single' ? 'watch' : ready, workshops: rows.length,
      customers: new Set(rows.map((r) => r.customerKey)).size, sectors: sectorsOf(rows),
      built: rows.filter((r) => has(r, 'built')).length, shared: rows.filter((r) => has(r, 'shared')).length,
      ...(value.currency && value.median !== undefined ? { currency: value.currency, median: value.median, best: value.best, total: value.total, cases: value.cases } : {}),
      workshopIds: rows.map((r) => r.id),
    });
  }
  const { version: _version, patterns: _patterns, ...rest } = stored;
  return { ...rest, patterns };
}
