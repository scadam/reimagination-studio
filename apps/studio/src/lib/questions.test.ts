/** Tests for lib/questions: questions kept as plain text get IDs, answers survive re-analysis, and clearing an answer reopens it. */
import { describe, expect, it } from 'vitest';
import type { Workshop } from './model';
import { answerQuestion, mergeQuestions, questionsOf } from './questions';

const workshop = (over: Partial<Workshop> = {}) => ({ summary: { headline: '', bullets: [], questions: ['Baseline: how long today?', 'Owner: who signs off?'], builtins: [] }, ...over }) as Workshop;

describe('open questions', () => {
  it('reads older workshops whose questions were plain text', () => {
    expect(questionsOf(workshop()).map((q) => q.id)).toEqual(['q1', 'q2']);
  });

  it('keeps answers across re-analysis and never re-adds an answered question', () => {
    const w = workshop();
    answerQuestion(w, 'q1', '9.5 hours');
    const merged = mergeQuestions([
      { id: 'n1', text: 'Baseline: how long today?', affects: ['case'] },
      { id: 'n2', text: 'Tools: is there an API?', affects: ['tools'] },
    ], questionsOf(w));
    expect(merged.map((q) => q.text)).toEqual(['Baseline: how long today?', 'Tools: is there an API?']);
    expect(merged[0].answer).toBe('9.5 hours');
    expect(merged.filter((q) => q.answer)).toHaveLength(1);
  });

  it('reopens a question when the answer is cleared', () => {
    const w = workshop();
    answerQuestion(w, 'q2', 'Imogen');
    answerQuestion(w, 'q2', '  ');
    expect(questionsOf(w).find((q) => q.id === 'q2')?.answer).toBeUndefined();
    expect(() => answerQuestion(w, 'missing', 'x')).toThrow();
  });
});
