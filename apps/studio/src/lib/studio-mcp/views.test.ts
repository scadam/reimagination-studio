import { describe, expect, it } from 'vitest';
import type { DemoKit, Diagnosis, Diagram, Primer, Workshop } from '../model';
import { designView } from './design';
import { diagnosisView, fullAnalysisParts, groundingView } from './views';

const map: Diagram = { lanes: [{ id: 'l1', label: 'Team', kind: 'role' }], nodes: [{ id: 'n1', kind: 'step', label: 'Read the file', lane: 'l1', x: 0, y: 0 }], edges: [] } as unknown as Diagram;
const workshop = (w: Partial<Workshop>) => w as Workshop;

describe('what only the full analysis makes', () => {
  it('is all there after a full analysis, with nothing more to run', () => {
    expect(fullAnalysisParts(workshop({ analysedAt: 'x', analysisDepth: 'full', asIs: map, toBe: map, case: {} as Workshop['case'] }))).toEqual({ process_maps: true, outcome_case: true });
  });

  it('says what a quick analysis left out and what to run before the deck, or after it', () => {
    const quick = workshop({ analysedAt: 'x', analysisDepth: 'quick' });
    expect(fullAnalysisParts(quick)).toEqual({
      process_maps: false, outcome_case: false,
      next_step: 'This workshop has only a quick analysis, so it has no process maps and no outcome case. Run analyse_workshop with depth full (several minutes) before create_presentation: the deck and the Studio\'s Today and With agent tabs are made from them.',
    });
    expect(fullAnalysisParts(quick, 'deck').next_step).toBe('This workshop has only a quick analysis, so it has no process maps and no outcome case. The deck was made without them. Run analyse_workshop with depth full, then create_presentation again.');
  });

  it('names only what is missing, and why', () => {
    // Process maps need both diagrams with steps: an empty diagram someone started is not one.
    expect(fullAnalysisParts(workshop({ analysedAt: 'x', analysisDepth: 'full', asIs: map, toBe: { ...map, nodes: [] }, case: {} as Workshop['case'] })).next_step)
      .toMatch(/^This workshop has no process maps\. Run/);
    expect(fullAnalysisParts(workshop({ analysedAt: 'x', asIs: map, toBe: map })).next_step).toMatch(/^This workshop has no outcome case\. Run/);
    expect(fullAnalysisParts(workshop({})).next_step).toMatch(/^This workshop has not been analysed, so it has no process maps and no outcome case\./);
  });
});

const primer: Primer = {
  process: 'Cancer multidisciplinary team (MDT) meetings in the NHS', aliases: ['MDT meetings'], industry: 'healthcare', region: 'England (NHS)',
  summary: 'Every new cancer diagnosis is discussed by a team of specialists, who agree a recommended treatment plan.',
  stages: [
    { name: 'Referral and listing', what: 'The coordinator lists the patients to discuss.', who: 'MDT coordinator', outputs: ['MDT list'], source: 2 },
    { name: 'Discussion and recommendation', what: 'The core members agree a recommendation.', who: 'Core members', outputs: ['MDT outcome'], source: 1 },
  ],
  roles: [{ role: 'MDT coordinator', does: 'Prepares the list and records the outcomes.' }],
  terms: [{ term: 'SoC', means: 'Standard of care' }],
  rules: [{ rule: 'Patients on an agreed standard-of-care pathway may be discussed in a shorter, streamlined way.', source: 2 }],
  data: [{ name: 'MDT outcome form', kind: 'form', system: 'Cancer register', fields: ['NHS number', 'Recommendation', 'Lead clinician'], source: 1 }],
  practices: [{ practice: 'Streamline standard-of-care cases', why: 'Frees discussion time for complex cases.', source: 2 }],
  measures: [{ kpi: 'Cases discussed per meeting' }],
  sources: [
    { title: 'Sensitivity labels in Microsoft 365', publisher: 'Microsoft Learn', authority: 'vendor', url: 'https://learn.microsoft.com/purview/sensitivity-labels' },
    { title: 'Streamlining multi-disciplinary team meetings', publisher: 'NHS England', authority: 'government', year: '2020' },
    { title: 'Cancer waiting times guidance', publisher: 'NHS England', authority: 'regulator' },
  ],
};

describe('what the connector says the analysis was grounded in (2.7.0)', () => {
  it('gives the process in general, the real data and the sources, most authoritative first, and nothing when there is no grounding', () => {
    const g = groundingView(workshop({ grounding: { primer, primerId: 'pr_1', locale: 'en-GB', at: '2026-11-17T00:00:00Z', reused: true, approved: false } }))!;
    expect(g).toMatchObject({ process: primer.process, region: 'England (NHS)', reused: true, approved: false });
    expect(g.stages).toEqual([{ name: 'Referral and listing', who: 'MDT coordinator' }, { name: 'Discussion and recommendation', who: 'Core members' }]);
    expect(g.real_data).toEqual([{ name: 'MDT outcome form', kind: 'form', system: 'Cancer register', fields: ['NHS number', 'Recommendation', 'Lead clinician'] }]);
    expect(g.sources.map((s) => s.authority)).toEqual(['regulator', 'government', 'vendor']);
    expect(g.sources[2]).toEqual({ title: 'Sensitivity labels in Microsoft 365', authority: 'vendor', publisher: 'Microsoft Learn', url: 'https://learn.microsoft.com/purview/sensitivity-labels' });
    expect(groundingView(workshop({}))).toBeNull();
  });

  it('lists where today\'s process differs from recommended practice in the diagnosis, only when the analysis found any', () => {
    const base: Diagnosis = { outcome: 'Every patient gets a timely recommendation.', problems: [], human: ['The treatment decision'], controls: ['Weekly audit'] };
    expect(diagnosisView(workshop({ diagnosis: base }))).not.toHaveProperty('practice_gaps');
    const gap = {
      id: 'pg1', practice: 'Streamline standard-of-care cases', today: 'Every case is discussed in full.', why: 'Complex cases get less time.',
      change: 'Cowork prepares a streamlined list for the chair to confirm.', source: 'NHS England (2020)', evidence: 'statement' as const, steps: ['Discuss each case'],
    };
    expect(diagnosisView(workshop({ diagnosis: { ...base, practices: [gap] } }))!.practice_gaps).toEqual([{
      practice: gap.practice, today: gap.today, why: gap.why, change: gap.change, source: gap.source, evidence: 'statement', steps: ['Discuss each case'],
    }]);
  });

  it('reads the design with the film\'s process strip, the expert review, what each document is modelled on and the film\'s voice', () => {
    const kit: DemoKit = {
      version: 2, title: 'MDT preparation', premise: 'Thursday\'s MDT list.', persona: 'MDT coordinator',
      steps: [
        { title: 'Prepare the list', prompt: 'Prepare Thursday\'s MDT list from the referrals.', documents: ['MDT outcomes.xlsx'], shows: 'The list', value: 'Ready on Tuesday' },
        { title: 'Draft the outcomes', prompt: 'Draft each patient\'s outcome form.', documents: ['MDT outcomes.xlsx'], shows: 'The forms', value: 'Recorded the same day' },
      ],
      documents: [{ file: 'MDT outcomes.xlsx', kind: 'xlsx', title: 'MDT outcomes', purpose: 'The outcome forms', basis: { data: 'MDT outcome form', source: 'NHS England (2020)' } }],
      film: {}, narration: [{ beat: 'today', text: 'Every Thursday, the MDT meets.' }],
      flow: { stages: [{ label: 'Referral', who: 'system', nodes: [] }, { label: 'Preparation', who: 'agent', nodes: [] }, { label: 'Recommendation', who: 'person', nodes: [] }], steps: [1, 1], decide: 2, today: [] },
      review: { model: 'gpt-5', fixed: true, at: 'x', issues: [{ where: 'step 2', problem: 'An MDT records a recommendation, not a decision.', fix: 'Say recommendation.', severity: 'must' }, { where: 'film', problem: 'The coordinator lists the cases.', fix: 'Show the coordinator.', severity: 'should' }] },
      media: { key: 'v2-en-GB', seconds: 70.04, beats: { today: 0.4 }, sound: true, poster: true, voice: { name: 'en-GB-SoniaNeural', lines: 8 }, at: 'y' },
      locale: 'en-GB', basis: 'b', createdAt: 'z',
    };
    const d = designView(workshop({ id: 'w1', demoKit: kit, evidence: [], suggestions: [], skills: [], servers: [] }), 'en-GB');
    expect(d.meeting).toMatchObject({ role: kit.persona, inputs: ['MDT outcomes.xlsx'], result: 'The list', prompt: kit.steps[0].prompt });
    expect(d.flow).toEqual({
      stages: [{ stage: 1, label: 'Referral', who: 'system' }, { stage: 2, label: 'Preparation', who: 'agent' }, { stage: 3, label: 'Recommendation', who: 'person' }],
      step_stages: [2, 2], decide_stage: 3,
    });
    expect(d.expert_review).toMatchObject({ issues: 2, must_fix: 1, fixed: true, findings: [expect.objectContaining({ severity: 'must' }), expect.objectContaining({ severity: 'should' })] });
    expect((d.documents as { modelled_on?: unknown }[])[0].modelled_on).toEqual({ data: 'MDT outcome form', source: 'NHS England (2020)' });
    expect(d.film).toEqual({ status: 'playable_in_studio', seconds: 70, voice: { name: 'en-GB-SoniaNeural', lines: 8 }, style: 'executive' });
    // A design from before 2.7 reads as it did, with the style every film has had since 2.17.0.
    const old = designView(workshop({ id: 'w2', demoKit: { ...kit, flow: undefined, review: undefined, media: undefined, documents: [{ ...kit.documents[0], basis: undefined }] }, evidence: [], suggestions: [], skills: [], servers: [] }), 'en-GB');
    expect(old).not.toHaveProperty('flow');
    expect(old).not.toHaveProperty('expert_review');
    expect((old.documents as object[])[0]).not.toHaveProperty('modelled_on');
    expect(old.film).toEqual({ status: 'not_drawn', style: 'executive' });
  });
});
