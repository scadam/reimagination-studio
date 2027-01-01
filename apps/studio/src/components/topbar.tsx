'use client';

import { ArrowLeft, ArrowRight, ChartNoAxesColumn, CircleHelp, EyeOff, Megaphone, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { LOCALES, type Locale } from '@/lib/i18n/locales';
import type { Stage } from '@/lib/stages';
import { TERMS } from '@/lib/terms';
import { openingIndex, releaseDay, RELEASES, unseenReleases, type Release } from '@/lib/whats-new';
import { api, CONNECT_EVENT, savePendingRun, type PendingRun } from './api';
import { AutopilotSettings } from './autopilot-settings';
import { useT } from './i18n';
import { usePresenter } from './presenter';
import { Badge, Button, cx, Modal, Select } from './ui';
import { WorkspaceBanner, type WorkspaceRef } from './workspace';

function Github({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/** The signed-in person from /api/me: who they are, a colleague's workspace they are in, their GitHub Copilot connection and settings. */
export type Me = {
  /** The signed-in person. */
  user: { name: string; email: string; local: boolean; admin?: boolean };
  /** A colleague's workspace a service owner is working in. */
  workspace?: WorkspaceRef;
  github: { configured: boolean; connection: { login: string; name: string; avatarUrl: string } | null; expected?: string };
  settings: { analysisModel?: string; authorModel?: string; reviewerModel?: string | null; effort?: string; language?: Locale; whatsNewSeen?: string };
  /** The help links this Studio offers, when set: its user guide and where to send feedback. */
  links?: { guide?: string; feedback?: string };
};
type Models = { models: { id: string; name: string; efforts: string[] }[]; defaults: { author?: string; reviewer?: string } };

/** The signed-in person from /api/me, with a reload; their saved language is applied, so that it follows them to every browser. */
export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const { locale, setLocale } = useT();
  const load = useCallback(() => api<Me>('/api/me').then(setMe).catch(() => undefined), []);
  useEffect(() => { void load(); }, [load]);
  // The saved language follows the person to every browser.
  useEffect(() => { if (me?.settings.language && me.settings.language !== locale) void setLocale(me.settings.language); }, [me?.settings.language]); // eslint-disable-line react-hooks/exhaustive-deps
  return { me, reload: load };
}

function SettingsDialog({ me, onClose, onChanged, pending }: { me: Me; onClose: () => void; onChanged: () => void; pending?: PendingRun }) {
  const { t, rich, locale, setLocale } = useT();
  const [models, setModels] = useState<Models | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const connected = Boolean(me.github.connection);
  useEffect(() => {
    if (!connected) return;
    api<Models>('/api/models').then(setModels).catch((e) => setError((e as Error).message));
  }, [connected]);
  const save = async (patch: Partial<Me['settings']>) => {
    await api('/api/settings', { method: 'PUT', json: patch });
    onChanged();
  };
  const changeLanguage = async (next: Locale) => {
    await setLocale(next);
    await save({ language: next });
  };
  // GitHub sends the person back to this page; a run they started before connecting then carries on by itself.
  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await api<{ url: string }>('/api/github', { method: 'POST', json: { returnTo: window.location.pathname } });
      savePendingRun(pending);
      window.location.href = url;
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const options = (models?.models ?? []).map((m) => ({ value: m.id, label: m.name }));
  const auto = (id?: string) => (id ? t('common.defaultModel', { model: models?.models.find((m) => m.id === id)?.name ?? id }) : t('common.default'));
  return (
    <Modal open onClose={onClose} title={t('topbar.settings')}>
      <div className="space-y-5 text-sm">
        <section className="space-y-1.5">
          <div className="grid grid-cols-[8rem_1fr] items-center gap-3">
            <label className="text-muted">{t('settings.language')}</label>
            <Select value={locale} onChange={(v) => void changeLanguage(v as Locale)} options={LOCALES.map((l) => ({ value: l.code, label: l.label }))} />
          </div>
          <p className="text-xs leading-relaxed text-muted">{t('settings.languageHint')}</p>
        </section>
        <section className="space-y-2 border-t border-line pt-4">
          {!connected && pending && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium leading-relaxed text-amber-900">{t('settings.connectToContinue')}</p>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Github className="size-4" />
              <span>{connected ? rich('settings.githubConnected', { login: <b>{me.github.connection!.login}</b> }) : t('settings.githubNotConnected')}</span>
            </div>
            {!me.user.local && (connected
              ? <Button size="sm" onClick={async () => { await api('/api/github', { method: 'DELETE' }); onChanged(); }}>{t('common.disconnect')}</Button>
              : <Button size="sm" variant="primary" busy={busy} onClick={connect} disabled={!me.github.configured}>{t('common.connect')}</Button>)}
          </div>
          {!me.user.local && !connected && (
            <p className="rounded-lg bg-brand-soft/60 px-3 py-2 text-xs leading-relaxed text-brand-dark">
              {rich('settings.connectHelp', {
                account: me.github.expected ? <>— <b className="font-mono">{me.github.expected}</b></> : TERMS.githubAccountHint,
                different: <i>Use a different account</i>,
              })}
              {me.github.expected && !t('settings.connectHelp').includes('{account}') && <> — <b className="font-mono">{me.github.expected}</b></>}
            </p>
          )}
          {!me.user.local && connected && me.github.expected && me.github.connection!.login.toLowerCase() !== me.github.expected && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
              {t('settings.wrongAccount', { expected: me.github.expected })}{' '}
              <button className="font-medium underline" onClick={async () => { await api('/api/github', { method: 'DELETE' }); await connect(); }}>{t('settings.switchAccount')}</button>
            </p>
          )}
        </section>
        <AutopilotSettings />
        {connected && (
          <section className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-3">
            <label className="text-muted">{t('settings.analysis')}</label>
            <Select className="w-full min-w-0" value={me.settings.analysisModel ?? ''} onChange={(v) => save({ analysisModel: v || undefined })} options={[{ value: '', label: auto(models?.defaults.author) }, ...options]} />
            <label className="text-muted">{t('settings.author')}</label>
            <Select className="w-full min-w-0" value={me.settings.authorModel ?? ''} onChange={(v) => save({ authorModel: v || undefined })} options={[{ value: '', label: auto(models?.defaults.author) }, ...options]} />
            <label className="text-muted">{t('settings.reviewer')}</label>
            <Select className="w-full min-w-0" value={me.settings.reviewerModel === null ? 'none' : me.settings.reviewerModel ?? 'auto'} onChange={(v) => save({ reviewerModel: v === 'none' ? null : v })}
              options={[{ value: 'auto', label: t('settings.autoReviewShort') }, { value: 'none', label: t('settings.noReview') }, ...options]} />
            {me.settings.reviewerModel !== null && (me.settings.reviewerModel ?? 'auto') === 'auto' && <p className="col-start-2 -mt-1.5 text-xs leading-snug text-muted">{t('settings.autoReview')}</p>}
            <label className="text-muted">{t('settings.reasoning')}</label>
            <Select className="w-full min-w-0" value={me.settings.effort ?? 'balanced'} onChange={(v) => save({ effort: v })} options={[
              { value: 'balanced', label: t('settings.balanced') }, { value: 'max', label: t('settings.max') },
            ]} />
          </section>
        )}
        {error && <p className="text-red-700">{error}</p>}
        <p className="border-t border-line pt-3 text-xs text-muted">{me.user.name} · {me.user.email}</p>
      </div>
    </Modal>
  );
}

/**
 * What changed in each release, one at a time: its version and date, New when it was unseen as the dialog opened, its title and points.
 * Older and Newer page through every release, and so do the arrow keys, each towards its button (mirrored right to left). Someone with
 * several releases unseen starts at the oldest of them and reads forward to the latest.
 */
function WhatsNewDialog({ unseen, onClose }: { unseen: Release[]; onClose: () => void }) {
  const { t, f, dir } = useT();
  const [at, setAt] = useState(() => openingIndex(unseen));
  const last = RELEASES.length - 1;
  // RELEASES runs newest first: the next index is the older release.
  const page = useCallback((older: boolean) => setAt((i) => Math.min(last, Math.max(0, i + (older ? 1 : -1)))), [last]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      // In a text field the arrow keys move the caret.
      if ((e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      page((e.key === 'ArrowLeft') === (dir === 'ltr'));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [dir, page]);
  const fresh = new Set(unseen.map((r) => r.id));
  return (
    <Modal open onClose={onClose} title={t('whatsNew.title')}>
      {unseen.length > 1 && (
        <p className="mb-4 rounded-lg bg-brand-soft/60 px-3 py-2 text-[13px] font-medium text-brand-dark">{t('whatsNew.sinceVisit', { count: unseen.length })}</p>
      )}
      {/* Every release takes the same place, so the dialog keeps its height and Older and Newer stay put while paging. */}
      <div className="grid">
        {RELEASES.map((r, i) => (
          <section key={r.id} className={cx('col-start-1 row-start-1', i !== at && 'invisible')}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span className="font-semibold text-ink">{t('whatsNew.version', { version: r.version })}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={releaseDay(r)}>{f.date(`${releaseDay(r)}T12:00:00Z`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time>
              {fresh.has(r.id) && <Badge tone="peach">{t('whatsNew.new')}</Badge>}
            </div>
            <h3 className="mt-1.5 text-[15px] font-semibold text-ink">{t(r.title)}</h3>
            <ul className="mt-1.5 space-y-1.5 text-[14px] leading-relaxed">
              {r.points.map((p) => <li key={p} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />{t(p)}</li>)}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-3">
        <Button size="sm" icon={<ArrowLeft className="size-3.5" />} disabled={at === last} onClick={() => page(true)}
          aria-keyshortcuts={dir === 'ltr' ? 'ArrowLeft' : 'ArrowRight'}>{t('whatsNew.older')}</Button>
        <span className="text-xs tabular-nums text-muted" aria-live="polite">{t('whatsNew.position', { n: RELEASES.length - at, total: RELEASES.length })}</span>
        <Button size="sm" disabled={at === 0} onClick={() => page(false)}
          aria-keyshortcuts={dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft'}>{t('whatsNew.newer')}<ArrowRight className="size-3.5" /></Button>
      </div>
    </Modal>
  );
}

const WORDS = ['evidence', 'today', 'withAgent', 'case', 'skill', 'plugin', 'connection', 'app', 'autopilot'] as const;
const QUESTIONS = ['customer', 'send', 'fast', 'language'] as const;

/** Help for the page: what this step is for, common questions, the words the Studio uses, and where to find more. */
function HelpDialog({ stage, links, onClose }: { stage?: Stage; links?: Me['links']; onClose: () => void }) {
  const { t } = useT();
  const link = 'rounded-full border border-line px-3 py-1 text-sm font-medium text-brand-dark hover:border-brand/40';
  return (
    <Modal open onClose={onClose} title={t('help.title')}>
      <div className="space-y-5">
        <section>
          <h3 className="eyebrow">{t('help.thisStep')}</h3>
          <p className="mt-1 text-[14px] leading-relaxed">{stage ? t(`help.stage.${stage}`) : t('help.home')}</p>
        </section>
        <section>
          <h3 className="eyebrow">{t('help.questions')}</h3>
          <div className="mt-1 divide-y divide-line">
            {QUESTIONS.map((q) => (
              <details key={q} className="py-2">
                <summary className="cursor-pointer text-[14px] font-medium">{t(`help.q.${q}`)}</summary>
                <p className="mt-1 text-[14px] leading-relaxed text-muted">{t(`help.a.${q}`)}</p>
              </details>
            ))}
          </div>
        </section>
        <section>
          <h3 className="eyebrow">{t('help.words')}</h3>
          <ul className="mt-1 space-y-1.5 text-[13.5px] leading-snug">
            {WORDS.map((w) => {
              const [term, ...rest] = t(`help.word.${w}`).split(/[:：]/);
              return <li key={w}><span className="font-semibold">{term}</span>{rest.length ? `:${rest.join(':')}` : ''}</li>;
            })}
          </ul>
        </section>
        <section>
          <h3 className="eyebrow">{t('help.links')}</h3>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {links?.guide && <a href={links.guide} target="_blank" rel="noreferrer" className={link}>{t('help.guide')}</a>}
            <a href="https://aka.ms/cowork-scenario-library" target="_blank" rel="noreferrer" className={link}>{t('help.library')}</a>
            {links?.feedback && <a href={links.feedback} target="_blank" rel="noreferrer" className={link}>{t('help.feedback')}</a>}
          </div>
        </section>
      </div>
    </Modal>
  );
}

/**
 * The bar across the top of the home, workshop and admin pages: the Studio's name (home), the breadcrumbs, Hide names (to share the screen
 * with an organisation), What's new, Help for the page (`stage` on a workshop), a badge until GitHub Copilot is connected, the usage pages
 * for service owners and the settings dialog, which a run that needs GitHub Copilot opens (CONNECT_EVENT). Under it, a banner while a
 * service owner is working in a colleague's workspace (hidden, with the usage link, while names are hidden).
 */
export function TopBar({ crumbs, right, stage }: { crumbs?: ReactNode; right?: ReactNode; stage?: Stage }) {
  const { me, reload } = useMe();
  const { t } = useT();
  const { presenting, setPresenting } = usePresenter();
  const [open, setOpen] = useState(false);
  const [news, setNews] = useState<Release[] | null>(null);
  const [help, setHelp] = useState(false);
  const [pending, setPending] = useState<PendingRun>();
  const connected = Boolean(me?.github.connection);
  const unseen = me ? unseenReleases(me.settings.whatsNewSeen) : [];
  const fresh = unseen.length > 0;
  // A run that needs GitHub Copilot asks here: the dialog opens on the connect step, holding the run to carry on with.
  useEffect(() => {
    const ask = (e: Event) => { setPending((e as CustomEvent<PendingRun | undefined>).detail); setOpen(true); void reload(); };
    window.addEventListener(CONNECT_EVENT, ask);
    return () => window.removeEventListener(CONNECT_EVENT, ask);
  }, [reload]);
  const close = () => { setOpen(false); setPending(undefined); };
  // The dialog keeps the releases that were unseen when it opened, since opening it marks the newest seen.
  const showNews = () => {
    setNews(unseen);
    if (fresh) void api('/api/settings', { method: 'PUT', json: { whatsNewSeen: RELEASES[0].id } }).then(reload, () => undefined);
  };
  const icon = 'relative rounded-md p-1.5 text-muted hover:bg-gray-100 hover:text-ink';
  return (
    <>
    <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center gap-1 border-b border-line bg-white px-3 py-2 sm:gap-2 sm:px-5">
      <Link href="/" aria-label="Reimagination Studio" className="flex shrink-0 items-center gap-2.5">
        <img src="/icon.svg" alt="" className="size-8" />
        <span lang="en" className="hidden text-lg font-semibold tracking-tight text-ink sm:block">Reimagination Studio</span>
      </Link>
      <div className="ms-2 flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted">{crumbs}</div>
      {right}
      <button onClick={() => setPresenting(!presenting)} aria-pressed={presenting} aria-keyshortcuts="Alt+Shift+H" title={t('presenter.hint')}
        className={cx('flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm transition', presenting ? 'bg-amber-100 font-medium text-amber-900 ring-1 ring-amber-300' : 'text-muted hover:bg-gray-100 hover:text-ink')}>
        <EyeOff className="size-4" /><span className={presenting ? 'inline' : 'hidden lg:inline'}>{presenting ? t('presenter.on') : t('presenter.hide')}</span>
      </button>
      <button onClick={showNews} className={icon} aria-label={t('whatsNew.title')} title={t('whatsNew.title')}>
        <Megaphone className="size-5" />
        {fresh && <span className="absolute end-1 top-1 size-2 rounded-full bg-[#E8590C]" />}
      </button>
      <button onClick={() => setHelp(true)} className={icon} aria-label={t('help.open')} title={t('help.open')}>
        <CircleHelp className="size-5" />
      </button>
      {me && !connected && (
        <button onClick={() => setOpen(true)} title={t('topbar.copilotHint')} className="rounded-full transition hover:brightness-95">
          <Badge tone="amber" className="cursor-pointer">{t('topbar.copilotNotConnected')}</Badge>
        </button>
      )}
      {me?.user.admin && !presenting && (
        <Link href="/admin" className="rounded-md p-1.5 text-muted hover:bg-gray-100 hover:text-ink" aria-label={t('topbar.usage')} title={t('topbar.usageHint')}>
          <ChartNoAxesColumn className="size-5" />
        </Link>
      )}
      <button onClick={() => setOpen(true)} className={cx('rounded-md p-1.5 hover:bg-gray-100', !connected && me && 'text-amber-700')} aria-label={t('topbar.settings')} title={t('topbar.settings')}>
        <Settings2 className="size-5" />
      </button>
      {open && me && <SettingsDialog me={me} onClose={close} onChanged={reload} pending={pending} />}
      {news && <WhatsNewDialog unseen={news} onClose={() => setNews(null)} />}
      {help && <HelpDialog stage={stage} links={me?.links} onClose={() => setHelp(false)} />}
    </header>
    {me?.workspace && !presenting && <WorkspaceBanner workspace={me.workspace} />}
    </>
  );
}
