import { routingNow, type Routing, type ServerRef, type ServerView, type SkillRef, type SkillSuggestion, type ToolNeed, type Workshop } from './model';

/*
 * Analysis re-proposes skills and systems with fresh ids each run. These helpers keep forged skills and built
 * servers attached to the suggestion or system they came from, by id first and then by name.
 */

const SUFFIXES = ['ings', 'ing', 'ions', 'ion', 'ed', 'es', 'er', 's', 'e'];
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'skill', 'agent', 'demo']);

function stem(word: string): string {
  let w = word;
  for (let pass = 0; pass < 2; pass++) {
    const suffix = SUFFIXES.find((s) => w.length - s.length >= 4 && w.endsWith(s));
    if (!suffix) break;
    w = w.slice(0, -suffix.length);
  }
  return w;
}

/** Content words of a name or title; parentheticals such as "(Argus)" are ignored. */
export function words(...texts: (string | undefined)[]): Set<string> {
  return new Set(texts.join(' ').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem));
}

/** How much two sets of words share, from 0 to 1: the words in both over the words in either. */
export function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / (a.size + b.size - shared);
}

const jaccard = (a: string[], b: string[]) => similarity(new Set(a), new Set(b));

/** Greedy one-to-one pairing by score; pairs below the threshold are left unmatched. */
function pair<A, B>(as: A[], bs: B[], score: (a: A, b: B) => number, threshold = 0.6): [A, B][] {
  const candidates: { a: A; b: B; s: number }[] = [];
  for (const a of as) for (const b of bs) { const s = score(a, b); if (s >= threshold) candidates.push({ a, b, s }); }
  candidates.sort((x, y) => y.s - x.s);
  const usedA = new Set<A>();
  const usedB = new Set<B>();
  const out: [A, B][] = [];
  for (const c of candidates) {
    if (usedA.has(c.a) || usedB.has(c.b)) continue;
    usedA.add(c.a); usedB.add(c.b); out.push([c.a, c.b]);
  }
  return out;
}

const lead = (name: string) => stem(name.toLowerCase().split(/[^a-z0-9]+/).find((w) => w.length > 2 && !STOP.has(w)) ?? '');
const key = (s: string) => [...words(s)].sort().join(' ');

/**
 * Same name or title, or close wording with compatible leading words: "draft-paper" never matches "review-paper"
 * however much else they share. A missed link only means "Forge" instead of "Forge again".
 */
function skillScore(a: { name: string; title: string }, b: { name: string; title: string }): number {
  if (a.name === b.name || (key(a.title) && key(a.title) === key(b.title))) return 1;
  const wa = words(a.name.replace(/-/g, ' '), a.title);
  const wb = words(b.name.replace(/-/g, ' '), b.title);
  const la = lead(a.name);
  const lb = lead(b.name);
  if (la && lb && (!wb.has(la) || !wa.has(lb))) return 0;
  return similarity(wa, wb);
}

/** Same system name, or a shared system word plus the tools mostly in common. */
function systemScore(systemA: string, systemB: string, toolsA: string[], toolsB: string[]): number {
  if (key(systemA) && key(systemA) === key(systemB)) return 1;
  const system = similarity(words(systemA), words(systemB));
  return system ? (system + jaccard(toolsA, toolsB)) / 2 : 0;
}

const needScore = (a: ToolNeed, b: ToolNeed) => systemScore(a.system, b.system, a.tools.map((t) => t.name), b.tools.map((t) => t.name));

/** Gives re-proposed items the id of the previous item they continue. */
export function carryIds<T extends { id: string }>(next: T[], previous: T[], score: (a: T, b: T) => number): T[] {
  const carried = new Map(pair(next, previous, score).map(([n, p]) => [n, p.id]));
  return next.map((item) => (carried.has(item) ? { ...item, id: carried.get(item)! } : item));
}

/** Re-proposed skill suggestions with the ids of those they continue, so that forged skills stay linked to them. */
export const carrySuggestionIds = (next: SkillSuggestion[], previous: SkillSuggestion[]) => carryIds(next, previous, skillScore);
/** Re-proposed tool needs with the ids of those they continue, so that built servers stay linked to them. */
export const carryNeedIds = (next: ToolNeed[], previous: ToolNeed[]) => carryIds(next, previous, needScore);

/**
 * Where a re-proposed plan runs: the analysis decides, unless the seller chose another place (Skills → Where it runs, which keeps the
 * analysis's choice in `recommended`). Their choice stays, with the new recommendation beside it while the two differ.
 */
function routed(next: SkillSuggestion, before: SkillSuggestion | undefined, routing: Routing = next.routing): SkillSuggestion {
  const out = { ...next, routing };
  delete out.recommended;
  if (!before?.recommended) return out;
  out.routing = before.routing;
  if (routingNow(routing) !== routingNow(before.routing)) out.recommended = routing;
  return out;
}

/**
 * A new analysis's skills with the person's own kept first. Each skill the person defined keeps its id, name, title,
 * routing and words, and takes the analysis's detail when the analysis returned it (by name, else by close wording);
 * one the analysis left out stays, marked as not fitted. The analysis's other skills carry ids as before. Where the seller
 * chose to run a skill stays as they chose it.
 */
export function mergeSuggestions(next: SkillSuggestion[], previous: SkillSuggestion[], at: string): SkillSuggestion[] {
  const mine = previous.filter((s) => s.origin === 'person');
  const matched = new Map<SkillSuggestion, SkillSuggestion>();
  const used = new Set<SkillSuggestion>();
  for (const p of mine) {
    const n = next.find((x) => !used.has(x) && x.name === p.name);
    if (n) { matched.set(p, n); used.add(n); }
  }
  for (const [p, n] of pair(mine.filter((p) => !matched.has(p)), next.filter((n) => !used.has(n)), skillScore)) { matched.set(p, n); used.add(n); }
  const kept = mine.map((p): SkillSuggestion => {
    const n = matched.get(p);
    if (!n) {
      // Left out of this analysis, so it is not in its to-be process or case: shown as not yet fitted.
      const unfitted = { ...p };
      delete unfitted.fittedAt;
      return unfitted;
    }
    // The analysis decides where it runs, except that a person's skill is always a skill (never "licence" or "person").
    const routing = n.routing === 'licence' || n.routing === 'person' ? p.routing : n.routing;
    return {
      ...routed(n, p, routing), id: p.id, name: p.name, title: p.title, origin: 'person',
      ...(p.brief ? { brief: p.brief } : {}), ...(p.files?.length ? { files: p.files } : {}), fittedAt: at,
    };
  });
  const before = new Map(previous.map((s) => [s.id, s]));
  const theirs = carrySuggestionIds(next.filter((n) => !used.has(n)), previous.filter((s) => s.origin !== 'person'));
  return [...kept, ...theirs.map((n) => routed(n, before.get(n.id)))];
}

/** The files attached to a described skill that are still in the evidence, in the order they were attached. */
export function attachedFiles(s: Pick<SkillSuggestion, 'files'> | undefined, evidence: Workshop['evidence']): Workshop['evidence'] {
  if (!s?.files?.length) return [];
  const byId = new Map(evidence.map((e) => [e.id, e]));
  return s.files.map((id) => byId.get(id)).filter((e): e is Workshop['evidence'][number] => Boolean(e));
}

/** The forged skill for each suggestion: the latest skill linked by id, otherwise the closest by name. */
export function forgedBySuggestion(suggestions: SkillSuggestion[], skills: SkillRef[]): Map<string, SkillRef> {
  const ids = new Set(suggestions.map((s) => s.id));
  const out = new Map<string, SkillRef>();
  for (const k of [...skills].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))) if (k.suggestionId && ids.has(k.suggestionId)) out.set(k.suggestionId, k);
  const linked = new Set(out.values());
  const loose = skills.filter((k) => !linked.has(k) && !(k.suggestionId && ids.has(k.suggestionId)));
  for (const [s, k] of pair(suggestions.filter((s) => !out.has(s.id)), loose, skillScore)) out.set(s.id, k);
  return out;
}

/** Recommending a different host does not rewrite an existing package. */
export const routeChanged = (s: SkillSuggestion, k: SkillRef) =>
  !(s.routing === 'copilot-studio' && k.target === 'copilot-studio') && routingNow(s.routing) !== (k.target ?? 'cowork');

export function buildStatus(w: Pick<Workshop, 'suggestions' | 'skills'>) {
  const made = forgedBySuggestion(w.suggestions, w.skills);
  const missing = w.suggestions.filter((s) => s.routing !== 'cmr' && !made.has(s.id));
  const changed = w.suggestions.filter((s) => {
    const k = made.get(s.id);
    return k && routeChanged(s, k);
  });
  const errors = w.skills.filter((k) => k.check?.errors);
  return { made, missing, changed, errors, complete: !missing.length && !changed.length && !errors.length &&
    (w.skills.length > 0 || w.suggestions.some((s) => s.routing === 'cmr')) };
}

/**
 * The built server for each tool need: linked by id, otherwise the closest demo server by system name or tools, otherwise a connected
 * server that has the tools the need names (a real system has many more tools than one plan uses, so it is matched on coverage).
 */
export function serverByNeed(needs: ToolNeed[], servers: ServerRef[]): Map<string, ServerRef> {
  const ids = new Set(needs.map((n) => n.id));
  const out = new Map<string, ServerRef>();
  for (const s of servers) if (s.needId && ids.has(s.needId)) out.set(s.needId, s);
  const free = (kind: ServerRef['kind']) => servers.filter((s) => s.kind === kind && !(s.needId && ids.has(s.needId)) && ![...out.values()].includes(s));
  const score = (n: ToolNeed, s: ServerRef) => systemScore(n.system, s.system ?? s.name, n.tools.map((t) => t.name), s.toolNames);
  for (const [n, s] of pair(needs.filter((n) => !out.has(n.id)), free('demo'), score)) out.set(n.id, s);
  const covers = (n: ToolNeed, s: ServerRef) => {
    const names = new Set(s.toolNames);
    const covered = n.tools.length ? n.tools.filter((t) => names.has(t.name)).length / n.tools.length : 0;
    const sameSystem = Boolean(key(n.system)) && key(n.system) === key(s.system ?? s.name);
    return covered >= 0.6 ? covered : sameSystem ? 1 : 0;
  };
  for (const [n, s] of pair(needs.filter((n) => !out.has(n.id)), free('connected'), covers)) out.set(n.id, s);
  return out;
}

/** A server a forged skill should use: whether the skill calls none of its tools, and the views made for the skill that it never opens. */
export type Unwired = { server: ServerRef; unused: boolean; views: ServerView[] };

/**
 * Servers a forged skill should use but does not: the systems its job needs whose tools it never calls (usually built
 * after it was forged), and views designed for it that it never opens (usually added by a later tune).
 */
export function unwiredServers(w: Pick<Workshop, 'suggestions' | 'skills' | 'toolNeeds' | 'servers'>, skill: SkillRef, text: string): Unwired[] {
  const suggestion = w.suggestions.find((s) => forgedBySuggestion(w.suggestions, w.skills).get(s.id)?.id === skill.id);
  if (!suggestion) return [];
  const wanted = new Set([...suggestion.tools, ...suggestion.steps.map((x) => x.tool ?? '')].filter(Boolean));
  const built = serverByNeed(w.toolNeeds, w.servers);
  const relevant = new Set([
    ...w.toolNeeds.filter((n) => n.tools.some((t) => wanted.has(t.name))).map((n) => built.get(n.id)),
    ...w.servers.filter((s) => s.toolNames.some((t) => wanted.has(t)) || s.views?.some((v) => v.skill === suggestion.name)),
  ].filter((s): s is ServerRef => Boolean(s?.toolNames.length)));
  const calls = (name: string) => new RegExp(`\\b${name.replace(/[^a-z0-9_]/gi, '')}\\b`).test(text);
  return [...relevant].map((server) => ({
    server,
    unused: !server.toolNames.some(calls),
    views: (server.views ?? []).filter((v) => v.skill === suggestion.name && v.tool && !calls(v.tool)),
  })).filter((u) => u.unused || u.views.length);
}

/** The refine instruction that wires those servers and views into the skill. */
export function wireInInstruction(list: Unwired[]): string {
  const parts = list.map(({ server, unused, views }) => [
    unused ? `${server.name} now provides ${server.toolNames.map((t) => `\`${t}\``).join(', ')}` : '',
    views.length ? `${server.name} has views for this skill: ${views.map((v) => `"${v.title}" (${v.purpose}${v.moment ? `, ${v.moment}` : ''}) opened by \`${v.tool}\``).join('; ')}` : '',
  ].filter(Boolean).join('. '));
  return `Wire in ${list.map((u) => u.server.name).join(' and ')}. ${parts.join('. ')}. Update the steps that read this system's data from exports or files to call these tools, and call each view's tool at its moment exactly as the Tools section describes (a review view commits the writes itself, so wait for its summary). Keep the export as the fallback when the connector is not attached, name the connector in Sources and Before you start, and keep everything else unchanged.`;
}
