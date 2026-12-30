/** Small text helpers for the scripted runs: they build plain British sentences from what a workshop holds. */

const FILLER = new Set(['a', 'an', 'the', 'for', 'of', 'to', 'and', 'or', 'in', 'on', 'at', 'by', 'with', 'from', 'new', 'per', 'as', 'into']);

/** "Café" as "Cafe": the text with its accents taken off, for names and identifiers. */
export const ascii = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
/** The text on one line: each run of white space as one space, none at either end. */
export const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
/** "due diligence pack" as "Due diligence pack". */
export const upperFirst = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/** Sentence case only: "Third-party risk analyst" reads mid-sentence in lower case, while "Bid Manager" and "DDQ writers" stay as typed. */
export const lowerFirst = (s: string) => (/^[A-Z][^A-Z]*$/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** One sentence: capitalised, with a full stop unless it ends with other punctuation. */
export function sentence(s: string): string {
  const t = clean(s).replace(/[\s,;:]+$/, '');
  return t ? `${upperFirst(t)}${/[.!?…]$/.test(t) ? '' : '.'}` : '';
}

/** At most `max` characters, cut at the end of a sentence or a word, never mid-word and never with a dangling "and". */
export function fit(text: string, max: number): string {
  const s = clean(text);
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '));
  if (stop >= max * 0.6) return cut.slice(0, stop + 1);
  const space = cut.lastIndexOf(' ');
  let base = space > max * 0.5 ? cut.slice(0, space) : cut;
  for (let i = 0; i < 2; i++) base = base.replace(/[\s,;:–—-]+$/, '').replace(/\s+(?:and|or|of|the|a|an|to|for|with|in|on|by|from)$/i, '');
  return base.replace(/[\s,;:–—-]+$/, '');
}

/** "a", "a and b", "a, b and c". */
export function listText(items: string[], and = 'and'): string {
  const list = items.filter(Boolean);
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${and} ${list[list.length - 1]}`;
}

/** A kebab-case name from the first words of a phrase, without leading or trailing filler ("for", "the"). */
export function kebab(text: string, words = 5, fallback = 'task-assistant'): string {
  const parts = ascii(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  while (parts.length && FILLER.has(parts[0])) parts.shift();
  const taken = parts.slice(0, words);
  while (taken.length > 1 && FILLER.has(taken[taken.length - 1])) taken.pop();
  return taken.join('-').slice(0, 64).replace(/-+$/, '') || fallback;
}

/** A snake_case name of at most 64 characters, for tools and fields: "At-risk orders" as "at_risk_orders". */
export const snake = (text: string) => ascii(text).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64);
/** "tender-response-drafter" as "Tender response drafter". */
export const titleOf = (name: string) => upperFirst(name.replace(/[-_]+/g, ' ').trim());

/** "order" as "orders", "process" as "processes", "query" as "queries", "analysis" as "analyses"; "orders" stays as it is. */
export function plural(word: string): string {
  if (/(ss|us|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  if (/is$/i.test(word)) return `${word.slice(0, -2)}es`;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  return /s$/i.test(word) ? word : `${word}s`;
}

/** "orders" as "order", "batches" as "batch", "queries" as "query"; "process", "status" and "analysis" stay as they are. */
export function singular(word: string): string {
  if (/(ss|us|is)$/i.test(word)) return word;
  if (/ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  if (/(ses|xes|zes|ches|shes)$/i.test(word)) return word.slice(0, -2);
  return /s$/i.test(word) ? word.slice(0, -1) : word;
}

const STRESSED_END = /^(?:submit|commit|permit|admit|omit|refer|defer|transfer|prefer|regret|occur|equip)$/i;

/** "approve" as "Approved"; British spelling, so "cancel" is "Cancelled" and "stop" is "Stopped". */
export function past(verb: string): string {
  const v = upperFirst(verb);
  if (/e$/i.test(v)) return `${v}d`;
  if (/[^aeiou]y$/i.test(v)) return `${v.slice(0, -1)}ied`;
  if (/ed$/i.test(v)) return v;
  const doubled = /[^aeiou][aeiou]l$/i.test(v) || /^[^aeiou]*[aeiou][^aeiouwxy]$/i.test(v) || STRESSED_END.test(v);
  return doubled ? `${v}${v.slice(-1)}ed` : `${v}ed`;
}

/** "draft" as "drafts". */
export function third(verb: string): string {
  if (/(s|x|z|ch|sh)$/i.test(verb)) return `${verb}es`;
  if (/[^aeiou]y$/i.test(verb)) return `${verb.slice(0, -1)}ies`;
  return `${verb}s`;
}

/** "a, b and c" with "the" before each name that has no article of its own: "the supplier record and the checklist". */
const DETERMINER = /^(?:the|a|an|your|our|their|its|any|all|each|every|this|that|these|those)\b/i;
export const theList = (items: string[]) => listText(items.map((s) => (DETERMINER.test(s) ? s : `the ${lowerFirst(s)}`)));

/** The sentences of a text, without markdown marks and list bullets. */
export function sentencesOf(text: string): string[] {
  return text.replace(/[*_`#>|]+/g, ' ').split(/(?<=[.!?])\s+|\n+/).map((s) => clean(s.replace(/^[-•\d.)\s]+/, ''))).filter(Boolean);
}
