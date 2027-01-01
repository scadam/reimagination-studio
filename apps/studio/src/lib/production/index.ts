import { track } from '../analytics';
import { getWorkshop, readSettings, readTree } from '../data';
import { deckFresh } from '../deck/basis';
import type { DeckMedia } from '../deck/render';
import { writeDeckStory } from '../deck/story';
import type { PluginValidation } from '../export/scenario';
import { filmAvailable, filmBusy, filmPart, renderFilmVideo } from '../film/render';
import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE, type Locale } from '../i18n/locales';
import type { User } from '../identity/session';
import { kitFresh } from '../kit/basis';
import { changeFilmTheme } from '../kit/customise';
import { documentsZip } from '../kit/documents';
import { writeDemoKit } from '../kit/write';
import { pluginSkill, type FilmTheme, type Workshop } from '../model';
import { getJson, rewriteJson } from '../store';
import { addArtifact, freshTag, type StoredArtifact } from '../studio-mcp/artifacts';
import { deckPack } from '../studio-mcp/deck-pack';
import { makeDeck, makePlugin, taggedName, ZIP } from '../studio-mcp/packs';
import { linksOf } from '../studio-mcp/views';
import { productionConfig, type ProductionConfig } from './config';

/*
 * The demo pack, made on the server from the demo design so that everything in it agrees: the design (the flow with each prompt in full,
 * the demonstration documents and the concept film with its narration), the film drawn as an MP4 and embedded in the executive deck, the
 * plugin, and the documents as a zip. Nothing is recorded in Cowork and no demo tenant is used.
 */

/** What became of a pack's film: made (with its length in seconds), skipped or failed, and why. */
export type FilmOutcome = { status: 'made' | 'skipped' | 'failed'; reason?: string; seconds?: number };
/**
 * What a pack makes. video_deck: the concept film as an MP4 and the deck that embeds it (no skills needed). interactive: those and the
 * demonstration documents for the live demo's prompts, with the plugin when skills are forged. full: everything, the plugin included.
 */
export const PRODUCTION_SCOPES = ['video_deck', 'interactive', 'full'] as const;
/** One of the scopes a pack is made in. */
export type ProductionScope = (typeof PRODUCTION_SCOPES)[number];
/** A demo pack as made: the deck, the MP4, the plugin with its validation, the documents, and what became of the film and the design. */
export type Production = {
  workshopId: string;
  scope: ProductionScope;
  deck: StoredArtifact;
  /** The concept film as an MP4 of its own, when it was drawn. */
  video?: StoredArtifact;
  plugin?: { artifact: StoredArtifact; validation: PluginValidation; version: string; name: string };
  documents?: StoredArtifact;
  film: FilmOutcome;
  design: { version: number; locale: Locale; designed: boolean };
};

/** How a pack's job reports while it runs: progress in per cent with its step, notes for the person, and the signal that stops it. */
export type ProductionContext = { report: (percent: number, step: string) => void; say: (note: string) => void; signal?: AbortSignal };

/** Refuses a pack over the person's daily allowance; the connector answers it as rate-limited. */
export class ProductionLimit extends Error {}
/** Refuses a pack the workshop is not ready for (not analysed, no skills for a full one, no design); the connector says what to do next. */
export class ProductionNotReady extends Error {}

// The allowance is the person's who asks for the pack, also when a service owner makes one in a colleague's workspace.
const runsKey = (user: Pick<User, 'partition' | 'actor'>) => `u/${(user.actor ?? user).partition}/production/runs.json`;
const today = () => new Date().toISOString().slice(0, 10);

/** Packs the person may still start today. */
export async function runsLeft(user: Pick<User, 'partition' | 'actor'>, cfg = productionConfig(), day = today()): Promise<number> {
  const r = await getJson<{ day: string; count: number }>(runsKey(user)).catch(() => null);
  return cfg.dailyRuns - (r?.day === day ? r.count : 0);
}

/** Counts a pack against the person's daily allowance and returns how many are left today; refuses one over it. */
export async function claimRun(user: Pick<User, 'partition' | 'actor'>, cfg = productionConfig(), day = today()): Promise<number> {
  return rewriteJson<{ day: string; count: number }, number>(runsKey(user), () => ({ day, count: 0 }), (r) => {
    if (r.day !== day) { r.day = day; r.count = 0; }
    if (r.count >= cfg.dailyRuns) throw new ProductionLimit(`You have made ${r.count} demo packs today, the most this Studio allows in a day. Try again tomorrow.`);
    r.count += 1;
    return cfg.dailyRuns - r.count;
  });
}

/** What this Studio can make now, and why not when it cannot. */
export function productionFeatures(cfg: ProductionConfig = productionConfig()) {
  const film = filmAvailable();
  return { film: film.ok, ...(!film.ok ? { film_reason: film.reason } : {}), busy: filmBusy(), runs_per_day: cfg.dailyRuns };
}

/** The next version of the workshop's plugin, so that a pack made again replaces the one installed before. */
export function nextVersion(current?: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(current ?? '');
  return m ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : '1.0.0';
}

const why = (error: unknown) => (error instanceof Error && error.message ? error.message : 'It could not be made.').slice(0, 400);
const localeOf = async (user: User): Promise<Locale> => (await readSettings(user)).language ?? DEFAULT_LOCALE;

/**
 * The demo designed for the workshop: kept while it still matches the analysis, the skills and the servers in this language, designed
 * (again) otherwise or when `redesign` asks, in the style `theme` asks for (else the one chosen before). A design that fails leaves the one
 * before (or none) and says why; the deck then falls back.
 */
export async function ensureDesign(user: User, workshopId: string, o: { redesign?: boolean; locale?: Locale; strict?: boolean; theme?: FilmTheme }, ctx: Pick<ProductionContext, 'say'>): Promise<{ designed: boolean }> {
  const w = await getWorkshop(user, workshopId);
  if (!w.analysedAt) return { designed: false };
  if (w.qualification && !w.suggestions.length) {
    if (o.strict) throw new ProductionNotReady(w.qualification.next);
    return { designed: false };
  }
  const locale = o.locale ?? await localeOf(user);
  if (!o.redesign && w.demoKit && kitFresh(w, locale)) return { designed: false };
  try {
    await writeDemoKit(user, workshopId, ctx.say, { theme: o.theme });
    return { designed: true };
  } catch (error) {
    if (o.strict) throw error;
    ctx.say(`The demo could not be designed again: ${why(error).slice(0, 160)}`);
    return { designed: false };
  }
}

/**
 * The film for a deck, drawn from the current design: made when the Studio can draw films (kept, so a deck made again reuses it), else the
 * deck has the film's placeholder and the outcome says why.
 */
export async function filmForDeck(user: User, workshopId: string, ctx: Pick<ProductionContext, 'report' | 'say' | 'signal'>, from = 0, to = 100): Promise<{ media?: DeckMedia; film: FilmOutcome; video?: Buffer }> {
  const can = filmAvailable();
  if (!can.ok) return { film: { status: 'skipped', reason: can.reason } };
  if (!(await getWorkshop(user, workshopId)).demoKit) return { film: { status: 'skipped', reason: 'The demo has not been designed yet: analyse the evidence first.' } };
  try {
    // renderFilmVideo brings the film's media up to date first (the design, and the voice), and reuses the MP4 when they are.
    ctx.report(from, 'Drawing the movie');
    const video = await renderFilmVideo(user, workshopId, (f) => ctx.report(from + Math.round(f * (to - from)), `Drawing the movie for the deck (${Math.round(f * 100)}%)`), ctx.say, ctx.signal);
    const w = await getWorkshop(user, workshopId);
    const poster = await filmPart(user, w, 'poster');
    if (!poster) throw new Error('The movie\'s poster is missing.');
    return { media: { film: { data: video, poster, mime: 'video/mp4' } }, film: { status: 'made', ...(w.demoKit?.media?.seconds ? { seconds: w.demoKit.media.seconds } : {}) }, video };
  } catch (error) {
    ctx.say(`The movie could not be drawn: ${why(error).slice(0, 160)}`);
    return { film: { status: 'failed', reason: why(error) } };
  }
}

/**
 * Everything a deck is made from, brought up to date: the slide copy, the demo design (the demo slide's prompts, the documents and the
 * film come from it, so they agree) and, when the deck shows the film, the film itself, in the style `theme` asks for (else its own). Used
 * by the demo pack, create_presentation and the Export menu (which then draws the deck in the browser with the film it downloads). The
 * slide copy is written while the film is drawn: neither needs the other, so the deck is ready one model run sooner.
 */
export async function prepareDeck(user: User, workshopId: string, o: { film: boolean; redesign?: boolean; strictDesign?: boolean; theme?: FilmTheme }, ctx: ProductionContext): Promise<{ media?: DeckMedia; film?: FilmOutcome; designed: boolean; video?: Buffer }> {
  const locale = await localeOf(user);
  ctx.report(2, 'Designing the demo');
  const { designed } = await ensureDesign(user, workshopId, { redesign: o.redesign, locale, strict: o.strictDesign, theme: o.theme }, ctx);
  // A design kept as it was takes the style as a change (none when it has it already); without a design there is no film to style.
  if (o.theme) await changeFilmTheme(user, workshopId, o.theme).catch(() => undefined);
  const w = await getWorkshop(user, workshopId);
  let story: Promise<void> = Promise.resolve();
  if (w.analysedAt && !deckFresh(w, locale)) {
    ctx.report(18, 'Writing the slides');
    story = writeDeckStory(user, workshopId, ctx.say).then(() => undefined, (error) => { ctx.say(`The slides keep their default words (${why(error).slice(0, 120)})`); });
  }
  if (!o.film || (w.qualification && !w.suggestions.length)) { await story; return { designed }; }
  if (w.demoKit && !kitFresh(w, locale)) {
    await story;
    return { designed, film: { status: 'skipped', reason: 'The workshop has changed since this demo was designed.' } };
  }
  const [{ media, film, video }] = await Promise.all([filmForDeck(user, workshopId, ctx, 26, 88), story]);
  return { media, film, designed, video };
}

/** The demonstration documents of the design as one zip artifact, for the person to download and add to a Cowork task. */
export async function documentsArtifact(user: User, w: Workshop, customerName: string): Promise<StoredArtifact> {
  const kit = w.demoKit;
  if (!kit) throw new ProductionNotReady('The demo has not been designed yet.');
  const tree = await readTree(user);
  const links = linksOf(tree.processes.find((p) => p.id === w.processId));
  const tag = await freshTag(user);
  return addArtifact(user, {
    workshopId: w.id, kind: 'demo_documents', fileName: taggedName(`${customerName} - ${w.name} - ${tFor(kit.locale)('demo.documentsName')}`, tag, '.zip'), mime: ZIP,
    bytes: await documentsZip(kit, customerName), buildTag: tag, audience: 'internal', customerName, tpid: links?.tpid, links, workshopTitle: w.name,
  });
}

/** The concept film as an MP4 of its own, for the person to share or play apart from the deck. */
export async function videoArtifact(user: User, w: Workshop, customerName: string, bytes: Buffer): Promise<StoredArtifact> {
  const tree = await readTree(user);
  const links = linksOf(tree.processes.find((p) => p.id === w.processId));
  const tag = await freshTag(user);
  return addArtifact(user, {
    workshopId: w.id, kind: 'video', fileName: taggedName(`${customerName} - ${w.name} - ${tFor(w.demoKit?.locale ?? DEFAULT_LOCALE)('demo.filmTitle')}`, tag, '.mp4'),
    mime: 'video/mp4', bytes, buildTag: tag, audience: 'customer', customerName, tpid: links?.tpid, links, workshopTitle: w.name,
  });
}

/** Why a workshop cannot have a pack of this scope yet, or nothing when it can. */
export function productionNeeds(w: Pick<Workshop, 'analysedAt' | 'skills' | 'qualification' | 'suggestions'>, scope: ProductionScope): string | undefined {
  if (!w.analysedAt) return 'The workshop has not been analysed yet.';
  if (w.qualification && !w.suggestions.length) return w.qualification.next;
  if (scope === 'full' && !w.skills.some(pluginSkill)) return 'The workshop has no Cowork skills or Autopilot routines for the plugin to carry.';
  return undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// The pack

/**
 * Makes the demo pack for a workshop, as far as its scope asks (see PRODUCTION_SCOPES). The workshop must be analysed; a full pack needs
 * forged skills (the plugin carries them), and its demo servers should be built first, so that the design's prompts and documents can use
 * their records. The plugin is the account team's (internal) unless the pack asks for the organisation's (contract 2.14.0): from Workshop 2
 * on, the organisation tests the plugin on their own. The film has the style `theme` asks for (FILM_THEMES), else its own.
 */
export async function produceDemo(user: User, workshopId: string, o: { redesign?: boolean; scope?: ProductionScope; pluginAudience?: 'internal' | 'customer'; theme?: FilmTheme; requireComplete?: boolean }, ctx: ProductionContext): Promise<Production> {
  const scope = o.scope ?? 'full';
  const first = await getWorkshop(user, workshopId);
  const missing = productionNeeds(first, scope);
  if (missing) throw new ProductionNotReady(missing);
  const locale = await localeOf(user);
  // The design must exist for the pack: its documents are part of it. A failed design fails the pack rather than shipping without one.
  const prepared = await prepareDeck(user, workshopId, { film: true, redesign: o.redesign, strictDesign: true, theme: o.theme }, ctx);
  // A one-command build promises the movie. Retry the render once, not the design, workshop or pack.
  if (o.requireComplete && prepared.film?.status === 'failed' && !ctx.signal?.aborted && kitFresh(await getWorkshop(user, workshopId), locale)) {
    ctx.say('Retrying the movie from the same design');
    Object.assign(prepared, await filmForDeck(user, workshopId, ctx, 26, 88));
  }
  const { media, film, designed, video } = prepared;
  const w = await getWorkshop(user, workshopId);
  if (o.requireComplete) {
    if (film?.status !== 'made' || !media?.film || !video?.length) throw new ProductionNotReady(film?.reason ?? 'The movie could not be made.');
    if (!kitFresh(w, locale) || !w.demoKit?.documents.length) throw new ProductionNotReady('The demo needs a current design with sample files.');
  }
  const tree = await readTree(user);
  const process = tree.processes.find((p) => p.id === w.processId);
  const customerName = tree.customers.find((c) => c.id === process?.customerId)?.name ?? w.context.customer;
  const where = { displayCustomer: customerName, customerName, links: linksOf(process), locale };

  let plugin: Production['plugin'];
  if (scope === 'full' || (scope === 'interactive' && w.skills.some(pluginSkill))) {
    ctx.report(90, 'Packaging the plugin');
    const name = w.plugin?.name || `${w.context.customer} ${w.context.process}`;
    const version = nextVersion(w.plugin?.version);
    const audience = o.pluginAudience ?? 'internal';
    const made = await makePlugin(user, w, { ...where, version, audience, includeConnectors: true, includeTaskFinder: false, displayName: name });
    track(user, 'export.plugin', { w: w.id, d: audience });
    plugin = { artifact: made.artifact, validation: made.validation, version, name };
  }

  ctx.report(94, 'Drawing the slides');
  // The one deck: the story, the film and the demo, and both workshops' agendas and questions from the workshop pack's data.
  const deck = await makeDeck(user, w, { ...where, style: 'executive', variant: 'internal', ...(media ? { media } : {}), pack: await deckPack(user, w, locale, o.requireComplete ? null : undefined) });
  track(user, 'export.deck', { w: w.id, d: media ? 'executive · internal · with the movie' : 'executive · internal' });

  const videoFile = video ? await videoArtifact(user, w, customerName, video) : undefined;
  let documents: StoredArtifact | undefined;
  if (scope !== 'video_deck') {
    ctx.report(98, 'Writing the demonstration documents');
    documents = await documentsArtifact(user, w, customerName);
  }
  ctx.report(100, 'The demo pack is ready');
  return {
    workshopId: w.id, scope, deck: deck.artifact, ...(videoFile ? { video: videoFile } : {}), ...(plugin ? { plugin } : {}), ...(documents ? { documents } : {}),
    film: film ?? { status: 'skipped' }, design: { version: w.demoKit?.version ?? 0, locale: w.demoKit?.locale ?? locale, designed },
  };
}

/** What the person reads when a pack is made: where the files are, and why the film is missing when it is. */
export function productionNote(p: Pick<Production, 'film'>, t: ReturnType<typeof tFor>): string {
  return [t('production.done'), p.film.status !== 'made' ? t('production.filmMissing', { reason: p.film.reason ?? '' }) : ''].filter(Boolean).join(' ');
}
