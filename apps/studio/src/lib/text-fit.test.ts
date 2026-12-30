/** Tests for lib/text-fit: text kept within a length by whole sentences, never cut mid-sentence. */
import { describe, expect, it } from 'vitest';
import { fitText, isLongText, lastSentences, longTextMessage, refusesLongText, refusingLongText, sentencePrefixes, wholeSentences } from './text-fit';

const TEXT = 'The planner drafts the brief. Finance checks the figures. The secretary tables it for the forum.';

describe('text kept within a length', () => {
  it('keeps whole sentences from the start, never a sentence cut off', () => {
    expect(fitText(TEXT, 200)).toBe(TEXT);
    expect(fitText(TEXT, 60)).toBe('The planner drafts the brief. Finance checks the figures.');
    expect(wholeSentences(TEXT, 20)).toBe('');
    expect(sentencePrefixes(TEXT)).toEqual(['The planner drafts the brief.', 'The planner drafts the brief. Finance checks the figures.', TEXT]);
  });

  it('keeps a long first sentence whole up to the ceiling, and only past it shortens inside it, at a clause and without an ellipsis', () => {
    const one = 'Check every invoice against its purchase order, its goods receipt and the contract price before it is approved for payment';
    expect(fitText(one, 80, 200)).toBe(one);
    const short = fitText(one, 80, 80);
    expect(short).toBe('Check every invoice against its purchase order, its goods receipt and the contract price'.slice(0, short.length));
    expect(short.length).toBeLessThanOrEqual(80);
    expect(short.endsWith('…')).toBe(false);
    expect(one.startsWith(short)).toBe(true);
  });

  it('reads Japanese and Chinese full stops as sentence ends', () => {
    expect(fitText('請求書を確認します。差異を報告します。', 12)).toBe('請求書を確認します。');
    expect(fitText('核对发票。报告差异。', 6)).toBe('核对发票。');
  });

  it('keeps the closing whole sentences of a text, for a summary written last', () => {
    expect(lastSentences(TEXT, 50)).toBe('The secretary tables it for the forum.');
    expect(lastSentences(TEXT, 5)).toBe('');
    expect(lastSentences('Short.', 50)).toBe('Short.');
  });

  it('asks a model for shorter text rather than cutting it, while a parse refuses long text', () => {
    expect(refusesLongText()).toBe(false);
    expect(refusingLongText(true, () => refusesLongText())).toBe(true);
    expect(refusingLongText(false, () => refusesLongText())).toBe(false);
    expect(refusesLongText()).toBe(false);
    const message = longTextMessage(320, 240);
    expect(message).toContain('write it again within 240 characters, as complete sentences');
    expect(isLongText(`title: ${message}`)).toBe(true);
    expect(isLongText('title is missing.')).toBe(false);
  });
});
