'use client';

import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadCatalog } from '@/lib/i18n/load';
import { DEFAULT_LOCALE, LOCALE_COOKIE, textDirection, type Locale } from '@/lib/i18n/locales';
import { localizeError, localizeNote } from '@/lib/i18n/messages';
import { formatters, translate, type Catalog, type Key, type T } from '@/lib/i18n/translate';
import { setApiLocale } from './api';

type Ctx = { locale: Locale; catalog: Catalog; setLocale: (locale: Locale) => Promise<void> };
const I18n = createContext<Ctx>({ locale: DEFAULT_LOCALE, catalog: {}, setLocale: async () => undefined });

/**
 * The person's language and its catalogue, for useT. Changing the language loads its catalogue, keeps the choice in a cookie for a year
 * and sends it with every request, so errors come back in it; the page then reads in it, right to left for Hebrew and Arabic.
 */
export function I18nProvider({ locale, catalog, children }: { locale: Locale; catalog: Catalog; children: ReactNode }) {
  const [state, setState] = useState({ locale, catalog });
  setApiLocale(state.locale);
  useEffect(() => {
    document.documentElement.lang = state.locale;
    document.documentElement.dir = textDirection(state.locale);
  }, [state.locale]);
  const setLocale = useCallback(async (next: Locale) => {
    const loaded = await loadCatalog(next);
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setApiLocale(next);
    setState({ locale: next, catalog: loaded });
  }, []);
  const value = useMemo(() => ({ ...state, setLocale }), [state, setLocale]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

/** Messages, formatting and rich text in the person's language, and the direction its text runs (for what CSS alone cannot place). */
export function useT() {
  const { locale, catalog, setLocale } = useContext(I18n);
  return useMemo(() => {
    const t: T = (key, vars) => translate(catalog, locale, key, vars);
    /** A message whose {placeholders} are React nodes (bold names, links). */
    const rich = (key: Key, nodes: Record<string, ReactNode>): ReactNode => translate(catalog, locale, key)
      .split(/\{(\w+)\}/g)
      .map((part, i) => <Fragment key={i}>{i % 2 ? nodes[part] ?? '' : part}</Fragment>);
    return { t, rich, locale, dir: textDirection(locale), setLocale, f: formatters(locale), error: (message: string) => localizeError(message, t), note: (text: string) => localizeNote(text, t) };
  }, [locale, catalog, setLocale]);
}
