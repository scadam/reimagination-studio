import { describe, expect, it } from 'vitest';
import { emWidth, fitRows, shortenRows, wrapRows } from './measure';

describe('deck text measure', () => {
  it('measures Segoe UI as the browser does', () => {
    expect(emWidth('Pick up morning')).toBeCloseTo(7.22, 1);
    expect(emWidth('W', true)).toBeGreaterThan(emWidth('W'));
    expect(emWidth('é')).toBeCloseTo(emWidth('e'), 3);
    expect(emWidth('受注')).toBe(2);
  });

  it('wraps word by word, as PowerPoint does', () => {
    // 0.82" at 7.5pt holds "Pick up morning" (0.75") but not one more word.
    expect(wrapRows('Pick up morning at-risk list', 0.82, 7.5)).toEqual(['Pick up morning', 'at-risk list']);
    expect(wrapRows('', 1, 10)).toEqual(['']);
    // A word wider than the box breaks inside itself.
    expect(wrapRows('search_at_risk_orders_for_today', 0.5, 10).length).toBeGreaterThan(1);
  });

  it('breaks Chinese and Japanese anywhere', () => {
    const rows = wrapRows('受注の例外レポートを確認し回復できる注文を選ぶ', 1, 10);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.join('')).toBe('受注の例外レポートを確認し回復できる注文を選ぶ');
  });

  it('keeps whole sentences, never one cut off', () => {
    const text = 'The adviser confirms the batch. Nothing is reserved before that. Each change is logged.';
    expect(fitRows(text, 6, 10, 3)).toEqual({ text, lines: 1, whole: true });
    const two = fitRows(text, 2.2, 10, 2);
    expect(two.whole).toBe(false);
    expect(two.lines).toBeLessThanOrEqual(2);
    // Leading whole sentences: the text it keeps ends where a sentence of the original ends.
    expect(text.startsWith(two.text)).toBe(true);
    expect(two.text.endsWith('.')).toBe(true);
    expect(text.slice(two.text.length, two.text.length + 1)).toBe(' ');
    // A first sentence longer than the room is kept whole, and says how many lines it takes so the caller can make room.
    const long = fitRows('Adviser confirms the routine batch before anything is reserved or booked', 1.2, 10, 2);
    expect(long.text).toBe('Adviser confirms the routine batch before anything is reserved or booked');
    expect(long.lines).toBeGreaterThan(2);
  });

  it('shortens a label only as the last resort, at a word, with an ellipsis', () => {
    const label = 'Adviser confirms the routine batch before anything is reserved or booked';
    expect(shortenRows(label, 3, 10, 3)).toEqual({ text: label, lines: wrapRows(label, 3, 10).length });
    const one = shortenRows(label, 1.2, 10, 2);
    expect(one.lines).toBe(2);
    expect(one.text.endsWith('…')).toBe(true);
    // Whole words only: what comes before the ellipsis is a run of the label's own words.
    expect(label.startsWith(one.text.slice(0, -1).replace(/\s+/g, ' '))).toBe(true);
    expect(wrapRows(one.text, 1.2, 10).length).toBeLessThanOrEqual(2);
  });
});
