import { describe, expect, it } from 'vitest';
import { parseHours } from './parse-hours';

describe('hours typed with a unit', () => {
  it('reads the units as before', () => {
    expect(parseHours('22 min', 'en-GB', 'h')).toBeCloseTo(22 / 60);
    expect(parseHours('1.5 h', 'en-GB', 'min')).toBe(1.5);
    expect(parseHours('1,5 Std', 'de-DE', 'min')).toBe(1.5);
    expect(parseHours('30 分', 'ja-JP', 'h')).toBe(0.5);
    expect(parseHours('2', 'en-GB', 'h')).toBe(2);
    expect(parseHours('30', 'en-GB', 'min')).toBe(0.5);
  });

  it('reads Dutch, Hebrew and Arabic units, with Arabic digits too', () => {
    expect(parseHours('1,5 uur', 'nl-NL', 'min')).toBe(1.5);
    expect(parseHours('2 u', 'nl-NL', 'min')).toBe(2);
    expect(parseHours('30 minuten', 'nl-NL', 'h')).toBe(0.5);
    expect(parseHours('30 דקות', 'he-IL', 'h')).toBe(0.5);
    expect(parseHours('15 דק׳', 'he-IL', 'h')).toBe(0.25);
    expect(parseHours('2 שעות', 'he-IL', 'min')).toBe(2);
    expect(parseHours('٣٠ دقيقة', 'ar-AE', 'h')).toBe(0.5);
    expect(parseHours('٢٫٥ ساعة', 'ar-AE', 'min')).toBe(2.5);
    expect(parseHours('3 ساعات', 'ar-AE', 'min')).toBe(3);
  });

  it('reads a whole word with an e in it as a unit, not an exponent', () => {
    expect(parseHours('45 minutes', 'en-GB', 'h')).toBe(0.75);
  });

  it('refuses text with no number', () => {
    expect(parseHours('uur', 'nl-NL', 'h')).toBeNull();
  });
});
