import { enGB } from './messages/en-GB';
import type { Locale } from './locales';
import { OVERRIDES } from './overrides';

/** A message's key: one of the English (UK) catalogue's, which every language follows. */
export type MessageKey = keyof typeof enGB;
type PluralBase<K> = K extends `${infer B}.other` ? B : never;
/** A message key, or the base of a plural group (resolved with `count`). */
export type Key = MessageKey | PluralBase<MessageKey>;
/** One language's messages by key, plural forms included; what it leaves out falls back to English (UK). */
export type Catalog = Partial<Record<MessageKey | `${string}.${'zero' | 'one' | 'two' | 'few' | 'many' | 'other'}`, string>>;
/** The values for a message's {placeholders}: a number is formatted for the language, and `count` picks the plural form. */
export type Vars = Record<string, string | number | null | undefined>;
/** A translator: a message in one language, with its placeholders filled. */
export type T = (key: Key, vars?: Vars) => string;
/** Whether a computed key (for example `admin.action.${id}`) exists in the catalogue. */
export const isKey = (key: string): key is MessageKey => Object.prototype.hasOwnProperty.call(enGB, key);

const rules = new Map<string, Intl.PluralRules>();
const numbers = new Map<string, Intl.NumberFormat>();
function plural(locale: string, n: number): string {
  let r = rules.get(locale);
  if (!r) { r = new Intl.PluralRules(locale); rules.set(locale, r); }
  return r.select(n);
}
function number(locale: string, n: number): string {
  let f = numbers.get(locale);
  if (!f) { f = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }); numbers.set(locale, f); }
  return f.format(n);
}

/** A message's text in a language: the organisation's own wording, then the language's catalogue, then English (UK). */
export function messageText(catalog: Catalog, locale: Locale, key: string): string | undefined {
  const own = (l: Locale) => (OVERRIDES[l] as Record<string, string> | undefined)?.[key];
  return own(locale) ?? (catalog as Record<string, string>)[key] ?? own('en-GB') ?? (enGB as Record<string, string>)[key];
}

/** One message in a language, falling back to English (UK); numbers are formatted for the language. */
export function translate(catalog: Catalog, locale: Locale, key: Key, vars?: Vars): string {
  const look = (k: string) => messageText(catalog, locale, k);
  let template: string | undefined;
  if (vars && typeof vars.count === 'number') template = look(`${key}.${plural(locale, vars.count)}`) ?? look(`${key}.other`);
  template ??= look(key) ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = vars[name];
    if (v === undefined || v === null) return '';
    return typeof v === 'number' ? number(locale, v) : v;
  });
}

/** Number, money and date formatting for a language. */
export function formatters(locale: Locale) {
  return {
    num: (v: number | null | undefined, digits = 0) => (v == null || !Number.isFinite(v) ? '—' : new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v)),
    money: (v: number | null | undefined, currency: string, digits = 0) => {
      if (v == null || !Number.isFinite(v)) return '—';
      try { return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v); }
      catch { return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v); }
    },
    date: (iso: string | number | Date, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(iso).toLocaleDateString(locale, options),
    dateTime: (iso: string | number | Date) => new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }),
    list: (items: string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items),
  };
}
