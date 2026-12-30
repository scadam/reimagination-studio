import type { Locale } from '../i18n/locales';

/*
 * How the films' voices say a name they would otherwise say wrongly. Measured, not guessed: each language's two voices spoke the name in
 * sentences of the films, and the Speech service's visemes (the mouth shapes of the sounds a voice makes) showed what they said. The
 * British voices said "Cowork" as "Cow-work", the Spanish voices as "Ko-bork" and the Japanese voices began it "Ka"; with the IPA (or, in
 * Japanese, the name written as the language writes the sound) they say "Co-work". The American, Australian, French, Italian, Korean and
 * Chinese voices already say "Co-work", and the German voices say it with the German w they give "Workshop" and "Coworking" too.
 */

/** Raised when what the voices are told below changes: a film voiced before it is voiced again (FilmMedia.voice.pronounced). */
export const PRONUNCIATION = 1;

type Say = { ipa: string } | { text: string };
type Name = { word: RegExp; say: Partial<Record<Locale, Say>> };

const NAMES: Name[] = [
  // The word itself (not "coworking" or "coworker"), in any case, with an English possessive ('s or ’s, the apostrophe as the SSML escapes it).
  { word: /\bCowork((?:&apos;|’)s)?\b/gi, say: { 'en-GB': { ipa: 'ˈkəʊwɜːk' }, 'es-ES': { ipa: 'ˈkowoɾk' }, 'ja-JP': { text: 'コワーク' } } },
];

/** A line's words, already escaped for SSML, with each name said as its language's voice should say it. */
export function pronounce(escaped: string, locale: string): string {
  let out = escaped;
  for (const n of NAMES) {
    const say = n.say[locale as Locale];
    if (!say) continue;
    out = out.replace(n.word, (word: string, possessive?: string) => ('ipa' in say
      ? `<phoneme alphabet="ipa" ph="${say.ipa}${possessive ? 's' : ''}">${word}</phoneme>`
      : `${say.text}${possessive ?? ''}`));
  }
  return out;
}

/**
 * Whether lines voiced with `pronounced` (the PRONUNCIATION a film was voiced with; none before there was one) would be said differently
 * now: a name in them is said another way in their language since.
 */
export function saidDifferently(texts: string[], locale: string, pronounced = 0): boolean {
  if (pronounced >= PRONUNCIATION) return false;
  return NAMES.some((n) => n.say[locale as Locale] && texts.some((t) => new RegExp(n.word.source, 'i').test(t)));
}
