import { NotFound } from './data';
import type { OpenQuestion, Workshop } from './model';

/** The workshop's open questions; older workshops kept them as plain text in the summary. */
export function questionsOf(w: Pick<Workshop, 'questions' | 'summary'>): OpenQuestion[] {
  if (w.questions) return w.questions;
  return (w.summary?.questions ?? []).map((text, i) => ({ id: `q${i + 1}`, text, affects: [] }));
}

const same = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);

/** Answered questions always stay; a new analysis replaces the open ones and never re-adds an answered one. */
export function mergeQuestions(next: OpenQuestion[], previous: OpenQuestion[]): OpenQuestion[] {
  const answered = previous.filter((q) => q.answer?.trim());
  const seen = new Set(answered.map((q) => same(q.text)));
  return [...answered, ...next.filter((q) => !seen.has(same(q.text)))];
}

/** Record (or clear, with empty text) the answer to one question. */
export function answerQuestion(w: Workshop, id: string, answer: string): void {
  const list = questionsOf(w).map((q) => ({ ...q }));
  const q = list.find((x) => x.id === id);
  if (!q) throw new NotFound('Question not found.');
  const text = answer.trim().slice(0, 4000);
  if (text) {
    q.answer = text;
    q.answeredAt = new Date().toISOString();
  } else {
    delete q.answer;
    delete q.answeredAt;
  }
  w.questions = list;
}
