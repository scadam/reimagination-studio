import type { Locale } from './locales';
import type { Catalog } from './translate';

/** The browser loads one catalogue at a time (English, UK, is built in as the fallback). */
export async function loadCatalog(locale: Locale): Promise<Catalog> {
  switch (locale) {
    case 'en-US': return (await import('./messages/en-US')).enUS;
    case 'en-AU': return (await import('./messages/en-AU')).enAU;
    case 'fr-FR': return (await import('./messages/fr-FR')).frFR;
    case 'fr-CA': return (await import('./messages/fr-CA')).frCA;
    case 'es-ES': return (await import('./messages/es-ES')).esES;
    case 'de-DE': return (await import('./messages/de-DE')).deDE;
    case 'it-IT': return (await import('./messages/it-IT')).itIT;
    case 'nl-NL': return (await import('./messages/nl-NL')).nlNL;
    case 'ja-JP': return (await import('./messages/ja-JP')).jaJP;
    case 'ko-KR': return (await import('./messages/ko-KR')).koKR;
    case 'zh-CN': return (await import('./messages/zh-CN')).zhCN;
    case 'he-IL': return (await import('./messages/he-IL')).heIL;
    case 'ar-AE': return (await import('./messages/ar-AE')).arAE;
    default: return {};
  }
}
