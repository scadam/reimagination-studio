import { z } from 'zod';
import { listArg as list, textArg as text } from '../analysis/schemas';
import { defaultModel, listModels } from '../copilot/client';
import { runAgent, structuredTool, type Progress } from '../copilot/run';
import { getWorkshop, now, readSettings, updateWorkshop } from '../data';
import { saved } from '../demo/script';
import { filmFolder } from '../film/render';
import { githubToken } from '../github';
import { isLocale, languageInstruction, localeInfo, type Locale } from '../i18n/locales';
import type { User } from '../identity/session';
import type { DemoKit, FilmVariant } from '../model';
import { deletePrefix } from '../store';
import { filmKey } from './basis';
import { applyFilmChanges, many, objectArg } from './customise';
import { fitWords, GOALS, limitsText, tidyFilm, type FilmSpec } from './film-spec';
import { themeOf, toneText } from './theme';

/*
 * The film in another language, beside the main one (the Demo tab's "Add a language"): a model writes its on-screen words and its
 * narration again in that language, checked as a change to the film is (the engine's fields, counts and the lengths its boxes hold),
 * while what is not words stays the main film's (its style, motif, goal, the types of its sources and outputs). Its media are made
 * with a voice in that language (lib/film/render.ts). A version follows the film it was written from: when the film changes, it is
 * out of date until it is written again, and designing the demo again starts without it.
 */

/** The fields of the film's spec that hold no words: a language version keeps the main film's. */
const FIXED = new Set(['id', 'accent', 'music', 'motif', 'bg', 'goal', 'flow']);

/** What the model sends to save_language: the whole film's words in the language, every narration line, every stage label and the title. */
export const LanguageArgs = z.object({
  title: text(90).describe('The demo\'s title in the language, at most 60 characters.'),
  film: objectArg.describe('Every field of the movie\'s spec given, each whole, with its words in the language: the same fields and counts.'),
  narration: many(z.object({
    beat: z.preprocess((v) => String(v ?? '').trim().toLowerCase(), z.string()),
    text: text(200).describe('One spoken sentence, at most 120 characters.'),
  })).describe('Every narration line, one per beat, as given.'),
  stages: list(7, 60).optional().describe('Every label of the strip of stages across the top of the movie, in order.'),
});
/** A language version as the model sent it, once read: what applyLanguage checks. */
export type LanguageInput = z.output<typeof LanguageArgs>;

/** The spec's fields that hold words, as the model is given them. */
export function wordsOf(film: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(tidyFilm(film).spec).filter(([k]) => !FIXED.has(k)));
}

const stagesOf = (kit: Pick<DemoKit, 'film' | 'flow'>) => kit.flow?.stages ?? (kit.film.flow as FilmSpec['flow'])?.stages;

/** Whether a language version was written from the film as it is now. */
export const variantCurrent = (kit: Pick<DemoKit, 'version' | 'locale' | 'edits'>, v: Pick<FilmVariant, 'from'>) => v.from === filmKey(kit);

/** Whether the film can be written in this language: one the Studio speaks, other than the film's own. */
export const canAddLanguage = (kit: Pick<DemoKit, 'locale'>, locale: unknown): locale is Locale => isLocale(locale) && locale !== kit.locale;

/**
 * The film in another language from what a model wrote, checked as a change to the film is: every field with words given, whole; every
 * narration line, by beat; every stage label; and what is not words kept as the main film has it (the types of the sources and outputs,
 * the rows they highlight, the inbox's counts, the style, the motif and the goal).
 */
export function applyLanguage(kit: Pick<DemoKit, 'film' | 'narration' | 'flow'>, v: LanguageInput, options: { strict?: boolean } = {}): { variant?: Pick<FilmVariant, 'title' | 'film' | 'narration'>; problems: string[] } {
  const problems: string[] = [];
  const main = tidyFilm(kit.film).spec;
  const given = v.film;
  const fields = Object.keys(main).filter((k) => !FIXED.has(k));
  const missing = fields.filter((k) => given[k] === undefined || given[k] === null || given[k] === '');
  if (missing.length) problems.push(`film: give every field with its words in the language, each whole; missing: ${missing.join(', ')}.`);
  const film: Record<string, unknown> = Object.fromEntries(fields.filter((k) => !missing.includes(k)).map((k) => [k, given[k]]));
  if (Array.isArray(film.sources)) {
    if (film.sources.length !== main.sources.length) problems.push('Keep the same source count as the main movie.');
    film.sources = film.sources.map((x: unknown, i: number) => {
      const pair = Array.isArray(x) ? x : [(x as Record<string, unknown>)?.name, (x as Record<string, unknown>)?.type];
      return [pair[0], main.sources[i]?.[1] ?? pair[1]];
    });
  }
  if (Array.isArray(film.outputs)) {
    if (film.outputs.length !== main.outputs.length) problems.push('Keep the same output count as the main movie.');
    film.outputs = film.outputs.map((o: unknown, i: number) => {
      const was = main.outputs[i];
      return o && typeof o === 'object' && was ? { ...(o as Record<string, unknown>), type: was.type, ...(was.hl !== undefined ? { hl: was.hl } : {}) } : o;
    });
  }
  if (film.labels && typeof film.labels === 'object' && main.labels.counts) film.labels = { ...(film.labels as Record<string, unknown>), counts: main.labels.counts };

  const lines = new Map(v.narration.filter((n) => n.text).map((n) => [n.beat, n.text]));
  const beats = kit.narration.map((n) => n.beat);
  const unsaid = beats.filter((b) => !lines.has(b));
  if (unsaid.length) problems.push(`narration: give every line, one for each of ${beats.join(', ')}; missing: ${unsaid.join(', ')}.`);
  const strip = stagesOf(kit);
  if (strip && !v.stages?.length) problems.push(`stages: give every label of the strip of stages, in order: ${strip.length} labels.`);
  if (!v.title) problems.push('title is missing.');

  const { change, problems: found } = applyFilmChanges(kit, {
    film, narration: beats.filter((b) => lines.has(b)).map((beat) => ({ beat, text: lines.get(beat)! })), stages: v.stages, note: '',
  }, options);
  problems.push(...found);
  if (problems.length || !change) return { problems };
  return { variant: { title: fitWords(v.title, 90), film: change.film as unknown as Record<string, unknown>, narration: change.narration }, problems };
}

const SYSTEM = `You write a concept movie again in another language. The movie opens a live demo of Copilot Cowork for an organisation: an
engine draws it from the spec below, and the narration is spoken over it. Write every word on screen and every narration line in the
language below, as a native speaker would say them to this team: the same meaning, facts, figures, names and order, in plain words.

Return the whole movie, not only what changes: in the "film" field, every field of the spec given, each whole (every item of every list; the whole
kpi, labels, pain and send objects; each output with all its fields); in narration, every line, by beat; in stages, every label of the
strip of stages, in order; and the demo's title. Keep what is not words as it is: the number of items in every list, the types of the
sources and outputs, the status mark (+ ~ !) at the start of a table cell, and the **…** around the key phrase of the first reply. Write
figures as the language writes them. Product names stay as they are: Copilot, Copilot Cowork, Cowork, Work IQ, Word, Excel, PowerPoint,
Teams, Outlook. Film.goal is not given: it stays one of ${GOALS.join(', ')}.

The words must fit the same boxes: keep to these lengths in characters, and prefer a short common word to a long one:
${limitsText()}

Respond only by calling save_language; if it answers with problems, fix exactly those and call it again with the whole movie.`;

function brief(kit: DemoKit): string {
  const strip = stagesOf(kit);
  return [
    `# The movie's spec, in ${localeInfo(kit.locale).english}\n${JSON.stringify(wordsOf(kit.film), null, 1)}`,
    strip ? `# The strip of stages across the top\n${strip.map((s, i) => `${i + 1}. ${s.label}`).join('\n')}` : '',
    `# The narration, one line per beat, in order\n${kit.narration.map((n) => `${n.beat}: ${n.text}`).join('\n')}`,
    `# The demo's title\n${kit.title}`,
  ].filter(Boolean).join('\n\n');
}

/**
 * Writes the demo's film in another language (its on-screen words, its narration in the style's tone and its title) and keeps it beside the
 * main film, in place of the version in that language made before. Its media are made apart (makeVariantMedia, renderVariantVideo).
 */
export async function writeFilmLanguage(user: User, workshopId: string, locale: Locale, say: Progress): Promise<FilmVariant> {
  const started = Date.now();
  const workshop = await getWorkshop(user, workshopId);
  const kit = workshop.demoKit;
  if (!kit) throw new Error('Design the demo first.');
  if (!canAddLanguage(kit, locale)) throw new Error('Choose another language for the movie.');
  const settings = await readSettings(user);
  const models = await listModels(await githubToken(user));
  const model = settings.analysisModel && models.some((m) => m.id === settings.analysisModel) ? settings.analysisModel : defaultModel(models);
  if (!model) throw new Error('No model is available to this account.');
  say('Writing the movie in another language');
  let made: Pick<FilmVariant, 'title' | 'film' | 'narration'> | undefined;
  const save = structuredTool('save_language', 'Save the movie written in the language: every field with words, every narration line, every stage label and the title.', LanguageArgs, (v, call) => {
    const { variant, problems } = applyLanguage(kit, v, { strict: call.strict });
    if (!variant) return `Not saved. Fix these and call save_language again with the whole movie:\n${problems.slice(0, 20).map((p) => `- ${p}`).join('\n')}`;
    made = variant;
    return 'Saved.';
  });
  const strip = stagesOf(kit);
  await runAgent({
    user, model, effort: 'medium',
    system: `${SYSTEM}\n\n${toneText(themeOf(kit))}\n\n${languageInstruction(locale)}`,
    prompt: brief(kit),
    tools: [save],
    onProgress: say,
    until: () => (made ? undefined : 'Call save_language now, with the whole movie.'),
    maxTurns: 4,
    // Demo mode has no model to write another language: the version keeps the film's own words, so the rest of the way can be seen.
    demo: async (run) => { await saved(run, 'save_language', { title: kit.title, film: wordsOf(kit.film), narration: kit.narration, ...(strip ? { stages: strip.map((s) => s.label) } : {}) }); },
  });
  if (!made) throw new Error('The movie could not be written in that language. Try again.');
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  console.log(`[film] ${workshopId}: written in ${locale} in ${seconds}s with ${model}`);
  const from = filmKey(kit);
  const variant: FilmVariant = { locale, ...made, at: now(), model, from, designSeconds: seconds };
  const before = await updateWorkshop(user, workshopId, (w) => {
    // Designed again, changed or undone meanwhile: this version was written from a film that is no longer there.
    if (!w.demoKit || filmKey(w.demoKit) !== from) throw new Error('The demo changed while its movie was being changed. Try again.');
    const old = w.demoKit.variants?.find((x) => x.locale === locale);
    w.demoKit.variants = [...(w.demoKit.variants ?? []).filter((x) => x.locale !== locale), variant];
    return old;
  });
  // The media of the version it replaces are not needed any more.
  if (before?.media) await deletePrefix(filmFolder(user, workshopId, before.media.key)).catch(() => undefined);
  return variant;
}

/** Takes away the film's version in a language, with its media; false when there is none. */
export async function removeFilmLanguage(user: User, workshopId: string, locale: string): Promise<boolean> {
  const gone = await updateWorkshop(user, workshopId, (w) => {
    const v = w.demoKit?.variants?.find((x) => x.locale === locale);
    if (!w.demoKit || !v) return undefined;
    const rest = w.demoKit.variants!.filter((x) => x.locale !== locale);
    if (rest.length) w.demoKit.variants = rest;
    else delete w.demoKit.variants;
    return v;
  });
  if (gone?.media) await deletePrefix(filmFolder(user, workshopId, gone.media.key)).catch(() => undefined);
  return Boolean(gone);
}
