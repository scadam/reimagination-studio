import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { I18nProvider } from '@/components/i18n';
import { PresenterProvider } from '@/components/presenter';
import { CATALOGS, cookieLocale, tFor } from '@/lib/i18n/catalogs';
import { DEFAULT_LOCALE, textDirection } from '@/lib/i18n/locales';
import './globals.css';

async function currentLocale() {
  const jar = await cookies();
  return cookieLocale(jar.toString()) ?? DEFAULT_LOCALE;
}

/** Every page's title, icon and description, the description in the language the cookie names. */
export async function generateMetadata(): Promise<Metadata> {
  const t = tFor(await currentLocale());
  return { title: 'Reimagination Studio', description: t('app.description'), icons: { icon: '/icon.svg' } };
}

/**
 * The frame of every page: the language the cookie names (English (UK) when none) with its catalogue and the direction
 * its text runs (right to left for Hebrew and Arabic).
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await currentLocale();
  return (
    <html lang={locale} dir={textDirection(locale)}>
      <body className="relative min-h-full">
        {/* English (UK) is built into the app; other languages arrive with the page. */}
        <I18nProvider locale={locale} catalog={locale === DEFAULT_LOCALE ? {} : CATALOGS[locale]}><PresenterProvider>{children}</PresenterProvider></I18nProvider>
      </body>
    </html>
  );
}
