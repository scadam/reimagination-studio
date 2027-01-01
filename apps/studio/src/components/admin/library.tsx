'use client';

import {
  Check, ChevronRight, CircleCheck, CircleDashed, CircleX, Download, ExternalLink, FileArchive, FileText, Film, GitPullRequest, Info, LibraryBig, LoaderCircle, RefreshCw,
  Send, ShieldCheck, Trash2, TriangleAlert, UserCheck, WandSparkles,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Finding } from '@/lib/scenario-library/denylist';
import type { Harvest } from '@/lib/scenario-library/harvest';
import type { Candidate, Promotion, PromotionSource, ReviewFinding, ReviewRecord, StepState } from '@/lib/scenario-library/promotions';
import type { Blocker } from '@/lib/scenario-library/publish';
import { api, ApiError, askToConnect, download, waitForJob, type JobState } from '../api';
import { useT } from '../i18n';
import { Badge, Button, Card, cx } from '../ui';
import { labels } from './format';
import { HarvestList } from './harvest';
import { Segmented } from './parts';

/** A promotion as the page receives it: the record, the latest note of its work, what stops it being published, and whether it can be improved and reviewed again. */
type PromotionView = Promotion & { note?: string; blocker: Blocker | null; canImprove: boolean; improvementsLeft: number };
/** What a service owner can start on a ready promotion; each runs as a job the page follows. */
type Action = 'movie' | 'publish' | 'improve';
type LibraryInfo = { version: string; skills: number; generated: string; source: 'github' | 'store' | 'bundled'; fetchedAt: string; repository: string; gallery: string };
type LibraryData = { library: LibraryInfo; publishing: boolean; promotions: PromotionView[]; canPromote: boolean; promoters: string[] };

/**
 * Where a promotion stands, in one word for the list: working on it, failed, not ready yet (no movie, or the review did not pass), ready
 * to publish, in the open pull request, in the library (merged, or found there when its pull request was made by hand), or not merged
 * (the pull request was closed). The list is in this order.
 */
type Phase = 'working' | 'failed' | 'attention' | 'ready' | 'pr' | 'library' | 'closed';
const PHASES: Phase[] = ['working', 'failed', 'attention', 'ready', 'pr', 'library', 'closed'];
const PHASE_TONE: Record<Phase, 'gray' | 'red' | 'amber' | 'purple' | 'blue' | 'green'> = { working: 'gray', failed: 'red', attention: 'amber', ready: 'purple', pr: 'blue', library: 'green', closed: 'gray' };
const PHASE_ICON: Record<Phase, ReactNode> = {
  working: <LoaderCircle className="size-3 animate-spin" />, failed: <CircleX className="size-3" />, attention: <TriangleAlert className="size-3" />,
  ready: <Send className="size-3" />, pr: <GitPullRequest className="size-3" />, library: <CircleCheck className="size-3" />, closed: <CircleDashed className="size-3" />,
};
function phaseOf(p: PromotionView, doing?: Action): Phase {
  if (p.pr) return p.pr.state === 'merged' ? 'library' : p.pr.state === 'closed' ? 'closed' : 'pr';
  if (p.status === 'published') return 'library';
  if (p.status === 'running' || p.improving || doing) return 'working';
  if (p.status === 'failed') return 'failed';
  return p.blocker ? 'attention' : 'ready';
}

const EMOJI: Record<string, string> = { workbook: '📊', document: '📝', deck: '📽️', message: '💬', page: '🌐' };
const fileUrl = (id: string, file: string) => `/api/admin/library/promotions/${encodeURIComponent(id)}/${encodeURIComponent(file)}`;
/** A skill as the harvest list and the promotions both name it: its workspace, its workshop and its name. */
const keyOf = (s: Pick<Candidate, 'owner' | 'workshopId' | 'skill'>) => `${s.owner}/${s.workshopId}/${s.skill}`;
/** A skill as the server takes it to promote. */
const pickOf = (s: Pick<Candidate, 'owner' | 'workshopId' | 'skill'>) => ({ owner: s.owner, workshopId: s.workshopId, skill: s.skill });

/**
 * The Scenario library tab, for the service owners: the live Copilot Cowork scenario library (its version, its skills, where it was
 * read from), the promotions with their steps, gates and preview, and what to promote next: the Cowork skills people forged in their
 * workshops, grouped by kind and ranked by what they would add to the library. A group is promoted as one skill, its lead the base.
 * At each moment one action leads: promote a group, make the movie, or publish to the library.
 */
export function ScenarioLibrary() {
  const { t, f, locale } = useT();
  const L = labels(t);
  const [data, setData] = useState<LibraryData | null>(null);
  const [harvest, setHarvest] = useState<Harvest | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [working, setWorking] = useState<Record<string, Action>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [show, setShow] = useState<Phase | 'all'>('all');
  // Every promotion starts folded to one line; the service owner opens the ones they want to look at.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setOpened((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try { setData(await api<LibraryData>('/api/admin/library')); setError(''); }
    catch (e) { setError((e as Error).message); }
  }, []);
  const loadCandidates = useCallback(async () => {
    try { setHarvest(await api<Harvest>('/api/admin/library/candidates')); }
    catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); void loadCandidates(); }, [load, loadCandidates]);

  // While a promotion runs or is being improved, or a movie or a publication is being made, the page follows it.
  const live = Boolean(data?.promotions.some((p) => p.status === 'running' || p.improving)) || Object.keys(working).length > 0;
  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(() => void load(), 3000);
    return () => clearTimeout(timer);
  }, [live, data, load]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      const { library } = await api<{ library: LibraryInfo }>('/api/admin/library', { method: 'POST', json: { action: 'refresh' } });
      setData((d) => (d ? { ...d, library } : d));
      await Promise.all([load(), loadCandidates()]);
    } catch (e) { setError((e as Error).message); }
    finally { setRefreshing(false); }
  };

  /** Promotes a group as one skill: its lead, and the others the service owner kept in it, best first (none for a skill on its own). */
  const promote = async (lead: Candidate, members: Candidate[]) => {
    setBusy(keyOf(lead));
    try {
      await api('/api/admin/library', { method: 'POST', json: { action: 'promote', ...pickOf(lead), ...(members.length ? { members: members.map(pickOf) } : {}) } });
      await load();
      void loadCandidates();
      top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      if (e instanceof ApiError && e.reason === 'github') askToConnect();
      else setError((e as Error).message);
    } finally { setBusy(null); }
  };

  /** Starts a movie, a publication or an improvement and follows its job to the end. */
  const act = async (p: PromotionView, action: Action) => {
    setWorking((w) => ({ ...w, [p.id]: action }));
    setError('');
    try {
      const { job } = await api<{ job: JobState }>(`/api/admin/library/promotions/${p.id}`, { method: 'POST', json: { action } });
      const done = await waitForJob(job.id, action === 'improve' ? 90 * 60_000 : action === 'movie' ? 15 * 60_000 : 5 * 60_000);
      if (done.status === 'failed') setError(done.error ?? t('error.runFailed'));
    } catch (e) { setError((e as Error).message); }
    finally {
      setWorking((w) => { const next = { ...w }; delete next[p.id]; return next; });
      await load();
    }
  };

  const discard = async (p: PromotionView) => {
    setBusy(p.id);
    try { await api(`/api/admin/library/promotions/${p.id}`, { method: 'DELETE' }); await load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  };

  // Every skill of a running promotion, its lead and the others of its group, is shown as being promoted.
  const running = new Set((data?.promotions ?? []).filter((p) => p.status === 'running').flatMap((p) => [p.source, ...(p.members ?? [])].map(keyOf)));
  // Where each promotion stands, the ones to act on first and the newest first within each.
  const phased = (data?.promotions ?? []).map((p) => ({ p, phase: phaseOf(p, working[p.id]) }))
    .sort((a, b) => PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase) || b.p.createdAt.localeCompare(a.p.createdAt));
  const counts = PHASES.map((phase) => ({ phase, count: phased.filter((x) => x.phase === phase).length })).filter((c) => c.count > 0);
  const shown = phased.filter((x) => show === 'all' || x.phase === show);

  return (
    <div className="space-y-4" ref={top}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><LibraryBig className="size-5 text-brand" />{t('admin.library.title')}</h2>
          <p className="mt-1 text-sm text-muted">{t('admin.library.hint')}</p>
        </div>
        <Button size="sm" variant="ghost" busy={refreshing} icon={<RefreshCw className="size-3.5" />} onClick={() => void refresh()}>{t('common.refresh')}</Button>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-[#FEF3F2] px-4 py-2 text-[13px] text-[#B42318]">{error}</p>}
      {!data ? <p className="text-sm text-muted">{t('admin.loading')}</p> : (
        <>
          <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
            <span className="font-semibold text-ink">{t('admin.library.version', { version: data.library.version })}</span>
            <span className="text-ink">{t('admin.library.skills', { count: data.library.skills })}</span>
            <span className="text-muted" title={data.library.fetchedAt}>
              {data.library.source === 'github' ? t('admin.library.fromGithub', { when: L.ago(data.library.fetchedAt) })
                : data.library.source === 'store' ? t('admin.library.fromStore', { when: L.ago(data.library.fetchedAt) }) : t('admin.library.fromBundled')}
            </span>
            <span className="ms-auto flex flex-wrap items-center gap-3">
              <a className="inline-flex items-center gap-1 font-medium text-brand hover:underline" href={data.library.gallery} target="_blank" rel="noopener noreferrer">{t('admin.library.gallery')}<ExternalLink className="size-3.5" /></a>
              <a className="inline-flex items-center gap-1 font-medium text-brand hover:underline" href={data.library.repository} target="_blank" rel="noopener noreferrer">{t('admin.library.repository')}<ExternalLink className="size-3.5" /></a>
              {data.publishing
                ? <Badge tone="green"><Check className="size-3" />{t('admin.library.publishReady')}</Badge>
                : <Badge tone="amber" title={t('admin.library.blocker.token')}>{t('admin.library.publishNoToken')}</Badge>}
            </span>
          </Card>
          {!data.canPromote && (
            <p className="flex items-start gap-2 rounded-xl border border-line bg-white/70 px-4 py-2.5 text-[13px] text-muted">
              <Info className="mt-0.5 size-4 shrink-0 text-brand" />{t('admin.library.promotersOnly', { names: f.list(data.promoters) })}
            </p>
          )}

          {data.promotions.length > 0 && (
            <section className="space-y-2" aria-labelledby="promotions-h">
              <h3 id="promotions-h" className="eyebrow">{t('admin.library.promotions')}</h3>
              <Segmented
                value={show} onChange={setShow} label={t('admin.library.showPromotions')}
                options={[
                  { value: 'all' as const, label: <>{t('admin.library.choice.all')} <span className="text-xs opacity-60">{phased.length.toLocaleString(locale)}</span></> },
                  ...counts.map(({ phase, count }) => ({ value: phase, label: <span className="inline-flex items-center gap-1">{PHASE_ICON[phase]}{t(`admin.library.phase.${phase}`)} <span className="text-xs opacity-60">{count.toLocaleString(locale)}</span></span> })),
                ]}
              />
              {shown.length === 0 && <p className="px-1 text-sm text-muted">{t('admin.library.noneHere')}</p>}
              {shown.map(({ p, phase }) => (
                <PromotionCard key={p.id} p={p} phase={phase} open={opened.has(p.id)} toggle={() => toggle(p.id)} working={working[p.id]} busy={busy === p.id} act={act} discard={discard} canAct={data.canPromote} />
              ))}
            </section>
          )}

          <HarvestList harvest={harvest} promote={data.canPromote ? (lead, members) => void promote(lead, members) : undefined} busy={busy} running={running} />
        </>
      )}
    </div>
  );
}

const STATE_ICON: Record<StepState, ReactNode> = {
  pending: <CircleDashed className="size-4 text-edge" />,
  running: <LoaderCircle className="size-4 animate-spin text-brand" />,
  done: <CircleCheck className="size-4 text-[#1A7F37]" />,
  failed: <CircleX className="size-4 text-[#B42318]" />,
  skipped: <CircleDashed className="size-4 text-muted" />,
};

/**
 * One promotion, folded to one line: its title, where it stands and the one thing to do next (publish, make the movie, merge its pull
 * request, or open it in the library). Opened, it shows its steps while it runs, then the preview of the generic skill, its gates, its
 * reviews, its files and the other actions ("Improve and review again" while the review left something open, the movie, the download).
 */
function PromotionCard({ p, phase, open, toggle, working, busy, act, discard, canAct }: {
  p: PromotionView; phase: Phase; open: boolean; toggle: () => void; working?: Action; busy: boolean;
  act: (p: PromotionView, action: Action) => Promise<void>; discard: (p: PromotionView) => Promise<void>;
  /** Whether this service owner is one of the library's promoters, who may change a promotion; the others see it without the buttons. */
  canAct: boolean;
}) {
  const { t, note, f, dir } = useT();
  const L = labels(t);
  const [confirm, setConfirm] = useState(false);
  const e = p.entry;
  const current = p.steps.find((s) => s.state === 'running');
  const ready = p.status === 'ready' || p.status === 'published';
  const scan = p.gates.scan;
  const review = p.gates.review;
  const hasMovie = Boolean(p.movie && p.files.includes('poster.png'));
  // What the promotion is doing now: what this page started, or an improvement started elsewhere or before a reload.
  const doing: Action | undefined = working ?? (p.improving ? 'improve' : undefined);
  const blocking = review?.findings.filter(stopsPublishing) ?? [];
  const points = review?.findings.filter((x) => !stopsPublishing(x)) ?? [];
  const details = `promotion-${p.id}`;
  const progress = doing
    ? (p.note ? note(p.note) : t(doing === 'movie' ? 'admin.library.makingMovie' : doing === 'improve' ? 'admin.library.improving' : 'admin.library.publishing'))
    : p.note ? note(p.note) : current ? t(`admin.library.step.${current.id}`) : t('job.starting');
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={details} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg text-start">
          <ChevronRight className={cx('size-4 shrink-0 text-muted transition-transform', open ? 'rotate-90' : 'rtl:rotate-180')} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold leading-snug text-ink">{e?.title ?? p.source.title}</span>
              <Badge tone={PHASE_TONE[phase]}>{PHASE_ICON[phase]}{t(`admin.library.phase.${phase}`)}</Badge>
              {p.source.sample && <Badge tone="gray">{t('admin.library.sample')}</Badge>}
            </span>
            <span className="mt-0.5 block truncate text-[12px] text-muted">
              {p.skill && <span className="font-mono">{p.skill} · </span>}
              {p.members?.length
                ? <GroupLine lead={p.source} members={p.members} />
                : t('admin.library.from', { skill: p.source.skill, customer: p.source.customer, process: p.source.process })}
              {' · '}{t('admin.library.started', { when: L.ago(p.createdAt), who: p.by })}
            </span>
          </span>
        </button>
        <span className="flex max-w-full shrink-0 flex-wrap items-center gap-2 text-[12.5px]">
          {phase === 'working' && (
            <span className="flex max-w-[24rem] items-center gap-1.5 text-muted"><LoaderCircle className="size-3.5 shrink-0 animate-spin text-brand" /><span className="truncate">{progress}</span></span>
          )}
          {phase === 'failed' && <span className="max-w-[24rem] truncate text-[#B42318]" title={p.error}>{p.error ?? t('admin.library.failed')}</span>}
          {phase === 'attention' && (p.blocker === 'movie' && canAct
            ? <Button size="sm" variant="primary" icon={<Film className="size-3.5" />} disabled={Boolean(doing)} onClick={() => void act(p, 'movie')}>{t('admin.library.makeMovie')}</Button>
            : p.blocker && <span className="max-w-[24rem] text-muted">{t(`admin.library.blocker.${p.blocker}`)}</span>)}
          {phase === 'ready' && canAct && (
            <Button size="sm" variant="primary" icon={<GitPullRequest className="size-3.5" />} disabled={Boolean(doing)} onClick={() => void act(p, 'publish')}>{t('admin.library.publish')}</Button>
          )}
          {phase === 'pr' && p.pr && (
            <>
              <a href={p.pr.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                <GitPullRequest className="size-3.5" />{t('admin.library.prLink', { number: p.pr.number })}<ExternalLink className="size-3" />
              </a>
              <span className="text-muted">{t('admin.library.mergeToPublish')}</span>
            </>
          )}
          {phase === 'library' && e && (
            <a href={e.urls.folder} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-[#1A7F37] hover:underline">
              {t('admin.library.openInLibrary')}<ExternalLink className="size-3" />
            </a>
          )}
          {phase === 'closed' && <span className="text-muted">{t('admin.library.closed')}</span>}
        </span>
      </div>

      {open && (
        <div id={details} className="border-t border-line">
          {(p.status === 'running' || p.status === 'failed') && (
            <div className="space-y-3 px-4 py-3">
              <ol className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
                {p.steps.map((s) => (
                  <li key={s.id} className={cx('flex items-center gap-1.5 text-[12.5px]', s.state === 'pending' ? 'text-muted' : 'text-ink', s.state === 'running' && 'font-medium')}>
                    {STATE_ICON[s.state]}{t(`admin.library.step.${s.id}`)}
                  </li>
                ))}
              </ol>
              {p.status === 'running' && (
                <p className="flex items-center gap-2 text-xs text-muted">
                  <span className="truncate">{p.note ? note(p.note) : current ? t(`admin.library.step.${current.id}`) : t('job.starting')}</span>
                  <span>·</span><span>{t('admin.library.takesAWhile')}</span>
                </p>
              )}
              {p.status === 'failed' && (
                <div role="alert" className="rounded-xl border border-red-200 bg-[#FEF3F2] px-3 py-2 text-[13px] text-[#B42318]">
                  <p className="font-medium">{scan && !scan.passed ? t('admin.library.scanFailed', { count: scan.findings.length }) : t('admin.library.failed')}</p>
                  {/* The heading already says why when the scan stopped it; otherwise the server's reason follows. */}
                  {p.error && !(scan && !scan.passed) && <p className="mt-0.5 text-[12px] opacity-90">{p.error}</p>}
                  {scan && !scan.passed && <Findings findings={scan.findings} />}
                </div>
              )}
            </div>
          )}

          {ready && e && (
            <div className="grid gap-5 px-4 py-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
              <div className="space-y-2">
                {hasMovie ? (
                  <a href={fileUrl(p.id, 'movie.html')} target="_blank" rel="noopener" className="group relative block overflow-hidden rounded-xl border border-line bg-[#0E1A2B]" aria-label={t('admin.library.play')} title={t('admin.library.play')}>
                    {/* The poster carries the library's own "Watch" label and the movie's length, as every library poster does. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fileUrl(p.id, 'poster.png')} alt="" width={1280} height={720} className="block aspect-video w-full object-cover transition group-hover:opacity-90" />
                  </a>
                ) : (
                  <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-white/60 px-6 text-center">
                    <Film className="size-7 text-muted" />
                    <p className="text-sm font-medium text-ink">{t('admin.library.noMovie')}</p>
                    {p.movieError && <p className="text-[11.5px] text-muted">{p.movieError}</p>}
                  </div>
                )}
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]">
                  <FileLink id={p.id} file="sample-files.zip" icon={<FileArchive className="size-3.5" />} label={t('admin.library.file.samples')} has={p.files} />
                  <FileLink id={p.id} file="example-output.zip" icon={<FileArchive className="size-3.5" />} label={t('admin.library.file.output')} has={p.files} />
                  <FileLink id={p.id} file="what-cowork-did.html" icon={<FileText className="size-3.5" />} label={t('admin.library.file.page')} has={p.files} open />
                  <FileLink id={p.id} file="README.md" icon={<FileText className="size-3.5" />} label={t('admin.library.file.readme')} has={p.files} />
                </div>
              </div>

              <div className="min-w-0 space-y-3">
                <div>
                  <p className="font-mono text-[12px] text-muted">{e.skill}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{[e.persona, e.function, e.industry].join(' · ')}</p>
                  <p className="mt-1.5 text-[14px] leading-snug text-ink">{e.summary}</p>
                </div>
                <ol className="flex flex-wrap items-center gap-1.5">
                  {e.tasks.map((task, i) => (
                    <li key={task} className="flex items-center gap-1.5 text-[12.5px]">
                      {i > 0 && <span className="text-muted" aria-hidden>{dir === 'rtl' ? '←' : '→'}</span>}
                      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-medium text-brand-dark">{task}</span>
                    </li>
                  ))}
                </ol>
                <dl className="grid gap-x-6 gap-y-2 text-[12.5px] sm:grid-cols-2">
                  <div>
                    <dt className="eyebrow">{t('admin.library.outputs')}</dt>
                    <dd className="mt-1 space-y-0.5">{e.outputs.map((name) => <div key={name}>{EMOJI[p.outputs?.find((o) => o.name === name)?.kind ?? 'page']} {name}</div>)}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">{t('admin.library.inputs', { count: Math.max(0, e.inputs.length - 1) })}</dt>
                    <dd className="mt-1 line-clamp-4 text-muted" title={e.inputs.join(' · ')}>{e.inputs.join(' · ')}</dd>
                  </div>
                </dl>
                <div className="grid items-start gap-2 sm:grid-cols-2">
                  <Gate icon={<ShieldCheck className="size-4" />} title={t('admin.library.gate1')} passed={Boolean(scan?.passed)}>
                    {scan?.passed
                      ? <>{t('admin.library.gate1Passed', { terms: scan.terms, files: scan.files })}{scan.rounds ? ` ${t('admin.library.rounds', { count: scan.rounds })}` : ''}</>
                      : scan ? <Findings findings={scan.findings} /> : '—'}
                  </Gate>
                  <Gate icon={<UserCheck className="size-4" />} title={t('admin.library.gate2')} passed={Boolean(review?.passed && !blocking.length)}>
                    {review ? (
                      <>
                        <Answer label={t('admin.library.q.identifiable')} answer={review.identifiable.answer} good="no" why={review.identifiable.why} />
                        <Answer label={t('admin.library.q.runs')} answer={review.runsOnSamples.answer} good="yes" why={review.runsOnSamples.why} />
                        <Answer label={t('admin.library.q.asGood')} answer={review.asGood.answer} good="yes" why={review.asGood.why} advice={t('admin.library.openPoint')} />
                        <span className="mt-1 block text-[11px] text-muted">
                          {t('admin.library.reviewedBy', { model: review.model })}
                          {points.length ? ` · ${t('admin.library.openPoints', { count: points.length })}` : ''}
                        </span>
                        {blocking.length > 0 && (
                          <>
                            <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#B42318]">{t('admin.library.blocking')}</p>
                            <ReviewFindings findings={blocking} />
                          </>
                        )}
                        {points.length > 0 && (
                          <>
                            <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted" title={t('admin.library.openPointsHint')}>{t('admin.library.openPointsTitle')}</p>
                            <ReviewFindings findings={points} />
                          </>
                        )}
                      </>
                    ) : '—'}
                  </Gate>
                </div>
                {(p.reviews?.length ?? 0) > 0 && (
                  <div className="text-[11.5px]">
                    <p className="eyebrow">{t('admin.library.reviews')}</p>
                    <ol className="mt-1 space-y-0.5 text-muted">
                      {p.reviews!.map((r, i) => <ReviewLine key={i} r={r} when={f.dateTime(r.at)} />)}
                    </ol>
                  </div>
                )}
              </div>
            </div>
          )}

          {(ready || (p.status === 'failed' && canAct)) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
              {p.pr && (
                <span className="text-xs text-muted">
                  <a href={p.pr.url} target="_blank" rel="noopener noreferrer" className="me-1.5 inline-flex items-center gap-1 font-medium text-brand hover:underline">
                    <GitPullRequest className="size-3.5" />{t('admin.library.prLink', { number: p.pr.number })}<ExternalLink className="size-3" />
                  </a>
                  {p.pr.state === 'merged' ? t('admin.library.merged') : p.pr.state === 'open' ? t('admin.library.waitingMerge') : t('admin.library.closed')}
                </span>
              )}
              {doing && (
                <span className="flex items-center gap-1.5 text-xs text-muted"><LoaderCircle className="size-3.5 animate-spin text-brand" />{progress}</span>
              )}
              {canAct && p.status === 'ready' && (p.canImprove || doing === 'improve') && (
                <Button
                  variant="quiet" size="sm" icon={<WandSparkles className="size-3.5" />} busy={doing === 'improve'} disabled={Boolean(doing)}
                  title={t('admin.library.improveHint', { left: p.improvementsLeft, of: p.improvementsLeft + (p.improvements ?? 0) })} onClick={() => void act(p, 'improve')}
                >{t('admin.library.improve')}</Button>
              )}
              {canAct && p.status === 'ready' && (hasMovie || p.blocker !== 'movie') && (
                <Button variant="quiet" size="sm" icon={<Film className="size-3.5" />} busy={doing === 'movie'} disabled={Boolean(doing)} onClick={() => void act(p, 'movie')}>
                  {t(hasMovie ? 'admin.library.makeMovieAgain' : 'admin.library.makeMovie')}
                </Button>
              )}
              {ready && <Button size="sm" icon={<Download className="size-3.5" />} disabled={doing === 'improve'} onClick={() => download(fileUrl(p.id, 'package'))}>{t('admin.library.download')}</Button>}
              {canAct && !doing && (
                <span className="ms-auto flex items-center gap-1.5 text-[12.5px]">
                  {confirm ? (
                    <>
                      {t('admin.library.discardConfirm')}
                      <Button size="sm" variant="danger" busy={busy} onClick={() => void discard(p)}>{t('admin.library.discard')}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
                    </>
                  ) : <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => setConfirm(true)}>{t('admin.library.discard')}</Button>}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/** Mandatory findings must be resolved before submitting a pull request. */
const stopsPublishing = (x: ReviewFinding) => x.severity === 'must';

/** Where a group's promotion comes from: how many skills, the lead's title, then the others' titles, each with its organisation on hover. */
function GroupLine({ lead, members }: { lead: PromotionSource; members: PromotionSource[] }) {
  const { t, rich, locale } = useT();
  const title = (s: PromotionSource) => <span className="text-ink" title={s.customer}>{s.title}</span>;
  // The language's own list separators, with each title in its place.
  let next = 0;
  const others = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).formatToParts(members.map((m) => m.title))
    .map((part, i) => <Fragment key={i}>{part.type === 'element' ? title(members[next++]!) : part.value}</Fragment>);
  return <>{rich('admin.library.fromGroup', { skills: t('admin.library.skills', { count: members.length + 1 }), lead: title(lead), others })}</>;
}

/** One review in the promotion's history: when, after what, its verdict, and why its version was not kept when it was not. */
function ReviewLine({ r, when }: { r: ReviewRecord; when: string }) {
  const { t } = useT();
  const after = r.after === 'improve' ? t('admin.library.review.improve', { n: r.improvement ?? 1 }) : t(r.after === 'fixes' ? 'admin.library.review.fixes' : 'admin.library.review.write');
  const verdict = r.model === undefined ? null : [
    t(r.safe ? 'admin.library.review.safe' : 'admin.library.review.notSafe'),
    t(r.runs ? 'admin.library.review.runs' : 'admin.library.review.notRuns'),
    ...(r.open ? [t('admin.library.openPoints', { count: r.open })] : []),
  ].join(' · ');
  const why = r.kept ? null : r.reason === 'scan' ? t('admin.library.review.notKeptScan', { count: r.found ?? 0 })
    : r.reason === 'checks' ? t('admin.library.review.notKeptChecks') : t('admin.library.review.notKept');
  return (
    <li className="flex flex-wrap items-baseline gap-x-1.5">
      {r.passed ? <Check className="size-3 self-center text-[#1A7F37]" /> : <CircleDashed className="size-3 self-center text-muted" />}
      <span className="tabular-nums">{when}</span><span>·</span><span className="text-ink">{after}</span>
      {verdict && <><span>·</span><span>{verdict}</span>{r.model && <span className="opacity-70">({r.model})</span>}</>}
      {why && <span className="font-medium text-[#7A4B00]">{why}</span>}
    </li>
  );
}

/** The reviewer's findings, the musts first: three at once, the others a click away; one about safety or running says so. */
function ReviewFindings({ findings }: { findings: ReviewFinding[] }) {
  const { t, dir } = useT();
  const ordered = [...findings].sort((a, b) => Number(b.severity === 'must') - Number(a.severity === 'must'));
  const item = (x: ReviewFinding, i: number) => (
    <li key={i} title={x.fix ? `${x.issue}\n${dir === 'rtl' ? '←' : '→'} ${x.fix}` : x.issue}>
      <span className={cx('line-clamp-3', stopsPublishing(x) && 'font-medium text-[#B42318]')}>
        {x.area === 'safety' || x.area === 'runs' ? <b className="font-semibold">{t(`admin.library.area.${x.area}`)}: </b> : null}{x.issue}
      </span>
    </li>
  );
  return (
    <>
      <ul className="mt-1 list-disc space-y-0.5 ps-4 text-[11.5px] text-muted">{ordered.slice(0, 3).map(item)}</ul>
      {ordered.length > 3 && (
        <details className="mt-1 text-[11.5px]">
          <summary className="cursor-pointer font-medium text-brand">{t('admin.library.more', { count: ordered.length - 3 })}</summary>
          <ul className="mt-1 list-disc space-y-0.5 ps-4 text-muted">{ordered.slice(3).map((x, i) => item(x, i + 3))}</ul>
        </details>
      )}
    </>
  );
}

/** One of the two gates: its title, whether it passed, and what it found. */
function Gate({ icon, title, passed, children }: { icon: ReactNode; title: string; passed: boolean; children: ReactNode }) {
  const { t } = useT();
  return (
    <div className={cx('rounded-xl border px-3 py-2', passed ? 'border-[#B7E1C1] bg-[#F3FBF5]' : 'border-amber-200 bg-[#FFF8EC]')}>
      <p className={cx('flex items-center gap-1.5 text-[12.5px] font-semibold', passed ? 'text-[#1A7F37]' : 'text-[#7A4B00]')}>
        {icon}{title}<span className="ms-auto text-[11px] font-medium">{t(passed ? 'admin.library.passed' : 'admin.library.notPassed')}</span>
      </p>
      <div className="mt-1 text-[12px] text-ink">{children}</div>
    </div>
  );
}

/** One of the reviewer's three answers, marked good or not; one that is only advice (an open point) is marked as such, never as a failure. */
function Answer({ label, answer, good, why, advice }: { label: string; answer: 'yes' | 'no'; good: 'yes' | 'no'; why: string; advice?: string }) {
  const { t } = useT();
  const ok = answer === good;
  return (
    <span className="flex items-start gap-1.5" title={why}>
      {ok ? <Check className="mt-0.5 size-3.5 shrink-0 text-[#1A7F37]" />
        : advice ? <Info className="mt-0.5 size-3.5 shrink-0 text-[#7A4B00]" /> : <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-[#B42318]" />}
      <span>{label} <b>{t(answer === 'yes' ? 'admin.library.yes' : 'admin.library.no')}</b>{!ok && advice ? <span className="text-muted"> · {advice}</span> : null}</span>
    </span>
  );
}

/** What the scan found: where, what kind and the text around it. */
function Findings({ findings }: { findings: Finding[] }) {
  const { t } = useT();
  return (
    <ul className="mt-1.5 max-h-48 space-y-1 overflow-auto text-[11.5px]">
      {findings.slice(0, 40).map((f, i) => (
        <li key={i} className="leading-snug">
          <b>{f.match}</b> <span className="opacity-80">({t(`admin.library.kind.${f.kind}`)}) · {f.file}:{f.line}</span>
          <span className="block truncate opacity-70" title={f.context}>{f.context}</span>
        </li>
      ))}
    </ul>
  );
}

/** A link to one of a promotion's files: the page opens, the others download. */
function FileLink({ id, file, icon, label, has, open }: { id: string; file: string; icon: ReactNode; label: string; has: string[]; open?: boolean }) {
  if (!has.includes(file)) return null;
  return open
    ? <a href={fileUrl(id, file)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-brand hover:underline">{icon}{label}</a>
    : <a href={fileUrl(id, file)} download className="inline-flex items-center gap-1 text-brand hover:underline">{icon}{label}</a>;
}
