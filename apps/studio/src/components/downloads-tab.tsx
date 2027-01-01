'use client';

import { AppWindow, Boxes, Building2, CircleHelp, Clapperboard, Download, EyeOff, FileArchive, FileStack, MonitorPlay, Package, PackageOpen, Presentation, Puzzle, Rocket, Send, TrendingUp, UserRound, Wrench } from 'lucide-react';
import { Fragment, useId, useState, type ContextType, type ReactNode } from 'react';
import { deckFresh } from '@/lib/deck/basis';
import { CONTACTS_REMOVED_HEADER, contactsRemovedNote, readContactsRemoved } from '@/lib/deck/contacts-note';
import { DESTINATIONS, destination, type Destination } from '@/lib/destination';
import { hideName } from '@/lib/hide-name';
import { localeInfo } from '@/lib/i18n/locales';
import type { Key } from '@/lib/i18n/translate';
import { FILM_VISUAL, filmKey, filmReady, kitFresh, rehearsalBasis, voiceOutdated } from '@/lib/kit/basis';
import { buildStatus } from '@/lib/links';
import { pluginSkill, type WorkshopFile } from '@/lib/model';
import { download, fetchDownload, trackUse, waitForJob } from './api';
import { useT } from './i18n';
import { getPlugin, megabytes, useInstallSteps, useOffered } from './plugin-card';
import { usePresenter } from './presenter';
import { PackageDialog } from './skills-tab';
import { Badge, Button } from './ui';
import { useWorkshop, WorkshopContext } from './workshop-state';

// Everything a piece of work gives to take away, in one place, under where it goes (lib/destination.ts): for you, for your demo tenant,
// for the organisation and for the organisation's tenant. Each says in a line what it is and when to use it; how to use it is there on demand.

/**
 * The one deck: its story and the demo design (the demo slide's prompts, and the film) are made on the Studio the first time and again when
 * the analysis, the skills, the demo servers or the language change; the film is drawn there once for each design (a few minutes). The
 * Studio then draws the deck with the film in it, both workshops' agendas and questions, and the pilot.
 */
async function prepareDeck(ctx: NonNullable<ContextType<typeof WorkshopContext>>, i18n: ReturnType<typeof useT>, setStep: (s: string | null) => void, film: boolean) {
  const w = ctx.workshop;
  // A film voiced before a name in it was said right is voiced again first (where this Studio can speak), so the deck has the voice as it is now.
  const outdated = ctx.voice && Boolean(w.demoKit) && voiceOutdated(w.demoKit!);
  const fresh = deckFresh(w, i18n.locale) && kitFresh(w, i18n.locale);
  if (!w.analysedAt || (fresh && (!film || (w.demoKit?.media?.visual === FILM_VISUAL && filmReady(w, true) && !outdated)))) return true;
  const job = await ctx.run({ kind: 'deck', film });
  if (!job) return false;
  setStep(i18n.t('workshop.deckWriting'));
  try {
    const done = await waitForJob(job.id, 40 * 60_000);
    if (done.status === 'failed') throw new Error(done.error ?? i18n.t('error.storyFailed'));
    return true;
  } finally { setStep(null); }
}

/** The four places a download goes, each with its plain title and an icon. */
const SECTIONS: Record<Destination, { title: Key; icon: typeof UserRound }> = {
  you: { title: 'downloads.for.you', icon: UserRound },
  demo: { title: 'downloads.for.demo', icon: MonitorPlay },
  customer: { title: 'downloads.for.customer', icon: Send },
  'customer-tenant': { title: 'downloads.for.customerTenant', icon: Building2 },
};

const FILE_ICONS: Partial<Record<WorkshopFile['kind'], typeof Presentation>> = { presentation: Presentation, cowork_plugin: Package, mcp_package: Wrench, video: Clapperboard, demo_documents: FileArchive, cowork_skill: Boxes, app_package: AppWindow };
/** What a file Cowork made is, in a word or two. */
const FILE_KINDS: Record<WorkshopFile['kind'], Key> = {
  presentation: 'downloads.deck.title', cowork_plugin: 'skills.coworkPlugin', mcp_package: 'downloads.kind.server', studio_package: 'skills.copilotStudio',
  report: 'downloads.kind.report', video: 'demo.filmTitle', demo_documents: 'workshop.documents', cowork_skill: 'diagram.kind.skill', app_package: 'skills.routing.cmr',
};

/** A download under the place it goes; an internal one is hidden while names are hidden. */
type Entry = { key: string; to: Destination; internal: boolean; node: ReactNode };

/** The downloads that go to one place, under its plain title, or a short line when there are none (nothing while still asking). */
function Section({ to, entries, pending }: { to: Destination; entries: Entry[]; pending?: boolean }) {
  const { t } = useT();
  const id = useId();
  const { title, icon: Icon } = SECTIONS[to];
  return (
    <section aria-labelledby={id} className="space-y-2.5">
      <h2 id={id} className="flex items-center gap-2 text-[15px] font-semibold text-ink"><Icon className="size-4 shrink-0 text-brand" aria-hidden />{t(title)}</h2>
      {entries.length > 0
        ? <ul className="grid items-start gap-3 @3xl:grid-cols-2">{entries.map((e) => <Fragment key={e.key}>{e.node}</Fragment>)}</ul>
        : !pending && <p className="text-[13px] text-muted">{t('downloads.none')}</p>}
    </section>
  );
}

/** One download: its title, a line on what it is and when to use it, its buttons (or what it needs first), and how to use it on demand. */
function Item({ icon, title, line, how, badge, meta, missing, children }: {
  icon: ReactNode; title: string; line: string; how?: string; badge?: ReactNode; meta?: string; missing?: ReactNode; children?: ReactNode;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li className="surface flex gap-3 rounded-2xl p-3.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand" aria-hidden>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 text-[14px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{title}</h3>
          {badge}
        </div>
        <p className="mt-0.5 text-[13px] leading-snug text-ink/80">{line}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {missing ?? children}
          {how && (
            <Button size="sm" variant="ghost" icon={<CircleHelp className="size-3.5" />} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
              {t('downloads.how')}
            </Button>
          )}
          {meta && <span className="text-[11.5px] text-muted">{meta}</span>}
        </div>
        {how && <p id={id} hidden={!open} className="mt-2 rounded-lg bg-brand-soft/60 px-3 py-2 text-[12.5px] leading-snug text-ink/80">{how}</p>}
      </div>
    </li>
  );
}

/** What a download needs first, with the button to the tab where it is made. */
function Needs({ text, tab }: { text: string; tab: 'skills' | 'demo' }) {
  const { t } = useT();
  const { openTab } = useWorkshop();
  return (
    <>
      <span className="text-[12.5px] text-muted">{text}</span>
      <Button size="sm" variant="ghost" onClick={() => openTab?.(tab)}>{t(tab === 'skills' ? 'downloads.goSkills' : 'downloads.goDemo')}</Button>
    </>
  );
}

/**
 * The workshop's Downloads tab: everything a person takes away, under the place it goes. For you: the one deck (its story and demo design
 * made again first when out of date), the account briefing, the Studio's own plugin and the workshop to share. For your demo tenant: the
 * Cowork plugin of the skills and the sample data. For the organisation: the film in each of its languages. For the organisation's tenant:
 * Launchpad for Cowork and each app's package. The files Cowork made go where their kind and audience say. While names are hidden, what
 * is for you only does not show, and the organisation's name is hidden in file names.
 */
export function DownloadsTab() {
  const ctx = useWorkshop();
  const { workshop: w, files, notify, voice } = ctx;
  const i18n = useT();
  const { t, f } = i18n;
  const { presenting } = usePresenter();
  const studio = useOffered('plugin');
  const launchpad = useOffered('launchpad');
  const install = useInstallSteps(studio);
  const [working, setWorking] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [packaging, setPackaging] = useState(false);
  const kit = w.demoKit;
  const advice = !w.suggestions.length && w.qualification;
  const hasPlugin = w.skills.some(pluginSkill);
  const officeOnly = w.skills.length > 0 && w.skills.every((s) => s.target === 'app');

  /** Runs one download at a time, with its button busy and any refusal shown as a message. */
  const get = async (key: string, work: () => Promise<unknown>) => {
    if (working) return;
    setWorking(key);
    try { await work(); } catch (e) { notify((e as Error).message, 'error'); } finally { setWorking(null); }
  };
  const deck = (style: 'executive' | 'account_briefing' | 'customer_pre_read') => get(style, async () => {
    if (style !== 'account_briefing' && !await prepareDeck(ctx, i18n, setStep, style === 'executive')) return;
    const variant = style === 'customer_pre_read' ? 'customer' : 'internal';
    const headers = await fetchDownload(`/api/workshops/${w.id}/deck?style=${style}&variant=${variant}`);
    const removed = readContactsRemoved(headers.get(CONTACTS_REMOVED_HEADER));
    if (removed) notify(contactsRemovedNote(removed, t, i18n.locale));
    trackUse('export.deck', w.id);
  });
  const busyLabel = (key: string, label: string) => (working === key ? (step ?? t('downloads.making')) : label);
  const hide = (text: string) => (presenting ? hideName(text, w.context.customer, t('presenter.customer')) : text);
  const audience = (a: WorkshopFile['audience']) => (a === 'customer' ? <Badge tone="green">{t('workshop.fileCustomer')}</Badge>
    : a === 'internal' ? <Badge tone="gray">{t('workshop.fileInternal')}</Badge> : undefined);
  const fresh = kitFresh(w, i18n.locale);
  const film = fresh && kit?.media?.visual === FILM_VISUAL && filmReady(w, true) && !(voice && voiceOutdated(kit));
  const versions = fresh && kit ? kit.variants?.filter((v) => v.media?.video && v.media.visual === FILM_VISUAL && v.from === filmKey(kit)) ?? [] : [];
  const status = buildStatus(w);
  const basis = fresh && rehearsalBasis(w);
  const checked = basis && w.rehearsal?.basis === basis ? w.rehearsal : undefined;
  const expired = w.servers.filter((s) => s.kind === 'demo' && s.expiresAt && Date.parse(s.expiresAt) <= Date.now());
  const confirm = (shown: boolean) => {
    if (basis && window.confirm(t(shown ? 'field.confirmShown' : 'field.confirmRun'))) void get('proof', () => ctx.save({ rehearsal: { basis, shown } }));
  };

  const entries: Entry[] = [];
  const add = (key: string, to: Destination, node: ReactNode, internal = false) => { entries.push({ key, to, node, internal }); };
  if (!advice) add('deck', destination('deck'), (
    <Item icon={<Presentation className="size-4" />} title={t('downloads.deck.title')} line={t('downloads.deck.what')} how={t('downloads.deck.how')} badge={audience('internal')}>
      <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} busy={working === 'executive'} onClick={() => deck('executive')}>
        {busyLabel('executive', t('downloads.download'))}
      </Button>
    </Item>
  ), true);
  if (w.position) {
    add('briefing', destination('account-briefing'), (
      <Item icon={<TrendingUp className="size-4" />} title={t('downloads.accountBriefing.title')} line={t('downloads.accountBriefing.how')} badge={audience('internal')}>
        <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} busy={working === 'account_briefing'} onClick={() => deck('account_briefing')}>
          {busyLabel('account_briefing', t('downloads.download'))}
        </Button>
      </Item>
    ), true);
  }
  if (studio) {
    add('studio', destination('studio-plugin'), (
      <Item icon={<Puzzle className="size-4" />} title={t('downloads.studio.title')} line={t('plugin.homeBody')} meta={t('plugin.meta', { version: studio.version, size: megabytes(studio.bytes) })}>
        <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => getPlugin(studio)}>{t('plugin.download')}</Button>
        <Button size="sm" icon={<CircleHelp className="size-3.5" />} onClick={install.show}>{t('plugin.howTo')}</Button>
      </Item>
    ));
  }
  add('factory', destination('workshop-export'), (
    <Item icon={<PackageOpen className="size-4" />} title={t('workshop.factory')} line={t('downloads.factory.what')} how={t('downloads.factory.how')} badge={audience('internal')}>
      <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => { download(`/api/workshops/${w.id}/export?kind=factory`); trackUse('export.factory', w.id); }}>{t('downloads.download')}</Button>
    </Item>
  ));
  if (!advice) add('plugin', destination('plugin'), (
    <Item icon={<Package className="size-4" />} title={t(officeOnly ? 'skills.appSkillsTitle' : !hasPlugin && w.skills.length ? 'skills.copilotStudio' : 'skills.coworkPlugin')}
      line={t(officeOnly ? 'skills.appSkillsHelp' : !hasPlugin && w.skills.length ? 'skills.downloadHint' : 'downloads.plugin.what')} how={hasPlugin ? t('downloads.plugin.how') : undefined}
      missing={w.skills.length ? undefined : <Needs text={t('skills.downloadFirst')} tab="skills" />}>
      <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} onClick={() => setPackaging(true)}>{t('downloads.plugin.choose')}</Button>
    </Item>
  ));
  if (!advice) add('sample', destination('sample-data'), (
    <Item icon={<FileArchive className="size-4" />} title={t('workshop.documents')} line={t('downloads.documents.what')} how={t('downloads.documents.how')}
      missing={fresh ? undefined : <Needs text={t(kit ? 'demo.stale' : 'downloads.documents.missing')} tab="demo" />}>
      <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => download(`/api/workshops/${w.id}/demo/documents`)}>{t('downloads.download')}</Button>
    </Item>
  ));
  if (!advice) add('film', destination('film'), (
    <Item icon={<Clapperboard className="size-4" />} title={t('demo.filmTitle')} line={t('downloads.film.what')}
      missing={film || versions.length ? undefined : <Needs text={t(kit && !fresh ? 'demo.stale' : 'downloads.film.missing')} tab="demo" />}>
      {film && kit && (
        <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} lang={versions.length ? kit.locale : undefined}
          onClick={() => download(`/api/workshops/${w.id}/demo/media/video?download=1&k=${encodeURIComponent(filmKey(kit))}&at=${encodeURIComponent(kit.media?.at ?? '')}`)}>
          {versions.length ? localeInfo(kit.locale).label : t('downloads.download')}
        </Button>
      )}
      {versions.map((v) => (
        <Button key={v.locale} size="sm" icon={<Download className="size-3.5" />} lang={v.locale} busy={working === `film:${v.locale}`}
          onClick={() => get(`film:${v.locale}`, () => fetchDownload(`/api/workshops/${w.id}/demo/media/video?lang=${encodeURIComponent(v.locale)}&download=1`))}>
          {localeInfo(v.locale).label}
        </Button>
      ))}
    </Item>
  ));
  if (w.analysedAt && !presenting && !advice) {
    add('pre-read', 'customer', (
      <Item icon={<Presentation className="size-4" />} title={t('field.preRead')} line={t('field.preReadHint')} badge={audience('customer')}>
        <Button size="sm" icon={<Download className="size-3.5" />} busy={working === 'customer_pre_read'} onClick={() => deck('customer_pre_read')}>
          {busyLabel('customer_pre_read', t('downloads.download'))}
        </Button>
      </Item>
    ));
  }
  if (launchpad) {
    add('launchpad', destination('launchpad'), (
      <Item icon={<Rocket className="size-4" />} title={t('downloads.launchpad.title')} line={t('downloads.launchpad.what')} how={t('downloads.launchpad.how')}
        badge={audience('customer')} meta={t('plugin.meta', { version: launchpad.version, size: megabytes(launchpad.bytes) })}>
        <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} onClick={() => download('/api/launchpad', launchpad.file)}>{t('downloads.download')}</Button>
      </Item>
    ));
  }
  for (const plan of w.suggestions.filter((s) => s.routing === 'cmr')) {
    const key = `app:${plan.id}`;
    add(key, destination('app-package'), (
      <Item icon={<AppWindow className="size-4" />} title={hide(plan.title)} line={t('downloads.app.what')} how={t('downloads.app.how')}>
        <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} busy={working === key}
          onClick={() => get(key, () => fetchDownload(`/api/workshops/${w.id}/export?kind=cmr-app&plan=${encodeURIComponent(plan.id)}`))}>
          {t('downloads.download')}
        </Button>
      </Item>
    ));
  }
  for (const file of [...files].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const blocked = file.validation && (!file.validation.passed || file.validation.customer_safe === false);
    const Icon = FILE_ICONS[file.kind] ?? FileStack;
    const kind = FILE_KINDS[file.kind];
    const line = [kind ? t(kind) : '', t('workshop.coworkFiles'), file.version > 1 ? t('workshop.fileVersion', { version: file.version }) : '', f.date(file.createdAt)];
    add(file.id, blocked ? 'you' : destination(file), (
      <Item icon={<Icon className="size-4" />} title={hide(file.name)} line={line.filter(Boolean).join(' · ')}
        badge={blocked ? <Badge tone="red">{t('admin.library.notPassed')}</Badge> : audience(file.audience)}
        missing={blocked ? <p role="alert" className="text-sm text-red-800">{file.validation?.errors.join(' ') || t('home.progress.status.blocked')}</p> : undefined}>
        <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => download(`/api/workshops/${w.id}/files/${file.id}`)}>{t('downloads.download')}</Button>
      </Item>
    ), file.audience === 'internal');
  }

  return (
    <div className="@container mx-auto max-w-6xl space-y-7 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">{t('tab.downloads')}</h1>
        <p className="mt-1 max-w-3xl text-[13.5px] leading-snug text-muted">{t('downloads.intro')}</p>
      </header>
      {!presenting && advice && <section className="surface space-y-2 rounded-2xl p-5">
        <h2 className="font-semibold">{t('field.fit')}</h2>
        <p dir="auto">{advice.reason}</p>
        <p dir="auto">{advice.next}</p>
        <Button onClick={() => ctx.openTab?.('skills')}>{t('downloads.goSkills')}</Button>
      </section>}
      {!presenting && !advice && (w.skills.length > 0 || kit) && <section className="surface space-y-3 rounded-2xl p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">{t('field.readiness')}</h2>
          {hasPlugin && (checked ? <Badge tone="green">{t('field.rehearsed')} · {f.date(checked.at)}</Badge> : <Badge tone="amber">{t('field.notRun')}</Badge>)}
          <Button className="ms-auto" icon={<MonitorPlay className="size-4" />} onClick={() => ctx.openTab?.('demo')}>{t('downloads.goDemo')}</Button>
          {basis && !checked && <Button variant="primary" busy={working === 'proof'} onClick={() => confirm(false)}>{t('field.recordRun')}</Button>}
          {checked && !w.sample && (checked.shownAt ? <Badge tone="blue">{t('field.shown')} · {f.date(checked.shownAt)}</Badge>
            : <Button busy={working === 'proof'} onClick={() => confirm(true)}>{t('field.shown')}</Button>)}
        </div>
        {kit && !fresh && <p role="status" className="text-sm font-medium text-amber-900">{t('demo.stale')} {t('demo.redesign')}</p>}
        {status.missing.length > 0 && <p className="text-sm text-amber-900">{t('skills.notCreated')}: {status.missing.map((s) => s.title).join(' · ')}</p>}
        {status.changed.length > 0 && <p className="text-sm text-amber-900">{t('field.routeChanged')}: {status.changed.map((s) => s.title).join(' · ')}</p>}
        {expired.length > 0 && <p className="text-sm text-red-800">{t('tools.expired')}: {expired.map((s) => s.name).join(' · ')}</p>}
        {w.skills.map((s) => <div key={s.id} className="flex flex-wrap items-center gap-2 border-t border-line pt-2 text-sm">
          <button className="font-medium text-eyebrow hover:underline" onClick={() => ctx.openTab?.('skills')}>{s.title}</button>
          <span className="text-muted">v{s.version} · {t(`skills.routing.${s.target ?? 'cowork'}`)}</span>
          {s.review && <span className="text-muted">{t(`field.review.${s.review}`)}</span>}
          <Badge tone={s.check?.errors ? 'red' : !s.check || s.check.warnings ? 'amber' : 'green'} className="ms-auto">
            {!s.check ? t('view.noChecks') : s.check.errors ? t('skills.errors', { count: s.check.errors }) : s.check.warnings ? t('skills.notes', { count: s.check.warnings }) : t('skills.checksPass')}
          </Badge>
        </div>)}
        {hasPlugin && !checked && <p className="text-sm text-muted">{t('field.runHint')}</p>}
      </section>}
      {DESTINATIONS.map((to) => (presenting && to === 'you'
        ? <p key={to} className="flex items-center gap-2 rounded-xl bg-slate-100 px-3.5 py-2.5 text-[13px] text-muted"><EyeOff className="size-4 shrink-0" aria-hidden />{t('presenter.internalHidden')}</p>
        : <Section key={to} to={to} entries={entries.filter((e) => e.to === to && !(presenting && e.internal))} pending={to === 'customer-tenant' && launchpad === undefined} />))}
      {packaging && <PackageDialog onClose={() => setPackaging(false)} />}
      {install.dialog}
    </div>
  );
}
