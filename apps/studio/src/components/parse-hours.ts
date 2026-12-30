import { parseNumber } from '@/lib/case';

/** The words for minutes and hours in the Studio's languages, after a number: a short form or the word ("22 min", "1,5 uur", "22 דקות"). */
const MINUTES = /min|分|\dm\b|דק|دق/;
const HOURS = /h|std|ora|uur|\d\s*u\b|時間|小时|小時|שע|ש[׳']|ساع/;

/** Hours typed with or without a unit ("22 min", "1.5 h", "٢٫٥ ساعة"); a bare number is read in the unit shown. */
export function parseHours(text: string, locale: string, shown: 'min' | 'h'): number | null {
  // The words are taken out before the number is read: in one like "minuten" the number reader would take the e for an exponent.
  const n = parseNumber(text.replace(/\p{L}+/gu, ' '), locale);
  if (n === null) return null;
  const s = text.toLowerCase();
  if (MINUTES.test(s)) return n / 60;
  if (HOURS.test(s)) return n;
  return shown === 'min' ? n / 60 : n;
}
