import { scenarioById } from '../scenarios/catalog';
import { referenceFileName } from '../scenarios/views';
import { libraryCatalog, libraryFile, libraryRepo, type LoadedLibrary } from './catalog';
import { functionOf, groupsOf, inGalleryOrder, industryOf } from './gallery';
import { fileOf, LIBRARY_FILE_KEYS, type LibraryFileKey } from './files';
import { libraryLink } from './links';
import type { LibrarySkill } from './types';

/**
 * How the Copilot Cowork scenario library reads through the connector: the library for the scenarios app (each skill as a short card,
 * small enough for Cowork to pass to the app), one skill in full with signed links to its files, and what building an organisation demo from
 * a skill needs (the brief's inputs and a reference file to upload as evidence). Everything is read from the live library
 * (lib/scenario-library/catalog.ts), so a skill added to the library shows here without a release of the Studio.
 */

/** Where people find the library's gallery. */
export const GALLERY_URL = 'https://aka.ms/cowork-scenario-library';

/** How a skill from the library is added to Cowork and started, as the gallery says it. */
export const ADD_TO_COWORK = 'In Microsoft 365 Copilot Cowork, select Plugins in the left menu, then Add > Upload, and choose the skill\'s zip (keep it '
  + 'zipped, and remove any earlier version of the skill first). Start a new conversation, so that the skill loads, and say its prompt. Say "use '
  + 'the sample files" to try it on made-up data (every skill can create them), or point Cowork at your own files.';

/** The most a result the app reads may be, in bytes: Cowork passes an app no result over 64 KiB, and the call's envelope needs room. */
export const APP_RESULT_BYTES = 60 * 1024;

/** What every skill says about the library it comes from: its version, where the catalogue was read from and when, and its addresses. */
function about(lib: LoadedLibrary) {
  const { repo } = libraryRepo();
  return {
    version: lib.catalog.library_version, generated: lib.catalog.generated, source: lib.source, fetched_at: lib.fetchedAt || null,
    gallery: GALLERY_URL, repository: lib.catalog.base || `https://github.com/${repo}`,
  };
}

/** What a skill gives back, as the gallery's cards list it: the files it makes, without the "What Cowork did" page every skill makes. */
const madeFiles = (s: LibrarySkill) => s.outputs.filter((o) => !/^what cowork did$/i.test(o.trim()));

/** The words a skill is found by, as the gallery searches: its prompt and the others, its role, function, work, tasks, outputs and names. */
export function skillWords(s: LibrarySkill): string {
  return [s.title, ...s.prompts, s.persona, s.function, s.summary, ...s.tasks, ...s.outputs, industryOf(s.industry).name, s.skill.replace(/-/g, ' '),
    (s.renamed_from ?? '').replace(/-/g, ' ')].join(' ').toLowerCase();
}

/** The skills a search finds, as the gallery's search box does: every word of the search in the skill's words, in the library's order. */
export function searchSkills(skills: LibrarySkill[], query: string): LibrarySkill[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? skills.filter((s) => { const hay = skillWords(s); return words.every((w) => hay.includes(w)); }) : skills;
}

/** A skill as a card in the app: the prompt that is its title, who it is for, its industry and function, what it does and gives, its poster. */
function card(s: LibrarySkill, origin: string) {
  return {
    skill: s.skill, scenario_id: s.scenario_id, title: s.title, persona: s.persona, industry: industryOf(s.industry).id, function: s.function,
    group: functionOf(s).id, summary: s.summary, outputs: madeFiles(s), movie_length: s.movie_length, poster: libraryLink(s.skill, 'poster.png', origin),
    // A few more words for the app's search box: the skill's tasks and the name it had before.
    words: [...s.tasks, s.renamed_from ?? ''].join(' ').trim(),
  };
}

const bytesOf = (v: unknown) => Buffer.byteLength(JSON.stringify(v), 'utf8');
type Card = ReturnType<typeof card>;
type SummaryFields = 'words' | 'summary' | 'outputs' | 'function' | 'movie_length';
type AppCard = Omit<Card, SummaryFields> & Partial<Pick<Card, SummaryFields>>;

/** A text cut at a word to at most `max` characters, with an ellipsis when it was cut. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.lastIndexOf(' ', max - 1);
  return `${text.slice(0, cut > max / 2 ? cut : max - 1).replace(/[\s,;:.]+$/, '')}…`;
}

/**
 * The library for the scenarios app: its version and counts, the industries (with the gallery's emoji and names) and the gallery's eight
 * functions, each with its number of skills, and every skill as a card with a signed link to its poster. Kept under APP_RESULT_BYTES as
 * the library grows: first the search words go, then the summaries and the lists of outputs are shortened and dropped (the app reads a
 * skill in full when it opens it), then the posters' links are given from `library.files` and each card's function is left to its group.
 * A library several times today's size would still pass, but larger than Cowork pushes to an app, which then asks for it itself.
 */
export async function libraryList(origin: string) {
  const lib = await libraryCatalog();
  const { industries, functions } = groupsOf(lib.catalog);
  const skills: AppCard[] = inGalleryOrder(lib.catalog.skills).map((s) => card(s, origin));
  const files = `${origin}/api/scenarios/library/`;
  const view = {
    library: { ...about(lib), files },
    meta: {
      skills: skills.length, industries: industries.filter((i) => i.count > 0).length, functions: functions.length,
      movies: lib.catalog.skills.filter((s) => s.movie_length).length,
    },
    industries, functions, skills,
  };
  const steps: ((c: (typeof skills)[number]) => void)[] = [
    (c) => { delete c.words; },
    (c) => { c.summary = shorten(c.summary ?? '', 140); c.outputs = c.outputs?.slice(0, 3).map((o) => shorten(o, 60)); },
    (c) => { c.summary = shorten(c.summary ?? '', 90); c.outputs = c.outputs?.slice(0, 2); },
    (c) => { delete c.summary; delete c.outputs; },
    (c) => { if (c.poster.startsWith(files)) c.poster = c.poster.slice(files.length); },
    (c) => { delete c.function; delete c.movie_length; },
    (c) => { c.title = shorten(c.title, 44); },
  ];
  for (const step of steps) {
    if (bytesOf(view) <= APP_RESULT_BYTES) break;
    skills.forEach(step);
  }
  return view;
}

/** A skill by its name (or a name it had before), or by the scenario_id the catalogue gives it; undefined when the library has neither. */
export function findSkill(lib: LoadedLibrary, ref: { skill?: unknown; scenario_id?: unknown }): LibrarySkill | undefined {
  const name = typeof ref.skill === 'string' ? ref.skill.trim() : '';
  if (name) return lib.bySkill.get(name);
  const id = typeof ref.scenario_id === 'string' ? ref.scenario_id.trim() : '';
  if (!id) return undefined;
  return lib.catalog.skills.find((s) => s.scenario_id === id) ?? lib.bySkill.get(id);
}

/** Signed links to a skill's files for the app and for people (12 hours), by the file's key. */
export function skillLinks(s: LibrarySkill, origin: string): Record<LibraryFileKey, string> {
  return Object.fromEntries(LIBRARY_FILE_KEYS.map((k) => [k, libraryLink(s.skill, fileOf(s.skill, k), origin)])) as Record<LibraryFileKey, string>;
}

/** The web view can carry the complete tasks and outputs without the inline card's size limit. */
export function discoveryView(lib: LoadedLibrary) {
  const groups = groupsOf(lib.catalog);
  const skills = inGalleryOrder(lib.catalog.skills).map((s) => {
    const { skill, samples, example_output } = skillLinks(s, '');
    return {
      ...card(s, ''), platform: s.platform ?? 'cowork', words: skillWords(s), tasks: s.tasks, inputs: s.inputs, prompt: s.prompt,
      downloads: { skill, samples, example_output },
      movie: s.urls.movie?.startsWith('https://scadam.github.io/cowork-scenario-library/skills/') ? s.urls.movie : undefined,
    };
  });
  return { ...groups, skills, library: about(lib) };
}

export type Discovery = ReturnType<typeof discoveryView>;

/** The parts of a skill given only when asked for: its README (the skill's guide as the library publishes it). */
export type SkillPart = 'readme';

/** The guide part of a skill's README, without the library's header: what a good run finds, what to answer if Cowork asks, the files. */
async function readmeOf(s: LibrarySkill, waitMs = 6000): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A slow GitHub leaves the guide out rather than hold up the call.
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), waitMs); });
  const got = await Promise.race([libraryFile(s.skill, 'README.md'), late]).finally(() => clearTimeout(timer));
  if (!got) return null;
  const text = got.bytes.toString('utf8');
  const guide = text.indexOf('\n---\n');
  return (guide >= 0 ? text.slice(guide + 5) : text).trim().slice(0, 20_000);
}

/**
 * One skill in full: the prompt that starts it and the others, who it is for, its industry and function (with the gallery's group), what
 * it does, its four tasks, what it reads and makes, its version, how to add it to Cowork, its public addresses and signed links to every
 * file (12 hours), and the parts asked for.
 */
export async function skillView(s: LibrarySkill, lib: LoadedLibrary, origin: string, include: readonly SkillPart[] = []) {
  const industry = industryOf(s.industry);
  const group = functionOf(s);
  const readme = include.includes('readme') ? await readmeOf(s) : null;
  return {
    skill: s.skill, scenario_id: s.scenario_id, title: s.title, prompt: s.prompt, prompts: s.prompts, persona: s.persona,
    industry: { id: industry.id, name: industry.name, emoji: industry.emoji }, function: { name: s.function, group: { id: group.id, name: group.name, emoji: group.emoji } },
    summary: s.summary, description: s.description, tasks: s.tasks, inputs: s.inputs, outputs: s.outputs,
    version: s.version, renamed_from: s.renamed_from, movie_length: s.movie_length,
    sample_prompt: `${s.prompt} with the sample files`, add_to_cowork: ADD_TO_COWORK,
    urls: s.urls, links: skillLinks(s, origin), library: about(lib),
    ...(include.includes('readme') ? { readme } : {}),
  };
}

/**
 * What a demo is built for: the organisation, the persona and business unit, notes, the stage, and whether to look in the person's own mail,
 * meetings and files (Work IQ).
 */
export type DemoDetails = {
  customer_name: string; persona_role?: string; business_unit?: string; notes?: string; stage?: 'pre_workshop' | 'post_workshop'; look_in_microsoft_365?: boolean;
};

/**
 * The work a skill does, as a process name: the industry scenario's name the skill was made for when it has one ("Monthly P&L variance
 * commentary"), else its prompt without "Help me" ("Build my RFQ response pack").
 */
export function workOf(s: LibrarySkill): string {
  const scenario = s.scenario_id ? scenarioById(s.scenario_id) : undefined;
  if (scenario) return scenario.work;
  const words = s.title.replace(/^help me\s+(with\s+)?/i, '').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : s.title;
}

/**
 * The name of the reference file a demo built from a skill carries. It keeps the reference-scenario file's name of the industry scenario
 * the skill was made for, which the workshop pack (lib/pack) knows a workshop's scenario by.
 */
export const skillFileName = (s: LibrarySkill) => referenceFileName({ work: workOf(s) });

/** The skill as a Markdown file to upload to the new workshop as evidence: the reference skill, labelled as such, and its guide. */
export function skillEvidence(s: LibrarySkill, d: DemoDetails, readme: string | null): string {
  const industry = industryOf(s.industry).name;
  const lines = [
    `# Reference skill: ${s.title}`,
    '',
    `A ready-made skill from the Copilot Cowork scenario library (${GALLERY_URL}; ${industry}, ${s.function}), skill \`${s.skill}\` version ${s.version}, ` +
      `with made-up sample files and an example of what it produces. It is the starting point for a demonstration for ${d.customer_name}; nothing in it ` +
      `describes ${d.customer_name}. A skill written for ${d.customer_name} should do at least as well, in their own terms.`,
    '',
    '## Who and what',
    '',
    `- Persona: ${s.persona} (${s.function})${d.persona_role && d.persona_role !== s.persona ? `; for ${d.customer_name} the persona is ${d.persona_role}` : ''}`,
    `- Industry: ${industry}`,
    `- Say this in Cowork: "${s.prompt}"`,
    ...(s.prompts.length ? [`- These start it too: ${s.prompts.map((p) => `"${p}"`).join(', ')}`] : []),
    '',
    '## What it does',
    '',
    s.description || s.summary,
    '',
    '## The four tasks',
    '',
    ...s.tasks.map((t, i) => `${i + 1}. ${t}`),
    '',
    '## What it reads',
    '',
    ...s.inputs.map((x) => `- ${x}`),
    '',
    '## What it makes',
    '',
    ...s.outputs.map((x) => `- ${x}`),
    '',
    ...(s.urls.movie ? ['## The movie', '', `${s.urls.movie}${s.movie_length ? ` (${s.movie_length})` : ''}: a re-creation of Cowork running the skill on its sample files.`, ''] : []),
    `## For ${d.customer_name}`,
    '',
    `- Persona to target: ${d.persona_role || s.persona}`,
    ...(d.business_unit ? [`- Business unit: ${d.business_unit}`] : []),
    ...(d.notes ? ['- What your team knows:', '', ...d.notes.split(/\r?\n/).map((l) => (l.trim() ? `  ${l.trim()}` : ''))] : []),
    '',
    `Every figure is to be confirmed with ${d.customer_name}; the demonstration runs on synthetic data.`,
    '',
    ...(readme ? ['## Appendix: the skill\'s guide, as the library publishes it', '', readme, ''] : []),
  ];
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

/** What building a demo from a skill needs, for one organisation: the skill, the brief's inputs, the evidence file and the steps. */
export async function skillDemoPlan(s: LibrarySkill, lib: LoadedLibrary, d: DemoDetails, origin: string) {
  const [view, readme] = await Promise.all([skillView(s, lib, origin), readmeOf(s)]);
  const industry = industryOf(s.industry).name;
  const process = workOf(s);
  const evidence = skillEvidence(s, d, readme);
  return {
    status: 'ready',
    scenario: view,
    customer: {
      customer_name: d.customer_name, persona_role: d.persona_role || s.persona, business_unit: d.business_unit || s.function, industry,
      stage: d.stage ?? 'pre_workshop', notes: d.notes ?? '', look_in_microsoft_365: d.look_in_microsoft_365 === true,
    },
    brief_inputs: {
      process, skill: s.skill, prompt: s.prompt, persona: d.persona_role || s.persona, business_unit: d.business_unit || s.function, industry,
      function: s.function, function_group: functionOf(s).name, summary: s.summary, description: s.description, tasks: s.tasks, inputs: s.inputs,
      outputs: s.outputs, prompts: s.prompts, movie: s.urls.movie || view.links.movie,
    },
    evidence_file: {
      file_name: skillFileName(s), kind: 'document', classification: 'general',
      description: `The ${s.skill} skill from the Copilot Cowork scenario library, as the starting point for ${d.customer_name}.`,
      content: evidence, bytes: Buffer.byteLength(evidence, 'utf8'),
    },
    next_steps: [
      `Use only permitted sources for ${d.customer_name}. Files from the organisation are optional. Do not search Work IQ or the web without permission.`,
      ...(d.stage === 'post_workshop' ? [] : [
        'For this pre_workshop demo, brief_inputs describes the example job, not verified practice. Use synthetic data. Record unconfirmed pilot ownership, measures and dates as discovery questions, not prerequisites. No library ZIP is needed to design the demo.',
      ]),
      `Write the solution brief for "${process}", for ${d.persona_role || s.persona} at ${d.customer_name}, using brief_inputs as the chosen process (skip the shortlist): reimagination-studio-build-demo does this in its step 3.`,
      'Create the process and the workshop, then add_evidence with the brief\'s copy to share and evidence_file (it is also attached to this result as a file; otherwise save evidence_file.content as a Markdown file and upload that).',
      'Then follow reimagination-studio-build-demo from step 5: analyse in full with web_research only if allowed. Check the route, then review the case and build only the requested, qualifying outputs.',
    ],
  };
}
