import { attr, groupOf, html, OUTPUT_EMOJI, WHAT_COWORK_DID, type SkillOutput } from './format';
import type { LibraryCatalog, LibrarySkill } from './types';

/**
 * Adding a skill to the library's own files, exactly as the library writes them: catalog.json (the entry among its industry's skills,
 * today's date), index.html (the gallery's inline DATA in its compact form, and the counts the page shows), README.md (the skill's
 * card in its industry's table, its row in its function's list, and every count) and CHANGELOG.md (an "Added" line under today's
 * heading). Industries stay ordered by how many skills they hold; nothing else in the files changes. A file whose shape is not the
 * one expected is refused rather than written badly.
 */

/** The skill being added: its catalogue entry, its business function and its outputs (without "What Cowork did") with their kinds. */
export type NewSkill = { entry: LibrarySkill; group: string; outputs: SkillOutput[] };
/** The four files a publication changes, as text. */
export type LibraryFiles = { catalog: string; index: string; readme: string; changelog: string };

/** A file of the library whose shape is not the one the Studio writes to: publishing stops rather than writing it badly. */
export class LibraryShapeError extends Error {}

/** One skill in the gallery's inline DATA: name, title, persona, industry id, function, group, summary, zip, length, outputs, search words. */
type DataSkill = { k: string; t: string; p: string; i: string; f: string; g: string; s: string; z: string; d: string; o: string[]; q: string };
type DataIndustry = { id: string; n: string; e: string; c: number; see: string };
type DataFunction = { id: string; n: string; e: string };
/** The gallery's inline DATA (index.html). */
export type GalleryData = { skills: DataSkill[]; industries: DataIndustry[]; functions: DataFunction[]; repo: string };

const DATA = /const DATA = (\{.*?\});\n/s;

/** The entry with its keys in the order catalog.json writes every entry's. */
export function orderedEntry(e: LibrarySkill): LibrarySkill {
  const u = e.urls;
  return {
    skill: e.skill, scenario_id: e.scenario_id, title: e.title, prompt: e.prompt, prompts: e.prompts, industry: e.industry, function: e.function,
    persona: e.persona, summary: e.summary, description: e.description, tasks: e.tasks, outputs: e.outputs, inputs: e.inputs,
    urls: { folder: u.folder, download: u.download, samples: u.samples, example_output: u.example_output, movie: u.movie, what_cowork_did: u.what_cowork_did, poster: u.poster, readme: u.readme },
    version: e.version, renamed_from: e.renamed_from, movie_length: e.movie_length,
  };
}

/** A sort that keeps the order of items that compare equal. */
const stable = <T>(items: T[], compare: (a: T, b: T) => number) => items.map((item, i) => ({ item, i })).sort((a, b) => compare(a.item, b.item) || a.i - b.i).map((x) => x.item);

/** catalog.json with the entry after the last skill of its industry (industries in name order, as the catalogue keeps them) and today's date. */
export function patchCatalog(text: string, add: NewSkill, today: string): string {
  const catalog = JSON.parse(text) as LibraryCatalog;
  if (!Array.isArray(catalog.skills)) throw new LibraryShapeError('catalog.json has no list of skills.');
  const name = add.entry.skill;
  if (catalog.skills.some((s) => s.skill === name) || catalog.renamed?.[name]) throw new LibraryShapeError(`The library already has a skill named ${name}.`);
  const skills = [...catalog.skills];
  const last = skills.map((s) => s.industry).lastIndexOf(add.entry.industry);
  // An industry the catalogue does not hold yet goes where its name falls among the others.
  const later = skills.findIndex((s) => s.industry.localeCompare(add.entry.industry, 'en') > 0);
  skills.splice(last >= 0 ? last + 1 : later >= 0 ? later : skills.length, 0, orderedEntry(add.entry));
  return `${JSON.stringify({ ...catalog, generated: today, skills }, null, 2)}\n`;
}

/** The gallery's inline DATA, read from index.html. */
export function galleryData(index: string): GalleryData {
  const m = DATA.exec(index);
  if (!m) throw new LibraryShapeError('index.html has no inline DATA.');
  return JSON.parse(m[1]) as GalleryData;
}

/** The skill as the gallery's DATA holds it: the words it searches are the title, the other prompts and the tasks. */
export function dataSkill(add: NewSkill, industryId: string): DataSkill {
  const e = add.entry;
  return {
    k: e.skill, t: e.title, p: e.persona, i: industryId, f: e.function, g: add.group, s: e.summary, z: `${e.skill}.zip`, d: e.movie_length,
    o: e.outputs.filter((o) => o !== WHAT_COWORK_DID), q: [e.title, ...e.prompts, ...e.tasks].join(' '),
  };
}

/** DATA with the skill added after its industry's skills, the industry's count raised and the industries ordered by count (ties keep their order). */
export function addToData(data: GalleryData, add: NewSkill): GalleryData {
  const industry = data.industries.find((i) => i.n === add.entry.industry);
  if (!industry) throw new LibraryShapeError(`The gallery has no industry called ${add.entry.industry}.`);
  if (!data.functions.some((f) => f.id === add.group)) throw new LibraryShapeError(`The gallery has no business function ${add.group}.`);
  if (data.skills.some((s) => s.k === add.entry.skill)) throw new LibraryShapeError(`The gallery already has ${add.entry.skill}.`);
  const industries = stable(data.industries.map((i) => (i.id === industry.id ? { ...i, c: i.c + 1 } : i)), (a, b) => b.c - a.c);
  const skills = [...data.skills, dataSkill(add, industry.id)];
  return { ...data, industries, skills: industries.flatMap((i) => skills.filter((s) => s.i === i.id)) };
}

/** Replaces the one match of `re` in `text` with `to`; anything other than exactly one match means the file has changed shape. */
function once(text: string, re: RegExp, to: (m: RegExpExecArray) => string, what: string): string {
  const all = [...text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))];
  if (all.length !== 1) throw new LibraryShapeError(`${what} was not found once in the library's file.`);
  const m = all[0] as RegExpExecArray;
  return text.slice(0, m.index) + to(m) + text.slice(m.index! + m[0].length);
}

/** index.html with the skill in its DATA (same compact form) and the counts of skills, industries, functions and movies the page shows. */
export function patchIndex(index: string, add: NewSkill): { index: string; data: GalleryData } {
  const data = addToData(galleryData(index), add);
  const json = JSON.stringify(data);
  if (/<\/script/i.test(json)) throw new LibraryShapeError('The skill\'s words would end the page\'s script.');
  const skills = data.skills.length;
  const industries = data.industries.length;
  let out = index.replace(DATA, () => `const DATA = ${json};\n`);
  out = once(out, /(<meta name="description" content=")\d+( ready-made Microsoft 365 Copilot Cowork skills across )\d+( industries)/, (m) => `${m[1]}${skills}${m[2]}${industries}${m[3]}`, 'The page description');
  out = once(out, /(<meta property="og:description" content=")\d+( ready-made Cowork skills across )\d+( industries)/, (m) => `${m[1]}${skills}${m[2]}${industries}${m[3]}`, 'The page summary for sharing');
  out = once(out, /(<p class="lead">)\d+( ready-made Cowork skills across )\d+( industries)/, (m) => `${m[1]}${skills}${m[2]}${industries}${m[3]}`, 'The page\'s lead');
  out = once(out, /<span><b>\d+<\/b>skills<\/span><span><b>\d+<\/b>industries<\/span><span><b>\d+<\/b>functions<\/span><span><b>\d+<\/b>movies<\/span>/,
    () => `<span><b>${skills}</b>skills</span><span><b>${industries}</b>industries</span><span><b>${data.functions.length}</b>functions</span><span><b>${skills}</b>movies</span>`, 'The page\'s counts');
  return { index: out, data };
}

const countOf = (n: number) => `${n} ${n === 1 ? 'skill' : 'skills'}`;
/** Undoes the README's escaping, for comparing titles. */
const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** The skill's card in its industry's table of README.md, exactly as the library draws every card. */
export function readmeCard(e: LibrarySkill, outputs: SkillOutput[]): string {
  const u = e.urls;
  const gets = outputs.filter((o) => o.name !== WHAT_COWORK_DID).map((o) => `${OUTPUT_EMOJI[o.kind]} ${html(o.name)}`).join(' · ');
  return [
    '<td width="50%" valign="top">',
    `<a href="${u.movie}"><img src="skills/${e.skill}/poster.png" width="400" alt="Play the movie: ${attr(e.title)}"></a><br>`,
    `<b>${html(e.title)}</b><br>`,
    `<sub>👤 ${html(e.persona)} · ${html(e.function)}</sub><br>`,
    `${html(e.summary)}<br>`,
    `<sub>You get: ${gets}</sub><br>`,
    `▶ <a href="${u.movie}"><b>Watch the movie</b></a> <sub>${e.movie_length}</sub> · ⬇ <a href="${u.download}">Download the skill</a> · 🗂 <a href="${u.samples}">Sample files</a> · 📄 <a href="${u.what_cowork_did}">What Cowork did</a> · 📘 <a href="${u.folder}">Details</a>`,
    '</td>',
  ].join('\n');
}

/** The skill's row in the "Browse by function" table, without the function's own cell. */
export function functionRow(e: LibrarySkill, industryEmoji: string): string {
  const u = e.urls;
  return `<td><a href="${u.folder}">${html(e.title)}</a></td><td>${industryEmoji}&nbsp;${html(e.industry)}</td><td>${html(e.persona)}</td><td><a href="${u.movie}">▶&nbsp;Watch</a> · <a href="${u.download}">⬇&nbsp;Skill</a></td>`;
}

const EMPTY_CELL = '<td width="50%" valign="top"></td>';

/** The industry's section with its count and the new card: in the empty half of the last row, or in a new row. */
function addCard(section: string, industry: DataIndustry, card: string): string {
  let out = once(section, /<sub>\d+ skills? · /, () => `<sub>${countOf(industry.c)} · `, `The count of ${industry.n}`);
  const end = out.lastIndexOf('</table>');
  const lastRow = out.lastIndexOf('<tr>', end);
  if (end < 0 || lastRow < 0) throw new LibraryShapeError(`The table of ${industry.n} was not found.`);
  const row = out.slice(lastRow, end);
  if (row.includes(EMPTY_CELL)) {
    out = out.slice(0, lastRow) + row.replace(EMPTY_CELL, card) + out.slice(end);
  } else {
    out = `${out.slice(0, end)}<tr>\n${card}\n${EMPTY_CELL}\n</tr>\n${out.slice(end)}`;
  }
  return out;
}

/**
 * README.md with every count, the industries in the gallery's order (by count), the skill's card at the end of its industry's table
 * and its row in its function's list, which is in title order.
 */
export function patchReadme(readme: string, add: NewSkill, data: GalleryData): string {
  const e = add.entry;
  const total = data.skills.length;
  const industries = data.industries.length;
  const industry = data.industries.find((i) => i.n === e.industry)!;
  let out = readme;
  out = once(out, /(alt="Copilot Cowork scenario library: )\d+( skills across )\d+( industries)/, (m) => `${m[1]}${total}${m[2]}${industries}${m[3]}`, 'The banner\'s description');
  out = once(out, /^\d+( ready-made skills for \*\*Microsoft 365 Copilot Cowork\*\*, across )\d+( industries)/m, (m) => `${total}${m[1]}${industries}${m[2]}`, 'The introduction');
  out = once(out, /<img alt="\d+ skills" src="https:\/\/img\.shields\.io\/badge\/skills-\d+-/, () => `<img alt="${total} skills" src="https://img.shields.io/badge/skills-${total}-`, 'The skills badge');
  out = once(out, /<img alt="\d+ industries" src="https:\/\/img\.shields\.io\/badge\/industries-\d+-/, () => `<img alt="${industries} industries" src="https://img.shields.io/badge/industries-${industries}-`, 'The industries badge');
  out = once(out, /<img alt="\d+ movies" src="https:\/\/img\.shields\.io\/badge\/movies-\d+-/, () => `<img alt="${total} movies" src="https://img.shields.io/badge/movies-${total}-`, 'The movies badge');

  // The industries table, in the gallery's order with its counts.
  const tableStart = out.indexOf('| | Industry | Skills | What we see in the field |\n|---|---|:---:|---|\n');
  if (tableStart < 0) throw new LibraryShapeError('The table of industries was not found.');
  const rowsStart = out.indexOf('\n|---|---|:---:|---|\n', tableStart) + '\n|---|---|:---:|---|\n'.length;
  const rowsEnd = out.indexOf('\n\n', rowsStart);
  const known = new Set(out.slice(rowsStart, rowsEnd).split('\n').map((l) => /\]\(#([^)]+)\)/.exec(l)?.[1]));
  if (data.industries.some((i) => !known.has(i.id))) throw new LibraryShapeError('The table of industries does not list the gallery\'s industries.');
  const table = data.industries.map((i) => `| ${i.e} | [${i.n}](#${i.id}) | ${i.c} | ${i.see} |`).join('\n');
  out = out.slice(0, rowsStart) + table + out.slice(rowsEnd);

  // The industries' sections, each from its anchor to the next, in the gallery's order; the skill's card in its own.
  const fnStart = out.indexOf('## Browse by function');
  const first = out.indexOf('<a name="', rowsStart);
  if (fnStart < 0 || first < 0 || first > fnStart) throw new LibraryShapeError('The sections of the industries were not found.');
  const sections = new Map<string, string>();
  const starts = [...out.slice(first, fnStart).matchAll(/<a name="([^"]+)"><\/a>/g)].map((m) => ({ id: m[1], at: first + m.index! }));
  starts.forEach((s, n) => sections.set(s.id, out.slice(s.at, n + 1 < starts.length ? starts[n + 1].at : fnStart)));
  if (data.industries.some((i) => !sections.has(i.id)) || sections.size !== data.industries.length) throw new LibraryShapeError('The sections of the industries do not match the gallery\'s industries.');
  sections.set(industry.id, addCard(sections.get(industry.id)!, industry, readmeCard(e, add.outputs)));
  out = out.slice(0, first) + data.industries.map((i) => sections.get(i.id)!).join('') + out.slice(fnStart);

  // The function's list, in title order, with its count.
  const group = data.functions.find((f) => f.id === add.group)!;
  const head = '<tr><th>Function</th><th>Skill</th><th>Industry</th><th>Who it is for</th><th>Links</th></tr>\n';
  const fnTable = out.indexOf(head, out.indexOf('## Browse by function'));
  if (fnTable < 0) throw new LibraryShapeError('The table of business functions was not found.');
  const bodyStart = fnTable + head.length;
  const bodyEnd = out.indexOf('</table>', bodyStart);
  type Row = { title: string; cells: string };
  const groups: { name: string; rows: Row[] }[] = [];
  for (const line of out.slice(bodyStart, bodyEnd).split('\n').filter(Boolean)) {
    const m = /^<tr>(?:<td rowspan="\d+" valign="top">[^<]*&nbsp;<b>([^<]+)<\/b><br><sub>\d+ skills?<\/sub><\/td>)?(.*)<\/tr>$/.exec(line);
    if (!m) throw new LibraryShapeError('A row of the table of business functions has changed shape.');
    if (m[1]) groups.push({ name: unescape(m[1]), rows: [] });
    if (!groups.length) throw new LibraryShapeError('The table of business functions does not start with a function.');
    groups[groups.length - 1].rows.push({ title: unescape(/<a href="[^"]+">([^<]+)<\/a>/.exec(m[2])?.[1] ?? ''), cells: m[2] });
  }
  let mine = groups.find((g) => g.name === group.n);
  if (!mine) {
    mine = { name: group.n, rows: [] };
    const order = data.functions.map((f) => f.n);
    groups.splice(groups.filter((g) => order.indexOf(g.name) < order.indexOf(group.n)).length, 0, mine);
  }
  mine.rows.push({ title: e.title, cells: functionRow(e, industry.e) });
  mine.rows = stable(mine.rows, (a, b) => (a.title.toLowerCase() < b.title.toLowerCase() ? -1 : a.title.toLowerCase() > b.title.toLowerCase() ? 1 : 0));
  const emojiOf = (name: string) => data.functions.find((f) => f.n === name)?.e ?? '';
  const body = groups.map((g) => g.rows.map((r, i) => (i === 0
    ? `<tr><td rowspan="${g.rows.length}" valign="top">${emojiOf(g.name)}&nbsp;<b>${html(g.name)}</b><br><sub>${countOf(g.rows.length)}</sub></td>${r.cells}</tr>`
    : `<tr>${r.cells}</tr>`)).join('\n')).join('\n');
  return `${out.slice(0, bodyStart)}${body}\n${out.slice(bodyEnd)}`;
}

/** A day as the changelog writes it: 7 December 2026. */
export const changelogDate = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));

/** CHANGELOG.md with an "Added" line under today's heading, which is made when the newest heading is another day's. */
export function patchChangelog(changelog: string, add: NewSkill, today: string): string {
  const e = add.entry;
  const line = `- **Added** [\`${e.skill}\`](skills/${e.skill}): ${e.title}. For the ${e.persona.charAt(0).toLowerCase()}${e.persona.slice(1)} in ${e.industry.charAt(0).toLowerCase()}${e.industry.slice(1)}.`;
  const date = changelogDate(today);
  const first = changelog.search(/^## /m);
  if (first < 0) throw new LibraryShapeError('CHANGELOG.md has no heading for a version or a day.');
  const heading = changelog.slice(first, changelog.indexOf('\n', first));
  if (heading === `## ${date}`) {
    const next = changelog.slice(first + heading.length).search(/^## /m);
    const end = next < 0 ? changelog.length : first + heading.length + next;
    const section = changelog.slice(first, end).replace(/\n+$/, '');
    return `${changelog.slice(0, first)}${section}\n${line}\n\n${changelog.slice(end)}`;
  }
  return `${changelog.slice(0, first)}## ${date}\n\n${line}\n\n${changelog.slice(first)}`;
}

/** The four files with the skill added to each, and the gallery's DATA as it now stands. */
export function patchLibrary(files: LibraryFiles, add: NewSkill, today: string): LibraryFiles & { data: GalleryData } {
  if (!groupOf(add.group)) throw new LibraryShapeError(`${add.group} is not one of the library's business functions.`);
  const { index, data } = patchIndex(files.index, add);
  return { catalog: patchCatalog(files.catalog, add, today), index, readme: patchReadme(files.readme, add, data), changelog: patchChangelog(files.changelog, add, today), data };
}
