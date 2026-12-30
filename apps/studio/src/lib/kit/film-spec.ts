/**
 * The concept film's spec, as the film engine reads it (config/scenarios/app/film-engine.js): the fields, their counts and the lengths
 * the engine's layout holds. The limits are the ones the Cowork Industry Scenarios films were checked against (validate_spec.py in the
 * app's source). A spec the model writes is checked here; what is wrong goes back to the model in words. Text over its box goes back
 * too, so the film never shows a cut-off line; only once the model has been asked twice is text a little over its box kept to its words.
 */
import { fitText, longTextMessage } from '../text-fit';

/** The film's accent colours, as the engine names them; violet by default. */
export const ACCENTS = ['violet', 'blue', 'pink', 'teal', 'amber', 'green', 'cyan', 'purple'] as const;
/** The music the film's sound is mixed over; calm by default. */
export const MUSIC = ['calm', 'confident', 'original', 'uplifting', 'dramatic'] as const;
/** How the film's first act pictures today's work: a pile of documents, a spreadsheet, an inbox or a calendar. */
export const MOTIFS = ['docs', 'sheet', 'inbox', 'calendar'] as const;
/** The engine shows the goal on the result card; localisation maps these three values to the viewer's language. */
export const GOALS = ['Increase revenue', 'Reduce costs', 'Manage risks'] as const;
/** The kinds of source the film shows the agent reading: a Word file, a workbook, a deck, a PDF, mail, data or a chat. */
export const SOURCE_TYPES = ['word', 'excel', 'ppt', 'pdf', 'mail', 'data', 'chat'] as const;
/** The kinds of output the film shows the agent making: a Word document, a workbook, a deck or an HTML page. */
export const OUTPUT_TYPES = ['word', 'excel', 'ppt', 'page'] as const;

/** One thing the agent makes in the film, with what the engine draws of it for its type: title, sections, a table, tabs or figures. */
export type FilmOutput = {
  type: (typeof OUTPUT_TYPES)[number]; name: string; cap?: string; title?: string; meta?: string; summary?: string; sections?: string[];
  cols?: string[]; rows?: string[][]; hl?: number; tabs?: string[]; label?: string; sub?: string; kpis?: [string, string][]; title2?: string;
};
/** A concept film as the engine reads it: the person's day today, the task and its sources, the agent's steps and outputs, the result. */
export type FilmSpec = {
  id: string; accent: (typeof ACCENTS)[number]; music: (typeof MUSIC)[number]; motif: (typeof MOTIFS)[number]; bg: number;
  persona: string; industry: string; today: string[]; captions: string[]; decider: string; decide_line: string;
  /** The result: today's figure and the new one (from, to), or the gain and its unit. */
  kpi: { label: string; gain?: string; unit?: string; from?: string; to?: string }; goal: (typeof GOALS)[number];
  labels: { late: string; stamp?: string; doc?: string; docsub?: string; cols?: string[]; err?: string; err2?: string; box?: string; flag?: string; counts?: number[]; month?: string; dl?: string };
  title: string; pain: { fig?: string; label?: string; line?: string }; role_short: string; pinned: string[]; projects: string[];
  prompt: string; task_title: string; intro: string; sources: [string, (typeof SOURCE_TYPES)[number]][]; steps: string[]; reply: string[];
  outputs: FilmOutput[]; send: { subject: string; title?: string }; result_line: string; pills: string[];
  /** The designed process the film follows (Studio designs since 2.7): its stages, the stage of each step, and the stage where the person decides. */
  flow?: FilmFlow;
};
/** Who works at a stage of the designed process: the person, the agent (Cowork with its skills) or a system. */
export const FLOW_WHO = ['person', 'agent', 'system'] as const;
/** The designed process the film follows: its stages and who works at each, the stage of each step, and where the person decides. */
export type FilmFlow = { stages: { label: string; who: (typeof FLOW_WHO)[number] }[]; at: number[]; decide: number };

/** Most characters each text holds (from the library's films and the engine's boxes). */
export const LIMITS = {
  persona: 43, industry: 41, today: 30, captions: 28, decider: 32, decide_line: 44, 'kpi.label': 57, 'kpi.gain': 8, 'kpi.unit': 23, 'kpi.from': 9, 'kpi.to': 9,
  'labels.late': 24, 'labels.stamp': 11, 'labels.doc': 30, 'labels.docsub': 24, 'labels.cols': 10, 'labels.err': 9, 'labels.box': 16, 'labels.flag': 9,
  'labels.month': 16, 'labels.dl': 14, title: 30, 'pain.fig': 8, 'pain.label': 54, 'pain.line': 36, role_short: 22, pinned: 26, projects: 22,
  prompt: 128, task_title: 44, intro: 124, sources: 28, steps: 36, reply: 124, 'send.subject': 62, result_line: 46, pills: 22,
  'output.name': 16, 'output.cap': 46, 'output.meta': 72, 'output.summary': 200, 'output.section': 42, 'output.col': 18, 'output.tab': 16,
  'output.label': 24, 'output.sub': 72, 'output.title2': 44, 'output.kpi': 30, 'flow.stage': 30,
} as const;
const TITLE_MAX = { word: 60, excel: 70, ppt: 44, page: 40 } as const;
const COLS = { word: [3, 3], excel: [4, 5], ppt: [3, 4], page: [3, 4] } as const;
const ROWS = { word: [4, 4], excel: [5, 7], ppt: [3, 4], page: [4, 5] } as const;
/** Characters each cell holds in a document and a workbook, by column; a status mark (+ ~ !) is not counted. */
const CELLS: Record<string, number[]> = { word: [18, 50, 30], 'excel:4': [34, 28, 26, 22], 'excel:5': [29, 22, 20, 19, 16] };
/** A slide's or a page's table is measured across: the widest cell of each column (or its heading), added up. */
const ACROSS = { ppt: 78, page: 92 } as const;

const s = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : '');

/**
 * Text within `max` characters: whole sentences when they fit, else shortened at a clause or a word, never with an ellipsis (the film shows
 * whole words). The model is asked to write over-long text again first; this is what is left after that.
 */
export function fitWords(text: string, max: number): string {
  return fitText(s(text), max, max);
}

/** How far over its limit a text may be and still be kept to its words, once the model has been asked to shorten it twice. */
const SLACK = 1.25;

type Text = (path: string, v: unknown, max: number, min?: number) => string;
type List = (path: string, v: unknown, count: number | [number, number], max: number) => string[];
type Pick = <T extends string>(path: string, v: unknown, allowed: readonly T[], fallback: T) => T;

/**
 * The spec made to fit the engine where it can be (cells keep their status mark), and the problems that need the model: wrong counts,
 * missing parts, and text over its box (`strict`, while the model is still being asked) or far over it (after that).
 */
export function tidyFilm(raw: Record<string, unknown>, options: { strict?: boolean } = {}): { spec: FilmSpec; problems: string[] } {
  const problems: string[] = [];
  const slack = options.strict ? 1 : SLACK;
  const text: Text = (path, v, max, min = 1) => {
    const t = s(v);
    if (t.length < min) { problems.push(`${path} is missing.`); return t; }
    if (t.length > max * slack) problems.push(`${path}: ${longTextMessage(t.length, max)}: "${t}".`);
    return fitWords(t, max);
  };
  const list: List = (path, v, count, max) => {
    const a = Array.isArray(v) ? v.map(s).filter(Boolean) : [];
    const [lo, hi] = Array.isArray(count) ? count : [count, count];
    if (a.length < lo || a.length > hi) problems.push(`${path} must have ${lo === hi ? lo : `${lo} to ${hi}`} items; it has ${a.length}.`);
    return a.slice(0, hi).map((x, i) => text(`${path}[${i}]`, x, max));
  };
  const pick: Pick = (path, v, allowed, fallback) => {
    if (allowed.includes(v as never)) return v as typeof fallback;
    if (v !== undefined) problems.push(`${path} must be one of ${allowed.join(', ')}.`);
    return fallback;
  };
  const r = raw as Record<string, any>;
  const motif = pick('motif', r.motif, MOTIFS, 'docs');
  const labels = (r.labels ?? {}) as Record<string, unknown>;
  const L: FilmSpec['labels'] = { late: text('labels.late', labels.late, LIMITS['labels.late']) };
  if (motif === 'docs') {
    L.stamp = text('labels.stamp', labels.stamp, LIMITS['labels.stamp']);
    L.docsub = text('labels.docsub', labels.docsub, LIMITS['labels.docsub']);
    if (s(labels.doc)) L.doc = text('labels.doc', labels.doc, LIMITS['labels.doc']);
  } else if (motif === 'sheet') {
    L.cols = list('labels.cols', labels.cols, 4, LIMITS['labels.cols']);
    L.err = text('labels.err', labels.err, LIMITS['labels.err']);
    L.err2 = text('labels.err2', labels.err2, LIMITS['labels.err']);
  } else if (motif === 'inbox') {
    L.box = text('labels.box', labels.box, LIMITS['labels.box']);
    L.flag = text('labels.flag', labels.flag, LIMITS['labels.flag']);
    const counts = Array.isArray(labels.counts) ? labels.counts.map(Number).filter((n) => Number.isInteger(n) && n >= 0) : [];
    if (counts.length !== 4 || counts.some((n, i) => i > 0 && n < counts[i - 1])) problems.push('labels.counts must be 4 rising whole numbers (the inbox filling up).');
    L.counts = counts.length === 4 ? counts : [12, 37, 64, 88];
  } else {
    L.month = text('labels.month', labels.month, LIMITS['labels.month']);
    L.dl = text('labels.dl', labels.dl, LIMITS['labels.dl']);
  }
  const pain = (r.pain ?? {}) as Record<string, unknown>;
  const P: FilmSpec['pain'] = s(pain.fig)
    ? { fig: text('pain.fig', pain.fig, LIMITS['pain.fig']), label: text('pain.label', pain.label, LIMITS['pain.label']) }
    : { line: text('pain.line', pain.line, LIMITS['pain.line']) };
  const sources = (Array.isArray(r.sources) ? r.sources : []).slice(0, 4).map((x: unknown, i: number): [string, (typeof SOURCE_TYPES)[number]] => {
    const pair = Array.isArray(x) ? x : [(x as Record<string, unknown>)?.name, (x as Record<string, unknown>)?.type];
    return [text(`sources[${i}].name`, pair[0], LIMITS.sources), pick(`sources[${i}].type`, pair[1], SOURCE_TYPES, 'word')];
  });
  if (!sources.length || (Array.isArray(r.sources) && r.sources.length > 4)) problems.push('Show one to four sources actually used by the job.');
  if (sources.reduce((n, x) => n + x[0].length, 0) > 92) problems.push('The source names together are too long for two rows of chips: keep each near 20 characters.');
  const outputs = (Array.isArray(r.outputs) ? r.outputs : []).slice(0, 3).map((o: Record<string, any>, i: number) => output(o ?? {}, i, text, list, pick, problems, slack));
  if (!outputs.length || (Array.isArray(r.outputs) && r.outputs.length > 3)) problems.push('Show one to three outputs the person actually receives.');
  const kpi = (r.kpi ?? {}) as Record<string, unknown>;
  const send = (r.send ?? {}) as Record<string, unknown>;
  const spec: FilmSpec = {
    id: s(r.id) || 'demo', accent: pick('accent', r.accent, ACCENTS, 'violet'), music: pick('music', r.music, MUSIC, 'calm'), motif,
    bg: Number.isInteger(r.bg) ? Math.abs(Number(r.bg)) % 3 : 1,
    persona: text('persona', r.persona, LIMITS.persona), industry: text('industry', r.industry, LIMITS.industry),
    today: list('today', r.today, 4, LIMITS.today), captions: list('captions', r.captions, 4, LIMITS.captions),
    decider: text('decider', r.decider, LIMITS.decider), decide_line: text('decide_line', r.decide_line, LIMITS.decide_line),
    kpi: s(kpi.from) || s(kpi.to)
      ? { label: text('kpi.label', kpi.label, LIMITS['kpi.label']), from: text('kpi.from', kpi.from, LIMITS['kpi.from']), to: text('kpi.to', kpi.to, LIMITS['kpi.to']) }
      : { label: text('kpi.label', kpi.label, LIMITS['kpi.label']), gain: text('kpi.gain', kpi.gain, LIMITS['kpi.gain']), unit: text('kpi.unit', kpi.unit, LIMITS['kpi.unit']) },
    goal: pick('goal', r.goal, GOALS, 'Reduce costs'),
    labels: L, title: text('title', r.title, LIMITS.title), pain: P, role_short: text('role_short', r.role_short, LIMITS.role_short),
    pinned: list('pinned', r.pinned, 4, LIMITS.pinned), projects: list('projects', r.projects, 2, LIMITS.projects),
    prompt: text('prompt', r.prompt, LIMITS.prompt, 30), task_title: text('task_title', r.task_title, LIMITS.task_title), intro: text('intro', r.intro, LIMITS.intro, 20),
    sources, steps: list('steps', r.steps, [5, 6], LIMITS.steps), reply: list('reply', r.reply, 2, LIMITS.reply), outputs,
    send: { subject: text('send.subject', send.subject, LIMITS['send.subject']), ...(s(send.title) ? { title: text('send.title', send.title, 34) } : {}) },
    result_line: text('result_line', r.result_line, LIMITS.result_line), pills: list('pills', r.pills, 3, LIMITS.pills),
  };
  const flow = filmFlow(r.flow, spec.steps.length);
  if (flow) spec.flow = flow;
  return { spec, problems };
}

/**
 * The flow a spec carries, when it is whole: two to seven stages, the stage of each of the film's steps (never going back) and the stage
 * where the person decides. The Studio writes it from a design it has checked (kit/write.ts); anything else is left out.
 */
export function filmFlow(raw: unknown, steps: number): FilmFlow | undefined {
  const f = raw as { stages?: unknown; at?: unknown; decide?: unknown } | null | undefined;
  if (!f || !Array.isArray(f.stages) || !Array.isArray(f.at)) return undefined;
  const stages = f.stages.map((x) => {
    const o = (x ?? {}) as { label?: unknown; who?: unknown };
    return { label: fitWords(s(o.label), LIMITS['flow.stage']), who: (FLOW_WHO as readonly unknown[]).includes(o.who) ? o.who as FilmFlow['stages'][number]['who'] : 'agent' };
  });
  if (stages.length < 2 || stages.length > 7 || stages.some((x) => !x.label)) return undefined;
  const at = f.at.map(Number);
  if (at.length !== steps || at.some((x, i) => !Number.isInteger(x) || x < 0 || x >= stages.length || (i > 0 && x < at[i - 1]))) return undefined;
  const decide = Number(f.decide);
  return { stages, at, decide: Number.isInteger(decide) && decide >= 0 && decide < stages.length ? decide : stages.length - 1 };
}

function output(o: Record<string, any>, i: number, text: Text, list: List, pick: Pick, problems: string[], slack: number): FilmOutput {
  const p = `outputs[${i}]`;
  const type = pick(`${p}.type`, o.type, OUTPUT_TYPES, 'word');
  const out: FilmOutput = { type, name: text(`${p}.name`, o.name, LIMITS['output.name']) };
  // The third output is only a card: a type and a name.
  if (i === 2) return out;
  out.cap = text(`${p}.cap`, o.cap, LIMITS['output.cap']);
  out.title = text(`${p}.title`, o.title, TITLE_MAX[type]);
  const [c0, c1] = COLS[type], [r0, r1] = ROWS[type];
  const cols = list(`${p}.cols`, o.cols, [c0, c1], LIMITS['output.col']);
  out.cols = cols;
  const limits = type === 'word' || type === 'excel' ? CELLS[type === 'excel' ? `excel:${cols.length}` : type] : undefined;
  const rows = (Array.isArray(o.rows) ? o.rows : []).filter(Array.isArray) as unknown[][];
  if (rows.length < r0 || rows.length > r1) problems.push(`${p}.rows must have ${r0 === r1 ? r0 : `${r0} to ${r1}`} rows; it has ${rows.length}.`);
  const markOf = (c: string) => (/^[+~!]/.test(c) ? c[0] : '');
  out.rows = rows.slice(0, r1).map((row, ri) => {
    if (row.length !== cols.length) problems.push(`${p}.rows[${ri}] must have ${cols.length} cells, one per column; it has ${row.length}.`);
    return cols.map((_, ci) => {
      const cell = s(row[ci]);
      const mark = markOf(cell);
      const body = cell.slice(mark.length);
      if (!limits) return cell;
      const max = limits[ci] ?? 22;
      if (body.length > max * slack) problems.push(`${p}.rows[${ri}][${ci}] (the cell holds ${max}): ${longTextMessage(body.length, max)}: "${body}".`);
      return mark + fitWords(body, max);
    });
  });
  if (type === 'ppt' || type === 'page') {
    const across = ACROSS[type];
    const widths = () => cols.map((c, ci) => Math.max(c.length, ...out.rows!.map((r) => r[ci].length - markOf(r[ci]).length)));
    const total = widths().reduce((a, b) => a + b, 0);
    if (total > across * slack) problems.push(`${p}: the table's widest cells add up to ${total} characters, over the ${across} allowed: write the cells again, shorter.`);
    else if (total > across) {
      // A little too wide: the widest column's cells are cut at a word until the table fits.
      const w = widths(), ci = w.indexOf(Math.max(...w)), cap = w[ci] - (total - across);
      out.rows = out.rows.map((r) => r.map((c, i) => (i === ci ? markOf(c) + fitWords(c.slice(markOf(c).length), cap) : c)));
    }
  }
  out.hl = Number.isInteger(o.hl) && o.hl >= 0 && o.hl < out.rows.length ? o.hl : 0;
  if (type === 'word') {
    out.sections = list(`${p}.sections`, o.sections, 3, LIMITS['output.section']);
    out.summary = text(`${p}.summary`, o.summary, LIMITS['output.summary'], 40);
    if (s(o.meta)) out.meta = text(`${p}.meta`, o.meta, LIMITS['output.meta']);
  } else if (type === 'excel') {
    out.tabs = list(`${p}.tabs`, o.tabs, 3, LIMITS['output.tab']);
    if (!out.rows.some((r) => /^[+~!]/.test(r[r.length - 1] ?? ''))) problems.push(`${p}: the last column is a status, each cell starting + (good), ~ (check) or ! (needs attention).`);
  } else {
    // A slide shows the first of its sections as its heading (one to three are given); a page shows two.
    if (type === 'ppt') {
      out.sections = list(`${p}.sections`, o.sections, [1, 3], LIMITS['output.section']);
      if (out.sections[0]) out.sections[0] = text(`${p}.sections[0]`, out.sections[0], 26);
    } else out.sections = list(`${p}.sections`, o.sections, 2, 32);
    out.label = text(`${p}.label`, o.label, LIMITS['output.label']);
    out.sub = text(`${p}.sub`, o.sub, LIMITS['output.sub']);
    const kpis = (Array.isArray(o.kpis) ? o.kpis : []).filter(Array.isArray).slice(0, 3) as unknown[][];
    if (kpis.length !== 3) problems.push(`${p}.kpis must have 3 pairs of [figure, label].`);
    out.kpis = kpis.map((k, ki) => [text(`${p}.kpis[${ki}][0]`, k[0], 8), text(`${p}.kpis[${ki}][1]`, k[1], LIMITS['output.kpi'])]);
    if (type === 'ppt') out.title2 = text(`${p}.title2`, o.title2 ?? o.sections?.[1], LIMITS['output.title2']);
  }
  return out;
}

/** The lengths, in words, for the model's instructions. */
export function limitsText(): string {
  return [
    `persona ≤ ${LIMITS.persona}; industry ≤ ${LIMITS.industry}; title ≤ ${LIMITS.title}; role_short ≤ ${LIMITS.role_short}; task_title ≤ ${LIMITS.task_title}`,
    `today: 4 steps of today's work, ≤ ${LIMITS.today} each; captions: 4 things Cowork does, ≤ ${LIMITS.captions} each`,
    `decider ≤ ${LIMITS.decider}; decide_line ≤ ${LIMITS.decide_line} (for example "The chief financial officer decides")`,
    `kpi: label ≤ ${LIMITS['kpi.label']}, and either from and to (today's figure and the new one, each ≤ ${LIMITS['kpi.from']}, in the same form, for example "80%" and "95%" or "9 days" and "4 days"; prefer this when the case has a baseline and a target) or gain ≤ ${LIMITS['kpi.gain']} (a figure such as "6" or "40%") with unit ≤ ${LIMITS['kpi.unit']} (for example "more a year")`,
    `motif docs: labels.stamp ≤ ${LIMITS['labels.stamp']}, labels.docsub ≤ ${LIMITS['labels.docsub']}; sheet: labels.cols 4 × ≤ ${LIMITS['labels.cols']}, labels.err and labels.err2 ≤ ${LIMITS['labels.err']}; inbox: labels.box ≤ ${LIMITS['labels.box']}, labels.flag ≤ ${LIMITS['labels.flag']}, labels.counts 4 rising whole numbers; calendar: labels.month ≤ ${LIMITS['labels.month']}, labels.dl ≤ ${LIMITS['labels.dl']}; always labels.late ≤ ${LIMITS['labels.late']} (the red chip that ends today's scene)`,
    `pain: either line ≤ ${LIMITS['pain.line']}, or fig ≤ ${LIMITS['pain.fig']} with label ≤ ${LIMITS['pain.label']}`,
    `pinned: 4 recent chats ≤ ${LIMITS.pinned}; projects: 2 ≤ ${LIMITS.projects}; prompt 60–${LIMITS.prompt}; intro 40–${LIMITS.intro}`,
    `sources: 1 to 4 [name ≤ ${LIMITS.sources}, type word|excel|ppt|pdf|mail|data|chat], about 20 characters each; steps: 5 or 6, ≤ ${LIMITS.steps} each`,
    `reply: 2 sentences ≤ ${LIMITS.reply} (wrap the key phrase of the first in **…**; the second names the one item that needs the person)`,
    `outputs: 1 to 3, never pad. Show up to two in full: word (cols 3, rows 4, cells ≤ 18/50/30, sections 3, summary 90–200, meta optional), excel (cols 4–5, rows 5–7, tabs 3, last column a status, each starting + ~ or !), ppt (cols 3–4, rows 3–4, the widest cells of each column adding up to at most ${ACROSS.ppt} characters, sections 1 ≤ 26 (the slide's heading), title2 ≤ ${LIMITS['output.title2']}, label, sub, kpis 3 × [figure ≤ 8, label]) or page (cols 3–4, rows 4–5, at most ${ACROSS.page} characters across, sections 2 ≤ 32, label, sub, kpis 3 × [figure ≤ 8, label]); each with name ≤ ${LIMITS['output.name']}, cap ≤ ${LIMITS['output.cap']}, title and hl (the row to highlight). Optional third: type and name only`,
    `send.subject 12–${LIMITS['send.subject']}; result_line ≤ ${LIMITS.result_line}; pills: 3 benefits ≤ ${LIMITS.pills}; goal: Increase revenue, Reduce costs or Manage risks`,
  ].join('\n');
}
