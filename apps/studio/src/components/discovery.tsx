'use client';

import {
  ArrowLeft, ArrowRight, BadgeCheck, Blocks, BriefcaseBusiness, Building2, ChartNoAxesColumn, ClipboardList, CodeXml, ExternalLink, Factory,
  Globe, HeartPulse, History, Landmark, Laptop, type LucideIcon, Megaphone, Play, Plus, Search, Settings2, ShieldCheck,
  Plane, ShoppingCart, Sparkles, Truck, Users, Warehouse, X, Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { WorkshopRef } from '@/lib/model';
import { SCENARIO_PLATFORMS, type ScenarioPlatform } from '@/lib/scenario-library/types';
import type { Discovery } from '@/lib/scenario-library/views';
import { api, fetchDownload } from './api';
import { useT } from './i18n';
import { Badge, Button, cx, Modal } from './ui';

type Scenario = Discovery['skills'][number];
export type Reference = Pick<Scenario, 'title' | 'skill'>;
const platforms = {
  cowork: { label: 'skills.routing.cowork', icon: Sparkles },
  code: { label: 'admin.impact.c.product.code', icon: CodeXml },
  autopilot: { label: 'skills.routing.autopilot', icon: Plane },
  'copilot-studio': { label: 'skills.routing.copilot-studio', icon: Blocks },
} as const;
const symbols: Record<string, LucideIcon> = {
  'financial-services': Landmark, manufacturing: Factory, energy: Zap, insurance: ShieldCheck, 'construction-and-real-estate': Building2,
  healthcare: HeartPulse, 'retail-and-consumer': ShoppingCart, technology: Laptop, 'telecom-and-media': ChartNoAxesColumn,
  'professional-services': BriefcaseBusiness, 'public-sector': Landmark, 'transport-and-logistics': Truck,
  finance: ChartNoAxesColumn, 'sales-and-marketing': Megaphone, 'risk-and-compliance': BadgeCheck, 'operations-and-service': Settings2,
  'engineering-and-projects': ClipboardList, 'procurement-and-supply-chain': Warehouse, 'executive-office': Building2, 'people-legal-and-it': Users,
};

function ScenarioDetail({ item, onUse, close }: { item: Scenario; onUse: () => void; close: () => void }) {
  const { t, error } = useT();
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState('');
  const get = async (name: keyof Scenario['downloads']) => {
    setIssue(''); setBusy(name);
    try { await fetchDownload(item.downloads[name]); }
    catch (e) { setIssue(error((e as Error).message)); }
    finally { setBusy(''); }
  };
  return (
    <Modal open onClose={close} wide title={t('help.library')}>
      <div className="intro -mx-5 -mt-5 grid gap-5 p-6 sm:grid-cols-[1.35fr_1fr]">
        <div className="space-y-3" lang="en" dir="ltr">
          <p className="text-sm text-muted">{t(platforms[item.platform].label)} · {item.persona} · {item.function}</p>
          <h2 className="text-2xl font-semibold leading-tight">{item.title}</h2>
          <p className="text-body">{item.summary}</p>
        </div>
        <div className="surface rounded-xl p-4">
          <h3 className="font-semibold">{t('skills.planSteps')}</h3>
          <ol className="mt-3 space-y-2 text-sm" lang="en" dir="ltr">
            {item.tasks.map((task, i) => <li key={i} className="flex gap-2">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand text-xs text-white">{i + 1}</span>{task}
            </li>)}
          </ol>
        </div>
      </div>
      <div className="grid gap-5 py-5 text-sm sm:grid-cols-2">
        {(['inputs', 'outputs'] as const).map((part) => <div key={part}>
          <h3 className="mb-2 font-semibold">{t(`skills.${part}`)}</h3>
          <ul lang="en" dir="ltr" className="list-disc space-y-1 ps-5 text-body">{item[part].map((s, i) => <li key={i}>{s}</li>)}</ul>
        </div>)}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-y border-line py-4">
        <Button onClick={onUse} variant="primary" icon={<Plus className="size-4" />}>{t('discover.adapt')}</Button>
        {item.movie && <a className="inline-flex items-center gap-2 text-sm font-medium text-eyebrow hover:underline" href={item.movie} target="_blank" rel="noreferrer">
          <Play className="size-4" />{t('demo.filmTitle')} {item.movie_length}<ExternalLink className="size-3.5" /></a>}
        {(['skill', 'samples', 'example_output'] as const).map((key) => (
          <Button size="sm" key={key} disabled={!!busy} busy={busy === key} onClick={() => void get(key)}>
            {t(key === 'skill' ? 'discover.download' : key === 'samples' ? 'admin.library.file.samples' : 'admin.library.file.output')}
          </Button>
        ))}
      </div>
      {issue && <p role="alert" className="mt-3 text-sm text-red-700">{issue}</p>}
      <p className="mt-4 text-sm text-muted">{t('discover.reference')}</p>
    </Modal>
  );
}

/** The same catalogue as the inline Cowork experience; all filtering stays in the browser. */
export function Discover({ recent, manage }: { recent: (WorkshopRef & { sample?: boolean })[]; manage: (reference?: Reference) => void }) {
  const { t, f, error } = useT();
  const [data, setData] = useState<Discovery>();
  const [failed, setFailed] = useState('');
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState<ScenarioPlatform | ''>('');
  const [by, setBy] = useState<'industry' | 'group'>('industry');
  const [group, setGroup] = useState('');
  const [chosen, setChosen] = useState<Scenario>();
  useEffect(() => {
    const controller = new AbortController();
    api<Discovery>('/api/discover', { signal: controller.signal }).then(setData, (e: Error) => {
      if (!controller.signal.aborted) setFailed(e.message);
    });
    return () => controller.abort();
  }, [retry]);
  const available = data?.skills.filter((s) => !platform || s.platform === platform) ?? [];
  const groups = (by === 'industry' ? data?.industries : data?.functions)?.map((g) => ({
    ...g, count: platform ? available.filter((s) => s[by] === g.id).length : g.count,
  }));
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = available.filter((s) => (!group || group === '*' || s[by] === group) && words.every((word) => s.words.includes(word)));
  const open = !!group || words.length > 0;
  const reset = () => { setGroup(''); setQuery(''); };
  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-6 pt-8 md:pt-11">
      <h1 className="discovery-title text-center text-3xl leading-tight text-ink md:text-[2.45rem]">{t('discover.title')}</h1>
      <div className="mx-auto mt-6 max-w-3xl rounded-3xl border border-line bg-white px-4 py-3 shadow-[0_5px_22px_rgb(15_23_37/0.13)] sm:px-6">
        <div className="flex items-center gap-3">
          <Search className="size-5 shrink-0 text-muted" />
          <input type="search" aria-label={t('discover.search')} value={query} onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded px-1 py-2 text-lg placeholder:text-muted" placeholder={t('discover.search')} />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label={t('help.library')} className="flex rounded-full bg-slate-100 p-1">
            {(['industry', 'group'] as const).map((tab) => (
              <button key={tab} aria-pressed={tab === by} onClick={() => { setBy(tab); setGroup(''); }}
                className={cx('rounded-full px-3 py-1.5 text-sm sm:px-5', tab === by ? 'bg-white font-semibold shadow-sm' : 'text-body hover:text-brand')}>
                {t(tab === 'industry' ? 'discover.industry' : 'discover.function')}
              </button>
            ))}
          </div>
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => manage()}>{t('home.newWorkshop')}</Button>
        </div>
        <div role="group" aria-label={t('case.technology')} className="mt-3 grid grid-cols-2 items-center gap-2 border-t border-line pt-3 text-sm sm:flex sm:flex-wrap">
          <span className="me-1 font-semibold">{t('case.technology')}</span>
          {(['', ...SCENARIO_PLATFORMS] as const).map((id) => {
            const Icon = id && platforms[id].icon;
            return (
              <button key={id} type="button" aria-pressed={platform === id} onClick={() => setPlatform(id)}
                className={cx('inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-2 py-1.5 sm:px-3',
                  platform === id ? 'border-brand bg-brand font-semibold text-white' : 'border-line text-body hover:border-brand hover:text-eyebrow')}>
                {Icon && <Icon className="hidden size-4 shrink-0 sm:block" aria-hidden />}
                {id ? t(platforms[id].label) : t('view.all')}
                {id && data && <span className="text-xs tabular-nums">{data.skills.filter((s) => s.platform === id).length}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <section className="mt-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold" aria-live="polite">{groups?.find((g) => g.id === group)?.name ?? t('help.library')}{open && data ? ` (${matches.length})` : ''}</h2>
          {open ? <Button size="sm" variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={reset}>{t('walkthrough.back')}</Button>
            : available.length > 0 && <button className="flex items-center gap-2 text-sm font-medium text-eyebrow hover:underline" onClick={() => setGroup('*')}>{t('view.all')} ({available.length})<ArrowRight className="size-4" /></button>}
        </div>
        {failed ? <div role="alert" className="flex items-center gap-4 text-sm">{error(failed)}<Button onClick={() => { setFailed(''); setRetry(retry + 1); }}>{t('connected.again')}</Button></div>
          : !data ? <p role="status">{t('common.loading')}</p>
          : platform && !available.length ? <div className="surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm">
            <p role="status">{t('discover.unpublished', { platform: t(platforms[platform].label) })}</p>
            <Button size="sm" onClick={() => setPlatform('')}>{t('discover.allPlatforms')}</Button>
          </div>
          : !matches.length ? <Button icon={<X className="size-4" />} onClick={reset}>{t('home.findNone')} {t('admin.clearSearch')}</Button>
          : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {open ? matches.map((s) => (
              <button key={s.skill} onClick={() => setChosen(s)} className="surface flex items-center justify-between gap-3 rounded-2xl p-4 text-start hover:ring-2 hover:ring-brand">
                <span dir="ltr" lang="en" className="min-w-0 text-left"><b className="block text-[15px] font-semibold">{s.title}</b>
                  <span className="mt-1 block text-sm text-muted">{s.persona} · {s.function} · {t(platforms[s.platform].label)}</span></span><ArrowRight className="size-4 shrink-0 text-brand" />
              </button>
            )) : groups?.filter((g) => g.count).map((g) => {
              const Icon = symbols[g.id] ?? Globe;
              return (
                <button key={g.id} onClick={() => setGroup(g.id)} className="surface flex items-center gap-4 rounded-2xl p-4 text-start transition hover:ring-2 hover:ring-brand">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-eyebrow"><Icon className="size-5" /></span>
                  <span><span lang="en" className="block font-semibold">{g.name}</span><span className="block text-sm text-muted">{t('admin.library.skills', { count: g.count })}</span></span>
                </button>
              );
            })}
          </div>}
        {data && data.library.source !== 'github' && <p className="mt-2 text-xs text-muted">
          {data.library.source === 'store' && data.library.fetched_at ? t('admin.library.fromStore', { when: f.dateTime(data.library.fetched_at) }) : t('admin.library.version', { version: data.library.version }) + ' · ' + data.library.generated}
        </p>}
      </section>
      {!open && recent.length > 0 && <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t('home.recent')}</h2>
          <button onClick={() => manage()} className="flex items-center gap-2 text-sm font-medium text-eyebrow hover:underline">{t('home.workshops')}<ArrowRight className="size-4" /></button>
        </div>
        <div className="surface divide-y divide-line rounded-2xl px-5">
          {recent.slice(0, 3).map((w) => (
            <Link key={w.id} href={`/w/${w.id}`} className="flex flex-wrap items-center gap-3 py-4 hover:text-eyebrow">
              <History className="size-5 text-brand" /><span className="min-w-40 flex-1 font-semibold" dir="auto">{w.name}</span>
              {w.sample && <Badge tone="blue">{t('common.sample')}</Badge>}
              <span className="text-sm text-muted">{f.date(w.updatedAt)}</span><ArrowRight className="size-4 text-brand" />
            </Link>
          ))}
        </div>
      </section>}
      {chosen && <ScenarioDetail item={chosen} close={() => setChosen(undefined)} onUse={() => manage({ title: chosen.title, skill: chosen.skill })} />}
    </div>
  );
}
