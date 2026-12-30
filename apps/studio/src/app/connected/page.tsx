import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readSettings } from '@/lib/data';
import { connection, expectedLogin } from '@/lib/github';
import { cookieLocale, tFor } from '@/lib/i18n/catalogs';
import { DEFAULT_LOCALE, isLocale, textDirection } from '@/lib/i18n/locales';
import { AccessError, requireUser, type User } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Where GitHub sends someone who connected GitHub Copilot from Copilot Cowork (the setup card, or the link the connector gives): it says
 * whether it worked, in their language, and sends them back to Cowork, where the setup card notices the connection by itself.
 */
export default async function Connected({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams;
  let user: User;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof AccessError) redirect('/denied');
    throw error;
  }
  const asked = one(q.lang);
  const settings = await readSettings(user);
  const locale = (isLocale(asked) ? asked : undefined) ?? settings.language ?? cookieLocale((await cookies()).toString()) ?? DEFAULT_LOCALE;
  const t = tFor(locale);
  const conn = one(q.github) === 'failed' ? null : await connection(user);
  const expected = expectedLogin(user);
  const wrong = Boolean(conn && expected && !user.local && conn.login.toLowerCase() !== expected);
  const again = `/connect/github?from=cowork&lang=${locale}`;
  const button = 'inline-block rounded-md px-4 py-2 text-sm font-medium';
  return (
    <main lang={locale} dir={textDirection(locale)} className="mx-auto mt-24 max-w-md rounded-xl border border-line bg-white p-8 text-center shadow-sm">
      <img src="/icon.svg" alt="" className="mx-auto mb-4 size-10" />
      <h1 className="text-lg font-semibold">{conn ? t('connected.title') : t('connected.failed')}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {conn ? t('connected.body', { login: conn.login }) : (one(q.why)?.slice(0, 200) || t('settings.githubNotConnected'))}
      </p>
      {wrong && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-start text-xs leading-relaxed text-amber-900">
          {t('settings.wrongAccount', { expected })}{' '}
          <a className="font-medium underline" href={again}>{t('settings.switchAccount')}</a>
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {!conn && <a className={`${button} bg-brand text-white`} href={again}>{t('connected.again')}</a>}
        <a className={`${button} border border-line text-ink`} href="/">{t('setup.openStudio')}</a>
      </div>
    </main>
  );
}
