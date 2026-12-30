/** Tests for lib/analysis/schemas: the case and research read a model's loose output, and the case asks for money on every KPI. */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { guide } from '../guide';
import { CaseArgs, ResearchArgs, SkillsArgs } from './schemas';

const base = { team: {}, work: {}, cost: { run: {}, buildRun: {}, builders: {}, earlyAdopters: {}, drivers: {} } };
const atStake = (value: unknown) => CaseArgs.parse({ ...base, outcomes: [{ name: 'Papers right first time', atStake: value }] }).outcomes[0].atStake;

describe('a deliberate no-skill result', () => {
  const qualification = { route: 'chat', reason: 'The notes ask only for a summary of one meeting.', next: 'Ask Copilot Chat to summarise the meeting.' };
  const job = { name: 'check-papers', job: 'Check every paper against the rules' };

  it('requires an explicit empty list, a known route and a non-blank explanation and next action', () => {
    expect(SkillsArgs.parse({ skills: [], qualification }).qualification).toEqual(qualification);
    for (const invalid of [undefined, { ...qualification, route: 'cowork' }, { ...qualification, reason: '  ' }, { ...qualification, next: [] }]) {
      expect(SkillsArgs.safeParse({ skills: [], qualification: invalid }).success).toBe(false);
    }
    expect(SkillsArgs.safeParse({ qualification }).success).toBe(false);
    expect(SkillsArgs.safeParse({ skills: [job], qualification }).success).toBe(false);
    expect(SkillsArgs.safeParse({ skills: [{ ...job, routing: 'copilot-studio' }] }).success).toBe(false);
  });
});

describe('what is at stake, as a model returns it', () => {
  it('takes money with its words, or the words alone when it cannot be priced', () => {
    expect(atStake({ value: '400,000', label: 'fees a year in one $100m mandate' })).toMatchObject({ value: 400000, label: 'fees a year in one $100m mandate' });
    const words = atStake({ label: 'the cost to the Board of a decision taken late because a paper is missing' });
    expect(words).toMatchObject({ label: 'the cost to the Board of a decision taken late because a paper is missing' });
    expect(words?.value).toBeUndefined();
  });

  it('reads a bare string as the words and a bare number as the money', () => {
    expect(atStake('The cost to the Board of a late decision')).toMatchObject({ label: 'The cost to the Board of a late decision' });
    expect(atStake('The cost to the Board of a late decision')?.value).toBeUndefined();
    expect(atStake(400000)).toMatchObject({ value: 400000 });
    expect(atStake(undefined)).toBeUndefined();
  });

  it('reads a quotation mark the model escaped twice as a plain one', () => {
    const parsed = CaseArgs.parse({ ...base, challenge: 'Adoption gaps \\"stay invisible until renewal\\".', outcomes: [{ name: 'Users \\"re-engaged\\"' }] });
    expect(parsed.challenge).toBe('Adoption gaps "stay invisible until renewal".');
    expect(parsed.outcomes[0].name).toBe('Users "re-engaged"');
  });

  it('asks for money in the case currency, never a figure left in another one', () => {
    const json = z.toJSONSchema(CaseArgs, { io: 'input', unrepresentable: 'any' }) as unknown as { properties: { outcomes: { items: { properties: { atStake: { properties: { value: { description: string }; label: { description: string } } } } } } } };
    const stake = json.properties.outcomes.items.properties.atStake.properties;
    expect(stake.value.description).toMatch(/case currency/);
    expect(stake.label.description).toMatch(/another currency/);
    expect(guide('outcome-measures.md').split('## 3.')[0]).toMatch(/Money is always in the case currency/);
  });

  it('tells the model it is money or words, never a count of items', () => {
    const json = z.toJSONSchema(CaseArgs, { io: 'input', unrepresentable: 'any' }) as unknown as { properties: { outcomes: { items: { properties: { atStake: { properties: { value: { description: string }; label: { description: string } } } } } } } };
    const stake = json.properties.outcomes.items.properties.atStake.properties;
    expect(stake.value.description).toMatch(/never a count/i);
    expect(stake.value.description).toMatch(/cannot be priced/i);
    expect(stake.label.description).toMatch(/in words/i);
    expect(guide('outcome-measures.md').split('## 3.')[0]).toMatch(/money or it\s+is words, never a count/);
  });
});

describe('the money behind a KPI, as a model returns it', () => {
  const kpi = (extra: Record<string, unknown>) => CaseArgs.parse({ ...base, outcomes: [{ name: 'Papers issued on time', ...extra }] }).outcomes[0];

  it('takes the reason a KPI claims no money', () => {
    expect(kpi({ kind: 'kpi', noMoney: ' The only route to money runs through win rates. ' }).noMoney).toBe('The only route to money runs through win rates.');
    expect(kpi({ kind: 'value' }).noMoney).toBeUndefined();
  });

  it('asks for money on every KPI, and for what the freed time is used for', () => {
    const json = z.toJSONSchema(CaseArgs, { io: 'input', unrepresentable: 'any' }) as unknown as {
      properties: { team: { properties: { use: { description: string } } }; outcomes: { items: { properties: { kind: { description: string }; noMoney: { description: string }; worth: { description: string } } } } } };
    const outcome = json.properties.outcomes.items.properties;
    expect(outcome.kind.description).toMatch(/Make every KPI cashable/);
    expect(outcome.kind.description).toMatch(/too far-fetched/);
    expect(outcome.noMoney.description).toMatch(/no believable route/);
    expect(outcome.worth.description).toMatch(/margin to revenue/);
    expect(json.properties.team.properties.use.description).toMatch(/whenever the work saves time/);
    const rules = guide('outcome-measures.md').split('## 3.')[0];
    expect(rules).toMatch(/Every KPI has a cash route/);
    expect(rules).toMatch(/Count each pound once/);
    expect(rules).toMatch(/what it frees is put to work/);
    expect(rules).not.toMatch(/Money only where it is direct/);
  });
});

describe('the research a model returns', () => {
  it('takes the goal and the way a KPI becomes money, and a bare string as a claim to avoid', () => {
    const parsed = ResearchArgs.parse({
      role: 'Board secretariat', industry: 'Retail banking',
      outcomes: [{ name: 'Papers on time', kpi: 'share issued a week ahead', why: 'w', link: 'l', goal: 'risk', cash: 'A deferred decision delays its benefit.' }, { name: 'Other', kpi: 'k', why: 'w', link: 'l', goal: 'nonsense' }],
      avoid: 'Share price',
    });
    expect(parsed.outcomes[0]).toMatchObject({ goal: 'risk', cash: 'A deferred decision delays its benefit.' });
    expect(parsed.outcomes[1].goal).toBeUndefined();
    expect(parsed.avoid).toEqual(['Share price']);
  });
});
