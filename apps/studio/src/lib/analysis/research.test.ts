import { describe, expect, it } from 'vitest';
import { researchBasis, researchText, savedResearch } from './research';
import type { Research, Workshop } from '../model';

const research: Research = {
  basis: 'x', createdAt: '2026-10-24T10:00:00Z', role: 'Board secretariat', industry: 'Retail banking',
  outcomes: [{
    name: 'Papers issued on time', kpi: '% of papers issued a week before the meeting', why: 'The Chair holds the team to it.', link: 'A missing paper is found earlier.',
    goal: 'risk', cash: 'A decision deferred by a missing paper delays its benefit: monthly benefit × weeks of delay.',
    benchmark: '£250 fee for a late return', source: 'FCA Handbook SUP 16.3.14, 2025', url: 'https://handbook.fca.org.uk/handbook/SUP/16/3.html',
  }],
  avoid: ['Share price: too many other factors decide it'],
  pages: [{ title: 'FCA Handbook', url: 'https://handbook.fca.org.uk/handbook/SUP/16/3.html' }],
  searches: ['FCA fee for a late regulatory return'],
};

describe('the outcome research', () => {
  it('hands the analysis the money behind each outcome, and what was searched', () => {
    const text = researchText(research);
    expect(text).toContain('Papers issued on time — measured as % of papers issued a week before the meeting.');
    expect(text).toContain('Money lands in: Manage Risks.');
    expect(text).toContain('How it becomes money: A decision deferred by a missing paper');
    expect(text).toContain('Benchmark: £250 fee for a late return (FCA Handbook SUP 16.3.14, 2025, https://handbook.fca.org.uk/handbook/SUP/16/3.html)');
    expect(text).toContain('Claims a sceptic would not believe: Share price');
    expect(text).toContain('Searched the web for: FCA fee for a late regulatory return');
    expect(researchText(undefined)).toBe('(none)');
  });

  it('is done again when the brief changes, and reused for the same names', () => {
    const w = { name: 'Board papers', context: { customer: 'Larkfield', process: 'Board paper production' } } as Workshop;
    expect(researchBasis(w, 'en-GB')).toBe(researchBasis(w, 'en-GB'));
    expect(researchBasis(w, 'en-GB')).not.toBe(researchBasis({ ...w, context: { ...w.context, customer: 'LSEG' } } as Workshop, 'en-GB'));
    expect(researchBasis(w, 'en-GB')).not.toBe(researchBasis(w, 'fr-FR'));
  });

  it('offers saved research to an analysis that does not search, only for the same names and language', () => {
    const w = { name: 'Board papers', context: { customer: 'Larkfield', process: 'Board paper production' } } as Workshop;
    const saved = { ...research, basis: researchBasis(w, 'en-GB'), createdAt: '2025-01-01T00:00:00Z' };
    expect(savedResearch({ ...w, research: saved } as Workshop, 'en-GB')).toBe(saved);
    expect(savedResearch({ ...w, research: saved } as Workshop, 'fr-FR')).toBeUndefined();
    expect(savedResearch({ ...w, research: saved, context: { ...w.context, customer: 'LSEG' } } as Workshop, 'en-GB')).toBeUndefined();
    expect(savedResearch(w, 'en-GB')).toBeUndefined();
  });
});
