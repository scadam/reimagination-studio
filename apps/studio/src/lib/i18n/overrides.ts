import type { Locale } from './locales';
import type { Catalog } from './translate';

/**
 * An organisation's own wording: a message here wins over the catalogue's, in its language (English (UK) for the other two Englishes). It
 * is empty here. Put your organisation's own wording here, by language and message key.
 */
export const OVERRIDES: Partial<Record<Locale, Catalog>> = {};
