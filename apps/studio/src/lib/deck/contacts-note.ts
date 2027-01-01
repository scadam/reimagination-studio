import type { T } from '@/lib/i18n/translate';

// What a deck for the organisation left out, as the deck route tells the Downloads tab: the route writes it in a header, the tab says it in
// the person's language. Browser-safe.

/** The contact details a deck for the organisation left out: how many email addresses and telephone numbers, and the slides they were on (0 for the file's properties). */
export type ContactsRemoved = { emails: number; phones: number; slides: number[] };

/** The response header in which the deck route says what a deck for the organisation left out (a ContactsRemoved, as JSON). */
export const CONTACTS_REMOVED_HEADER = 'x-contacts-removed';

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);

/** The header read back, or undefined when there is none or it is not what the route writes. */
export function readContactsRemoved(value: string | null): ContactsRemoved | undefined {
  if (!value) return undefined;
  try {
    const o = JSON.parse(value) as Partial<ContactsRemoved>;
    const r = { emails: count(o.emails), phones: count(o.phones), slides: Array.isArray(o.slides) ? o.slides.filter((n): n is number => Number.isInteger(n) && n >= 0).slice(0, 100) : [] };
    return r.emails + r.phones > 0 ? r : undefined;
  } catch {
    return undefined;
  }
}

/** "The copy to share leaves out 2 contact details on slides 4 and 6: …", in the person's language. */
export function contactsRemovedNote(r: ContactsRemoved, t: T, locale: string): string {
  const slides = [...new Set(r.slides.filter((n) => n > 0))].sort((a, b) => a - b);
  const where = slides.length
    ? t('downloads.onSlides', { count: slides.length, slides: new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(slides.map(String)) })
    : t('downloads.inProperties');
  return t('downloads.contactsRemoved', { count: r.emails + r.phones, where });
}
