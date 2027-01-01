/** The languages the studio speaks: the interface and everything the models write. */
export const LOCALES = [
  { code: 'en-GB', label: 'English (UK)', english: 'British English', style: 'British spelling and usage (analyse, organise, colour, programme, licence), dates like 4 October 2026' },
  { code: 'en-US', label: 'English (US)', english: 'American English', style: 'American spelling and usage (analyze, organize, color, program, license), dates like October 4, 2026' },
  { code: 'en-AU', label: 'English (Australia)', english: 'Australian English', style: 'Australian spelling and usage (analyse, organise, colour, programme, licence), dates like 4 October 2026' },
  { code: 'fr-FR', label: 'Français (France)', english: 'French (France)', style: 'natural business French as written in France, addressing the reader as « vous », French punctuation and number formats' },
  { code: 'fr-CA', label: 'Français (Canada)', english: 'Canadian French', style: 'Québec business French (courriel, clavardage, infonuagique), addressing the reader as « vous », Canadian French punctuation and number formats' },
  { code: 'es-ES', label: 'Español (España)', english: 'Spanish (Spain)', style: 'natural business Spanish as written in Spain, addressing the reader as « usted », Spanish number formats' },
  { code: 'de-DE', label: 'Deutsch', english: 'German', style: 'natural business German as written in Germany, addressing the reader formally as „Sie“, German quotation marks („…“) and number formats' },
  { code: 'it-IT', label: 'Italiano', english: 'Italian', style: 'natural business Italian as written in Italy, addressing the reader formally (Lei) or impersonally, Italian punctuation and number formats' },
  { code: 'nl-NL', label: 'Nederlands', english: 'Dutch', style: 'natural business Dutch as written in the Netherlands, addressing the reader informally as "je", Dutch punctuation and number formats' },
  { code: 'ja-JP', label: '日本語', english: 'Japanese', style: 'polite business Japanese (です・ます調), Japanese punctuation (、。「」) and number formats' },
  { code: 'ko-KR', label: '한국어', english: 'Korean', style: 'polite business Korean (합니다체), Korean spacing and punctuation, and Korean number formats' },
  { code: 'zh-CN', label: '简体中文', english: 'Simplified Chinese', style: 'formal business Simplified Chinese as written in mainland China, Chinese punctuation (，。“”) and number formats' },
  { code: 'he-IL', label: 'עברית', english: 'Hebrew', style: 'clear modern business Hebrew without nikud, gender-neutral (infinitive or impersonal instructions, no gendered second person), Hebrew punctuation and Western digits' },
  { code: 'ar-AE', label: 'العربية', english: 'Arabic (Modern Standard Arabic)', style: 'clear Modern Standard Arabic for business, gender-neutral where possible (verbal nouns, impersonal or passive forms), Arabic punctuation (، ؛ ؟) and Western digits (0-9)' },
] as const;

/** One of the languages the Studio speaks, by its code (for example "fr-CA"). */
export type Locale = (typeof LOCALES)[number]['code'];
/** English (UK): the language of a request or a setting that names none the Studio speaks. */
export const DEFAULT_LOCALE: Locale = 'en-GB';
/** The language travels with every request: a header from the app, a cookie for downloads and first paint. */
export const LOCALE_COOKIE = 'studio-locale';
export const LOCALE_HEADER = 'x-studio-locale';

/** Whether a value names a language the Studio speaks: a header, cookie or setting is checked with it before use. */
export const isLocale = (value: unknown): value is Locale => LOCALES.some((l) => l.code === value);
/** A language's label, English name and the style the models write it in; English (UK) for a code not in the list. */
export const localeInfo = (locale: Locale) => LOCALES.find((l) => l.code === locale) ?? LOCALES[0];

const RTL = new Set<string>(['he-IL', 'ar-AE']);
/** Whether a language is written right to left (Hebrew, Arabic). */
export const isRtl = (locale: string): boolean => RTL.has(locale);
/** The direction a language's text runs, for an element's dir attribute. */
export const textDirection = (locale: string): 'ltr' | 'rtl' => (isRtl(locale) ? 'rtl' : 'ltr');

/** What every model run is told about the language to write in. */
export function languageInstruction(locale: Locale): string {
  const l = localeInfo(locale);
  return `# Language
Write everything a person reads in ${l.english}: names, titles, labels, headings, descriptions, sentences, questions,
trigger phrases, data values, view titles and the bodies of every file. Use ${l.style}.
Keep these exactly as specified, in English and ASCII: tool and argument names (snake_case), field names, JSON keys,
ids, enum values, skill names and folder names (kebab-case), file paths and file names, front matter keys, and
product and tool names (Microsoft 365, Cowork, Work IQ, SearchM365, Copilot Studio). Quote the organisation's evidence
verbatim in its original language.`;
}
