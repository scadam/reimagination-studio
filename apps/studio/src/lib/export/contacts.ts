// Contact details in text, found the same way everywhere: what a deck or a package to share, or a recorded note, must never carry.
// No Node modules: the browser uses it too.

const PHONES = [
  /\+\d{1,3}[\s.-]?(?:\(?\d{1,5}\)?[\s.-]?){2,5}/g, // international: +44 20 7946 0000
  /(?<![\d-])0\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?![\d-])/g, // national with a leading 0: 020 7946 0000, 07700 900123
  /\(\d{3}\)\s?\d{3}[\s.-]\d{4}/g, // (425) 555-0100
  /(?<![\d-])\d{3}[.-]\d{3}[.-]\d{4}(?![\d-])/g, // 425-555-0100
];
const LOCAL_PART = /[A-Za-z0-9._%+-]/;
const DOMAIN = /[A-Za-z0-9.-]+\.[A-Za-z]{2,}/y;
const LINK = /https?:\/\/\S+/g;
// A plugin's own id is a GUID, and its digit runs can look like a telephone number.
const GUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

const isPhone = (match: string) => { const digits = match.replace(/\D/g, '').length; return digits >= 9 && digits <= 15; };

// The match of /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, found from each "@" so that a long run of letters cannot make it quadratic.
export function hasEmail(text: string): boolean {
  for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
    if (at === 0 || !LOCAL_PART.test(text[at - 1])) continue;
    DOMAIN.lastIndex = at + 1;
    if (DOMAIN.test(text)) return true;
  }
  return false;
}

/** Whether the text holds what looks like a telephone number: one of the patterns above, with 9 to 15 digits. */
export function hasPhone(text: string): boolean {
  for (const re of PHONES) {
    for (const m of text.matchAll(re)) if (isPhone(m[0])) return true;
  }
  return false;
}

/** The text with what `contactDetails` would take for a telephone number replaced, for sample content written with a stand-in number. */
export function withoutPhones(text: string, replacement: string): string {
  let out = text;
  for (const re of PHONES) out = out.replace(re, (m) => (isPhone(m) ? replacement : m));
  return out;
}

/** A refusal for the most obvious contact details, or undefined when there are none. */
export function contactDetails(text: string): string | undefined {
  if (hasEmail(text)) return 'It contains an email address. Name roles, never people.';
  if (hasPhone(text)) return 'It contains what looks like a telephone number. Name roles, never people.';
  return undefined;
}

/** The text with each web link blanked out, so that its digits and @ signs are not taken for contact details. */
export const withoutUrls = (text: string) => text.replace(LINK, ' ');
/** The text with each GUID blanked out, so that its runs of digits are not taken for a telephone number. */
export const withoutGuids = (text: string) => text.replace(GUID, ' ');

/** `change` applied to the text between the matches of `skip`, which are kept as they are. */
function between(text: string, skip: RegExp, change: (part: string) => string): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(skip)) {
    out += change(text.slice(last, m.index)) + m[0];
    last = m.index! + m[0].length;
  }
  return out + change(text.slice(last));
}

/** The kinds of contact detail the organisation scan finds: email addresses and telephone numbers. */
export type ContactKind = 'email' | 'phone';

/**
 * The text with each email address and telephone number replaced by the words given, and how many of each: exactly what the organisation
 * scan (`scanInternalIdentifiers`) finds, so that what is left passes it. Links and GUIDs are kept, as the scan passes them.
 */
export function withoutContacts(text: string, say: Record<ContactKind, string>): { text: string; removed: Record<ContactKind, number> } {
  const removed: Record<ContactKind, number> = { email: 0, phone: 0 };
  if (!/[@\d]/.test(text)) return { text, removed };
  const emails = (part: string) => {
    let out = '';
    let from = 0;
    for (let at = part.indexOf('@'); at !== -1; at = part.indexOf('@', at + 1)) {
      if (at <= from || !LOCAL_PART.test(part[at - 1])) continue;
      DOMAIN.lastIndex = at + 1;
      const domain = DOMAIN.exec(part);
      if (!domain) continue;
      let start = at;
      while (start > from && LOCAL_PART.test(part[start - 1])) start--;
      out += part.slice(from, start) + say.email;
      from = at + 1 + domain[0].length;
      removed.email++;
    }
    return out + part.slice(from);
  };
  const phones = (part: string) => {
    let out = part;
    // The international pattern can take the space or full stop after a number: that stays.
    for (const re of PHONES) out = out.replace(re, (m) => { if (!isPhone(m)) return m; removed.phone++; return say.phone + /[\s.-]*$/.exec(m)![0]; });
    return out;
  };
  return { text: between(text, LINK, (part) => between(emails(part), GUID, phones)), removed };
}
