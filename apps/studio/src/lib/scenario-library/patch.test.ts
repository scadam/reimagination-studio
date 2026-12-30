/** Tests for lib/scenario-library/patch: a promoted skill added to the library's own files, applied to the library's real files. */
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { libraryUrls, type SkillOutput } from './format';
import { functionRow, galleryData, patchChangelog, patchLibrary, readmeCard, type NewSkill } from './patch';
import type { LibraryCatalog, LibrarySkill } from './types';

// The library's repository cloned read-only (STUDIO_LIBRARY_CLONE, or rs-csl in the temporary folder); the tests skip without it.
const CLONE = process.env.STUDIO_LIBRARY_CLONE || path.join(tmpdir(), 'rs-csl');
const has = existsSync(path.join(CLONE, 'index.html')) && existsSync(path.join(CLONE, 'README.md'));
// GitHub serves the files with LF line ends; a Windows checkout may have CRLF.
const read = (name: string) => readFileSync(path.join(CLONE, name), 'utf8').replace(/\r\n/g, '\n');
const files = () => ({ catalog: read('catalog.json'), index: read('index.html'), readme: read('README.md'), changelog: read('CHANGELOG.md') });

const outputs: SkillOutput[] = [
  { name: 'Engagement letter check workbook', kind: 'workbook', text: 'Opens on a summary of every clause checked.' },
  { name: 'Letter review with sources', kind: 'document', text: 'Each finding with its source.' },
  { name: 'Questions for the partner', kind: 'message', text: 'The points the files do not settle.' },
];
function newSkill(industry: string, group: string, name = 'review-engagement-letters'): NewSkill {
  const title = 'Help me review engagement letters before they go out';
  const entry: LibrarySkill = {
    skill: name, scenario_id: name, title, prompt: title, prompts: ['Check this engagement letter against our terms', 'Which letters are missing a clause?'],
    industry, function: 'Finance (Audit)', persona: 'Engagement manager', summary: 'Checks a draft engagement letter against the firm\'s terms for an engagement manager.',
    description: `${title}: checks a draft engagement letter.`, tasks: ['Reads the letter', 'Checks the clauses', 'Flags the gaps', 'Drafts the review'],
    outputs: [...outputs.map((o) => o.name), 'What Cowork did'], inputs: ['Engagement letter, draft', 'About these sample files'],
    urls: libraryUrls('https://github.com/scadam/cowork-scenario-library', 'https://scadam.github.io/cowork-scenario-library', name),
    version: '1.1.0', renamed_from: null, movie_length: '1:31',
  };
  return { entry, group, outputs };
}

/** Lines of `b` that are not in `a`, as a multiset. */
function added(a: string, b: string): string[] {
  const count = new Map<string, number>();
  for (const l of a.split('\n')) count.set(l, (count.get(l) ?? 0) + 1);
  const out: string[] = [];
  for (const l of b.split('\n')) { const n = count.get(l) ?? 0; if (n > 0) count.set(l, n - 1); else out.push(l); }
  return out;
}

/** The kinds of a library skill's outputs, as its README card shows them. */
function cardOutputs(readme: string, skill: LibrarySkill): SkillOutput[] {
  const card = readme.slice(readme.indexOf(`<img src="skills/${skill.skill}/poster.png"`));
  const gets = /<sub>You get: (.*?)<\/sub>/.exec(card)![1]!.split(' · ');
  const kinds: Record<string, SkillOutput['kind']> = { '📊': 'workbook', '📝': 'document', '📽️': 'deck', '💬': 'message' };
  return gets.map((g) => { const [emoji, ...rest] = g.split(' '); return { name: rest.join(' ').replace(/&amp;/g, '&'), kind: kinds[emoji!]!, text: '' }; });
}

describe.skipIf(!has)('adding a promoted skill to the library\'s real files', () => {
  it('draws every card and function row exactly as the library does', () => {
    const { catalog, readme, index } = files();
    const data = galleryData(index);
    for (const skill of (JSON.parse(catalog) as LibraryCatalog).skills) {
      expect(readme).toContain(readmeCard(skill, cardOutputs(readme, skill)));
      const industry = data.industries.find((i) => i.n === skill.industry)!;
      expect(readme).toContain(functionRow(skill, industry.e));
    }
  });

  it('fills the empty half of an industry\'s last row, and changes nothing else', () => {
    const before = files();
    const previous = galleryData(before.index);
    const industry = previous.industries.find((i) => i.c % 2 === 1)!;
    const add = newSkill(industry.n, 'finance');
    const after = patchLibrary(before, add, '2026-12-07');

    // catalog.json: the entry after the last skill of its industry, today's date, every other entry as it was.
    const was = JSON.parse(before.catalog) as LibraryCatalog;
    const now = JSON.parse(after.catalog) as LibraryCatalog;
    expect(now.generated).toBe('2026-12-07');
    const last = was.skills.map((s) => s.industry).lastIndexOf(industry.n);
    expect(now.skills[last + 1]).toEqual(add.entry);
    expect(now.skills.filter((s) => s.skill !== add.entry.skill)).toEqual(was.skills);
    expect(`${JSON.stringify({ ...now, generated: was.generated, skills: was.skills }, null, 2)}\n`).toBe(before.catalog);

    // index.html: DATA in the same compact form with the skill, and the counts the page shows; nothing else.
    const total = was.skills.length + 1;
    const data = galleryData(after.index);
    expect(data.skills.find((s) => s.k === add.entry.skill)).toMatchObject({ i: industry.id, g: 'finance', z: `${add.entry.skill}.zip`, d: '1:31' });
    expect(added(before.index, after.index).map((l) => l.slice(0, 60))).toEqual(expect.arrayContaining([expect.stringContaining('const DATA')]));
    expect(after.index).toContain(`<span><b>${total}</b>skills</span>`);
    expect(after.index).toContain(`<p class="lead">${total} ready-made Cowork skills across ${previous.industries.length} industries`);
    expect(added(before.index, after.index)).toHaveLength(5);

    // README.md: the card fills the empty cell, the row joins its function in title order, and only counts change besides.
    const card = readmeCard(add.entry, add.outputs);
    const from = after.readme.indexOf(`<a name="${industry.id}">`);
    const section = after.readme.slice(from, after.readme.indexOf('<a name="', from + 10));
    expect(section).toContain(`<sub>${industry.c + 1} skills · `);
    expect(section).toContain(`${card}\n</tr>\n</table>`);
    expect(section).not.toContain('<td width="50%" valign="top"></td>');
    const lines = added(before.readme, after.readme);
    const row = functionRow(add.entry, industry.e);
    for (const line of lines) {
      expect(card.split('\n').includes(line) || line.includes(row) || /\b\d+\b/.test(line), `unexpected line: ${line.slice(0, 120)}`).toBe(true);
    }
    expect(lines.filter((l) => l.includes(row))).toHaveLength(1);
    expect(added(after.readme, before.readme)).toEqual(expect.arrayContaining(['<td width="50%" valign="top"></td>']));
    expect(after.readme).toContain(`<img alt="${total} skills" src="https://img.shields.io/badge/skills-${total}-`);
    expect(after.readme).toContain(`${total} ready-made skills for **Microsoft 365 Copilot Cowork**`);
    const count = previous.skills.filter((s) => s.g === add.group).length + 1;
    expect(after.readme).toContain(`<td rowspan="${count}" valign="top">🧮&nbsp;<b>Finance</b><br><sub>${count} skills</sub></td>`);
    expect(data.industries.map((i) => i.c)).toEqual(previous.industries.map((i) => i.c + Number(i.id === industry.id)).sort((a, b) => b - a));
    const order = [...after.readme.matchAll(/<a name="([^"]+)"><\/a>/g)].map((m) => m[1]);
    expect(order).toEqual(data.industries.map((i) => i.id));
    expect(after.readme).toContain(`| ${industry.e} | [${industry.n}](#${industry.id}) | ${industry.c + 1} |`);
  });

  it('adds a row to an industry whose table is full, and keeps the function list in title order', () => {
    const before = files();
    const previous = galleryData(before.index);
    const industry = previous.industries.find((i) => i.c > 0 && i.c % 2 === 0)!;
    const add = newSkill(industry.n, 'operations-and-service', 'check-service-desk-handovers');
    add.entry.title = add.entry.prompt = 'Help me check service desk handovers';
    const after = patchLibrary(before, add, '2026-12-07');
    const from = after.readme.indexOf(`<a name="${industry.id}">`);
    const section = after.readme.slice(from, after.readme.indexOf('<a name="', from + 10));
    expect(section).toContain(`<tr>\n${readmeCard(add.entry, add.outputs)}\n<td width="50%" valign="top"></td>\n</tr>\n</table>`);
    const count = previous.skills.filter((s) => s.g === add.group).length + 1;
    const rows = after.readme.slice(after.readme.indexOf('📥&nbsp;<b>Operations')).split('\n').slice(0, count).map((l) => />(Help me[^<]+)</.exec(l)?.[1]);
    expect(rows).toEqual([...rows].sort((a, b) => a!.toLowerCase().localeCompare(b!.toLowerCase())));
    expect(rows).toContain('Help me check service desk handovers');
    expect(after.readme).toContain(`<td rowspan="${count}" valign="top">📥&nbsp;<b>Operations and customer service</b><br><sub>${count} skills</sub></td>`);
  });

  it('refuses a name the library already has, and an industry it does not', () => {
    const before = files();
    expect(() => patchLibrary(before, newSkill('Insurance', 'finance', 'policy-renewal-pack'), '2026-12-07')).toThrow(/already has/);
    expect(() => patchLibrary(before, newSkill('Space travel', 'finance'), '2026-12-07')).toThrow(/no industry/);
  });
});

describe('the changelog', () => {
  const changelog = '# Changelog\n\n## Version 2, 3 December 2026\n\nEvery skill was corrected.\n';
  it('adds a dated heading with an Added line, and later lines under the same day', () => {
    const one = patchChangelog(changelog, newSkill('Insurance', 'finance'), '2026-12-07');
    expect(one).toBe('# Changelog\n\n## 7 December 2026\n\n- **Added** [`review-engagement-letters`](skills/review-engagement-letters): Help me review engagement letters before they go out. For the engagement manager in insurance.\n\n## Version 2, 3 December 2026\n\nEvery skill was corrected.\n');
    const two = patchChangelog(one, newSkill('Insurance', 'finance', 'second-skill'), '2026-12-07');
    expect(two.match(/## 7 December 2026/g)).toHaveLength(1);
    expect(two).toContain('before they go out. For the engagement manager in insurance.\n- **Added** [`second-skill`]');
  });
});
