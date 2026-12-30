import JSZip from 'jszip';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TERMS } from '../terms';
import { tFor } from '@/lib/i18n/catalogs';
import type { Workshop } from '@/lib/model';
import { packData } from '@/lib/pack';
import { renderDeckBuffer, type DeckStyle, type DeckVariant } from './render';
import { adventureStory, adventureWorks } from './workshop.fixture';

vi.mock('../mcp/servers', () => ({ readDemoServer: vi.fn() }));

const { workshop, details } = adventureWorks();
const engaged: Workshop = {
  ...workshop, deck: adventureStory(workshop),
  engagement: {
    stage: 'pre_workshop', persona: 'Store operations adviser', objective: 'Keep the collection promise for every click-and-collect order.',
    play: 2, path: 'process', path_answers: { budget_named: true, early_adopters: true, access_blocker: true },
    sponsor_role: 'Head of Retail Operations', budget_owner_role: 'Head of Retail Operations', attendees: ['Head of Retail Operations', 'Store operations lead', 'IT platform lead', 'Information security officer'],
    leads: { workshop_1: 'Account lead', workshop_2: 'Solution engineer', workshop_3: 'Adoption lead' },
    dates: { sponsor_call: '2026-12-08', workshop_1: '2026-12-15', workshop_2: '2027-01-05', workshop_3: '2027-01-07', pilot_start: '2027-01-11' },
    cohort: { size: 6, user_type: 'Store operations adviser' },
    account: { budget_used_pct: 42, macc_headroom: 1_200_000, currency: 'USD', note: 'Renewal in June.' },
  },
};
const t = tFor('en-GB');
const render = (w: Workshop, style: DeckStyle, variant: DeckVariant, locale: 'en-GB' | 'ja-JP' = 'en-GB') =>
  renderDeckBuffer({ workshop: w, details, locale, style, variant, pack: packData(w, tFor(locale), locale, undefined, new Date('2026-12-01T09:00:00Z')) });

const words = (xml: string) => [...xml.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ');
async function slides(bytes: Buffer): Promise<{ text: string[]; notes: string }> {
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)![1]) - Number(/(\d+)\.xml$/.exec(b)![1]));
  const notes = Object.keys(zip.files).filter((n) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n));
  return {
    text: await Promise.all(names.map(async (n) => words(await zip.file(n)!.async('string')))),
    notes: (await Promise.all(notes.map(async (n) => words(await zip.file(n)!.async('string'))))).join('\n'),
  };
}

describe('the workshop pack decks', () => {
  const made = {} as Record<string, { text: string[]; notes: string; count: number }>;
  beforeAll(async () => {
    for (const style of ['discovery', 'build', 'pilot', 'readout', 'account_plan'] as const) {
      for (const variant of ['internal', 'customer'] as const) {
        const r = await render(engaged, style, variant);
        made[`${style}/${variant}`] = { ...(await slides(r.bytes)), count: r.slideCount };
      }
    }
  }, 240_000);

  it('draws Workshop 1 as the agenda says: the sponsor, the metrics, the workflow, the options, the measures and the hypothesis', () => {
    const d = made['discovery/internal'];
    const all = d.text.join('\n');
    for (const title of ['AGENDA', t('pack.sponsorTitle'), t('pack.metricsTitle'), t('pack.workflowTitle'), t('pack.optionsTitle'), t('pack.measureTitle'), t('pack.readinessTitle'), t('pack.hypothesisTitle')]) expect(all).toContain(title);
    expect(all).toContain('Keep the collection promise');
    expect(all).toContain('5 January 2027');
    // Only the slides the room needs: the facilitator guide and the question bank are in the speaker notes, each section's questions on
    // its own slide; the case's appendix is the executive deck's. The account context stays, for the account team.
    expect(all).not.toContain('Objection handling');
    expect(all).not.toContain('question bank');
    expect(all).not.toContain('Sources and assumptions');
    expect(all).toContain(TERMS.commitment);
    expect(d.count).toBeLessThanOrEqual(13);
    expect(d.notes).toContain('Objection handling');
    expect(d.notes).toContain('QUESTIONS FOR THIS SECTION');
    expect(d.notes).toContain('At each step, the six probes');
    expect(d.notes).toContain('Listen for');
    expect(d.notes).toMatch(/Consent, before recording/);
  });

  it('leaves the account team\'s pages and the notes out of every customer deck', () => {
    for (const style of ['discovery', 'build', 'pilot', 'readout'] as const) {
      const c = made[`${style}/customer`], i = made[`${style}/internal`];
      expect(c.count, style).toBeLessThanOrEqual(i.count);
      const all = c.text.join('\n');
      for (const internal of ['Facilitator guide', 'Objection handling', 'question bank', TERMS.commitment, 'Account context', 'Pilot check-ins', 'Renewal in June']) expect(all, `${style}: ${internal}`).not.toContain(internal);
      expect(c.notes, style).toBe('');
    }
  });

  it('draws Workshop 2 with the charters, the build list, the test plan, the controls, FinOps and the pilot', () => {
    const all = made['build/internal'].text.join('\n');
    for (const words of [t('pack.briefTitle'), t('pack.chartersEyebrow').toUpperCase(), t('pack.buildListTitle'), t('pack.testsTitle'), t('pack.controlsTitle'), t('pack.finopsTitle'), t('pack.pilot.readout')]) expect(all).toContain(words);
    expect(all).toContain(t('pack.guardApproval'));
    expect(all).toContain('11 Jan');
  });

  it('keeps the account plan internal even when a customer deck is asked for', () => {
    const asked = made['account_plan/customer'], internal = made['account_plan/internal'];
    expect(asked.count).toBe(internal.count);
    const all = asked.text.join('\n');
    expect(all).toContain('Which path first');
    expect(all).toContain('Questions for the sponsor call');
    expect(all).toContain('42%');
    // Two of the five answers point to the process path, one to the personal path.
    expect(all).toContain('The answers point to the process path first');
  });

  it('leaves out of the account plan the pages with nothing known yet: no dates agreed, no path answers', async () => {
    const early: Workshop = { ...engaged, engagement: { stage: 'pre_workshop', persona: 'Store operations adviser' } };
    const all = (await slides((await render(early, 'account_plan', 'internal')).bytes)).text.join('\n');
    expect(all).not.toContain('Target dates');
    expect(all).not.toContain('Which path first');
    expect(all).toContain('The play, the path and the persona');
    expect(all).toContain('Questions for the sponsor call');
  });

  it('reads the pilot\'s results and use into the readout, with phase two and the next work', async () => {
    const pilot = packData(engaged, t, 'en-GB', undefined, new Date('2026-12-01T09:00:00Z')).pilot!;
    const lead = pilot.kpis[0];
    const measured: Workshop = {
      ...engaged,
      pilot: { ...pilot, kpis: [{ ...lead, baseline: '40%', target: '60%', actual: '64%' }, ...pilot.kpis.slice(1)], usage: { active_users: 5, focused_runs: 120, free_runs: 35, credits_used: 4000, credits_budget: 10_000, at: '2027-02-20' } },
    };
    const r = await slides((await render(measured, 'readout', 'customer')).bytes);
    const all = r.text.join('\n');
    expect(all).toContain(t('pack.resultsTitle'));
    expect(all).toContain(t('pack.verdict.reached'));
    expect(all).toContain('5 / 6');
    expect(all).toContain('40%');
    expect(all).toContain(t('pack.decision.title'));
  });

  it('distinguishes a reported result from a judgement about it when the inputs cannot be compared', async () => {
    const pilot = packData(engaged, t, 'en-GB', undefined, new Date('2026-12-01T09:00:00Z')).pilot!;
    const kpis = [
      { name: 'Rework', baseline: '4 days', target: '2 days', actual: '2 hours' },
      { name: 'Missing baseline', target: '90%', actual: '80%' },
      { name: 'Next check', baseline: '1', target: '2' },
    ];
    const { text } = await slides((await render({ ...engaged, pilot: { ...pilot, kpis } }, 'readout', 'customer')).bytes);
    const results = text.find((s) => s.includes(t('pack.resultsTitle')))!;
    expect(results).toContain('2 hours To confirm');
    expect(results).toContain('80% To confirm');
    expect(results).toContain(t('pack.verdict.notMeasured'));
    expect(results).not.toContain(t('pack.verdict.progress'));
  });

  it('draws the discovery deck in Japanese from the same data', async () => {
    const r = await slides((await render(engaged, 'discovery', 'customer', 'ja-JP')).bytes);
    const all = r.text.join('\n');
    expect(all).toContain(tFor('ja-JP')('pack.metricsTitle'));
    expect(all).toContain(tFor('ja-JP')('pack.hypothesisTitle'));
  });

  it('refuses a pack style without the pack\'s data', async () => {
    await expect(renderDeckBuffer({ workshop: engaged, details, locale: 'en-GB', style: 'discovery', variant: 'internal' })).rejects.toThrow(/pack's data/);
  });
});

describe('the one deck (contract 2.14.0)', () => {
  /** The deck's PowerPoint sections, each with how many slides it holds. */
  const sections = async (bytes: Buffer) => {
    const xml = await (await JSZip.loadAsync(bytes)).file('ppt/presentation.xml')!.async('string');
    return [...xml.matchAll(/<p14:section name="([^"]*)"[^>]*>([\s\S]*?)<\/p14:section>/g)].map((m) => [m[1], (m[2].match(/<p14:sldId /g) ?? []).length] as const);
  };

  it('carries the story, both workshops with their agendas and questions, and the draft pilot; the pilot\'s results only once measured', async () => {
    const plain = await renderDeckBuffer({ workshop: engaged, details, locale: 'en-GB', style: 'executive', variant: 'internal' });
    const r = await render(engaged, 'executive', 'internal');
    expect(r.slideCount).toBeGreaterThan(plain.slideCount + 10);
    const d = await slides(r.bytes);
    const all = d.text.join('\n');
    for (const words of [t('pack.part.discovery'), t('pack.part.build'), t('pack.sponsorTitle'), t('pack.workflowTitle'), t('pack.hypothesisTitle'), 'The pilot, week by week']) {
      expect(all).toContain(words);
    }
    // Only the slides the room needs: no canvas to fill in, and the account team's own pages are the account plan deck's.
    for (const left of ['CAPTURE', 'Questions for the sponsor call', 'ACCOUNT CONTEXT', TERMS.commitment, 'PILOT CHECK-INS']) expect(all, left).not.toContain(left);
    expect(all).not.toContain(t('pack.resultsTitle'));
    expect(all).not.toContain(t('pack.decision.title'));
    // The questions sit in the notes of each Workshop 1 slide; the facilitator guide once, and the consent before each workshop.
    expect(d.notes).toContain('QUESTIONS FOR THIS SECTION');
    expect(d.notes.match(/FACILITATOR GUIDE/g)).toHaveLength(1);
    expect(d.notes.match(/Consent, before recording/g)).toHaveLength(2);
    // Each part is a PowerPoint section that opens with a slide of its own; no slide is left outside one.
    const parts = await sections(r.bytes);
    expect(parts.map(([name]) => name)).toEqual(['The demo', 'Workshop 1 · Discovery', 'Workshop 2 · Build', 'Appendix']);
    expect(parts.reduce((n, [, count]) => n + count, 0)).toBe(r.slideCount);
    expect(d.text[parts[0][1]]).toContain(t('pack.part.discovery'));

    const pilot = packData(engaged, t, 'en-GB', undefined, new Date('2026-12-01T09:00:00Z')).pilot!;
    const agreed: Workshop = { ...engaged, pilot: { ...pilot, agreed_at: '2026-12-20T09:00:00Z' } };
    expect((await sections((await render(agreed, 'executive', 'internal')).bytes)).map(([name]) => name)).not.toContain('The pilot');
    const measured: Workshop = { ...engaged, pilot: { ...agreed.pilot!, kpis: [{ ...pilot.kpis[0], baseline: '40%', target: '60%', actual: '64%' }, ...pilot.kpis.slice(1)] } };
    const done = await render(measured, 'executive', 'internal');
    const measuredSlides = (await slides(done.bytes)).text;
    const later = measuredSlides.join('\n');
    expect(measuredSlides[0]).toMatch(/Baseline \(source\) 40% .*Target 60% Pilot result 64%/);
    expect(measuredSlides[0]).toContain(t('pack.decision.stop'));
    expect(measuredSlides[0]).not.toMatch(/61%|85%/);
    const next = measuredSlides.find((s) => s.startsWith('NEXT STEPS'))!;
    expect(next).toContain('40% → 60%');
    expect(next).toContain('64%');
    expect(next).not.toContain('61% → 85%');
    expect(later).toContain(t('pack.part.pilotSub'));
    expect(later).toContain(t('pack.resultsTitle'));
    expect(later).toContain(t('pack.decision.title'));
    expect(later).not.toContain('PILOT CHECK-INS');
    expect((await sections(done.bytes)).map(([name]) => name)).toEqual(['The demo', 'Workshop 1 · Discovery', 'Workshop 2 · Build', 'The pilot', 'Appendix']);
  }, 180_000);

  it('leaves the notes, the prices and the account team\'s pages out of the customer\'s copy', async () => {
    const r = await render(engaged, 'executive', 'customer');
    const c = await slides(r.bytes);
    const all = c.text.join('\n');
    expect(all).toContain(t('pack.part.discovery'));
    for (const internal of [TERMS.commitment, 'ACCOUNT CONTEXT', 'Questions for the sponsor call', 'Renewal in June']) expect(all, internal).not.toContain(internal);
    expect(c.notes).toBe('');
    expect((await sections(r.bytes)).map(([name]) => name)).toEqual(['The demo', 'Workshop 1 · Discovery', 'Workshop 2 · Build']);
  }, 120_000);
});
