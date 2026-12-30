import { describe, expect, it } from 'vitest';
import type { TaskCanvas } from '../model';
import { briefSkills, currencyOf, type Doc, factsOf, specsOf, volumeOf } from './facts';
import { fit, kebab, listText, lowerFirst, past, plural, sentence, singular, snake, theList, third, titleOf } from './text';

const doc = (name: string, kind: string | undefined, text: string): Doc => ({ name, kind, text, note: '', status: 'read' });
const ws = (canvases?: TaskCanvas[], extra: { notes?: string; persona?: string; buyer?: string } = {}) => ({
  context: { customer: 'Contoso Bank', process: 'Supplier onboarding' }, name: 'Workshop', notes: extra.notes ?? '',
  engagement: extra.persona || extra.buyer ? { persona: extra.persona, buyer: extra.buyer } : undefined, canvases,
});

describe('the skill names a solution brief lists', () => {
  it('reads them in order, as the reference endpoint does', () => {
    expect(briefSkills('Skills: tender-response-drafter, questionnaire-gap-checker and pricing-schedule-reconciler.'))
      .toEqual(['tender-response-drafter', 'questionnaire-gap-checker', 'pricing-schedule-reconciler']);
  });

  it('keeps to the skills section, from "The skills" to "Why this is a Cowork task"', () => {
    const text = `Business challenge: the bid-review-board-pack is late.
## The skills
1. supplier-pack-drafter: drafts the pack.
2. screening-result-checker: checks it.
## Why this is a Cowork task
It replaces the manual-copy-paste-routine.`;
    expect(briefSkills(text)).toEqual(['supplier-pack-drafter', 'screening-result-checker']);
    // The longest section wins when the phrase appears more than once, and the case of the words does not matter.
    expect(briefSkills('the skills are few. The Skills: alpha-beta-gamma and delta-epsilon-zeta. WHY THIS IS A COWORK TASK: none-of-these-ones.')).toEqual(['alpha-beta-gamma', 'delta-epsilon-zeta']);
  });

  it('prefers the exact headings when the same words come earlier in the prose', () => {
    const text = 'Overview: the skills below serve the supplier-risk-review-board.\n## The skills\n- tender-response-drafter\n## Why this is a Cowork task\nIt replaces the manual-copy-paste-routine.';
    expect(briefSkills(text)).toEqual(['tender-response-drafter']);
    expect(briefSkills('Overview only, with a supplier-risk-review-board and no section.')).toEqual(['supplier-risk-review-board']);
  });

  it('leaves out copilot names, ordinary hyphenated phrases and names that are too short or too long, and stops at six', () => {
    const tooLong = Array.from({ length: 6 }, () => 'abcdefghijk').join('-');
    const names = `copilot-studio-agent out-of-office up-to-date end-to-end cross-border one-two ${tooLong} ` + ['one-two-three', 'four-five-six', 'seven-eight-nine', 'ten-eleven-twelve', 'a-b-c', 'd-e-f', 'g-h-i', 'j-k-l'].join(' ');
    expect(briefSkills(names)).toEqual(['one-two-three', 'four-five-six', 'seven-eight-nine', 'ten-eleven-twelve', 'a-b-c', 'd-e-f']);
    expect(briefSkills('The same-name-twice and same-name-twice again.')).toEqual(['same-name-twice']);
    expect(briefSkills('')).toEqual([]);
  });
});

describe('the systems the evidence describes', () => {
  it('takes only MCP specification documents of the right shape, and tidies the tool names', () => {
    const spec = { name: 'Supplier records', description: 'Synthetic records', tools: [{ name: 'Search Suppliers', description: 'Find suppliers.' }, 'get-screening-result', { name: 'search_suppliers' }, { nope: 1 }, 7] };
    const specs = specsOf([
      doc('a.mcp.json', 'mcp_specification', JSON.stringify(spec)),
      doc('b.json', 'document', JSON.stringify({ name: 'Other', tools: [{ name: 'x_y' }] })),
      doc('c.mcp.json', 'mcp_specification', 'not json'),
      doc('d.mcp.json', 'mcp_specification', JSON.stringify({ name: 'No tools', tools: [] })),
      doc('e.mcp.json', 'mcp_specification', JSON.stringify({ tools: [{ name: 'orphan' }] })),
    ]);
    expect(specs).toEqual([{ name: 'Supplier records', description: 'Synthetic records', tools: [{ name: 'search_suppliers', description: 'Find suppliers.' }, { name: 'get_screening_result' }] }]);
  });
});

describe('what a workshop says about the work', () => {
  const canvas: TaskCanvas = {
    title: 'Enhanced due diligence pack for a new supplier', persona_role: 'Third-party risk analyst', steps: ['Receive it', 'Draft it'],
    sources: ['supplier master record', ' sanctions screening result ', 'supplier master record'], output: 'a due diligence pack reviewed by the third-party risk lead',
    frequency: 'weekly', runners: 40, measure: { name: 'days to complete enhanced due diligence', unit: 'days', baseline: 10, target: 3 }, budget_owner_role: 'Chief Procurement Officer',
  };

  it('finds the unit of the work, who does it and who reviews it', () => {
    const f = factsOf(ws([canvas]), []);
    expect(f).toMatchObject({
      persona: 'Third-party risk analyst', owner: 'Chief Procurement Officer', reviewer: 'third-party risk lead', item: 'due diligence pack', items: 'due diligence packs',
      output: 'due diligence pack', sources: ['supplier master record', 'sanctions screening result'], frequency: 'weekly', people: 40, currency: 'GBP', sector: 'Banking',
    });
    expect(f.measure).toMatchObject({ baseline: 10, target: 3 });
  });

  it('reads the unit from the title when there is no output, and ignores a verb at the front of it', () => {
    expect(factsOf(ws([{ title: 'Prepare the monthly board pack for the committee', persona_role: 'Company secretary' }]), [])).toMatchObject({ item: 'monthly board pack', items: 'monthly board packs' });
    expect(factsOf(ws([{ title: 'Respond to a security questionnaire', persona_role: 'Sales engineer' }]), [])).toMatchObject({ item: 'security questionnaire', items: 'security questionnaires' });
    expect(factsOf(ws([{ title: 'Weekly supplier risk summary in Excel', persona_role: 'Analyst', output: 'weekly risk summaries' }]), [])).toMatchObject({ item: 'weekly risk summary', items: 'weekly risk summaries' });
  });

  it('falls back to what the engagement says, and to a plain request when it says nothing', () => {
    expect(factsOf(ws(undefined, { persona: 'Bid manager', buyer: 'Head of Sales' }), [])).toMatchObject({ persona: 'Bid manager', owner: 'Head of Sales', item: 'request', output: 'response', reviewer: 'reviewer' });
    expect(factsOf(ws(), [])).toMatchObject({ persona: 'process owner', owner: undefined, sources: [] });
  });

  it('works the volume out from the canvas and says how, or says it is a placeholder', () => {
    expect(volumeOf(factsOf(ws([canvas]), []))).toMatchObject({ perMonth: 160, people: 40 });
    expect(volumeOf(factsOf(ws([{ ...canvas, frequency: 'quarterly', runners: 30 }]), []))).toMatchObject({ perMonth: 10 });
    expect(volumeOf(factsOf(ws([{ ...canvas, frequency: undefined, runners: undefined }]), []))).toMatchObject({ perMonth: 10, people: 5 });
    expect(volumeOf(factsOf(ws(), [])).source).toMatch(/placeholder/);
  });

  it('reads the currency from the evidence, pounds unless it clearly uses another', () => {
    expect(currencyOf([])).toBe('GBP');
    expect(currencyOf(['Fees of £5,000 and $200'])).toBe('GBP');
    expect(currencyOf(['Budget $120,000; penalty $4,500; one fee of £90'])).toBe('USD');
    expect(currencyOf(['Kosten: €1.200 und EUR 300'])).toBe('EUR');
    expect(factsOf(ws(), [doc('terms.md', 'document', 'The penalty is $4,500 a late filing and $900 a day.')]).currency).toBe('USD');
  });
});

describe('the text helpers', () => {
  it('never cut a sentence mid-word, and never leave a dangling preposition or "and"', () => {
    expect(fit('Short enough.', 40)).toBe('Short enough.');
    expect(fit('The team pulls the sources together by hand and then waits for the review', 40)).toBe('The team pulls the sources together');
    expect(fit('First sentence ends here. Second sentence carries on for a good while longer than that.', 40)).toBe('First sentence ends here.');
    for (const max of [10, 25, 60]) expect(fit('Unbroken-text-without-any-spaces-at-all-goes-on-and-on', max).length).toBeLessThanOrEqual(max);
  });

  it('write names, plurals and tenses the way a person would', () => {
    expect(kebab('Enhanced due diligence pack for a new supplier')).toBe('enhanced-due-diligence-pack');
    expect(kebab('The quarterly review of risk')).toBe('quarterly-review-of-risk');
    expect(kebab('!!!')).toBe('task-assistant');
    expect(kebab('Prüfung der Lieferanten für Bank', 3)).toBe('prufung-der-lieferanten');
    expect(snake('Search At-Risk Orders')).toBe('search_at_risk_orders');
    expect(titleOf('tender-response-drafter')).toBe('Tender response drafter');
    expect([plural('supplier'), plural('delivery'), plural('process'), plural('status'), plural('analysis'), plural('claims')]).toEqual(['suppliers', 'deliveries', 'processes', 'statuses', 'analyses', 'claims']);
    expect([singular('suppliers'), singular('deliveries'), singular('processes'), singular('status'), singular('analysis'), singular('boxes')]).toEqual(['supplier', 'delivery', 'process', 'status', 'analysis', 'box']);
    expect([past('approve'), past('cancel'), past('notify'), past('stop'), past('submit'), past('mail'), past('book'), third('draft'), third('reconcile'), third('classify'), third('match')])
      .toEqual(['Approved', 'Cancelled', 'Notified', 'Stopped', 'Submitted', 'Mailed', 'Booked', 'drafts', 'reconciles', 'classifies', 'matches']);
  });

  it('keep roles as they were typed unless they are in sentence case', () => {
    expect(lowerFirst('Third-party risk analyst')).toBe('third-party risk analyst');
    expect(lowerFirst('Bid Manager')).toBe('Bid Manager');
    expect(lowerFirst('DDQ writers')).toBe('DDQ writers');
    expect(listText(['a'])).toBe('a');
    expect(listText(['a', 'b', 'c'])).toBe('a, b and c');
    expect(theList(['supplier record', 'The checklist', 'last quarter review'])).toBe('the supplier record, The checklist and the last quarter review');
    expect(sentence('  draft the pack,  ')).toBe('Draft the pack.');
    expect(sentence('Already ends?')).toBe('Already ends?');
  });
});
