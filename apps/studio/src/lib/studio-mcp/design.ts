import { readTree } from '../data';
import { tFor } from '../i18n/catalogs';
import type { Locale } from '../i18n/locales';
import type { User } from '../identity/session';
import { FILM_VISUAL, filmKey, filmReady, kitFresh } from '../kit/basis';
import { variantCurrent } from '../kit/language';
import { meetingStory } from '../kit/meeting';
import { themeOf } from '../kit/theme';
import type { Workshop } from '../model';
import { documentsArtifact } from '../production';
import { toInfo } from './artifacts';
import type { ArtifactInfo } from './types';
import { workshopUrl } from './views';

const tenths = (s: number) => Math.round(s * 10) / 10;

/**
 * The demo design as the connector reads it (get_demo_design, and inside produce_demo's result): the premise, the flow with every prompt
 * in full and the documents each step uses, the documents themselves (name, kind, purpose and the real data each is modelled on), the
 * planted issue, the to-be process as the film's strip shows it, the expert review of the design, the film's narration with when each line
 * is spoken and its voice, and whether the film is ready for the deck.
 */
export function designView(w: Workshop, locale: Locale): Record<string, unknown> {
  const kit = w.demoKit;
  if (!kit) {
    return {
      workshop_id: w.id, status: 'not_designed', web_url: workshopUrl(w.id),
      message: 'The demo has not been designed yet. Run produce_demo (it designs the demo and makes the pack), or design it in the Studio\'s Demo tab.',
    };
  }
  const beats = kit.media?.key === filmKey(kit) ? kit.media.beats : {};
  const voice = kit.media?.key === filmKey(kit) ? kit.media.voice : undefined;
  return {
    workshop_id: w.id, status: 'designed', version: kit.version, language: kit.locale, matches_workshop: kitFresh(w, locale), designed_at: kit.createdAt,
    title: kit.title, premise: kit.premise, persona: kit.persona, meeting: meetingStory(w, kit, tFor(locale), locale),
    steps: kit.steps.map((s, i) => ({
      step: i + 1, title: s.title, prompt: s.prompt, documents: s.documents, ...(s.skill ? { skill: s.skill } : {}), ...(s.tool ? { tool: s.tool } : {}),
      ...(s.view ? { view: s.view } : {}), shows: s.shows, value: s.value,
    })),
    documents: kit.documents.map((d) => ({
      file_name: d.file, kind: d.kind, title: d.title, purpose: d.purpose,
      ...(d.basis ? { modelled_on: { data: d.basis.data, ...(d.basis.source ? { source: d.basis.source } : {}), ...(d.basis.url ? { url: d.basis.url } : {}) } } : {}),
    })),
    ...(kit.flaw ? { planted_issue: { document: kit.flaw.document, what: kit.flaw.what, caught_at_step: kit.flaw.step, point_out: kit.flaw.catch } } : {}),
    // The to-be process as the film's strip shows it, with the stage of each step and where the person decides (designs since 2.7).
    ...(kit.flow ? {
      flow: {
        stages: kit.flow.stages.map((s, i) => ({ stage: i + 1, label: s.label, who: s.who })),
        step_stages: kit.flow.steps.map((n) => n + 1), decide_stage: kit.flow.decide + 1,
      },
    } : {}),
    // What the expert review of the design against how the process works found, and whether the design was put right.
    ...(kit.review ? {
      expert_review: {
        issues: kit.review.issues.length, must_fix: kit.review.issues.filter((x) => x.severity === 'must').length, fixed: kit.review.fixed,
        findings: kit.review.issues.slice(0, 8).map((x) => ({ where: x.where, problem: x.problem, fix: x.fix, severity: x.severity })),
      },
    } : {}),
    narration: kit.narration.map((n) => ({ beat: n.beat, text: n.text, ...(beats[n.beat] !== undefined ? { at_seconds: tenths(beats[n.beat]!) } : {}) })),
    film: {
      status: filmReady(w, true) && kit.media?.visual === FILM_VISUAL && kitFresh(w, locale) ? 'ready_for_deck' : filmReady(w) ? 'playable_in_studio' : 'not_drawn',
      ...(kit.media?.key === filmKey(kit) && kit.media.seconds ? { seconds: tenths(kit.media.seconds) } : {}),
      ...(voice ? { voice: { name: voice.name, lines: voice.lines } } : {}),
      // contract 2.17.0: its style, and its versions in other languages (current: written from the film as it is now).
      style: themeOf(kit),
      ...(kit.variants?.length ? { languages: kit.variants.map((v) => ({ language: v.locale, current: variantCurrent(kit, v), video: Boolean(v.media?.video && v.media.visual === FILM_VISUAL && variantCurrent(kit, v)) })) } : {}),
    },
    web_url: workshopUrl(w.id, 'demo'),
  };
}

/** The design, and with `documents` the demonstration documents as a zip artifact (a new one each time, so its link is fresh). */
export async function demoDesignView(user: User, w: Workshop, locale: Locale, documents: boolean): Promise<Record<string, unknown> & { documents_zip?: ArtifactInfo }> {
  const view = designView(w, locale);
  if (!documents || !w.demoKit) return view;
  const tree = await readTree(user);
  const process = tree.processes.find((p) => p.id === w.processId);
  const customer = tree.customers.find((c) => c.id === process?.customerId)?.name ?? w.context.customer;
  return { ...view, documents_zip: toInfo(await documentsArtifact(user, w, customer)) };
}
