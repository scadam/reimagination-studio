import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { listArg as list, textArg as text } from '../analysis/schemas';
import { normaliseCase } from '../case';
import { defaultModel, listModels } from '../copilot/client';
import { runAgent, structuredTool, type Progress } from '../copilot/run';
import { getWorkshop, now, readSettings, updateWorkshop } from '../data';
import { githubToken } from '../github';
import { languageInstruction } from '../i18n/locales';
import type { User } from '../identity/session';
import { NARRATION_BEATS, type DemoFlow, type DemoKit, type FilmEdit, type FilmSnapshot, type FilmTheme, type NarrationBeat, type Workshop } from '../model';
import { longTextMessage } from '../text-fit';
import { filmKey } from './basis';
import { ACCENTS, fitWords, GOALS, LIMITS, limitsText, MOTIFS, MUSIC, tidyFilm, type FilmSpec } from './film-spec';
import { hasTheme, themeOf, toneText, withTheme } from './theme';

/*
 * The film changed in the person's own words after the demo was designed (the Demo tab's "Change the film"). A model returns
 * only what changes, and the change is checked as a design is (the engine's own fields, its counts and the lengths its boxes hold), so
 * the film never shows a cut-off line or a field the engine cannot draw. The film keeps following the designed process (its steps stay
 * mapped to the stages, whose labels alone may change), the narration changes with it, and the film before the change is kept with its
 * media for Undo. The live demo's steps and documents do not change. A change of style (restyled) is kept and undone the same way.
 */

/** Lists the model sends as one item, or not at all, are accepted. */
export const many = <S extends z.ZodType>(item: S) => z.preprocess((v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]), z.array(item));
/** An object, which a model may also send as JSON text, or as null for none. */
export const objectArg = z.preprocess((v) => {
  if (v === null) return {};
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return v; }
}, z.record(z.string(), z.unknown()));

/** What the model sends to save_film: only the film's fields, narration lines and stage names that change, and a note for the person. */
export const FilmChanges = z.object({
  film: objectArg.optional().describe('Only the fields of the movie\'s spec that change, each whole as the spec holds it (the whole kpi object, the whole labels object, every item of a list such as pills or outputs). Leave out every field that stays as it is.'),
  narration: many(z.object({
    beat: z.preprocess((v) => String(v ?? '').trim().toLowerCase(), z.string()),
    text: text(200).describe('One spoken sentence, at most 120 characters; empty to take the line out.'),
  })).optional().describe(`Only the narration lines that change, by beat (${NARRATION_BEATS.join(', ')}).`),
  stages: list(7, 60).optional().describe(`Only to rename the stages of the strip across the top of the movie: every stage's label, in order, each at most ${LIMITS['flow.stage']} characters.`),
  note: text(300).describe('One sentence for the person, in the movie\'s language: what changed, or why nothing could.'),
});
/** A change to the film as the model sent it, once read: what applyFilmChanges checks. */
export type FilmChangesInput = z.output<typeof FilmChanges>;

/** The film and its narration after a change, and whether anything in them changed. */
export type FilmChange = { film: FilmSpec; narration: DemoKit['narration']; flow?: DemoFlow; changed: boolean };

/** JSON with every object's keys in order, so that two values compare equal whatever order their keys were written in. */
const stable = (v: unknown) => JSON.stringify(v, (_key, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  : x));

/**
 * The design's film and narration with the changes a model returned, checked as a design is: the engine's own fields only, each
 * whole; the counts and lengths the engine's layout holds (`strict` while the model is still asked to shorten text); as many steps as
 * before when they are mapped to the designed process, whose stages may only be renamed; narration lines by beat, six at least.
 * A problem the film had before the change is not the change's to fix, so only new ones are sent back.
 */
export function applyFilmChanges(kit: Pick<DemoKit, 'film' | 'narration' | 'flow'>, v: FilmChangesInput, options: { strict?: boolean } = {}): { change?: FilmChange; problems: string[] } {
  const problems: string[] = [];
  const before = tidyFilm(kit.film, { strict: options.strict });
  const fields = Object.keys(before.spec).filter((k) => k !== 'id' && k !== 'flow');
  const merged: Record<string, unknown> = { ...kit.film };
  for (const [key, value] of Object.entries(v.film ?? {})) {
    if (key === 'id') continue;
    if (key === 'flow') problems.push('film.flow is the designed process and does not change here: to rename its stages, give stages (every label, in order).');
    else if (!fields.includes(key)) problems.push(`film.${key} is not part of the movie; its fields are ${fields.join(', ')}.`);
    else merged[key] = value;
  }
  const known = new Set(before.problems);
  const after = tidyFilm(merged, { strict: options.strict });
  problems.push(...after.problems.filter((p) => !known.has(p)).map((p) => `film.${p}`));
  const film: FilmSpec = { ...after.spec };
  delete film.flow;

  // The film's steps are mapped to the stages of the designed process: their number stays, and the stages may only be renamed.
  const strip = kit.flow?.stages ?? before.spec.flow?.stages;
  if (strip && after.spec.steps.length !== before.spec.steps.length) {
    problems.push(`film.steps: keep ${before.spec.steps.length} steps, each mapped to its stage of the designed process; change only their words.`);
  }
  let labels = strip?.map((s) => s.label);
  if (v.stages?.length) {
    const max = LIMITS['flow.stage'];
    if (!strip) problems.push('stages: this movie has no strip of stages to rename.');
    else if (v.stages.length !== strip.length) problems.push(`stages: give every stage's label, in order: ${strip.length} labels; there are ${v.stages.length}.`);
    else {
      v.stages.forEach((label, i) => { if (label.length > max * (options.strict ? 1 : 1.25)) problems.push(`stages[${i}]: ${longTextMessage(label.length, max)}: "${label}".`); });
      labels = v.stages.map((label) => fitWords(label, max));
    }
  }
  let flow: DemoFlow | undefined;
  if (kit.flow) {
    flow = { ...kit.flow, stages: kit.flow.stages.map((s, i) => ({ ...s, label: labels?.[i] ?? s.label })) };
    film.flow = { stages: flow.stages.map(({ label, who }) => ({ label, who })), at: flow.steps, decide: flow.decide };
  } else if (before.spec.flow) {
    film.flow = { ...before.spec.flow, stages: before.spec.flow.stages.map((s, i) => ({ ...s, label: labels?.[i] ?? s.label })) };
  }

  const lines = new Map<NarrationBeat, string>(kit.narration.map((n) => [n.beat, n.text]));
  for (const [i, n] of (v.narration ?? []).entries()) {
    if (!(NARRATION_BEATS as readonly string[]).includes(n.beat)) { problems.push(`narration[${i}].beat "${n.beat}" must be one of ${NARRATION_BEATS.join(', ')}.`); continue; }
    if (n.text) lines.set(n.beat as NarrationBeat, n.text);
    else lines.delete(n.beat as NarrationBeat);
  }
  const narration = NARRATION_BEATS.filter((b) => lines.has(b)).map((beat) => ({ beat, text: lines.get(beat)! }));
  if (narration.length < Math.min(6, kit.narration.length)) problems.push(`The narration keeps at least six lines; there would be ${narration.length}.`);

  if (problems.length) return { problems };
  const changed = stable(film) !== stable(before.spec) || stable(narration) !== stable(kit.narration);
  return { change: { film, narration, ...(flow ? { flow } : {}), changed }, problems };
}

/** How many films before a change Undo can bring back, and how many changes the design lists. */
const UNDO_LIMIT = 5;
const EDIT_LIMIT = 20;

/** The design with a change to its film: the change recorded (its id names the media made next) and the film before it kept for Undo. */
export function withEdit(kit: DemoKit, change: FilmChange, edit: FilmEdit): DemoKit {
  const before: FilmSnapshot = {
    film: kit.film, narration: kit.narration, ...(kit.flow ? { flow: kit.flow } : {}), ...(kit.edits?.length ? { edits: kit.edits } : {}),
    ...(kit.media ? { media: kit.media } : {}), ...(kit.theme ? { theme: kit.theme } : {}),
  };
  const { media: _media, ...rest } = kit;
  return {
    ...rest, film: change.film as unknown as Record<string, unknown>, narration: change.narration, ...(change.flow ? { flow: change.flow } : {}),
    edits: [...(kit.edits ?? []), edit].slice(-EDIT_LIMIT), undo: [before, ...(kit.undo ?? [])].slice(0, UNDO_LIMIT),
  };
}

/** The design with its film as it was before the last change, with the media made for it then; undefined when no change is kept. */
export function undoEdit(kit: DemoKit): DemoKit | undefined {
  const [previous, ...older] = kit.undo ?? [];
  if (!previous) return undefined;
  const { flow: _flow, edits: _edits, media: _media, undo: _undo, theme: _theme, ...rest } = kit;
  return {
    ...rest, film: previous.film, narration: previous.narration, ...(previous.flow ? { flow: previous.flow } : {}),
    ...(previous.edits?.length ? { edits: previous.edits } : {}), ...(previous.media ? { media: previous.media } : {}), ...(older.length ? { undo: older } : {}),
    ...(previous.theme ? { theme: previous.theme } : {}),
  };
}

/**
 * The design with its film in another style: the style's music, accent colour and backdrop, recorded as a change (so its media are made
 * under a key of their own, and Undo brings back the style before); undefined when the film already has the style.
 */
export function restyled(kit: DemoKit, theme: FilmTheme, edit: Pick<FilmEdit, 'id' | 'at'>): DemoKit | undefined {
  if (themeOf(kit) === theme && hasTheme(kit.film, theme)) return undefined;
  const film = withTheme(kit.film, theme) as unknown as FilmSpec;
  return { ...withEdit(kit, { film, narration: kit.narration, ...(kit.flow ? { flow: kit.flow } : {}), changed: true }, { ...edit, instruction: '', note: '', theme }), theme };
}

const SYSTEM = `You change a concept movie exactly as the person asks and keep everything else as it is. The movie opens a live demo of
Copilot Cowork for an organisation: an engine draws it from the spec below, and the narration is spoken over it.

Return only what changes, each part whole: in the "film" field, the top-level fields that change (the whole kpi object, the whole labels object,
every item of a list such as pills or outputs); in narration, the lines that change, by beat; in stages, every label of the strip
across the top, in order, only to rename its stages. Leave out everything that stays.

The result card (people may call it the end card) shows kpi.label above either today's figure and the new one (kpi.from and kpi.to:
the movie counts from one to the other) or one figure for the gain with its unit (kpi.gain, for example "20%", and kpi.unit, for
example "faster" or "fewer errors": the movie counts up to it). To show the other form, give the whole kpi object in that form only.
The card also shows film.goal (one of ${GOALS.join(', ')}), then result_line and the pills.

Figures: a figure the person gives is shown as they give it. When they ask for a form without giving the figure (for example "as a
percentage"), work it out from the case's headline outcome below and say so in the note. Never invent a figure that neither the
person nor the case gives.

The movie tells one story: when a change makes a narration line untrue (the result line names the old figure, a renamed persona),
change that line too, and keep the movie agreeing with the demo it opens. Keep to the counts and lengths; text over its box is sent back:
${limitsText()}
accent: one of ${ACCENTS.join(', ')}; music: one of ${MUSIC.join(', ')}; motif: one of ${MOTIFS.join(', ')} (with its labels); bg: 0, 1 or 2.

What does not change here: the number of steps (each is mapped to a stage of the designed process; their words may change), the
stages themselves (only their labels), the engine's own words (the tags such as "Today" and "With Copilot Cowork", and the closing
Copilot Cowork title with its line), the order and timing of the scenes, and the live demo's prompts and documents. When the person
asks for one of these, change nothing for it and say so in the note.

Write the movie's words in the language below; film.goal stays one of its three English values. The note is one sentence for the
person, in the same language: what changed, or why nothing could. Respond only by calling save_film; if it answers with problems,
fix exactly those and call it again with all the changes.`;

const round = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

/** The case's headline outcome, with how far it moves from today in each form the result card can show it. */
function headlineText(w: Workshop): string {
  const c = w.case ? normaliseCase(w.case) : undefined;
  const o = c?.outcomes.find((x) => x.headline) ?? c?.outcomes[0];
  if (!o) return '(none: the case has no outcome yet)';
  const from = o.baseline.value, to = o.target.value;
  const lines = [`${o.name}${o.measure ? ` (${o.measure})` : ''}: today ${from ?? 'unknown'}, target ${to ?? 'unknown'}; unit ${o.unit}; ${o.better === 'down' ? 'lower' : 'higher'} is better.`];
  if (from !== null && to !== null && from !== 0 && from !== to) {
    lines.push(`As a change from today: ${round(Math.abs((to - from) / from) * 100)}% ${to < from ? 'lower' : 'higher'}${o.unit === '%' ? `, or ${round(Math.abs(to - from))} percentage points` : ''}.`);
  }
  return lines.join('\n');
}

function brief(w: Workshop, kit: DemoKit, instruction: string): string {
  const { flow: _flow, id: _id, ...film } = kit.film;
  const strip = kit.flow?.stages ?? (kit.film.flow as FilmSpec['flow'])?.stages;
  return [
    `# What the person asks\n${instruction}`,
    `# The movie's spec now\n${JSON.stringify(film, null, 1)}`,
    strip ? `# The strip of stages across the top (only their labels may change, with stages)\n${strip.map((s, i) => `${i + 1}. ${s.label}`).join('\n')}` : '',
    `# The narration now, one line per beat, in order\n${kit.narration.map((n) => `${n.beat}: ${n.text}`).join('\n')}`,
    `# The case's headline outcome (the result card's figures come from it unless the person gives one)\n${headlineText(w)}`,
    `# The live demo the movie opens (it does not change here)\nTitle: ${kit.title}\nPremise: ${kit.premise}\nPersona: ${kit.persona}`,
  ].filter(Boolean).join('\n\n');
}

/**
 * Changes the film and its narration as the person asks, checked to fit the engine, in the film's own language. The film before the
 * change is kept for Undo; nothing is saved when nothing in the film changes (the note then says why).
 */
export async function customiseFilm(user: User, workshopId: string, instruction: string, say: Progress): Promise<{ note: string; changed: boolean }> {
  const workshop = await getWorkshop(user, workshopId);
  const kit = workshop.demoKit;
  if (!kit) throw new Error('Design the demo first.');
  const settings = await readSettings(user);
  const models = await listModels(await githubToken(user));
  const model = settings.analysisModel && models.some((m) => m.id === settings.analysisModel) ? settings.analysisModel : defaultModel(models);
  if (!model) throw new Error('No model is available to this account.');
  say('Changing the movie');
  let made: FilmChange | undefined;
  let note = '';
  const save = structuredTool('save_film', 'Save the changes to the movie: only the fields and narration lines that change, with a note saying what changed.', FilmChanges, (v, call) => {
    if (!v.note) return 'Not saved: give note, one sentence saying what changed (or why nothing could), and call save_film again with all the changes.';
    const { change, problems } = applyFilmChanges(kit, v, { strict: call.strict });
    if (!change) return `Not saved. Fix these and call save_film again with all the changes:\n${problems.slice(0, 20).map((p) => `- ${p}`).join('\n')}`;
    made = change;
    note = v.note;
    return change.changed ? 'Saved.' : 'Saved: nothing in the movie changes.';
  });
  await runAgent({
    user, model, effort: 'medium',
    system: `${SYSTEM}\n\n${toneText(themeOf(kit))}\n\n${languageInstruction(kit.locale)}`,
    prompt: brief(workshop, kit, instruction),
    tools: [save],
    onProgress: say,
    until: () => (made ? undefined : 'Call save_film now.'),
    maxTurns: 3,
  });
  if (!made) throw new Error('The change could not be applied. Try rephrasing.');
  const change = made;
  if (!change.changed) return { note, changed: false };
  const edit: FilmEdit = { id: randomBytes(4).toString('hex'), instruction: instruction.slice(0, 600), note, at: now(), model };
  const key = filmKey(kit);
  await updateWorkshop(user, workshopId, (w) => {
    // Designed again, changed again or undone meanwhile: this change was made to a film that is no longer there.
    if (!w.demoKit || filmKey(w.demoKit) !== key) throw new Error('The demo changed while its movie was being changed. Try again.');
    w.demoKit = withEdit(w.demoKit, change, edit);
  });
  return { note, changed: true };
}

/** Brings back the film as it was before the last change asked of it; false when there is none to undo. */
export async function undoFilmEdit(user: User, workshopId: string): Promise<boolean> {
  return updateWorkshop(user, workshopId, (w) => {
    const previous = w.demoKit && undoEdit(w.demoKit);
    if (!previous) return false;
    w.demoKit = previous;
    return true;
  });
}

/**
 * Gives the film another style at once (see restyled): its media are then made again, with the style's music and the narrator's pace.
 * The narration's words take the style's tone when they are next written. Changed is false when the film already has the style.
 */
export async function changeFilmTheme(user: User, workshopId: string, theme: FilmTheme): Promise<{ changed: boolean }> {
  const edit = { id: randomBytes(4).toString('hex'), at: now() };
  return updateWorkshop(user, workshopId, (w) => {
    if (!w.demoKit) throw new Error('Design the demo first.');
    const next = restyled(w.demoKit, theme, edit);
    if (!next) return { changed: false };
    w.demoKit = next;
    return { changed: true };
  });
}
