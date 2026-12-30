import { cookies } from 'next/headers';
import { cookieLocale, tFor } from '@/lib/i18n/catalogs';
import { DEFAULT_LOCALE } from '@/lib/i18n/locales';

/**
 * The page someone whose sign-in is not admitted is sent to (config/access.yaml says who is), with a link to sign out and switch
 * account. Anyone may open it (the middleware lets /denied through); it shows fixed text in the language cookie's language.
 */
export default async function Denied() {
  const t = tFor(cookieLocale((await cookies()).toString()) ?? DEFAULT_LOCALE);
  return (
    <main className="mx-auto mt-24 max-w-md rounded-xl border border-line bg-white p-8 text-center shadow-sm">
      <h1 className="text-lg font-semibold">{t('denied.title')}</h1>
      <p className="mt-2 text-sm text-muted">{t('denied.body')}</p>
      <a className="mt-6 inline-block rounded-md bg-brand px-4 py-2 text-sm font-medium text-white" href="/.auth/logout?post_logout_redirect_uri=/">{t('denied.switch')}</a>
    </main>
  );
}
