import { readFileSync } from 'node:fs';
import { repoPath } from '../env';
import type { LibraryCatalog, LibrarySkill } from './types';

/**
 * How the library's gallery (aka.ms/cowork-scenario-library) groups the skills: its industries, each with its emoji and what the field
 * sees there, and its eight business functions, each with its emoji. The catalogue names a skill's industry and its own function
 * ("Finance (FP&A)") but not the gallery's function group, so the Studio keeps the gallery's groups (config/scenario-library/gallery.json,
 * taken from the gallery's page by scripts/library-refresh.mts) and places a skill the gallery has not grouped yet, such as one promoted
 * from the Studio since, by the words of its function.
 */

/** An industry as the gallery shows it: its ID, name, emoji and what the field sees in it. */
export type GalleryIndustry = { id: string; name: string; emoji: string; see: string };
/** One of the gallery's business functions: its ID, name and emoji. */
export type GalleryFunction = { id: string; name: string; emoji: string };
/** The gallery's industries and functions in its order, and the function each skill it shows belongs to. */
export type Gallery = { industries: GalleryIndustry[]; functions: GalleryFunction[]; skills: Record<string, string> };

/** The emoji an industry the gallery does not list yet is shown with. */
const OTHER_INDUSTRY = '🏢';

let kept: Gallery | undefined;

/** The gallery's groups as the Studio ships them, read once. */
export function gallery(): Gallery {
  kept ??= JSON.parse(readFileSync(repoPath('config', 'scenario-library', 'gallery.json'), 'utf8')) as Gallery;
  return kept;
}

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** An industry by its name in the catalogue (or its ID); one the gallery does not list yet gets an ID from its name and a plain emoji. */
export function industryOf(name: string): GalleryIndustry {
  const want = name.trim().toLowerCase();
  const known = gallery().industries.find((i) => i.name.toLowerCase() === want || i.id === want);
  return known ?? { id: slug(name) || 'other', name: name.trim() || 'Other', emoji: OTHER_INDUSTRY, see: '' };
}

/**
 * The gallery's function for a function's own words, for a skill it has not grouped yet. The order matters: a sales or procurement
 * function may mention risk or engineering ("Procurement and third-party risk", "Sales and application engineering"), and a finance
 * function may mention operations ("Finance (revenue operations)"). These rules place every skill of the library's version 2 as the
 * gallery does.
 */
const RULES: [RegExp, string][] = [
  [/\bsales\b|\bmarketing\b|\bbids?\b|business development|account management|distribution|estimating|preconstruction|strategy|loyalty|practice management|customer success/, 'sales-and-marketing'],
  [/procurement|supply chain|buying|merchandising|purchas|sourcing/, 'procurement-and-supply-chain'],
  [/\brisk\b|compliance|underwriting|approvals|regulat/, 'risk-and-compliance'],
  [/financ|fp&a|treasury|accounting|\btax\b|audit|billing|revenue/, 'finance'],
  [/engineering|project|program|quality|controls/, 'engineering-and-projects'],
  [/executive|governance|\bboard\b|ministerial|policy|secretar|government/, 'executive-office'],
  [/people|human resources|\bhr\b|legal|\bland\b|\bit\b/, 'people-legal-and-it'],
];
/** Where a function that matches no rule goes: most such work is operations or service. */
const FALLBACK_FUNCTION = 'operations-and-service';

/** The gallery function a function's own words belong to. */
export function functionByWords(words: string): string {
  const text = words.toLowerCase();
  return RULES.find(([rule]) => rule.test(text))?.[1] ?? FALLBACK_FUNCTION;
}

/** The gallery's function for a skill: where the gallery shows it (by its name, or the name it had before), else by its function's words. */
export function functionOf(skill: Pick<LibrarySkill, 'skill' | 'function' | 'renamed_from'>): GalleryFunction {
  const g = gallery();
  const id = g.skills[skill.skill] ?? (skill.renamed_from ? g.skills[skill.renamed_from] : undefined) ?? functionByWords(skill.function);
  return g.functions.find((f) => f.id === id) ?? g.functions.find((f) => f.id === FALLBACK_FUNCTION)!;
}

/** The industries and functions with the number of skills in each, in the gallery's order; an industry it does not list yet comes last. */
export function groupsOf(catalog: Pick<LibraryCatalog, 'skills'>) {
  const g = gallery();
  const byIndustry = new Map<string, number>();
  const byFunction = new Map<string, number>();
  const extra = new Map<string, GalleryIndustry>();
  for (const s of catalog.skills) {
    const i = industryOf(s.industry);
    if (!g.industries.some((x) => x.id === i.id)) extra.set(i.id, i);
    byIndustry.set(i.id, (byIndustry.get(i.id) ?? 0) + 1);
    const f = functionOf(s).id;
    byFunction.set(f, (byFunction.get(f) ?? 0) + 1);
  }
  return {
    industries: [...g.industries, ...extra.values()].map((i) => ({ ...i, count: byIndustry.get(i.id) ?? 0 })),
    functions: g.functions.map((f) => ({ ...f, count: byFunction.get(f.id) ?? 0 })),
  };
}

/**
 * The skills in the gallery's order: by industry as the gallery lists them, and within an industry as the gallery shows them; a skill the
 * gallery does not show yet comes after its industry's others, in the catalogue's order.
 */
export function inGalleryOrder<T extends Pick<LibrarySkill, 'skill' | 'industry' | 'renamed_from'>>(skills: T[]): T[] {
  const g = gallery();
  const industries = new Map(g.industries.map((i, n) => [i.id, n]));
  const shown = new Map(Object.keys(g.skills).map((k, n) => [k, n]));
  const rank = (s: T, n: number) => [industries.get(industryOf(s.industry).id) ?? industries.size, shown.get(s.skill) ?? (s.renamed_from ? shown.get(s.renamed_from) : undefined) ?? shown.size + n];
  return skills.map((s, n) => ({ s, r: rank(s, n) })).sort((a, b) => a.r[0]! - b.r[0]! || a.r[1]! - b.r[1]!).map((x) => x.s);
}

/**
 * The gallery's groups from its page (index.html): the `const DATA = {...}` object it holds inline, with its industries, functions and
 * each skill's function (`g`). Used by scripts/library-refresh.mts to refresh config/scenario-library/gallery.json.
 */
export function galleryFromPage(html: string): Gallery {
  const at = html.indexOf('const DATA = ');
  if (at < 0) throw new Error('The gallery page holds no DATA.');
  const start = html.indexOf('{', at);
  // The object ends where its braces balance, outside any string.
  let depth = 0, inString = false, end = -1;
  for (let i = start; i < html.length && end < 0; i++) {
    const c = html[i];
    if (inString) { if (c === '\\') i++; else if (c === '"') inString = false; continue; }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) end = i;
  }
  if (end < 0) throw new Error('The gallery page\'s DATA does not end.');
  const data = JSON.parse(html.slice(start, end + 1)) as {
    skills: { k: string; g: string }[]; industries: { id: string; n: string; e: string; see?: string }[]; functions: { id: string; n: string; e: string }[];
  };
  return {
    industries: data.industries.map((i) => ({ id: i.id, name: i.n, emoji: i.e, see: i.see ?? '' })),
    functions: data.functions.map((f) => ({ id: f.id, name: f.n, emoji: f.e })),
    skills: Object.fromEntries(data.skills.map((s) => [s.k, s.g])),
  };
}
