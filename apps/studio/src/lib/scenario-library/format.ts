import { gallery } from './gallery';
import type { LibraryUrls, LibrarySkill } from './types';

/**
 * How the Copilot Cowork scenario library writes a skill: its industries and business functions (with the emoji the gallery and the
 * README show, from config/scenario-library/gallery.json), the links of a skill's folder, the escaping its HTML uses, and the README.md
 * of a skill's folder. A skill promoted from the Studio is written exactly as the library's own skills are, so that it sits among them
 * unchanged.
 */

/** One of the library's industries: its id in the gallery (index.html), its name as catalog.json writes it, and its emoji. */
export type Industry = { id: string; name: string; emoji: string };
/** The library's industries, as its gallery lists them. A promoted skill takes one of these. */
export const industries = (): Industry[] => gallery().industries.map((i) => ({ id: i.id, name: i.name, emoji: i.emoji }));

/** One of the eight business functions the library groups its skills by ("Browse by function"). */
export type FunctionGroup = { id: string; name: string; emoji: string };
/** The library's business functions, in the order its README and gallery list them. */
export const functionGroups = (): FunctionGroup[] => gallery().functions.map((f) => ({ id: f.id, name: f.name, emoji: f.emoji }));

/** What kind of thing an output is, which sets its emoji in the README: a workbook, a document, a deck, a message or a web page. */
export type OutputKind = 'workbook' | 'document' | 'deck' | 'message' | 'page';
/** The emoji the library's README puts before each kind of output. */
export const OUTPUT_EMOJI: Record<OutputKind, string> = { workbook: '📊', document: '📝', deck: '📽️', message: '💬', page: '🌐' };
/** How the README's "What you get back" table ends each output's description, by its kind. */
const OUTPUT_FORM: Record<OutputKind, string> = { workbook: 'Workbook.', document: 'Document.', deck: 'Presentation.', message: 'Draft message, never sent.', page: 'Web page.' };
/** The last output of every skill, the one-page summary of the run. */
export const WHAT_COWORK_DID = 'What Cowork did';

/** An output a skill gives, with its kind and one sentence on what it holds. */
export type SkillOutput = { name: string; kind: OutputKind; text: string };

/** The industry by its catalogue name or its gallery id; undefined for one the library does not list. */
const knownIndustry = (nameOrId: string): Industry | undefined => industries().find((i) => i.name === nameOrId || i.id === nameOrId);
/** The business function by its id or its name. */
export const groupOf = (idOrName: string): FunctionGroup | undefined => functionGroups().find((g) => g.id === idOrName || g.name === idOrName);

/** Text inside HTML as the library writes it: only &, < and > are escaped, so an apostrophe stays as it is. */
export const html = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Text inside an HTML attribute as the library writes it: quotes too, the apostrophe as &#39;. */
export const attr = (text: string) => html(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The links of a skill's folder in the repository and on its pages, as catalog.json gives them for every skill. */
export function libraryUrls(base: string, pages: string, skill: string, branch = 'main'): LibraryUrls {
  const raw = `${base}/raw/${branch}/skills/${skill}`;
  return {
    folder: `${base}/tree/${branch}/skills/${skill}`,
    download: `${raw}/${skill}.zip`,
    samples: `${raw}/sample-files.zip`,
    example_output: `${raw}/example-output.zip`,
    movie: `${pages}/skills/${skill}/movie.html`,
    what_cowork_did: `${pages}/skills/${skill}/what-cowork-did.html`,
    poster: `${raw}/poster.png`,
    readme: `${base}/blob/${branch}/skills/${skill}/README.md`,
  };
}

/** A lower-case name of words joined by hyphens, from any text: the form of a skill's name and a scenario id. */
export const kebab = (text: string, max = 64) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '');

/** A new scenario id from the prompt's words without "Help me", unique among the ids and names already taken. */
export function scenarioIdFor(title: string, taken: ReadonlySet<string>): string {
  const base = kebab(title.replace(/^help me\s+(to\s+)?/i, '')) || 'scenario';
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Seconds as the library writes a movie's length: m:ss. */
export const movieLength = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

/** A paragraph broken into lines of at most `width` characters at spaces, as the library's READMEs wrap their prose. */
export function wrap(text: string, width = 118): string {
  const lines: string[] = [];
  let line = '';
  for (const word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    if (line && line.length + 1 + word.length > width) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

/** A cell of a Markdown table: no line breaks, and a pipe escaped. */
const cell = (text: string) => text.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
/** Text without the PACK MODEL's source citations ([S1], [S2]), for a README. */
const uncited = (text: string) => text.replace(/\s*\[S\d+\]/g, '').replace(/\s+([.,;:])/g, '$1').trim();
const sentence = (text: string) => { const t = text.trim(); return t && !/[.!?]$/.test(t) ? `${t}.` : t; };
const list = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const plural = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`;
/** A count in words, as the README says how many tasks a skill has ("Four tasks"); the library's skills have four. */
const counted = (n: number) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][n] ?? String(n);

/** The made-up sample files as assets/sample-files.json describes them (schema cowork-samples/1), as far as the README reads them. */
export type SampleSpec = {
  company?: string;
  about?: string;
  answers?: { question?: string; answer?: string }[];
  documents?: { file?: string; title?: string; purpose?: string }[];
};
/** The parts of a PACK MODEL (examples/pack-model.json) the README reads: the headline, what a run finds and its checks. */
export type PackModelLite = {
  meta?: { period?: string; as_of?: string; decider?: string; kpi?: { label?: string } };
  headline?: string;
  findings?: { title?: string; what?: string; status?: string }[];
  checks?: { name?: string; result?: string; detail?: string }[];
};

/** The sample files' names as the catalogue lists them ("inputs"): each document's title, then the guide to them. */
export function sampleInputs(samples: SampleSpec): string[] {
  return [...(samples.documents ?? []).map((d) => (d.title || d.file || '').trim()).filter(Boolean), 'About these sample files'];
}

/** What the README of a promoted skill's folder is written from. */
export type ReadmeInput = {
  entry: LibrarySkill;
  /** The skill's business function (one of FUNCTION_GROUPS). */
  group: string;
  /** The outputs, without "What Cowork did", which every skill has. */
  outputs: SkillOutput[];
  samples: SampleSpec;
  model: PackModelLite;
  /** How many reference notes the skill carries in references/ beside its welcome card. */
  notes: number;
  /** What hurts today (one line), who decides (a job title) and the metric the work moves; each shown only when known. */
  about?: { problem?: string; decider?: string; kpi?: string };
  /** The movie's length in seconds, when it has one. */
  seconds?: number;
};

/**
 * The README.md of a skill's folder in the library's own format: the poster that plays the movie, the summary, the table of who it is
 * for, the links and the files in the folder, then the guide (the prompt, what to do when Cowork does not pick it, how the run goes,
 * what a good run finds in the sample files, what to answer if Cowork asks, the scenario page's text and the notes).
 */
export function skillReadme(r: ReadmeInput): string {
  const e = r.entry;
  const u = e.urls;
  const industry = knownIndustry(e.industry);
  const group = groupOf(r.group);
  const company = r.samples.company?.trim() || 'a made-up company';
  const documents = r.samples.documents ?? [];
  const gets = [...r.outputs.map((o) => `${OUTPUT_EMOJI[o.kind]} ${html(o.name)}`), `${OUTPUT_EMOJI.page} ${WHAT_COWORK_DID}`].join(' · ');
  const findings = (r.model.findings ?? []).filter((f) => f.title || f.what);
  const rows = findings.length
    ? findings.map((f, i) => `| ${i + 1} | ${cell(uncited([f.title, f.what].filter(Boolean).map((x) => sentence(x!)).join(' ')).replace(/\.$/, ''))} | ${cell(f.status || 'Open')} |`)
    : (r.model.checks ?? []).filter((c) => c.name).map((c, i) => `| ${i + 1} | ${cell(uncited([c.name, c.detail].filter(Boolean).join(': ')))} | ${cell(c.result || 'Info')} |`);
  const answers = (r.samples.answers ?? []).filter((a) => a.question?.trim());
  const asks = answers.length ? answers.map((a) => `| ${cell(a.question!)} | ${cell(a.answer ?? '')} |`) : [
    ...(r.model.meta?.period ? [`| Period | ${cell(r.model.meta.period)} |`] : []),
    ...(r.model.meta?.as_of ? [`| Date to work from | ${cell(r.model.meta.as_of)} |`] : []),
  ];
  const fileNames = r.outputs.filter((o) => o.kind !== 'message').map((o) => o.name.charAt(0).toLowerCase() + o.name.slice(1));
  const length = r.seconds ? `${Math.round(r.seconds)}-second ` : '';
  const one = (text?: string) => (text ?? '').replace(/\s+/g, ' ').trim();
  const [problem, decider, kpi] = [one(r.about?.problem), one(r.about?.decider), one(r.about?.kpi)];
  const lines = [
    `# ${e.title}`,
    '',
    `<p align="center"><a href="${u.movie}"><img src="poster.png" width="720" alt="Play the movie: ${attr(e.title)}"></a><br>`,
    `<sub>Click the picture to play the ${e.movie_length ? `${e.movie_length} ` : ''}movie: a re-creation of Cowork running this skill on the made-up sample files.</sub></p>`,
    '',
    `> **${e.summary}**`,
    '',
    '<table>',
    `<tr><td><b>Who it is for</b></td><td>${html(e.persona)}</td></tr>`,
    ...(problem ? [`<tr><td><b>Problem</b></td><td>${html(problem)}</td></tr>`] : []),
    ...(decider ? [`<tr><td><b>Who decides</b></td><td>${html(decider)}</td></tr>`] : []),
    ...(kpi ? [`<tr><td><b>KPI</b></td><td>${html(kpi)}</td></tr>`] : []),
    `<tr><td><b>Industry</b></td><td>${industry ? `${industry.emoji} ` : ''}${html(e.industry)}</td></tr>`,
    `<tr><td><b>Function</b></td><td>${group ? `${group.emoji} ` : ''}${html(e.function)}</td></tr>`,
    `<tr><td><b>Say this in Cowork</b></td><td><code>${html(e.title)}</code></td></tr>`,
    `<tr><td><b>${counted(e.tasks.length)} tasks</b></td><td>${e.tasks.map(html).join(' → ')}</td></tr>`,
    `<tr><td><b>What you get</b></td><td>${gets}</td></tr>`,
    '</table>',
    '',
    `**▶ [Watch the movie](${u.movie})** · **⬇ [Download the skill](${u.download})** · 🗂 [Sample files](${u.samples}) · 📦 [Example output](${u.example_output}) · 📄 [What Cowork did](${u.what_cowork_did}) · 🏠 [All skills](${u.folder.replace(/\/tree\/.*$/, '')}#browse-by-industry)`,
    '',
    '### Files in this folder',
    '',
    '| File | What it is |',
    '|---|---|',
    `| [\`${e.skill}.zip\`](${u.download}) | The packaged skill: \`SKILL.md\` at the top, with its scripts and references beside it. To add it, open Cowork, select Plugins in the left menu, then Add > Upload, and choose this zip file. |`,
    `| [\`sample-files.zip\`](${u.samples}) | Made-up input files to try the skill with. The skill can also create them: say "use the sample files". |`,
    `| [\`example-output.zip\`](${u.example_output}) | What the skill produced from the sample files: the files it saved, its "What Cowork did" page and its result card. |`,
    `| [\`movie.html\`](${u.movie}) | The movie: one self-contained page that plays in any browser. |`,
    `| [\`what-cowork-did.html\`](${u.what_cowork_did}) | The "What Cowork did" page from the example run. |`,
    '| [`poster.png`](poster.png) | A still from the movie. |',
    '',
    '---',
    '',
    `Cowork skill \`${e.skill}\` for the Get started with Cowork app.`,
    `Industry: ${e.industry}. Role: ${e.persona}. Function: ${e.function}.`,
    ...(problem ? [`Problem: ${sentence(problem)}`] : []),
    ...(decider ? [`Who decides: ${sentence(decider)}`] : []),
    ...(kpi ? [`KPI: ${sentence(kpi)}`] : []),
    '',
    '## Prompt to launch the skill',
    '',
    'Type this in Cowork after adding the skill:',
    '',
    '```',
    e.title,
    '```',
    '',
    ...(e.prompts.length ? ['These prompts also start it, because the skill\'s description lists them:', '', ...e.prompts.map((p) => `- "${p}"`), ''] : []),
    wrap(`To go straight to the sample files without the question, add "with the sample files", for example "${e.title} with the sample files".`),
    '',
    '## If Cowork does not pick the skill',
    '',
    wrap('Cowork chooses a skill from its name and its description. If it answers without this skill, or uses a different one, put the skill\'s name at the start of the prompt:'),
    '',
    '```',
    `Use the ${e.skill} skill: ${e.title}`,
    '```',
    '',
    wrap('If you added an earlier version of this skill, remove it first, whatever its name. When two skills have the same name, Cowork keeps both and adds a number to the newer one.'),
    '',
    '## What is in this folder',
    '',
    '| File | What it is |',
    '|---|---|',
    '| README.md | This guide. |',
    `| ${e.skill}.zip | The skill: SKILL.md, the scripts that do every calculation and build every file, the welcome card${r.notes ? ` and ${plural(r.notes, 'reference note', 'reference notes')}` : ''}. To add it, open Cowork, select Plugins in the left menu, then Add > Upload, and choose this zip file. |`,
    `| sample-files.zip | ${documents.length} made-up ${documents.length === 1 ? 'source' : 'sources'} for ${cell(company)}, plus a guide. Your own files are never touched. |`,
    `| example-output.zip | What the skill produced from the sample files: ${cell(list([...fileNames.map((n) => `the ${n}`), 'the "What Cowork did" web page', 'the result card']))}. |`,
    `| movie.html | A ${length}demo that plays in any browser: a re-creation of Cowork running the skill on the sample files, using the real cards and files from the example output. |`,
    '',
    '## How the run goes',
    '',
    `1. The user asks "${e.title}".`,
    `2. Cowork shows a welcome card: what it will do (the ${counted(e.tasks.length).toLowerCase()} steps on the scenario page), what the user gets back, that`,
    '   the user stays in charge, and that everything stays in their Microsoft 365 tenant.',
    '3. If the request does not say where the information comes from, Cowork asks one question: use the sample files, use',
    '   files I choose, or search my Microsoft 365. The search route shows what it found and asks the user to confirm before',
    '   it uses anything.',
    wrap(`4. It works through ${counted(e.tasks.length).toLowerCase()} tasks named as on the scenario page: ${list(e.tasks.map((t) => `"${t}"`))}.`).replace(/\n/g, '\n   '),
    '5. It saves its files and shows a result card: the result, the items for review, every check with its result and',
    '   which file to open first.',
    '',
    wrap('The skill can create the sample files itself, so "use the sample files" needs no download. Scripts do every calculation and every check, and Cowork writes only the words, each held to its sources.'),
    '',
    ...(rows.length ? [
      '## What a good run finds in the sample files',
      '',
      wrap('Use this to judge a test run. The example run on the sample files found these, numbered as the run numbers them.'),
      '',
      '| # | Finding | Expected status |',
      '|---|---|---|',
      ...rows,
      '',
      ...(r.model.headline ? [wrap(`Headline: ${uncited(r.model.headline)}`), ''] : []),
    ] : []),
    ...(asks.length ? ['## If Cowork asks', '', '| Question | Answer |', '|---|---|', ...asks, ''] : []),
    '## Suggested text for the scenario page',
    '',
    '### Make sure you have the relevant information available',
    '',
    wrap(`${sentence(r.samples.about?.trim() || `Made-up data for ${company}.`)} It is safe to use and share. Use your own files when you are ready.`),
    '',
    '| File | Description |',
    '|---|---|',
    ...documents.map((d) => `| ${cell(d.title || d.file || '')} | ${cell(d.purpose || '')} |`),
    '| About these sample files | What each file stands for, and answers to anything Cowork asks. |',
    '',
    '### What you get back',
    '',
    '| Output | Description |',
    '|---|---|',
    ...r.outputs.map((o) => `| ${cell(o.name)} | ${cell(`${sentence(o.text)} ${OUTPUT_FORM[o.kind]}`)} |`),
    `| ${WHAT_COWORK_DID} | A one-page summary of the run and the KPI it can move, to share with a manager. Web page. |`,
    '',
    '## Notes',
    '',
    `- ${wrap(`Everything in the sample files is made up. ${company} and every person named are fictional.`).replace(/\n/g, '\n  ')}`,
    `- ${wrap('The skill reads and drafts only. It never sends a message, posts anything or changes a source file: every draft stays a draft until a person approves it.').replace(/\n/g, '\n  ')}`,
    `- ${wrap('The movie is a re-creation of the Cowork screens, built from the real cards and files in the example output. The processing steps are shown as a time-lapse.').replace(/\n/g, '\n  ')}`,
    `- ${wrap(`The skill is named \`${e.skill}\` after its prompt, so that Cowork picks it when someone types the prompt.`).replace(/\n/g, '\n  ')}`,
  ];
  return `${lines.join('\n')}\n`;
}
