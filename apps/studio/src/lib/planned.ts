import { newId, NotFound, updateWorkshop } from './data';
import type { User } from './identity/session';
import { forgedBySuggestion } from './links';
import { routingNow, type Diagram, type PlanTarget, type SkillSuggestion, type Workshop } from './model';
import { fitText } from './text-fit';

/*
 * Skills a person describes on the Skills tab become planned skills: suggestions with origin "person". They are the
 * person's intent, like an answered question, and never evidence: analysis fits them into the to-be process, tools and
 * case without dropping or renaming them, and what the forge writes for them is never read back into an analysis.
 */

/** The longest a person's description of a skill may be, in characters; anything beyond it is cut off. */
export const BRIEF_LIMIT = 4000;

const LEAD_IN = /^(?:please\s+)?(?:(?:i|we)\s+(?:want|need|would like)\s+)?(?:to\s+)?(?:(?:create|build|make|add|write)\s+)?(?:a|an)?\s*(?:new\s+)?(?:skill|agent)\s+(?:that|to|which|for)\s+/i;
const FILLER = new Set(['a', 'an', 'the', 'skill', 'agent', 'that', 'which', 'to', 'for', 'of', 'and', 'with', 'in', 'on', 'it', 'its', 'i', 'we', 'me', 'us', 'our', 'my', 'please', 'want', 'need', 'should', 'will', 'can', 'would', 'like', 'create', 'creates', 'build', 'make', 'makes', 'new']);

/** A working title from the first sentence of the person's words, whole when it is short and else its leading phrase; the first forge gives the skill its real name. */
export function workingTitle(brief: string): string {
  const first = brief.trim().split(/[.!?](?=\s|$)|[。！？\n]/)[0].trim() || brief.trim();
  const plain = first.replace(LEAD_IN, '').trim() || first;
  const title = plain.charAt(0).toUpperCase() + plain.slice(1);
  return title.length <= 60 ? title : leadingPhrase(title, 60);
}

/** A long title shortened before a joining word ("across", "before", "and"…) so it reads as a whole phrase; at a clause or word otherwise. */
function leadingPhrase(title: string, max: number): string {
  const words = title.split(' ');
  let best = '';
  for (let i = 2; i < words.length; i++) {
    const head = words.slice(0, i).join(' ');
    if (head.length > max) break;
    if (/^(and|or|but|so|then|before|after|while|when|which|that|to|for|with|by|in|on|at|across|from|into|using|via)$/i.test(words[i])) best = head;
  }
  return best.replace(/[\s,;:–—-]+$/u, '') || fitText(title, max, max);
}

/** A kebab-case name from the person's words, unique among the workshop's skills. */
export function workingName(brief: string, taken: Set<string>): string {
  const words = brief.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !FILLER.has(w));
  const base = words.slice(0, 4).join('-').slice(0, 48).replace(/-+$/, '') || 'planned-skill';
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
  return name;
}

const takenNames = (w: Pick<Workshop, 'suggestions' | 'skills'>) => new Set([...w.suggestions.map((s) => s.name), ...w.skills.map((k) => k.name)]);

/** The most files one description can attach. */
export const BRIEF_FILES = 20;

/** A skill the person described, with the evidence files their words refer to (those still in the workshop, each once). */
export function plannedSkill(brief: string, w: Pick<Workshop, 'suggestions' | 'skills'> & Partial<Pick<Workshop, 'evidence'>>, files: string[] = []): SkillSuggestion {
  const words = brief.trim().slice(0, BRIEF_LIMIT);
  const title = workingTitle(words);
  const known = new Set((w.evidence ?? []).map((e) => e.id));
  const attached = [...new Set(files)].filter((id) => known.has(id)).slice(0, BRIEF_FILES);
  return {
    id: newId('s_'), name: workingName(title, takenNames(w)), title, job: words, routing: 'cowork',
    triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [], origin: 'person', brief: words,
    ...(attached.length ? { files: attached } : {}),
  };
}

/**
 * Give a planned skill the name and title its forged skill chose, and carry the rename into the to-be process and the
 * views designed for it. A name another skill already uses is left as it was.
 */
export function renamePlanned(w: Workshop, id: string, name: string, title: string): void {
  const s = w.suggestions.find((x) => x.id === id && x.origin === 'person');
  if (!s) return;
  const nextName = name && name !== s.name && !w.suggestions.some((x) => x !== s && x.name === name) ? name : s.name;
  const nextTitle = title.trim() || s.title;
  if (nextName === s.name && nextTitle === s.title) return;
  for (const n of w.toBe?.nodes ?? []) if (n.skill === s.name) n.skill = nextName;
  for (const l of w.toBe?.lanes ?? []) if (l.kind === 'skill' && l.label === s.title) l.label = nextTitle;
  for (const server of w.servers) for (const v of server.views ?? []) if (v.skill === s.name) v.skill = nextName;
  s.name = nextName;
  s.title = nextTitle;
}

/** The to-be process without one skill's lane and steps; the work either side is joined up again. */
export function withoutSkill(d: Diagram, skill: Pick<SkillSuggestion, 'name' | 'title'>): Diagram {
  const lanes = new Set(d.lanes.filter((l) => l.kind === 'skill' && l.label === skill.title).map((l) => l.id));
  const gone = new Set(d.nodes.filter((n) => n.skill === skill.name || lanes.has(n.lane)).map((n) => n.id));
  if (!gone.size && !lanes.size) return d;
  const out = new Map<string, string[]>();
  for (const e of d.edges) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  // Where a kept step led into the removed ones, it now leads to whatever kept step they led to.
  const beyond = (start: string) => {
    const found = new Set<string>();
    const seen = new Set<string>();
    const walk = (id: string) => {
      for (const to of out.get(id) ?? []) {
        if (seen.has(to)) continue;
        seen.add(to);
        if (gone.has(to)) walk(to); else found.add(to);
      }
    };
    walk(start);
    return found;
  };
  const edges = d.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to));
  const has = new Set(edges.map((e) => `${e.from}>${e.to}`));
  let n = 0;
  for (const e of d.edges) {
    if (gone.has(e.from) || !gone.has(e.to)) continue;
    for (const to of beyond(e.from)) {
      if (to === e.from || has.has(`${e.from}>${to}`)) continue;
      has.add(`${e.from}>${to}`);
      edges.push({ id: `eb${++n}`, from: e.from, to });
    }
  }
  const nodes = d.nodes.filter((x) => !gone.has(x.id));
  const used = new Set(nodes.map((x) => x.lane));
  return { ...d, lanes: d.lanes.filter((l) => !lanes.has(l.id) && used.has(l.id)), nodes, edges };
}

/**
 * Skills forged from a description before descriptions became planned skills: they have no suggestion, so they were
 * missing from the plan, the deck and the case. Each becomes a planned skill linked to its forged skill.
 */
export function adoptLooseSkills(w: Workshop): SkillSuggestion[] {
  const linked = new Set(forgedBySuggestion(w.suggestions, w.skills).values());
  const adopted: SkillSuggestion[] = [];
  for (const k of w.skills) {
    if (k.suggestionId || linked.has(k)) continue;
    const words = (k.summary || k.title).slice(0, BRIEF_LIMIT);
    const s: SkillSuggestion = {
      id: newId('s_'), name: k.name, title: k.title, job: words, routing: 'cowork',
      triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [], origin: 'person', brief: words,
    };
    k.suggestionId = s.id;
    adopted.push(s);
  }
  w.suggestions = [...adopted, ...w.suggestions];
  return adopted;
}

/** Add a skill the person described to the plan, at the top of the list, with the evidence files they attached to it. */
export async function planSkill(user: User, workshopId: string, brief: string, files: string[] = []): Promise<SkillSuggestion> {
  return updateWorkshop(user, workshopId, (w) => {
    const s = plannedSkill(brief, w, files);
    delete w.qualification;
    w.suggestions = [s, ...w.suggestions];
    return s;
  });
}

/**
 * Where a planned skill runs, as the seller chose it (Skills → Where it runs): a Cowork skill, an Autopilot, an app on Copilot Managed
 * Runtime or an Office app skill. The analysis's own choice is kept in `recommended` while the two differ, so that analysing again keeps
 * the seller's choice; choosing the recommendation again clears it.
 */
export function routeTo(s: SkillSuggestion, routing: PlanTarget): void {
  const recommended = s.recommended ?? s.routing;
  s.routing = routing;
  if (routingNow(recommended) === routing) delete s.recommended;
  else s.recommended = recommended;
}

/** Saves where a planned skill runs, as the seller chose it (see routeTo). */
export async function setRouting(user: User, workshopId: string, id: string, routing: PlanTarget): Promise<SkillSuggestion> {
  return updateWorkshop(user, workshopId, (w) => {
    const s = w.suggestions.find((x) => x.id === id);
    if (!s) throw new NotFound('Skill not found.');
    routeTo(s, routing);
    return s;
  });
}

/**
 * Another part of the work the analysis offered for a skill (one of its alternatives), planned as a skill of the person's own: its
 * title and job as the analysis wrote them, run where the skill it came from runs, placed just below that skill. An alternative already
 * planned is not planned twice.
 */
export function plannedAlternative(w: Pick<Workshop, 'suggestions' | 'skills'>, fromId: string, index: number): { suggestion: SkillSuggestion; added: boolean } {
  const from = w.suggestions.find((x) => x.id === fromId);
  const alt = from?.alternatives?.[index];
  if (!from || !alt) throw new NotFound('Skill not found.');
  const same = w.suggestions.find((x) => x.title.trim().toLowerCase() === alt.title.trim().toLowerCase());
  if (same) return { suggestion: same, added: false };
  const words = `${alt.title.trim()}. ${alt.job.trim()}`.slice(0, BRIEF_LIMIT);
  const suggestion: SkillSuggestion = {
    ...plannedSkill(words, w), name: workingName(alt.title, takenNames(w)), title: alt.title.trim(), job: alt.job.trim(), routing: routingNow(from.routing),
    ...(alt.why?.trim() ? { why: alt.why.trim() } : {}),
  };
  return { suggestion, added: true };
}

/** Plans another part of the work the analysis offered for a skill as a new skill, below it (see plannedAlternative). */
export async function planAlternative(user: User, workshopId: string, fromId: string, index: number): Promise<SkillSuggestion> {
  return updateWorkshop(user, workshopId, (w) => {
    const { suggestion, added } = plannedAlternative(w, fromId, index);
    if (added) {
      const at = w.suggestions.findIndex((x) => x.id === fromId);
      w.suggestions = [...w.suggestions.slice(0, at + 1), suggestion, ...w.suggestions.slice(at + 1)];
    }
    return suggestion;
  });
}

/** Take a skill the person described out of the plan and the to-be process (its forged skill, if any, is kept). */
export async function removePlanned(user: User, workshopId: string, id: string): Promise<void> {
  await updateWorkshop(user, workshopId, (w) => {
    const s = w.suggestions.find((x) => x.id === id && x.origin === 'person');
    if (!s) throw new NotFound('Skill not found.');
    if (w.toBe) w.toBe = withoutSkill(w.toBe, s);
    w.suggestions = w.suggestions.filter((x) => x !== s);
  });
}
