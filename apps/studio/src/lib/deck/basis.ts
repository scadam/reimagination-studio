import { normaliseCase } from '../case';
import type { Locale } from '../i18n/locales';
import type { Workshop } from '../model';

/** Raised when the way the story is written changes, so saved stories are written again (5: plain words, framed by the goal). */
const STORY_VERSION = 5;

/**
 * What the deck's words depend on: the analysis, the goal (the outcome the organisation wants, its measures, and the session's objective and
 * agenda), the case's headline outcome, the skills and the demo servers with their views, in one language. When any of it changes the story
 * is written again; figures are read live, so editing the case does not. Shared by the server (when the story is saved) and the browser
 * (when a deck is made).
 */
export function deckBasis(w: Workshop, locale: Locale): string {
  const c = w.case ? normaliseCase(w.case) : undefined;
  const lead = c?.outcomes.find((o) => o.headline);
  const goal = w.brief?.objective ? [`goal:${w.brief.objective}:${(w.brief.agenda ?? []).map((r) => r.item).filter(Boolean).join('|')}`] : [];
  // A goal with no outcome or measures keeps the fingerprint it had before they were asked for.
  const measures = (w.brief?.measures ?? []).filter((m) => m.name).map((m) => [m.name, m.today ?? '', m.target ?? '', m.by ?? ''].join('/'));
  const outcome = w.brief?.outcome || measures.length ? [`outcome:${w.brief?.outcome ?? ''}:${measures.join('|')}`] : [];
  const parts = [
    `v${STORY_VERSION}`, locale, w.analysedAt ?? '', lead?.name ?? '', c?.headline ?? '', c?.team.role ?? '', ...goal, ...outcome,
    // A workshop pack replaces evidence IDs on import. The file's name, role and note travel with it.
    ...w.evidence.filter((e) => e.purpose).map((e) => `file:${e.name}:${e.purpose}:${e.note}`),
    ...w.suggestions.map((s) => `${s.id}:${s.name}:${s.title}:${s.routing}`),
    ...w.skills.map((s) => `package:${s.name}:${s.target}:${s.contentVersion ?? s.version}`),
    ...w.servers.map((s) => `${s.id}:${s.toolNames.join(',')}:${(s.views ?? []).map((v) => v.title).join('|')}`),
  ].join('\n');
  // FNV-1a: a short, stable fingerprint (not a security hash).
  let h = 0x811c9dc5;
  for (let i = 0; i < parts.length; i++) { h ^= parts.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** Whether the saved story still describes this workshop in this language. */
export const deckFresh = (w: Workshop, locale: Locale) => Boolean(w.deck && w.deck.basis === deckBasis(w, locale));
