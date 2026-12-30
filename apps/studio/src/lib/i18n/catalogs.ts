import { arAE } from './messages/ar-AE';
import { deDE } from './messages/de-DE';
import { enAU } from './messages/en-AU';
import { enGB } from './messages/en-GB';
import { enUS } from './messages/en-US';
import { esES } from './messages/es-ES';
import { frCA } from './messages/fr-CA';
import { frFR } from './messages/fr-FR';
import { heIL } from './messages/he-IL';
import { itIT } from './messages/it-IT';
import { jaJP } from './messages/ja-JP';
import { koKR } from './messages/ko-KR';
import { nlNL } from './messages/nl-NL';
import { zhCN } from './messages/zh-CN';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, LOCALE_HEADER, type Locale } from './locales';
import { translate, type Catalog, type T } from './translate';

/** Every catalogue, for the server. The browser loads only the one it needs. */
export const CATALOGS: Record<Locale, Catalog> = {
  'en-GB': enGB, 'en-US': enUS, 'en-AU': enAU, 'fr-FR': frFR, 'fr-CA': frCA, 'es-ES': esES, 'de-DE': deDE, 'it-IT': itIT, 'nl-NL': nlNL, 'ja-JP': jaJP, 'ko-KR': koKR, 'zh-CN': zhCN,
  'he-IL': heIL, 'ar-AE': arAE,
};

/** A translator for one language, for code on the server (pages, routes, exports, the deck and model prompts); the browser uses useT. */
export const tFor = (locale: Locale): T => (key, vars) => translate(CATALOGS[locale], locale, key, vars);

/** The language the studio-locale cookie names in a Cookie header, when it is one the Studio speaks. */
export function cookieLocale(cookieHeader: string | null | undefined): Locale | undefined {
  const value = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]+)`).exec(cookieHeader ?? '')?.[1];
  return isLocale(value) ? value : undefined;
}

/** The language of a request: the app's header, then the cookie (downloads, first paint), then English (UK). */
export function requestLocale(request: Request): Locale {
  const header = request.headers.get(LOCALE_HEADER);
  return isLocale(header) ? header : cookieLocale(request.headers.get('cookie')) ?? DEFAULT_LOCALE;
}
