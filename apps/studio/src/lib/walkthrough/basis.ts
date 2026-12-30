import { normaliseCase } from '../case';
import type { Locale } from '../i18n/locales';
import type { Workshop } from '../model';

/** Raised when the way a walkthrough is made changes, so saved ones are offered to be written again. */
const WALKTHROUGH_VERSION = 1;

/**
 * What the walkthrough depends on: the demo's design (its version and when it was designed), the skills (each version), the goal (the
 * outcome, its measures and the seller's ideas), the analysis (today's diagnosis and the case come with it, and the verdicts on the ideas)
 * and the case's headline outcome, in one language. When any of it changes the Demo tab says the walkthrough is out of date and offers to
 * write it again. Shared by the server (when it is saved) and the browser.
 */
export function walkthroughBasis(w: Workshop, locale: Locale): string {
  const c = w.case ? normaliseCase(w.case) : undefined;
  const lead = c?.outcomes.find((o) => o.headline) ?? c?.outcomes[0];
  const k = w.demoKit;
  const measures = (w.brief?.measures ?? []).filter((m) => m.name).map((m) => [m.name, m.today ?? '', m.target ?? '', m.by ?? ''].join('/'));
  const parts = [
    `wt${WALKTHROUGH_VERSION}`, locale, k ? `kit:${k.version}:${k.createdAt}` : 'kit:', w.analysedAt ?? '',
    `goal:${w.brief?.outcome ?? ''}:${measures.join('|')}:${(w.brief?.expect ?? []).join('|')}`,
    `verdicts:${(w.verdicts ?? []).map((v) => `${v.idea}=${v.verdict}`).join('|')}`,
    `case:${c?.headline ?? ''}:${lead?.name ?? ''}:${lead?.baseline.value ?? ''}:${lead?.target.value ?? ''}`,
    ...w.skills.map((s) => `${s.id}:${s.name}:${s.version}`),
  ].join('\n');
  // FNV-1a: a short, stable fingerprint (not a security hash).
  let h = 0x811c9dc5;
  for (let i = 0; i < parts.length; i++) { h ^= parts.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** Whether the saved walkthrough still describes this workshop's demo in this language. */
export const walkthroughFresh = (w: Workshop, locale: Locale) => Boolean(w.walkthrough && w.walkthrough.basis === walkthroughBasis(w, locale));
