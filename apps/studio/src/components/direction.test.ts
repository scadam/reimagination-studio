import { describe, expect, it } from 'vitest';
import { ownDirection } from './direction';

describe('the direction of a piece of content', () => {
  it('reads Hebrew and Arabic right to left, even when they start with a product name', () => {
    expect(ownDirection('Cowork מציג את הטופס הזה', 'ltr')).toBe('rtl');
    expect(ownDirection('Copilot يساعد الفريق', 'ltr')).toBe('rtl');
    expect(ownDirection('مراجعة الملخص', 'ltr')).toBe('rtl');
  });

  it('reads a Latin name or sentence left to right inside a right-to-left page', () => {
    expect(ownDirection('Adventure Works', 'rtl')).toBe('ltr');
    expect(ownDirection('Check figures and budget.', 'rtl')).toBe('ltr');
  });

  it('says nothing when the content reads like its surroundings', () => {
    expect(ownDirection('Adventure Works', 'ltr')).toBeUndefined();
    expect(ownDirection('مراجعة الملخص', 'rtl')).toBeUndefined();
    expect(ownDirection('', 'ltr')).toBeUndefined();
    expect(ownDirection(undefined, 'ltr')).toBeUndefined();
  });
});
