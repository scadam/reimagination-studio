/**
 * The words of a promoted skill's movie, written from the skill's own files the way the scenario library's movies are written: the
 * title and end cards, the conversation (what Cowork says and the steps it shows while it works), the question it asks, the
 * captions and the status lines. Facts come from the catalogue entry, the welcome and result cards, the "What Cowork did" page and,
 * when there is one, the pack model the outputs were built from. The person is named by a made-up first name and their role.
 */
import type { MovieSource } from './types';

/** A file the run made, as the cards and the page describe it. */
export type OutputFile = { kind: 'excel' | 'word' | 'powerpoint' | 'html' | 'pdf' | 'other'; name: string; label: string; text: string };
/** A key figure of the result card: its label, value, note and the note's tone. */
export type Tile = { label: string; value: string; note: string; tone: 'good' | 'bad' | 'warn' | 'accent' | '' ; accent: boolean };

/** Everything the words are written from, read once from the movie's source. */
export type Facts = {
  skill: string; title: string; prompt: string; persona: string; industry: string; summary: string; company: string;
  tasks: string[]; stepTexts: string[]; stepDetails: string[]; stepResults: string[];
  person: { first: string; full: string; initials: string; she: string; her: string };
  pack: string; period: string; lead: string; headline: string; decider: string; kpi: string;
  tiles: Tile[]; items: string[]; checks: { summary: string; lines: string[] }; notUsed: string[];
  outputs: OutputFile[]; howTo: Record<string, string>; peopleSteps: string[]; inputs: string[];
  samples: { count: number; guide: boolean; names: string[] };
  pageTitle: string;
  /** Capitalised words the files use in the middle of sentences: names, which keep their capital at the start of a line. */
  names: string[];
};

const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** Words that keep their capital in the middle of a sentence. */
const PROPER = /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Q[1-4]|FY\d|Contoso|Microsoft|Teams|Excel|Word|PowerPoint|SharePoint|OneDrive|Outlook|Treasury)\b/;
const lowerFirst = (s: string) => (/^(?:The|A|An|This|These|Those|Every|Each|All|Some|No|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten) /.test(s) ? s[0].toLowerCase() + s.slice(1)
  : s && !/^[A-Z][A-Z&0-9-]/.test(s) && !/^[A-Z][a-z]+ [A-Z]/.test(s) && !PROPER.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** Text without its bracketed asides ("the register (Version 7)" is "the register"). */
const unbracket = (s: string) => clean(s.replace(/\s*\([^()]*\)/g, '').replace(/\s*\([^)]*$/, ''));
const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const stop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const unstop = (s: string) => s.replace(/[.!?]+$/, '');
const decode = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const txt = (s: string | undefined) => clean(decode(s ?? ''));

type El = Record<string, unknown>;
const list = (v: unknown): El[] => (Array.isArray(v) ? v.filter((x): x is El => !!x && typeof x === 'object') : []);
/** Every element of a card, depth first, with the text of each TextBlock and RichTextBlock. */
function flat(card: Record<string, unknown>): El[] {
  const out: El[] = [];
  const walk = (v: unknown) => {
    for (const el of list(v)) {
      out.push(el);
      for (const k of ['items', 'columns', 'rows', 'cells', 'inlines', 'body']) if (el[k]) walk(el[k]);
    }
  };
  walk(card.body);
  return out;
}
const textOfEl = (el: El) => (el.type === 'RichTextBlock' ? list(el.inlines).map((r) => String(r.text ?? '')).join('') : String(el.text ?? ''));

/** Made-up first names the library and Microsoft's demo tenants use, by the pronouns the captions use for them. */
const SHE = new Set(['Adele', 'Megan', 'Lidia', 'Kat', 'Patti', 'Johanna', 'Christie', 'Henrietta', 'Elvia', 'Debra', 'Emily', 'Joni', 'Lynne', 'Miriam', 'Isabella', 'Nora', 'Sara', 'Anna', 'Maria', 'Grace']);
const HE = new Set(['Colin', 'Isaiah', 'Nestor', 'Grady', 'Diego', 'Irvin', 'Pradeep', 'Enrico', 'Brian', 'Allan', 'Miguel', 'Henry', 'Ben', 'Mark', 'Lee', 'Alex', 'Raul', 'Daniel', 'David', 'Tom']);
/** Other made-up first names the sample files use, so the words Cowork writes name no one but the person who asks. */
const NAMES = new Set([...SHE, ...HE, 'Aaron', 'Amanda', 'Annie', 'Ashley', 'Carlos', 'Carole', 'Casey', 'Cecil', 'Celeste', 'Daisy', 'Elliot', 'Johnie', 'Kayo',
  'Kevin', 'Lydia', 'Maya', 'Riley', 'Robin', 'Tim', 'Wanda', 'Alan', 'Chris', 'Jordan', 'Sam', 'Taylor', 'Morgan', 'Jamie', 'Pat', 'Ravi', 'Priya', 'Omar']);
/** Whether a line names a person other than `first` ("Grady Archie", "Maya T."). */
const namesSomeone = (line: string, first: string) => [...line.matchAll(/\b([A-Z][a-z]+)(?:'s)? (?:[A-Z][a-z'’-]+|[A-Z]\.)/g)].some((m) => m[1] !== first && NAMES.has(m[1]))
  || [...line.matchAll(/\b([A-Z][a-z]+) [A-Z]\.(?:'s)?(?=[\s,.]|$)/g)].some((m) => m[1] !== first);

/** The person who asks: the made-up first name given, their full name as the files write it, initials and pronouns. */
function personOf(first: string | undefined, texts: string[]): Facts['person'] {
  const all = texts.join(' \n ');
  const NAME = "([A-Z][a-z'’-]+ (?:Mc|Mac|O'|De|Van|Le)?[A-Z][a-z'’-]+)";
  let full = '';
  if (first) full = all.match(new RegExp(`\\b${first.replace(/[^A-Za-z'-]/g, '')} (?:Mc|Mac|O'|De|Van|Le)?[A-Z][a-z'’-]+(?: [A-Z][a-z'’-]+)?`))?.[0] ?? '';
  if (!full) {
    for (const re of [new RegExp(`Prepared by Cowork for ${NAME}`), new RegExp(`Prepared with [^.]*? for ${NAME}`), new RegExp(`Prepared for ${NAME}`), new RegExp(`Preparer:? ${NAME}`)]) {
      full = all.match(re)?.[1] ?? '';
      if (full) break;
    }
  }
  const given = first?.trim() || full.split(' ')[0] || 'Alex';
  if (!full || !full.startsWith(given)) full = given;
  const parts = full.split(' ');
  const initials = (parts[0][0] + (parts[1]?.[0] ?? parts[0][1] ?? '')).toUpperCase();
  const she = SHE.has(given) ? 'she' : HE.has(given) ? 'he' : 'they';
  const her = she === 'she' ? 'her' : she === 'he' ? 'his' : 'their';
  return { first: given, full, initials, she, her };
}

/** The parts of the "What Cowork did" page the words need. */
function readPage(html: string) {
  const one = (re: RegExp) => txt(html.match(re)?.[1]);
  const steps: { name: string; res: string; detail: string }[] = [];
  for (const m of html.matchAll(/<div class="card step">([\s\S]*?)(?=<div class="card step">|<\/div><div class="people">|<\/div><h3)/g)) {
    const block = m[1];
    steps.push({ name: txt(block.match(/<h3>([\s\S]*?)<\/h3>/)?.[1]), res: txt(block.match(/<p class="res">([\s\S]*?)<\/p>/)?.[1]), detail: txt(block.match(/<p class="res">[\s\S]*?<\/p>\s*<p>([\s\S]*?)<\/p>/)?.[1] ?? block.match(/<p>([\s\S]*?)<\/p>/)?.[1]) });
  }
  const people = [...(html.match(/<div class="people">([\s\S]*?)<\/div><\/div>(?:<h3|<\/div>)/)?.[1] ?? '').matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => txt(m[1]));
  const howTo: Record<string, string> = {};
  const how = html.match(/<h2>How to read the files<\/h2>([\s\S]*?)<\/section>/)?.[1] ?? '';
  for (const m of how.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<ul>\s*<li>([\s\S]*?)<\/li>/g)) howTo[txt(m[1]).toLowerCase()] = txt(m[2]);
  const nextSteps = [...(html.match(/<h3>Next steps<\/h3>\s*<ul>([\s\S]*?)<\/ul>/)?.[1] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => txt(m[1]));
  // The headline: the page's own, else the first sentences of the summary under "The result at a glance" (older pages).
  const glance = txt(html.match(/The result at a glance<\/h2>\s*<p class="sub">([\s\S]*?)<\/p>/)?.[1]);
  const firstSentence = glance.split(/(?<=\.)\s+(?=[A-Z0-9])/)[0] ?? '';
  return {
    title: one(/<h2 class="title">([\s\S]*?)<\/h2>/), lead: one(/<p class="lead">([\s\S]*?)<\/p>/), headline: one(/<p class="headline">([\s\S]*?)<\/p>/) || firstSentence,
    kpi: one(/<p class="name">([\s\S]*?)<\/p>/) || one(/<p class="kpi-name">([\s\S]*?)<\/p>/) || one(/KPI it moves<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/), steps, people, howTo, nextSteps, h2: (html.match(/<h2[\s>]/g) ?? []).length,
    pageTitle: one(/<title>([\s\S]*?)<\/title>/),
  };
}

const KIND: Record<string, OutputFile['kind']> = { excel: 'excel', word: 'word', powerpoint: 'powerpoint', 'web page': 'html', pdf: 'pdf' };

/** Reads the facts the movie is written from (the "What Cowork did" page as text, and the words of the other files, where the person's full name is found). */
export function readFacts(source: MovieSource, pageHtml: string, fileTexts: string[] = []): Facts {
  const e = source.entry;
  const page = readPage(pageHtml);
  const pm = (source.packModel ?? {}) as { meta?: Record<string, unknown>; headline?: string };
  const meta = (pm.meta ?? {}) as Record<string, unknown>;
  const wc = flat(source.welcomeCard), rc = flat(source.resultCard);
  const tasks = (e.tasks?.length ? e.tasks : (Array.isArray(meta.steps) ? meta.steps.map(String) : page.steps.map((s) => s.name))).slice(0, 4);
  while (tasks.length < 4) tasks.push(['Reads the inputs', 'Checks the details', 'Finds what matters', 'Drafts the pack'][tasks.length]);

  // The welcome card's steps: each step's name is followed by the line about it.
  const wcTexts = wc.filter((x) => x.type === 'TextBlock').map((x) => clean(x.text));
  const stepTexts = tasks.map((t) => {
    const i = wcTexts.findIndex((x) => x.toLowerCase() === t.toLowerCase());
    return i >= 0 ? wcTexts[i + 1] ?? '' : '';
  });
  const pmDetails = Array.isArray(meta.step_details) ? meta.step_details.map((x) => clean(x).replace(/\s*\[S\d+(?:[,\s]+S?\d+)*\]/g, '')) : [];
  const pmResults = Array.isArray(meta.step_results) ? meta.step_results.map(clean) : [];
  const stepDetails = tasks.map((t, i) => page.steps.find((s) => s.name.replace(/^\d+/, '').toLowerCase() === t.toLowerCase())?.detail || pmDetails[i] || page.steps[i]?.detail || '');
  const stepResults = tasks.map((t, i) => page.steps.find((s) => s.name.toLowerCase() === t.toLowerCase())?.res || pmResults[i] || '');

  // The result card: its title, its key figures, the items for review, the checks, what was not used and the files.
  const rcText = rc.filter((x) => x.type === 'TextBlock' || x.type === 'RichTextBlock');
  const cardTitle = clean(rcText[0] ? textOfEl(rcText[0]) : '');
  const tiles: Tile[] = [];
  for (const cs of list(source.resultCard.body).filter((x) => x.type === 'ColumnSet')) {
    const cols = list(cs.columns);
    if (cols.length < 2 || !cols.every((c) => c.showBorder === true)) continue;
    if (cols.some((c) => list(c.items).some((x) => x.type === 'Badge'))) continue;
    for (const c of cols) {
      const items = list(c.items);
      const rich = items.find((x) => x.type === 'RichTextBlock');
      const texts = items.filter((x) => x.type === 'TextBlock');
      const run = rich ? list(rich.inlines)[0] ?? {} : {};
      const noteEl = texts[1];
      const tone = String(noteEl?.color ?? '').toLowerCase();
      tiles.push({
        label: clean(texts[0]?.text), value: clean(rich ? textOfEl(rich) : texts[1]?.text), note: clean(rich ? noteEl?.text : texts[2]?.text),
        tone: tone === 'attention' ? 'bad' : tone === 'good' ? 'good' : tone === 'warning' ? 'warn' : '', accent: String(run.color ?? '').toLowerCase() === 'accent',
      });
    }
    break;
  }
  const items: string[] = [];
  for (const t of list(source.resultCard.body).filter((x) => x.type === 'Table')) for (const r of list(t.rows)) {
    const first = list(list(r.cells)[0]?.items)[0];
    if (first) items.push(clean(textOfEl(first)));
  }
  const checkLines = rcText.map((x) => clean(textOfEl(x))).filter((s) => /^(Failed|Needs a look|Passed|Warning|Info):/.test(s));
  const checkSummary = rcText.map((x) => clean(textOfEl(x))).find((s) => /\bchecks? passed\b/.test(s)) ?? '';
  const notUsed = rcText.map((x) => clean(textOfEl(x))).filter((s) => /^Not used:/.test(s)).map((s) => s.replace(/^Not used:\s*/, ''))
    .filter((s) => !/^(?:about these sample files|(?:the )?guide to the sample files)\b/i.test(s));
  const outputs: OutputFile[] = [];
  const badges = rc.filter((x) => x.type === 'ColumnSet');
  for (const cs of badges) {
    const cols = list(cs.columns);
    const badge = cols.flatMap((c) => list(c.items)).find((x) => x.type === 'Badge');
    const texts = cols.flatMap((c) => list(c.items)).filter((x) => x.type === 'TextBlock').map((x) => clean(x.text));
    if (badge && texts.length >= 1 && /\.\w{2,5}$/.test(texts[0])) outputs.push({ kind: KIND[String(badge.text).toLowerCase()] ?? 'other', label: String(badge.text), name: texts[0], text: texts[1] ?? '' });
  }
  // The welcome card's files: what each one is called in words ("Compliance report draft").
  const wcFiles: OutputFile[] = [];
  for (const cs of list(source.welcomeCard.body).filter((x) => x.type === 'ColumnSet')) for (const c of list(cs.columns)) {
    const its = list(c.items);
    const badge = its.find((x) => x.type === 'Badge');
    const texts = its.filter((x) => x.type === 'TextBlock').map((x) => clean(x.text));
    if (badge && texts[0]) wcFiles.push({ kind: KIND[String(badge.text).toLowerCase()] ?? 'other', label: String(badge.text), name: texts[0], text: texts[1] ?? '' });
  }
  const lastNote = rcText.map((x) => clean(textOfEl(x))).filter((s) => /^Draft for review\./.test(s)).pop() ?? '';
  const deciderSentence = lastNote.split(/(?<=\.)\s+/)[1] ?? '';
  const decider = clean(String(meta.decider ?? '')) ? `the ${lowerFirst(clean(String(meta.decider)))}`.replace(/^the the /, 'the ')
    : deciderSentence.match(/^(?:The |the )?(.+?) (?:approves|decides|signs)/)?.[1] ? `the ${lowerFirst(deciderSentence.match(/^(?:The |the )?(.+?) (?:approves|decides|signs)/)![1])}` : 'the reviewer';
  const pack = lowerFirst(clean(String(meta.pack_title ?? '')) || cardTitle.match(/^Your (.+?) (?:is|are) ready/)?.[1] || (e.outputs[0] ?? 'pack'));
  const lead = page.lead || clean(rcText[1] ? textOfEl(rcText[1]) : '');
  const period = clean(String(meta.period ?? '')) || lead.split(' · ')[1] || '';
  const texts = [...fileTexts, pageHtml.replace(/<[^>]+>/g, ' '), JSON.stringify(source.resultCard), JSON.stringify(source.packModel ?? {})];
  const sampleNames = source.sampleFiles.map((n) => n.split('/').pop() ?? n).filter(Boolean);
  const guide = sampleNames.some((n) => /about[_ ]these[_ ]sample/i.test(n));
  return {
    skill: e.skill, title: clean(e.title), prompt: clean(e.prompt || e.title), persona: clean(e.persona), industry: clean(e.industry), summary: clean(e.summary),
    company: clean(source.company) || lead.split(' · ')[0] || 'Contoso', tasks, stepTexts, stepDetails, stepResults,
    person: personOf(source.personName, texts), pack, period, lead, headline: page.headline || clean(pm.headline), decider, kpi: page.kpi || clean((meta.kpi as Record<string, unknown> | undefined)?.label),
    tiles: tiles.slice(0, 3), items, checks: { summary: checkSummary, lines: checkLines }, notUsed,
    outputs: outputs.length ? outputs : wcFiles, howTo: { ...page.howTo, ...Object.fromEntries(wcFiles.map((f) => [`_${f.kind}`, f.name])) }, peopleSteps: page.people,
    inputs: (e.inputs ?? []).map(clean).filter((x) => x && !/^about these sample files$/i.test(x)),
    samples: { count: sampleNames.filter((n) => !/about[_ ]these[_ ]sample/i.test(n)).length, guide, names: sampleNames },
    pageTitle: page.title,
    names: [...new Set([...[...items, ...checkLines, ...page.people, page.headline, page.lead].join(' | ').matchAll(/(?<=[a-z,] )[A-Z][a-z]+\b/g)].map((m) => m[0]))]
      .filter((w) => !/^(?:The|A|An|This|That|These|Those|It|Its|Every|Each|All|No|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Not|Only|Some|Any)$/.test(w)),
  };
}

/** Text with its first letter made small, unless the first word is a name the files use. */
const lowerName = (f: Facts) => (s: string) => (f.names.includes(s.split(/[\s:,]/)[0]) ? s : lowerFirst(s));

// ---------------------------------------------------------------------------------------------------------------
// Steps Cowork shows while it works

/** Past tenses whose -ing form is not the past tense less "ed". */
const IRREGULAR: Record<string, string> = {
  read: 'reading', ran: 'running', wrote: 'writing', built: 'building', kept: 'keeping', found: 'finding', set: 'setting', split: 'splitting', made: 'making',
  took: 'taking', gave: 'giving', put: 'putting', sent: 'sending', left: 'leaving', brought: 'bringing', drew: 'drawing', chose: 'choosing', saw: 'seeing',
  held: 'holding', met: 'meeting', led: 'leading', got: 'getting', went: 'going', did: 'doing', began: 'beginning', cut: 'cutting', let: 'letting',
  spent: 'spending', told: 'telling', paid: 'paying', laid: 'laying', fed: 'feeding', sought: 'seeking', worked: 'working', understood: 'understanding',
  rewrote: 'rewriting', undertook: 'undertaking', broke: 'breaking', thought: 'thinking', checked: 'checking', ranked: 'ranking', tied: 'tying',
};
/** The -ing form of a verb in the past tense, or null when the word is not one. */
export function ingForm(word: string): string | null {
  const w = word.toLowerCase();
  const prefix = w.match(/^(re-|pre-|co-)/)?.[1] ?? '';
  const stem = w.slice(prefix.length);
  if (IRREGULAR[stem]) return prefix + IRREGULAR[stem];
  if (!/^[a-z]{3,}ed$/.test(stem) || /(?:need|shed|seed|bed|red|hundred|speed)$/.test(stem)) return null;
  if (stem.endsWith('ied')) return `${prefix}${stem.slice(0, -3)}ying`;
  if (stem.endsWith('eed')) return `${prefix}${stem.slice(0, -1)}ing`;
  return `${prefix}${stem.slice(0, -2)}ing`;
}

/** Verbs the welcome card's steps are written with ("I check ..."), for the lines Cowork shows when the page gives no detail. */
const PRESENT = new Set(['add', 'agree', 'answer', 'apply', 'ask', 'assign', 'attach', 'build', 'calculate', 'check', 'cite', 'close', 'compare', 'confirm', 'count',
  'draft', 'explain', 'find', 'flag', 'follow', 'freeze', 'give', 'grade', 'group', 'highlight', 'identify', 'include', 'keep', 'leave', 'link', 'list', 'log',
  'look', 'map', 'mark', 'match', 'name', 'note', 'open', 'plan', 'prepare', 'propose', 'quote', 're-price', 'raise', 'rank', 'read', 'recalculate', 'recommend',
  'reconcile', 'record', 'resolve', 'review', 'route', 'run', 'score', 'set', 'show', 'sort', 'split', 'start', 'state', 'suggest', 'summarise', 'sweep', 'take',
  'test', 'tie', 'trace', 'track', 'update', 'use', 'verify', 'weigh', 'work', 'write']);
const DOUBLED = new Set(['flag', 'map', 'plan', 'run', 'set', 'split', 'log', 'stop', 'ship', 'cut', 'put', 'get']);
/** The -ing form of a verb in the present tense, or null when the word is not one of the steps' verbs. */
export function presentIng(word: string): string | null {
  const v = word.toLowerCase();
  if (!PRESENT.has(v)) return null;
  if (v.endsWith('ie')) return `${v.slice(0, -2)}ying`;
  if (DOUBLED.has(v)) return `${v}${v.slice(-1)}ing`;
  if (/[^e]e$/.test(v)) return `${v.slice(0, -1)}ing`;
  return `${v}ing`;
}

/** The words after a verb that make it a verb with an object ("kept 1 deal", "set aside", "tied October ..."), not a word describing a noun ("dated obligations"). */
const OBJECT = /^(?:the|a|an|each|every|all|any|both|its|their|his|her|our|your|this|that|these|those|it|them|what|which|who|where|how|why|whether|no|one|two|three|four|five|six|seven|eight|nine|ten|aside|up|out|off|through|together|for|at|into|with|to|on|from|\d|[A-Z])/;
/** Verbs whose object is a list of things to show a few at a time ("Read the register, the exports, ..."). */
const LISTING = /^(?:Reading|Reviewing|Opening|Gathering|Collecting|Loading|Scanning|Drafting|Writing|Preparing|Creating|Building)$/;

/** The most an action line holds, in characters, so it stays on one line. */
const ACT_MAX = 78;

/** "a, b, c" as "a, b and c". */
const andLast = (s: string) => (/, /.test(s) && !/ and [^,]*$|^, (?:none|all|each|both|which|who|where|so|but|then|with|without)\b/.test(s.slice(s.lastIndexOf(', '))) ? s.replace(/, (?=[^,]*$)/, ' and ') : s);

/**
 * A clause cut to the line's length at the latest natural point: the end of a list item, an "and", else before a phrase, so long
 * as what is kept does not end on a list of single words or a two-word fragment. With `strict`, only the end of a list item or an
 * "and" will do, and a clause with neither is left out ('').
 */
export function fit(s: string, max = ACT_MAX, strict = false): string {
  s = unstop(clean(s));
  if (s.length <= max) return s;
  const lastItem = (kept: string) => kept.split(', ').pop() ?? '';
  // The last thing kept must be a list item, not a phrase hanging off one (", with the reason").
  const item = (kept: string) => !/^(?:with|without|for|from|by|in|on|at|to|after|before|under|within|across|against|because|so|but|which|that|where|when|while)\b/.test(lastItem(kept));
  let best = -1;
  const consider = (re: RegExp, from: number, ok: (kept: string) => boolean) => {
    for (const m of s.matchAll(re)) if (m.index !== undefined && m.index >= from && m.index <= max && m.index > best && ok(s.slice(0, m.index))) best = m.index;
  };
  consider(/, (?![\w'-]+(?:,|\s+and\s))/g, 28, item);
  consider(/,? (?:and|but) /g, 28, (kept) => lastItem(kept).includes(' ') && item(kept));
  if (!strict) consider(/ (?:which|that|so that|because|so|while|whereas|although|but|with|for|from|against|before|after|by|under|within|across|in|to)\b/g, 25,
    (kept) => !kept.includes(', ') || (lastItem(kept).split(' ').length > 2 && item(kept)));
  if (best > 0) {
    let kept = s.slice(0, best).replace(/[,;:\s]+$/, '').replace(/(?:\s+(?:and|or|but|the|a|an|of|to|for|with|by|in|on|at|from))+$/i, '');
    // A list cut short keeps its "and" before the last item it keeps.
    while (andLast(kept).length > max && kept.includes(', ')) kept = kept.slice(0, kept.lastIndexOf(', '));
    return andLast(kept).length <= max ? andLast(kept) : kept;
  }
  if (strict) return '';
  const words = s.slice(0, max + 1).split(' ');
  words.pop();
  while (words.length > 3 && /^(?:the|a|an|of|and|to|for|with|in|on|by|at|from|its|their|his|her|or)$/i.test(words[words.length - 1])) words.pop();
  return words.join(' ').replace(/[,;:]$/, '');
}

/** A sentence's clauses that start with a verb of their own ("Read x, then linked y and set aside z"), each with its verb's -ing form. */
function clausesOf(sentence: string, ing: (w: string) => string | null): { verb: string; object: string }[] {
  const s = unstop(unbracket(sentence)).replace(/^I\s+/, '');
  if (!ing(s.split(' ')[0] ?? '')) return [];
  const starts = [0];
  for (const m of s.matchAll(/(,\s*then\s+|;\s+|,\s+(?:and\s+)?|\s+and\s+(?:then\s+)?)([A-Za-z-]+)(?=\s+(\S+))/g)) {
    if (m.index !== undefined && ing(m[2]) && OBJECT.test(m[3])) starts.push(m.index, m.index + m[1].length);
  }
  starts.push(s.length);
  const out: { verb: string; object: string }[] = [];
  for (let i = 0; i < starts.length - 1; i += 2) {
    const clause = s.slice(starts[i], starts[i + 1]).trim();
    const words = clause.split(' ');
    const verb = ing(words[0]);
    if (verb) out.push({ verb: upperFirst(verb), object: words.slice(1).join(' ') });
  }
  return out;
}

/**
 * A step's detail ("Read the register ..., then linked ... Set aside ...") turned into the lines Cowork shows while it works. Text in the
 * present tense ("I check ..., and agree ...") is read the same way when `present` is set.
 */
export function actionsFrom(detail: string, present = false): string[] {
  const out: string[] = [];
  const sent = /\bNothing (?:was|is) sent\b|\bnone (?:of them )?(?:was |were )?sent\b/i.test(detail);
  for (const sentence of clean(detail).split(/(?<=[.!?])\s+(?=[A-Z0-9])/)) {
    for (const { verb, object: whole } of clausesOf(sentence, present ? presentIng : ingForm)) {
      let phrase = verb;
      const GUIDE = '(?:the )?(?:guide to the sample files|about these sample files)';
      let object = whole.replace(new RegExp(`(?:,\\s*|\\s+and\\s+)${GUIDE}\\b|\\b${GUIDE}(?:,\\s*|\\s+and\\s+)?`, 'gi'), '')
        .replace(/,?\s*(?:none of (?:them|which) (?:was |were |is |are )?sent|nothing (?:was |is )?sent)$/i, '')
        .replace(/\s+and\s*$|^\s*and\s+|,\s*$/g, '').replace(/\s+and\s+and\s+/g, ' and ').trim()
        .replace(/\b[\w-]+_[\w-]+\.(?:xlsx|xlsm|docx|pptx|csv|pdf|md|txt|eml|msg|json)\b/g, (m) => m.replace(/\.\w+$/, '').replace(/_/g, ' ').replace(/^Contoso\s+(?=\S+\s)/, ''));
      if (/^aside\b/i.test(object)) { phrase += ' aside'; object = object.replace(/^aside\s*/i, ''); }
      object = object.replace(/^\d+ (?:files|sources|items|documents):\s*(?:and\s+)?/i, '');
      // A count after a colon is kept when it fits; "10 sources in all" is not.
      const colon = object.match(/^(.*?):\s+(\d.*)$/);
      if (colon) object = /^\d+ (?:files|sources|items)(?: in all)?$/i.test(colon[2]) || `${phrase} ${object}`.length > ACT_MAX ? colon[1] : object;
      if (!object || object.split(' ').length < 2 && !/^\d/.test(object)) continue;
      const items = LISTING.test(phrase) ? object.split(/,\s+(?:then\s+)?(?=(?:the|a|an|plus)\b|\d|[A-Z])/).map((x) => x.replace(/^plus\s+/, '')) : [object];
      let line = '';
      const lines: string[] = [];
      for (const item of items) {
        const next = line ? `${line}, ${item}` : item;
        if (`${phrase} ${next}`.length > ACT_MAX && line) { lines.push(`${phrase} ${andLast(line)}`); line = item; } else line = next;
      }
      if (line) lines.push(`${phrase} ${items.length > 1 ? andLast(line) : line}`);
      for (const l of lines.map((x) => fit(x))) {
        const none = sent && /^(?:Drafting|Writing)\b/.test(l) && /\b(?:messages?|queries|letters?|requests?|emails?|replies|notes?|drafts?)\b/.test(l) && !/\bsen[dt]\b/.test(l);
        out.push(none && `${l}, none of them sent`.length <= ACT_MAX ? `${l}, none of them sent` : l);
      }
    }
  }
  return out.filter((x, i, a) => x.split(' ').length >= 3 && a.indexOf(x) === i);
}

/** The words of a line that say what it is about, to tell lines that say the same thing apart. */
const keyWords = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(' ').slice(1).filter((w) => w.length > 3 && !/^(?:aside|with|from|that|this|their|every|each)$/.test(w)).map((w) => w.replace(/s$/, ''));
/** Whether a line says much the same as one already shown with the same verb. */
const repeats = (line: string, shown: string[]) => {
  const words = keyWords(line);
  const verb = line.split(' ')[0];
  return shown.some((s) => {
    if (s.split(' ')[0] !== verb) return false;
    const have = new Set(keyWords(s));
    return words.length > 0 && words.filter((w) => have.has(w)).length / words.length >= 0.6;
  });
};

/** Up to `n` lines, taking from each list in turn and leaving out any that repeats a line already taken (here or in `shown`). */
const take = (n: number, shown: string[], ...lists: string[][]) => {
  const out: string[] = [];
  for (const l of lists) for (const x of l) if (out.length < n && !repeats(x, [...shown, ...out])) out.push(x);
  shown.push(...out);
  return out;
};

/** The words for a file's kind, as the cards say them. */
const docWord = (f: Facts) => {
  const doc = f.outputs.find((o) => o.kind === 'word' || o.kind === 'powerpoint');
  const name = f.howTo[`_${doc?.kind ?? 'word'}`];
  return name ? lowerFirst(unbracket(name)).replace(/^(?:the )?/, '').replace(/\s+(?:with|for|from|in)\s+.*$/, '') : doc?.kind === 'powerpoint' ? 'deck' : 'document';
};

/** A finding of the result card as the line Cowork shows when it finds it ('' when it does not fit on a line). */
function findingLine(item: string, lower: (s: string) => string): string {
  const id = item.match(/^([A-Z][A-Za-z]*-?\d+[A-Za-z]?):\s*(.+)$/);
  if (id) return fit(`Flagging ${id[1]}: ${lower(id[2])}`, ACT_MAX, true);
  const verb = /\b(?:is|are|was|were|has|have|had|will|would|can|cannot|must|should|may|might|does|did|looks?|says?|said|rests?|needs?|shows?|showed|falls?|fell|adds?|cites?|disagrees?|agrees?|lacks?|misses|missed|exceeds?|holds?|starts?|ends?|begins?|takes?|makes?|gives?|goes?|runs?|uses?|covers?|meets?|leaves?|remains?|differs?|conflicts?|matches?|depends?|includes?|requires?|expires?|expired|rose|rises?|slipped|moved|changed|owes?|reports?|lists?|records?|states?|claims?|asks?|asked)\b/;
  if (verb.test(item)) {
    const line = fit(`Noting that ${lower(item)}`, ACT_MAX, true);
    return verb.test(line) ? line : '';
  }
  return fit(`Looking into ${lower(item)}`, ACT_MAX, true);
}

/** A check of the result card as the line Cowork shows while it runs it. */
function checkLine(line: string): string {
  let name = line.replace(/^[^:]+:\s*/, '');
  const done = /\b(?:is|are|was|were|be|been|has|have)\b/.test(name) ? null : name.match(/^(.+?) (?:checked|tested|reviewed|verified|compared|confirmed) ((?:against|with|for|in|to)\b.*)$/);
  if (done) return fit(`Checking the ${lowerFirst(done[1].replace(/^the /i, ''))} ${done[2]}`, ACT_MAX, true);
  if (/^(?!(?:the|a|an|every|each|all|any|no|its|their|one)\b)[A-Za-z-]+ (?:is|are|has|have)\b/i.test(name)) name = `the ${lowerFirst(name)}`;
  return fit(/\b(?:is|are|has|have|agree|agrees|match|matches|covers|cover|cites|holds|met|done|set|meets?|uses?|reflects?|arrives?|leaves?|depends?|exists?|stays?|includes?|ties|reconciles?|adds|fits?)\b/.test(name) ? `Checking that ${lowerFirst(unbracket(name))}` : `Checking ${lowerFirst(unbracket(name))}`, ACT_MAX, true);
}

/** The four steps' action lines, as many as each step shows (five or six for the first, four or five for the rest). */
export function actions(f: Facts): string[][] {
  // The lines name no one but the person who asks: a line about someone else is left out.
  const anon = (xs: string[]) => xs.filter((x) => !namesSomeone(x, f.person.first));
  const fromDetails = f.stepDetails.map((d, i) => {
    const lines = actionsFrom(d);
    return anon(lines.length >= 2 ? lines : [...lines, ...actionsFrom(f.stepTexts[i] ?? '', true)]);
  });
  const shown: string[] = [];
  const n = f.samples.count || f.inputs.length;
  const first = [`Creating the ${n} sample sources${f.samples.guide ? ' and a guide' : ''}`];
  const reads = anon(f.inputs.slice(0, 6).map((x) => `Reading the ${lowerFirst(unbracket(x))}`));
  const setAside = anon(f.notUsed.map((x) => fit(`Setting aside ${notUsedPhrase(x)}`)));
  const aside = (x: string) => /^Setting aside/.test(x);
  const step1 = [...first, ...take(4, shown, fromDetails[0].filter((x) => !aside(x)), reads), ...take(1, shown, fromDetails[0].filter(aside), setAside)];
  const checks = anon(f.checks.lines.filter((l) => /^(Failed|Needs a look|Warning):/.test(l)).map(checkLine).filter(Boolean));
  const findings = anon(f.items.map((x) => findingLine(x, lowerName(f))).filter(Boolean));
  const step2 = take(5, shown, fromDetails[1], findings.slice(2), checks.slice(2));
  const step3 = take(5, shown, fromDetails[2], checks, findings);
  const drafts = /\bdraft/i.test(f.stepDetails[3]) ? [] : ['Drafting the messages, none of them sent'];
  const step4 = take(3, shown, fromDetails[3].filter((x) => !/^Nothing/.test(x)), drafts, f.items.length ? ['Listing the items for review with their owners'] : []);
  const files = f.outputs.length || 3;
  const made = [...new Set(f.outputs.map((o) => o.kind))].map((k) => (k === 'excel' ? 'the workbook' : k === 'word' ? `the ${docWord(f)}` : k === 'powerpoint' ? 'the deck' : k === 'html' ? 'the web page' : k === 'pdf' ? 'the PDF' : 'the files'));
  const closing = [`Building ${joinList(made.length ? made : ['the workbook', `the ${docWord(f)}`, 'the web page'])}`, `Saving ${['one', 'two', 'three', 'four', 'five'][files - 1] ?? files} files to your output folder`];
  while (step2.length < 4) step2.push(['Matching each source to what it says', 'Working through the figures with the scripts', 'Comparing the sources where they overlap', 'Noting where the evidence is thin'][step2.length]);
  while (step3.length < 4) step3.push(['Running the checks on every source', 'Checking every figure against its source', 'Listing what needs a person to decide', 'Ranking the items by what matters most'][step3.length]);
  return [step1, step2, step3, [...step4, ...closing.map((x) => fit(x))]];
}

/** A source left out, as the result card names it, in words ("the draft of this year's report rolled forward from last year"). */
function notUsedPhrase(x: string): string {
  const [name, about] = x.split(/(?<=\.)\s+(?=[A-Z])/).map(unstop);
  if (about && /^(?:A|An|The) /.test(about)) return lowerFirst(unbracket(about.split(/,\s+(?:so|which|because|as|but)\b/)[0]));
  // A file's name reads as words: "Contoso_Revised_Plan_DRAFT.xlsx" is "Revised Plan DRAFT".
  const named = unbracket(name ?? x).replace(/\.\w{2,5}$/, (m) => (/_/.test(name ?? '') ? '' : m)).replace(/_/g, ' ').replace(/^Contoso\s+(?=\S+\s)/, '').replace(/\s+-\s+/g, ' ');
  return /^[A-Z][a-z]+ [A-Z]/.test(named) && !/^(?:Draft|Forecast|Budget|Report|Plan|Program|Project) /.test(named) ? named : `the ${lowerFirst(named)}`;
}

// ---------------------------------------------------------------------------------------------------------------
// The other words

/** US spellings the library writes the UK way in its topics. */
const UK: Record<string, string> = { leveling: 'levelling', labeling: 'labelling', modeling: 'modelling', canceled: 'cancelled', analyze: 'analyse', organization: 'organisation', prioritization: 'prioritisation', optimization: 'optimisation' };
/** The noun a topic ends with for a request to check something ("review a supplier price change" is "Supplier Price Change Review"). */
const CHECK_NOUN: Record<string, string> = { review: 'Review', analyze: 'Analysis', analyse: 'Analysis', assess: 'Assessment', check: 'Check', evaluate: 'Evaluation', reconcile: 'Reconciliation', audit: 'Audit' };

/** Words in title case, as the library's topics are: small words stay small, initials and words with capitals stay as they are. */
function titleCase(s: string): string {
  const small = new Set(['a', 'an', 'and', 'the', 'of', 'to', 'in', 'on', 'for', 'or', 'by', 'at', 'with', 'from']);
  return s.split(' ').filter(Boolean).map((w, i) => {
    const lw = w.toLowerCase();
    const word = UK[lw] ?? w;
    if (i > 0 && small.has(lw)) return lw;
    return /[A-Z].*[A-Z&]|^[^a-z]*$/.test(word) ? word : word.split('-').map((p, k) => (k > 0 && small.has(p) ? p : p ? p[0].toUpperCase() + p.slice(1) : p)).join('-');
  }).join(' ');
}

/**
 * The topic Cowork gives the conversation, as the library's movies name it: what the request is about ("Help me with my monthly
 * review pack" is "Monthly Review Pack", "Help me review a supplier price change" is "Supplier Price Change Review"), else the
 * skill's name in words.
 */
export function topicOf(prompt: string, skill = ''): string {
  const p = clean(prompt).replace(/[.?!]$/, '');
  const fromSkill = () => {
    let s = skill.replace(/^(?:prepare|build|draft|write|run|handle|create|make)-/, '').replace(/-to-/g, '~to~').replace(/-/g, ' ').replace(/~/g, '-');
    // Initials and hyphenated words keep the form the request gives them ("KYC", "follow-up").
    for (const w of p.split(/\s+/)) {
      const bare = w.replace(/[^\w&-]/g, '');
      if (/-/.test(bare)) s = s.replace(new RegExp(`\\b${bare.replace(/-/g, ' ')}\\b`, 'i'), bare);
      else if (/^[A-Z&]{2,}$/.test(bare)) s = s.replace(new RegExp(`\\b${bare}\\b`, 'i'), bare);
    }
    return titleCase(s);
  };
  const m = p.match(/^(?:please\s+)?(?:can you\s+)?help me (?:to )?(?:with (?:my |our )?(.+)|((?:re-)?[a-z]+(?: up| together| through| out)?) (.+))$/i);
  if (!m) return fromSkill() || titleCase(p);
  if (m[1]) return titleCase(m[1].split(/\s+(?:for|using|from|against|across)\s+/i)[0]);
  const verb = m[2].toLowerCase();
  let object = m[3];
  // A request that is not about a thing ("respond to ...", "check that ...", "... of ...", a second verb) is named after the skill.
  if (/^(?:to|for|on|that|sure|whether|how|what|if)\b/i.test(object) || /\bof\b|\b(?:are|is|was|were|matches|match)\b/.test(object)
    || /\band (?:build|write|handle|draft|prepare|check|run|make|get)\b/i.test(object)) return fromSkill();
  object = object.split(/\s+(?:with|for|into|to|under|using|from|against|across|on|in|right|so|that)\s+/i)[0]
    .replace(/^(?:my|our|a|an|the|this|new|latest|today's|this week's|this month's)\s+/i, '').replace(/^(?:my|our|a|an|the|new)\s+/i, '')
    .replace(/\s+(?:early|today|now|quickly|first|again|correctly)$/i, '').replace(/\s+(?:my|our)\s+/gi, ' ');
  if (object.split(' ').length < 2) return fromSkill();
  const noun = CHECK_NOUN[verb];
  if (noun && !/\b(?:review|report|pack|brief|check|assessment|analysis|commentary|packet|briefing)$/i.test(object)) {
    object = `${object.replace(/ies$/, 'y').replace(/([^s])s$/, '$1')} ${noun}`;
  }
  return titleCase(object);
}

/** "a" or "an" before a word: initials go by how their first letter is said ("an FP&A", "an RFP", "a KYC"). */
const article = (w: string) => (/^[A-Z][A-Z&0-9]/.test(w) ? (/^[AEFHILMNORSX]/.test(w) ? 'an' : 'a') : /^(?:[aeio]|u(?![ns]i|ser|ti|sa)|hono|hour)/i.test(w) ? 'an' : 'a');
const numberWord = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);

/** The verb of the skill's summary in its plain form ("Prepares" is "prepare"). */
function summaryVerb(summary: string): string {
  const w = summary.split(' ')[0] ?? '';
  if (/^puts$/i.test(w)) return 'put together';
  if (/ies$/i.test(w)) return w.slice(0, -3).toLowerCase() + 'y';
  if (/(?:ches|shes|sses|xes)$/i.test(w)) return w.slice(0, -2).toLowerCase();
  if (/s$/i.test(w) && w.length > 3) return w.slice(0, -1).toLowerCase();
  return 'prepare';
}

/** What Cowork says it will do, from the request ("Help me build my radar" is "build your radar"), else from the summary's verb and the pack. */
function willDo(f: Facts, verb: string): string {
  const own = f.prompt.match(/^(?:please\s+)?help me (?:to )?((?!with\b)[a-z-]+(?: (?:together|up|through|out|on))?) (?:my|our) (.+?)[.?!]?$/i);
  if (own) return `${own[1].toLowerCase()} your ${own[2].split(/\s+(?:with|for|using|against|from|across)\s+/)[0]}`;
  const mine = f.prompt.match(/^(?:please\s+)?help me with (?:my|our) (.+?)[.?!]?$/i);
  if (mine && mine[1].split(' ').length <= 6) return `${verb} your ${mine[1]}`;
  return `${verb} your ${f.pack}`;
}

/** The summary's verb when it makes something ("builds", "drafts"), else "prepare": Cowork prepares a pack, it does not "re-engage" one. */
const makingVerb = (summary: string) => {
  const verb = summaryVerb(summary);
  return /^(?:prepare|build|draft|write|put together|assemble|compile|create|produce|update)$/.test(verb) ? verb : 'prepare';
};

/** A key figure of the result card in words ("20 of 22" and "Conditions evidenced" are "20 of 22 conditions evidenced"), or '' when it does not read as one. */
function tileWords(t: Tile): string {
  const label = unbracket(t.label.split(',')[0]);
  const value = t.value.trim();
  if (!label || !value) return '';
  const must = label.match(/^(?:must|needs?|to) (.+)$/i);
  if (must && (/^\d[\d,.]*$/.test(value) || /^(?:US\$|\$|€|£|A\$|C\$)[\d,.]+[KMB]?n?$/.test(value))) return `${value} to ${must[1]}`;
  if (/^\d[\d,.]*%?$|^\d+ of \d+$/.test(value)) return `${value} ${lowerFirst(label)}`;
  const unit = value.match(/^[\d,.]+ ([a-z]+)$/i)?.[1];
  const head = label.split(' ')[0].toLowerCase();
  if (unit && (unit.toLowerCase() === head || `${unit.toLowerCase()}s` === head || unit.toLowerCase() === `${head}s`)) return `${value} ${label.split(' ').slice(1).join(' ')}`;
  if (/^(?:US\$|\$|€|£|A\$|C\$)[\d,.]+[KMB]?n?$/.test(value)) return `${value} of ${lowerFirst(label)}`;
  return '';
}

/** The words of one movie. */
export type Script = ReturnType<typeof writeScript>;

/** Writes every word of the movie from its facts. */
export function writeScript(f: Facts) {
  const p = f.person;
  const role = unbracket(lowerFirst(f.persona)) || 'analyst';
  const verb = makingVerb(f.summary);
  const files = f.outputs.length || 3;
  const filesWord = numberWord(files);
  const acts = actions(f);
  const deciderCap = upperFirst(f.decider);
  const lead = f.lead.split(' · ').filter((x) => x && x !== f.company && !/^(?:amounts|figures|values) in\b|^the units\b|\b(?:thousands|millions|billions)$/i.test(x)).map((x) => lowerFirst(unbracket(x)));
  const kpi = lowerFirst(f.kpi || 'work delivered on time');
  const sources = f.samples.count;

  const anon = (xs: string[]) => xs.filter((x) => !namesSomeone(x, p.first));
  const m2Bullets = take(3, [],
    anon(lead.length ? [stop(`${f.company}, ${lead.slice(0, 2).join(', ')}`)] : []),
    anon(f.peopleSteps.slice(-1).map((x) => stop(upperFirst(x)))),
    anon(f.notUsed.map((x) => stop(`${upperFirst(notUsedPhrase(x))} is set aside`))),
    anon(f.peopleSteps.slice(0, -1).map((x) => stop(upperFirst(x)))),
  );
  const item = anon(f.items)[0];
  const firstItem = item ? unstop(item).replace(/^([A-Z][A-Za-z]*-?\d+[A-Za-z]?):\s*(\w)/, (_, id: string, c: string) => `${id}: ${c.toLowerCase()}`) : '';
  const headline = anon([f.headline])[0] ?? '';
  const m4 = [f.checks.summary, firstItem ? `First on the list${/^[A-Z][A-Za-z]*-?\d+[A-Za-z]?:/.test(firstItem) ? ' is' : ':'} ${lowerName(f)(firstItem)}.` : ''].filter(Boolean).join(' ') || stop(headline || `Your ${f.pack} is ready for review`);
  const sheet = f.outputs.find((o) => o.kind === 'excel');
  const pageFile = f.outputs.find((o) => o.kind === 'html');
  const howWorkbook = Object.entries(f.howTo).find(([k]) => /workbook/.test(k))?.[1] ?? '';
  const docKind = f.outputs.find((o) => o.kind === 'word' || o.kind === 'powerpoint');
  const howDoc = Object.entries(f.howTo).find(([k]) => !k.startsWith('_') && !/workbook|this page/.test(k))?.[1] ?? docKind?.text ?? '';
  const docName = f.howTo[`_${docKind?.kind ?? 'word'}`] ?? (docKind?.kind === 'powerpoint' ? 'deck' : 'document');
  const after = (s: string) => upperFirst(unstop(s.includes(': ') ? s.slice(s.indexOf(': ') + 2) : s));
  // A step's line on the welcome card without its "I", and without a second verb ("..., and set aside drafts").
  const capText = (i: number) => {
    let t = f.stepTexts[i] ? unstop(f.stepTexts[i]).replace(/^I (?:\w+)(?: (?:out|up|aside|through|together))? /, '') : '';
    const second = [...t.matchAll(/(?:,\s+(?:and\s+)?|\s+and\s+)([a-z-]+)\s+(\S+)/g)].find((m) => presentIng(m[1]) && OBJECT.test(m[2]));
    if (second?.index) t = t.slice(0, second.index);
    return t ? stop(upperFirst(t)) : stop(f.stepResults[i] || f.tasks[i]);
  };
  const tileText = joinList(f.tiles.map(tileWords).filter(Boolean)) || f.tiles.map((t) => `${t.label}: ${t.value}`).join('. ');
  return {
    topic: topicOf(f.prompt, f.skill),
    title: `Cowork demo: ${f.title}`,
    description: `A re-created screen recording of Cowork: ${f.title}, for ${f.company}, using the sample files.`,
    aria: `Re-created screen recording: ${f.title}`,
    avatar: p.initials,
    titleCard: {
      kick: `${f.industry} · ${f.persona}`, h1: f.title,
      sub: `Watch Cowork ${verb} the ${f.pack} for ${f.company}, using the sample files.`,
      steps: f.tasks, note: `You choose the information. ${deciderCap} ${/s$/.test(f.decider) ? 'approve' : 'approves'} the ${f.pack}.`,
      foot: `${f.company} and every person named are fictitious. The Cowork screens are re-created, and the processing is shown as a time-lapse. The figures, cards and files are the skill’s own output on the sample files.`,
    },
    endCard: {
      h1: sources ? `From ${sources} sources to ${article(f.pack)} ${f.pack} ready for review` : `From the sources to ${article(f.pack)} ${f.pack} ready for review`,
      tiles: f.tiles, kpi,
    },
    question: {
      q: 'Which information should I use? Everything stays in your Microsoft 365 tenant. I work with your permissions, read only what you choose or confirm, and nothing is moved, shared or sent.',
      sample: `Made-up data for ${f.company}${f.period ? `, ${lowerFirst(unbracket(f.period))}` : ''}. Your own files are not touched.`,
      search: `I look for ${joinList(f.inputs.slice(0, 3).map((x) => `the ${lowerFirst(unbracket(x))}`)) || 'the files this work needs'}, and show you what I find before I use it.`,
    },
    welcome: `Welcome. I will ${willDo(f, verb)} in four steps, and you stay in charge throughout.`,
    acts,
    m2: { intro: sources ? `I created ${sources} made-up sources${f.samples.guide ? ' and a guide' : ''}. This is what they show:` : 'I read the sources. This is what they show:', bullets: m2Bullets },
    m4,
    closing: [
      stop(headline || f.checks.summary || `Your ${f.pack} is ready for review`),
      { open: sheet?.name ?? '', page: pageFile?.name ?? '' },
      'Would you like me to draft the messages for the people who need to act? They would stay as drafts for you to send.',
    ] as const,
    captions: [
      { title: 'Ask for the work in plain words', text: `${p.first}, ${article(role)} ${role}, asks Cowork as ${p.she} would ask a colleague.` },
      { title: 'Cowork says what it will do, and why', text: `Four steps and ${filesWord} files. ${p.first} stays in charge, and ${p.her} data stays in ${p.her} Microsoft 365 tenant.` },
      { title: `${upperFirst(p.she === 'they' ? p.first : p.she)} chooses the information`, text: `The sample files, ${p.her} own files, or a search of ${p.her} Microsoft 365. Here, the sample files.` },
      ...f.tasks.map((t, i) => ({ title: `It ${lowerFirst(t)}`, text: capText(i) })),
      { title: `The ${f.pack} is ready for review`, text: stop(upperFirst(tileText || f.stepResults[3] || headline || f.pack)) },
      { title: 'The workbook opens on a one-page summary', text: stop(howWorkbook ? after(howWorkbook) : 'Key figures, the story and the items for review') },
      { title: `The ${lowerFirst(docName)}`, text: stop(howDoc ? after(howDoc) : 'Every section with its sources, ready to edit') },
      { title: `A page to take to ${p.her} manager`, text: `What Cowork did, how to read the results, and the KPI it moves: ${kpi}.` },
    ],
    status: [
      'Tracing through the steps',
      f.inputs.length >= 2 && `Reading the ${lowerFirst(unbracket(f.inputs[0]))} and the ${lowerFirst(unbracket(f.inputs[1]))}`.length <= 60
        ? `Reading the ${lowerFirst(unbracket(f.inputs[0]))} and the ${lowerFirst(unbracket(f.inputs[1]))}`
        : f.inputs.length ? fit(`Reading the ${lowerFirst(unbracket(f.inputs[0]))}`, 60) : 'Reading the sources',
      'Leaving no stone unturned', 'Working through the tricky bits', 'Tracing through the steps', 'Working through the tricky bits', 'Tracing through the steps',
    ],
    pops: f.samples.names.filter((n) => /\.(xlsx|docx|csv|pptx)$/i.test(n) && !/about[_ ]these/i.test(n)).slice(0, 2),
  };
}

/** A list in words: "a, b and c". */
function joinList(xs: string[]): string {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}
