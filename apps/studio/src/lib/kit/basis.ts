import { normaliseCase } from '../case';
import { buildStatus } from '../links';
import type { Locale } from '../i18n/locales';
import { pluginSkill, type DemoKit, type Workshop } from '../model';
import { saidDifferently } from '../voice/pronounce';

/** 3: check the exact skill revisions, headline baseline and inputs the presenter will rely on. */
const KIT_VERSION = 3;
export const FILM_VISUAL = 2;

/**
 * What the demo design depends on: the analysis, the headline outcome, the skills and the demo servers, in one language. When any of it
 * changes, the Demo tab offers to design the demo again and the demo pack does so. Shared by the server and the browser.
 */
export function kitBasis(w: Workshop, locale: Locale): string {
  const c = w.case ? normaliseCase(w.case) : undefined;
  const lead = c?.outcomes.find((o) => o.headline) ?? c?.outcomes[0];
  const parts = [
    `k${KIT_VERSION}`, locale, w.analysedAt ?? '', lead?.name ?? '', String(lead?.baseline.value ?? ''), String(lead?.target.value ?? ''), c?.headline ?? '',
    w.brief?.outcome ?? '', JSON.stringify(w.brief?.measures ?? []),
    ...w.evidence.filter((e) => e.purpose).map((e) => `file:${e.id}:${e.purpose}:${e.note}`),
    ...w.suggestions.map((s) => `${s.id}:${s.name}:${s.routing}`),
    ...w.skills.map((k) => `${k.id}:${k.name}:${k.target}:${k.contentVersion ?? k.version}`),
    ...w.servers.map((s) => `${s.id}:${s.toolNames.join(',')}`),
  ].join('\n');
  // FNV-1a: a short, stable fingerprint (not a security hash).
  let h = 0x811c9dc5;
  for (let i = 0; i < parts.length; i++) { h ^= parts.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** Whether the saved design still describes this workshop in this language. */
export const kitFresh = (w: Workshop, locale: Locale) => Boolean(w.demoKit && w.demoKit.basis === kitBasis(w, locale));

/** A saved design alone is not proof of a run. An edit, new package or expired demo invalidates the sign-off. */
export function rehearsalBasis(w: Workshop, now = Date.now()): string | undefined {
  const k = w.demoKit;
  if (!k || !kitFresh(w, k.locale) || w.qualification || !w.skills.some(pluginSkill) || !buildStatus(w).complete || w.skills.some((s) => !s.check)) return;
  if (w.servers.some((s) => s.kind === 'demo' && s.expiresAt && Date.parse(s.expiresAt) <= now)) return;
  return [k.basis, k.createdAt, filmKey(k), ...w.skills.map((s) => `${s.id}:${s.version}`)].join('|');
}

/**
 * The key the film's media are kept under: they follow the design's version and language, and the last change a person asked of the
 * film. Each change has an id of its own, so media are never made twice under one key (the player may keep them a while), and Undo
 * finds the media of the film before the change where they were left. The organisation's brand is not part of it (a brand changes no words, so
 * language versions stay current): the media keep the brand they were drawn in (FilmMedia.brand) and are made again under the same key,
 * with a new time in their address, when it changes.
 */
export function filmKey(kit: Pick<NonNullable<Workshop['demoKit']>, 'version' | 'locale' | 'edits'>): string {
  const edit = kit.edits?.at(-1)?.id;
  return `v${kit.version}${edit ? `.${edit}` : ''}-${kit.locale}`;
}

/**
 * Whether the film's media were made from this design (the sound, the poster and the scene times; the MP4 when `video`). An MP4 drawn before
 * films carried the organisation's brand (FilmMedia.brand) is not ready for the deck until the Studio has checked it once against the brand:
 * kept as it is for an organisation with none, drawn again in their colours for one who has a brand.
 */
export function filmReady(w: Workshop, video = false): boolean {
  const k = w.demoKit;
  return Boolean(k?.media && k.media.key === filmKey(k) && k.media.sound && (!video || (k.media.video && k.media.brand !== undefined)));
}

/**
 * Whether the film's voice says a name in its narration as the voices no longer do (it was voiced before the name's pronunciation was put
 * right): where the Studio can speak, it is voiced again, and its MP4 drawn again, when it is next needed or a person asks.
 */
export function voiceOutdated(kit: Pick<DemoKit, 'media' | 'narration' | 'locale'>): boolean {
  const v = kit.media?.voice;
  return Boolean(v) && saidDifferently(kit.narration.map((n) => n.text), kit.locale, v!.pronounced);
}
