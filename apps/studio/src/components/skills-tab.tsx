'use client';

import { AlertTriangle, AppWindow, Boxes, Check, CheckCircle2, ChevronDown, Download, FileCode2, FileImage, FileText, Lightbulb, Loader2, Paperclip, Pencil, Plug, Plus, RefreshCw, Save, Sparkles, Trash2, Upload, Wand2, X, XCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PLAN_TARGETS, pluginSkill, routingNow, type Evidence, type PlanTarget, type SkillFile, type SkillRef, type SkillSuggestion } from '@/lib/model';
import { attachedFiles, buildStatus, forgedBySuggestion, routeChanged, unwiredServers, wireInInstruction } from '@/lib/links';
import { designStale } from '@/lib/stages';
import { ASSET_ACCEPT } from '@/lib/forge/assets';
import type { CheckIssue } from '@/lib/forge/check';
import type { ImportResult } from '@/lib/forge/import';
import { api, download, fetchDownload } from './api';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { Markdown } from './markdown';
import { Badge, Button, Card, cx, Empty, Input, Modal, Textarea } from './ui';
import { MAX_PARALLEL, useWorkshop } from './workshop-state';

type Report = { errors: string[]; warnings: string[]; issues?: CheckIssue[]; chars: number; files: number };
type PackageFile = SkillFile & { binary?: boolean; size?: number; mime?: string };
const size = (n: number | undefined, locale: string) => (n === undefined ? '' : n < 1024 * 1024
  ? `${Math.max(1, Math.round(n / 1024)).toLocaleString(locale)} KB`
  : `${(n / 1024 / 1024).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`);
/** Where it runs, by colour as well as by its label: Cowork, an Autopilot, an app, an Office app skill, or Copilot Studio (older skills). */
const ROUTING: Record<PlanTarget | 'copilot-studio', 'blue' | 'green' | 'pink' | 'purple' | 'gray'> = { cowork: 'blue', autopilot: 'green', cmr: 'pink', app: 'purple', 'copilot-studio': 'gray' };
const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-muted';
const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-brand/30';
/** Where a skill runs: the plan's routing as built now (Cowork, an Autopilot, an app or an app skill), else the created skill's own target. */
const routingOf = (s?: SkillSuggestion, k?: SkillRef): PlanTarget | 'copilot-studio' => (k ? k.target ?? 'cowork' : routingNow(s?.routing));
/** The pictures a browser shows; others (TIFF, EMF, WMF) are listed as files. */
const VIEWABLE = /^image\/(png|jpeg|gif|webp|svg\+xml|bmp|x-icon)$/;
const USES: Record<string, string> = { workiq: 'Work IQ', cowork: 'Cowork', mcp: 'MCP' };

/** One entry in the list: a planned skill, its created package, or a package whose plan was lost. */
type Item = { key: string; suggestion?: SkillSuggestion; skill?: SkillRef };

/** What the skill does, from the plan: the phrases that start it, its steps, inputs, outputs and tools. */
function PlanDetails({ s }: { s: SkillSuggestion }) {
  const { t } = useT();
  const { workshop, openTab } = useWorkshop();
  const uses = (u: string) => USES[u] ?? t(u === 'human' ? 'skills.uses.human' : 'skills.uses.judgement');
  const files = attachedFiles(s, workshop.evidence);
  return (
    <div className="space-y-5 text-[13.5px] text-gray-700">
      {files.length > 0 && (
        <section>
          <h3 className={LABEL}>{t('skills.ownFiles')}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {files.map((e) => (
              <button key={e.id} type="button" onClick={() => openTab?.('evidence')} title={t('skills.ownFilesOpen', { name: e.name })}
                className="flex max-w-full items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[12.5px] hover:border-gray-300">
                <Paperclip className="size-3.5 shrink-0 text-muted" /><span className="min-w-0 truncate">{e.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {s.routine && <section className="space-y-1.5 rounded-xl bg-wash p-4">
        <h3 className={LABEL}>{t('seller.routine')}</h3>
        {[s.routine.trigger, s.routine.delivery, s.routine.followUp, s.routine.stop].map((line, i) => line && <p dir="auto" key={i}>{line}</p>)}
      </section>}
      {s.triggers.length > 0 && (
        <section>
          <h3 className={LABEL}>{t('skills.whenAsked')}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">{s.triggers.map((x) => <span key={x} className="rounded-full bg-canvas px-2.5 py-1 italic">“{x}”</span>)}</div>
        </section>
      )}
      {s.steps.length > 0 && (
        <section>
          <h3 className={LABEL}>{t('skills.planSteps')}</h3>
          <ol className="mt-2 space-y-1.5">
            {s.steps.map((st, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="w-5 shrink-0 text-end tabular-nums text-muted">{i + 1}</span>
                <span className="min-w-0">
                  <span className="me-1.5 whitespace-nowrap rounded bg-brand-soft px-1.5 py-px text-[10.5px] font-medium text-brand-dark">{uses(st.uses)}{st.tool ? ` · ${st.tool}` : ''}</span>
                  {st.text}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {(s.inputs.length > 0 || s.outputs.length > 0) && (
        <div className="grid gap-5 sm:grid-cols-2">
          {[['skills.inputs', s.inputs], ['skills.outputs', s.outputs]].map(([key, list]) => (list as string[]).length > 0 && (
            <section key={key as string}>
              <h3 className={LABEL}>{t(key as 'skills.inputs' | 'skills.outputs')}</h3>
              <ul className="mt-2 space-y-1">{(list as string[]).map((x) => <li key={x} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-brand" />{x}</li>)}</ul>
            </section>
          ))}
        </div>
      )}
      {(s.tools.length > 0 || s.builtins.length > 0) && (
        <section>
          <h3 className={LABEL}>{t('skills.usesTools')}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {s.tools.map((x) => <span key={x} className="rounded-md border border-line bg-white px-1.5 py-0.5 font-mono text-[11px]">{x}</span>)}
            {s.builtins.map((x) => <Badge key={x} tone="blue">{x}</Badge>)}
          </div>
        </section>
      )}
      {s.conversion && <p className="text-muted">{t('skills.ownerMeasure', { owner: s.conversion.owner, measure: s.conversion.measure, period: s.conversion.period })}</p>}
    </div>
  );
}

/** Downloads a planned app's package (README, app brief, prompt and sample data), showing a refusal as a message. */
function AppPackageButton({ s, primary }: { s: SkillSuggestion; primary?: boolean }) {
  const { workshop, notify } = useWorkshop();
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const get = async () => {
    setBusy(true);
    try { await fetchDownload(`/api/workshops/${workshop.id}/export?kind=cmr-app&plan=${encodeURIComponent(s.id)}`); }
    catch (e) { notify((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  return <Button size={primary ? 'md' : 'sm'} variant={primary ? 'primary' : 'quiet'} busy={busy} icon={<Download className={primary ? 'size-4' : 'size-3.5'} />} onClick={() => void get()}>{t('skills.appDownload')}</Button>;
}

/**
 * Where a planned skill runs: a Cowork skill, an Autopilot, an app or an Office app skill, with the reason in a line. The analysis's
 * choice is marked as recommended; the seller's choice is saved on the plan.
 */
function WhereItRuns({ s }: { s: SkillSuggestion }) {
  const { workshop, reload, notify } = useWorkshop();
  const { t } = useT();
  const [saving, setSaving] = useState<PlanTarget | null>(null);
  const current = routingNow(s.routing);
  // A skill the person described has no recommendation until an analysis fits it in.
  const recommended = s.origin === 'person' && !s.fittedAt ? undefined : routingNow(s.recommended ?? s.routing);
  const choose = async (routing: PlanTarget) => {
    if (routing === current || saving) return;
    setSaving(routing);
    try {
      await api(`/api/workshops/${workshop.id}/skills/plan`, { method: 'PATCH', json: { id: s.id, routing } });
      await reload();
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setSaving(null); }
  };
  return (
    <section className="space-y-2" aria-labelledby={`where-${s.id}`}>
      <h3 id={`where-${s.id}`} className={LABEL}>{t('skills.where')}</h3>
      <div role="group" aria-labelledby={`where-${s.id}`} className="flex flex-wrap gap-1.5">
        {PLAN_TARGETS.map((p) => (
          <button key={p} type="button" aria-pressed={current === p} disabled={Boolean(saving)} onClick={() => void choose(p)}
            className={cx('inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] transition disabled:cursor-wait', FOCUS,
              current === p ? 'border-brand bg-brand-soft font-medium text-brand-dark' : 'border-line bg-white hover:border-brand/40')}>
            {saving === p ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : current === p ? <Check className="size-3.5" aria-hidden /> : null}
            {t(`skills.routing.${p}`)}
            {recommended === p && <span className="text-[11.5px] font-normal text-muted">· {t('skills.whereRecommended')}</span>}
          </button>
        ))}
      </div>
      <p className="text-[13px] leading-snug text-muted">{t(`skills.whereWhy.${current}`)}</p>
      <details className="rounded-xl bg-wash px-4 py-3 text-sm">
        <summary className="font-semibold text-brand-dark">{t('field.fit')}</summary>
        <p className="my-3 text-body">{t('field.fitHint')}</p>
        <dl className="grid gap-2 text-[13px] sm:grid-cols-[9rem_minmax(0,1fr)]">
          <dt className="font-semibold">Copilot Chat</dt><dd>{t('field.chat')}</dd>
          <dt className="font-semibold">Copilot Studio</dt><dd>{t('field.studio')}</dd>
          <dt className="font-semibold">Copilot Code</dt><dd>{t('skills.appHint')}</dd>
          <dt className="font-semibold">Autopilot</dt><dd>{t('skills.whereWhy.autopilot')}</dd>
        </dl>
      </details>
    </section>
  );
}

/** Other parts of the work the analysis offered for a skill: choosing one plans it as a new skill, which then opens. */
function OtherParts({ s, onPlanned }: { s: SkillSuggestion; onPlanned: (id: string) => void }) {
  const { workshop, reload, notify } = useWorkshop();
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const taken = new Set(workshop.suggestions.map((x) => x.title.trim().toLowerCase()));
  const options = (s.alternatives ?? []).map((a, i) => ({ a, i })).filter(({ a }) => a.title.trim() && !taken.has(a.title.trim().toLowerCase()));
  if (!options.length) return null;
  const plan = async (i: number, title: string) => {
    setBusy(i);
    try {
      const { suggestion } = await api<{ suggestion: SkillSuggestion }>(`/api/workshops/${workshop.id}/skills/plan`, { method: 'POST', json: { from: s.id, alternative: i } });
      await reload();
      notify(t('skills.otherPartPlanned', { title }));
      onPlanned(suggestion.id);
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setBusy(null); }
  };
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={open ? `parts-${s.id}` : undefined} onClick={() => setOpen(!open)}
        className={cx('inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[13px] font-medium text-brand-dark hover:underline', FOCUS)}>
        {t('skills.otherParts')} ({options.length})<ChevronDown className={cx('size-3.5 transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div id={`parts-${s.id}`} className="mt-2 space-y-1.5">
          <p className="text-[12.5px] text-muted">{t('skills.otherPartsHint')}</p>
          <ul className="space-y-1.5">
            {options.map(({ a, i }) => (
              <li key={i}>
                <button type="button" disabled={busy !== null} onClick={() => void plan(i, a.title)}
                  className={cx('flex w-full items-start gap-2.5 rounded-xl border border-line bg-white px-3 py-2 text-start hover:border-brand/40 disabled:opacity-60', FOCUS)}>
                  {busy === i ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-brand" aria-hidden /> : <Plus className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block font-medium leading-snug">{a.title}</span>
                    <span className="block text-[13px] leading-snug text-gray-700">{a.job}</span>
                    {a.why && <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{a.why}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * A skill that is planned but not created yet: its job and why, where it runs, and the one main action: create it, or for an app,
 * download its package.
 */
function AssetPicker({ ids, select }: { ids: string[]; select: (ids: string[]) => void }) {
  const { workshop } = useWorkshop();
  const { t } = useT();
  const assets = workshop.evidence.filter((e) => e.purpose === 'logo' || e.purpose === 'template');
  if (!assets.length) return null;
  return <fieldset className="w-full space-y-1.5 rounded-xl border border-line bg-white px-3 py-2 text-[13px]">
    <legend className="px-1 font-semibold">{t('skills.addAssets')}</legend>
    <p className="text-muted">{t('seller.approve')}</p>
    {assets.map((e) => <label className="flex items-center gap-2" key={e.id}>
      <input type="checkbox" checked={ids.includes(e.id)} disabled={ids.length >= 5 && !ids.includes(e.id)}
        onChange={(ev) => select(ev.target.checked ? [...ids, e.id] : ids.filter((id) => id !== e.id))} />
      <bdi className="[overflow-wrap:anywhere]">{e.name}</bdi>
    </label>)}
  </fieldset>;
}

function PlanView({ s, onPlanned }: { s: SkillSuggestion; onPlanned: (id: string) => void }) {
  const { run, busy, active, save, notify } = useWorkshop();
  const [approvedAssetIds, approve] = useState<string[]>([]);
  const { t } = useT();
  const job = busy('forge', s.id);
  const analysing = busy('analyse');
  const full = active >= MAX_PARALLEL;
  const yours = s.origin === 'person';
  const routing = routingOf(s);
  const remove = async () => {
    if (!window.confirm(t('skills.removePlannedConfirm', { title: s.title }))) return;
    try { await save({ removePlanned: s.id }); } catch (e) { notify((e as Error).message, 'error'); }
  };
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-auto bg-white scroll-thin">
      <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {routing !== 'cmr' && <Badge tone="gray">{t('skills.notCreated')}</Badge>}
            <Badge tone={ROUTING[routing]}>{t(`skills.routing.${routing}`)}</Badge>
            {yours && <Badge tone="peach" title={t('skills.yoursHint')}>{t('skills.yours')}</Badge>}
          </div>
          <h2 className="text-xl font-semibold leading-snug tracking-tight">{s.title}</h2>
          <p className="text-[14px] leading-relaxed text-muted">{s.job}</p>
          {s.why && (
            <p className="flex items-start gap-1.5 text-[13.5px] leading-snug text-gray-700">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
              <span><span className="sr-only">{t('skills.whyLabel')}: </span>{s.why}</span>
            </p>
          )}
          <OtherParts s={s} onPlanned={onPlanned} />
        </div>
        <WhereItRuns s={s} />
        {routing === 'cmr' ? (
          <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <AppWindow className="size-5 shrink-0 text-[#116475]" aria-hidden />
            <div className="min-w-[12rem] flex-1">
              <p className="font-semibold">{t('skills.appTitle')}</p>
              <p className="text-[13px] leading-snug text-muted">{t('skills.appHint')}</p>
            </div>
            <AppPackageButton s={s} primary />
          </Card>
        ) : (
          <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            {job ? <JobLine job={job} className="flex-1 text-[13px]" /> : (
              <>
                <AssetPicker ids={approvedAssetIds} select={approve} />
                <Button variant="primary" icon={<Sparkles className="size-4" />} disabled={full} title={full ? t('skills.runsFull', { max: MAX_PARALLEL }) : undefined}
                  onClick={() => void run({ kind: 'forge', suggestionId: s.id, approvedAssetIds })}>{t('skills.createThis')}</Button>
                <p className="min-w-[12rem] flex-1 text-[13px] leading-snug text-muted">{t('skills.createHint')}</p>
              </>
            )}
          </Card>
        )}
        {yours && !s.fittedAt && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FFF8EC] px-3 py-2 text-[13px] text-amber-900">
            <AlertTriangle className="size-4 shrink-0" aria-hidden /><span className="flex-1">{t('skills.notFitted')}</span>
            {analysing ? <JobLine job={analysing} /> : <Button size="sm" variant="ghost" disabled={full} title={t('skills.fitInHint')} onClick={() => void run({ kind: 'analyse' })}>{t('skills.fitIn')}</Button>}
          </div>
        )}
        <PlanDetails s={s} />
        {yours && !job && (
          <button onClick={() => void remove()} className={cx('flex items-center gap-1.5 rounded text-[12.5px] text-muted hover:text-red-700', FOCUS)}><X className="size-3.5" aria-hidden />{t('skills.removePlanned')}</button>
        )}
      </div>
    </div>
  );
}

/** A row in the list: its title and where it stands (not created, creating, created). */
function SkillRow({ item, selected, onSelect }: { item: Item; selected: boolean; onSelect: () => void }) {
  const { busy } = useWorkshop();
  const { t, f } = useT();
  const s = item.suggestion, k = item.skill;
  const job = (s && busy('forge', s.id)) || (k && busy('refine', k.id));
  const routing = routingOf(s, k);
  return (
    <div role="button" tabIndex={0} onClick={onSelect} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
      className={cx('relative flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 outline-none transition focus-visible:ring-3 focus-visible:ring-brand/20',
        selected ? 'border-brand/30 bg-white shadow-[0_6px_18px_-12px_rgba(18,61,112,0.55)]' : 'border-transparent hover:bg-white/70')}>
      {selected && <span className="bg-brand absolute inset-y-2.5 start-0 w-[3px] rounded-full" />}
      <span className={cx('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', k ? 'bg-brand-soft text-brand' : 'bg-slate-100 text-muted')}>
        {k ? <Boxes className="size-4" aria-hidden /> : routing === 'cmr' ? <AppWindow className="size-4" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className="min-w-0 flex-1 font-medium leading-snug">{k?.title ?? s?.title}</span>
          {s?.origin === 'person' && <Badge tone="peach" title={t('skills.yoursHint')}>{t('skills.yours')}</Badge>}
          {k?.imported && <Badge tone="purple" title={t('skills.fromCoworkHint', { date: f.date(k.imported) })}>{t('skills.fromCowork')}</Badge>}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
          {job ? <JobLine job={job} /> : k ? (
            k.check?.errors
              ? <span className="flex items-center gap-1 text-red-700"><XCircle className="size-3.5" />{t('skills.errors', { count: k.check.errors })}</span>
              : <span className="flex items-center gap-1 text-[#1A7F37]"><CheckCircle2 className="size-3.5" />{t('skills.created', { version: k.version })}</span>
          ) : routing !== 'cmr' && <span>{t('skills.notCreated')}</span>}
          {!job && <Badge tone={ROUTING[routing]}>{t(`skills.routing.${routing}`)}</Badge>}
        </span>
      </span>
    </div>
  );
}

/**
 * The download dialog the Downloads tab opens: a Cowork plugin of the chosen skills (Autopilots' skills too) under a name, the same skills
 * for Copilot Studio, and the skills for Word, Excel or PowerPoint, which download on their own.
 */
export function PackageDialog({ onClose }: { onClose: () => void }) {
  const { workshop, notify, reload } = useWorkshop();
  const { t } = useT();
  // The plugin carries Cowork skills and Autopilots' skills; skills for Word, Excel or PowerPoint download on their own.
  const cowork = workshop.skills.filter((s) => (s.target ?? 'cowork') !== 'app');
  const apps = workshop.skills.filter((s) => s.target === 'app');
  const [chosen, setChosen] = useState<string[]>(cowork.filter(pluginSkill).map((s) => s.id));
  const [name, setName] = useState(workshop.plugin?.name ?? `${workshop.context.customer} ${workshop.context.process}`);
  const [busy, setBusy] = useState('');
  const [issue, setIssue] = useState('');
  const selection = cowork.filter((s) => chosen.includes(s.id));
  const status = buildStatus(workshop);
  const changed = new Set(status.changed.map((s) => status.made.get(s.id)?.id));
  const blocked = selection.some((s) => s.check?.errors || changed.has(s.id));
  const get = async (kind: string, ids = chosen) => {
    setBusy(kind);
    setIssue('');
    try {
      await fetchDownload(`/api/workshops/${workshop.id}/export?kind=${kind}&skills=${ids.join(',')}&name=${encodeURIComponent(name)}`);
      if (kind === 'plugin') await reload();
      onClose();
    } catch (e) {
      setIssue((e as Error).message);
      notify((e as Error).message, 'error');
    } finally { setBusy(''); }
  };
  return (
    <Modal open onClose={onClose} title={t('skills.downloadTitle')}>
      <div className="space-y-4 text-sm">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('skills.pluginName')} aria-label={t('skills.pluginName')} />
        <div className="space-y-1.5">
          {cowork.map((s) => (
            <label key={s.id} className="flex flex-wrap items-center gap-2">
              <input type="checkbox" checked={chosen.includes(s.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, s.id] : chosen.filter((x) => x !== s.id))} />
              <span>{s.title}</span><span className="font-mono text-xs text-muted">{s.name}</span>
              {(s.target === 'copilot-studio' || s.target === 'autopilot') && <Badge tone={ROUTING[s.target]}>{t(`skills.routing.${s.target}`)}</Badge>}
              {s.check?.errors ? <Badge tone="red">{t('skills.errors', { count: s.check.errors })}</Badge> : null}
              {changed.has(s.id) && <Badge tone="amber">{t('field.routeChanged')}</Badge>}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button variant="primary" busy={busy === 'plugin'} disabled={!!busy || !chosen.length || blocked || !selection.every(pluginSkill)} icon={<Download className="size-4" />} onClick={() => void get('plugin')}>{t('skills.coworkPlugin')}</Button>
          <Button disabled={!!busy || !chosen.length || blocked} busy={busy === 'studio'} onClick={() => void get('studio')}>{t('skills.copilotStudio')}</Button>
        </div>
        {issue && <p role="alert" className="text-red-800">{issue}</p>}
        <p className="text-xs text-muted">{t('skills.packageHelp')}</p>
        {apps.length > 0 && (
          <div className="space-y-2 border-t border-line pt-4">
            <p className="font-medium">{t('skills.appSkillsTitle')}</p>
            <ul className="space-y-1">{apps.map((s) => <li key={s.id} className="flex items-center gap-2"><span>{s.title}</span><span className="font-mono text-xs text-muted">{s.name}</span></li>)}</ul>
            {apps.some((a) => changed.has(a.id)) && <p className="text-sm text-amber-900">{t('field.routeChanged')}</p>}
            <Button icon={<Download className="size-4" />} disabled={!!busy || apps.some((a) => !!a.check?.errors || changed.has(a.id))} busy={busy === 'apps'} onClick={() => void get('apps', apps.map((s) => s.id))}>{t('skills.appSkills')}</Button>
            <p className="text-xs text-muted">{t('skills.appSkillsHelp')}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

function SkillView({ skill, suggestion, dirty }: { skill: SkillRef; suggestion?: SkillSuggestion; dirty: { current: boolean } }) {
  const [approvedAssetIds, approve] = useState<string[]>([]);
  const { workshop, run, busy, reload, notify, active } = useWorkshop();
  const { t, locale, rich } = useT();
  const [files, setFiles] = useState<PackageFile[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [path, setPath] = useState('SKILL.md');
  const [editing, setEditing] = useState<string | null>(null);
  const [instruction, setInstruction] = useState('');
  const [refineEmpty, setRefineEmpty] = useState(false);
  const [plan, setPlan] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const refineBox = useRef<HTMLInputElement>(null);
  const job = busy('refine', skill.id);
  const again = suggestion ? busy('forge', suggestion.id) : undefined;
  const base = `/api/workshops/${workshop.id}/skills/${skill.id}`;

  useEffect(() => {
    let live = true;
    setLoading(true);
    api<{ files: PackageFile[]; report: Report }>(base).then((d) => {
      if (!live) return;
      setFiles(d.files); setReport(d.report);
      setPath((p) => (d.files.some((f) => f.path === p) ? p : 'SKILL.md'));
    }).catch((e) => notify((e as Error).message, 'error')).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [base, skill.version]); // eslint-disable-line react-hooks/exhaustive-deps
  // A different skill starts clean rather than showing the previous one's files.
  useEffect(() => { setFiles([]); setReport(null); setPath('SKILL.md'); setEditing(null); }, [skill.id]);
  // Unsaved work here means a forge finishing elsewhere does not switch the view away.
  useEffect(() => { dirty.current = editing !== null || instruction.trim() !== ''; return () => { dirty.current = false; }; }, [dirty, editing, instruction]);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    try {
      const form = new FormData();
      for (const f of Array.from(list)) form.append('files', f);
      const res = await fetch(base, { method: 'POST', body: form });
      const data = await res.json().catch(() => ({})) as { paths?: string[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? t('skills.uploadFailed'));
      await reload();
      if (data.paths?.[0]) {
        setPath(data.paths[0]);
        setInstruction(t('skills.useAssets', { paths: data.paths.join(', ') }));
      }
      notify(t('skills.assetsAdded', { paths: data.paths?.join(', ') ?? '' }));
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setUploading(false); if (picker.current) picker.current.value = ''; }
  };

  const file = files.find((f) => f.path === path);
  const tree = useMemo(() => [...files].sort((a, b) => (a.path === 'SKILL.md' ? -1 : b.path === 'SKILL.md' ? 1 : a.path.localeCompare(b.path))), [files]);
  const saveFile = async () => {
    if (editing === null) return;
    try { await api(`/api/workshops/${workshop.id}/skills/${skill.id}`, { method: 'POST', json: { action: 'save', path, body: editing } }); setEditing(null); await reload(); }
    catch (e) { notify((e as Error).message, 'error'); }
  };
  // The button is always available, so the bar reads as something to use: without words it points at the box instead.
  const refine = async () => {
    if (!instruction.trim()) { setRefineEmpty(true); refineBox.current?.focus(); return; }
    if (await run({ kind: 'refine', skillId: skill.id, instruction })) setInstruction('');
  };
  const chars = report?.chars ?? 0;
  // Servers and views this skill's job needs that its files never call (built or tuned after it was forged).
  const unwired = useMemo(
    () => (files.length ? unwiredServers(workshop, skill, files.filter((f) => !f.binary).map((f) => f.body).join('\n')) : []),
    [files, workshop, skill],
  );
  const wireIn = () => void run({ kind: 'refine', skillId: skill.id, instruction: wireInInstruction(unwired) });
  // Findings in the user's language; reports saved before findings were structured fall back to their English text.
  const errors = report?.issues ? report.issues.filter((i) => i.level === 'error').map((i) => t(i.key, i.vars)) : report?.errors ?? [];
  const warnings = report?.issues ? report.issues.filter((i) => i.level === 'warning').map((i) => t(i.key, i.vars)) : report?.warnings ?? [];
  const kind = (mime?: string) => (/presentation|powerpoint/.test(mime ?? '') ? 'PowerPoint' : /spreadsheet|excel/.test(mime ?? '') ? 'Excel' : /word/.test(mime ?? '') ? 'Word' : mime === 'application/pdf' ? 'PDF' : t('skills.binary'));
  const target = skill.target ?? 'cowork';
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <h2 className="font-semibold">{skill.title}</h2>
        <span className="font-mono text-xs text-muted">{skill.name}</span>
        <Badge tone={ROUTING[target]}>{t(`skills.routing.${target}`)}</Badge>
        <Badge tone={chars > 20000 ? 'red' : 'gray'} title={t('skills.charsHint')}>{t('skills.chars', { count: chars })}</Badge>
        <Badge tone={report && report.files > 19 ? 'red' : 'gray'}>{t('skills.files', { count: report?.files ?? 0 })}</Badge>
        {report && (errors.length ? <Badge tone="red" title={errors.join('\n')}><XCircle className="size-3" />{errors.length}</Badge>
          : <Badge tone="green" title={warnings.join('\n') || t('skills.allChecksPassed')}><CheckCircle2 className="size-3" />{warnings.length ? t('skills.notes', { count: warnings.length }) : t('skills.checksPass')}</Badge>)}
        <span className="text-xs text-muted">v{skill.version}{skill.model ? ` · ${skill.model}` : ''}</span>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          {again ? <JobLine job={again} /> : suggestion && (
            <>
              <Button size="sm" variant="ghost" icon={<FileText className="size-3.5" />} onClick={() => setPlan(true)}>{t('skills.plan')}</Button>
              {/* A plan now made an app is not created again: its package downloads instead. */}
              {routingNow(suggestion.routing) === 'cmr' ? <AppPackageButton s={suggestion} /> : (
                <Button size="sm" icon={<RefreshCw className="size-3.5" />} disabled={active >= MAX_PARALLEL || Boolean(job)} title={t('skills.recreateHint')}
                  onClick={() => { if (window.confirm(t('skills.recreateConfirm', { title: skill.title }))) void run({ kind: 'forge', suggestionId: suggestion.id, approvedAssetIds }); }}>{t('skills.forgeAgain')}</Button>
              )}
            </>
          )}
          <button className="rounded p-1 text-muted hover:bg-red-50 hover:text-red-700" aria-label={t('skills.deleteSkill')} title={t('skills.deleteSkill')} onClick={async () => {
            if (!window.confirm(t('skills.deleteConfirm', { title: skill.title }))) return;
            await api(`/api/workshops/${workshop.id}/skills/${skill.id}`, { method: 'DELETE' }); await reload();
          }}><Trash2 className="size-4" /></button>
        </div>
      </div>
      {suggestion && routeChanged(suggestion, skill) && <p role="status" className="bg-amber-50 px-4 py-2 text-sm text-amber-900">
        {t('field.routeChanged')}: {t(`skills.routing.${routingOf(suggestion, skill)}`)} → {t(`skills.routing.${routingNow(suggestion.routing)}`)}.
        {' '}{t(suggestion.routing === 'cmr' ? 'skills.appTitle' : 'skills.recreateHint')}
      </p>}
      {plan && suggestion && <Modal open onClose={() => setPlan(false)} title={suggestion.title} wide><div className="space-y-5"><WhereItRuns s={suggestion} /><PlanDetails s={suggestion} /></div></Modal>}
      {suggestion && routingNow(suggestion.routing) !== 'cmr' && !again && <AssetPicker ids={approvedAssetIds} select={approve} />}
      <div className="border-b border-line bg-brand-soft/50 px-4 py-2.5">
        <label htmlFor={`refine-${skill.id}`} className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink">
          <Wand2 className="size-3.5 shrink-0 text-brand" />{t('skills.refineLabel')}
          <span className="font-normal text-muted">{t('skills.refineHint')}</span>
        </label>
        <div className="flex items-center gap-2">
          <input id={`refine-${skill.id}`} ref={refineBox} value={instruction} onChange={(e) => { setInstruction(e.target.value); setRefineEmpty(false); }}
            onKeyDown={(e) => e.key === 'Enter' && void refine()} disabled={Boolean(job)} placeholder={t('skills.refinePlaceholder')}
            className={cx('h-9 min-w-0 flex-1 rounded-lg border bg-white px-3 text-sm shadow-sm outline-none transition placeholder:text-muted/80 focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-gray-50',
              refineEmpty ? 'border-amber-400 ring-2 ring-amber-200' : 'border-line')} />
          {job ? <JobLine job={job} /> : <Button size="sm" variant="primary" icon={<Wand2 className="size-3.5" />} onClick={refine}>{t('skills.refine')}</Button>}
        </div>
        {refineEmpty && !job && <p role="status" className="mt-1 text-xs text-amber-800">{t('skills.refineEmpty')}</p>}
      </div>
      {unwired.length > 0 && !job && (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-[13px] text-amber-900">
          <Plug className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            {unwired.map((u, i) => (
              <span key={u.server.id}>{i > 0 && ' · '}{rich(u.unused ? 'skills.unused' : u.views.length === 1 ? 'skills.unopenedView' : 'skills.unopenedViews', {
                server: <b>{u.server.name}</b>, title: u.views[0]?.title ?? '', count: String(u.views.length),
              })}</span>
            ))}
          </span>
          <Button size="sm" variant="primary" onClick={wireIn}>{t('skills.wireIn')}</Button>
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="max-h-[40%] w-full shrink-0 overflow-auto border-b border-line bg-white p-2 scroll-thin md:max-h-none md:w-60 md:border-b-0 md:border-e">
          {tree.map((f) => (
            <button key={f.path} onClick={() => { setPath(f.path); setEditing(null); }}
              className={cx('flex w-full items-center gap-1.5 rounded px-2 py-1 text-start text-xs', FOCUS, path === f.path ? 'bg-brand-soft text-brand-dark' : 'hover:bg-wash', f.path.startsWith('dev/') && 'text-muted')}>
              {f.binary ? <FileImage className="size-3.5 shrink-0" aria-hidden /> : /\.md$/.test(f.path) ? <FileText className="size-3.5 shrink-0" aria-hidden /> : <FileCode2 className="size-3.5 shrink-0" aria-hidden />}
              <span className="truncate" title={f.path}>{f.path}</span>
            </button>
          ))}
          <input ref={picker} type="file" multiple className="hidden" onChange={(e) => void upload(e.target.files)} accept={ASSET_ACCEPT} />
          <button onClick={() => picker.current?.click()} disabled={uploading || loading}
            className={cx('mt-2 flex w-full items-center gap-1.5 rounded border border-dashed border-line px-2 py-1.5 text-start text-xs text-muted hover:border-brand/40 hover:text-ink disabled:opacity-50', FOCUS)}
            title={t('skills.addAssetsHint')} aria-describedby={`types-${skill.id}`}>
            {uploading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Paperclip className="size-3.5" aria-hidden />}{t('skills.addAssets')}
          </button>
          <p id={`types-${skill.id}`} className="mt-1 px-1 text-[11px] leading-snug text-muted">{t('skills.fileTypes')}</p>
          {report && (errors.length > 0 || warnings.length > 0) && (
            <div className="mt-3 space-y-1 border-t border-line pt-2 text-[11px]">
              {errors.map((e, i) => <p key={`e${i}`} className="text-red-700">{e}</p>)}
              {warnings.map((w, i) => <p key={`w${i}`} className="flex gap-1 text-amber-800"><AlertTriangle className="mt-0.5 size-3 shrink-0" />{w}</p>)}
            </div>
          )}
        </aside>
        <section className="relative min-w-0 flex-1 overflow-auto bg-white scroll-thin">
          {loading && !files.length && (
            <div className="absolute inset-0 grid place-items-center">
              <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin text-brand" />{t('skills.opening', { title: skill.title })}</p>
            </div>
          )}
          {file?.binary && (
            <div className="mx-auto max-w-4xl space-y-3 p-3 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 break-all font-mono text-xs text-muted">{file.path} · {size(file.size, locale)} · {file.mime}</span>
                <div className="ms-auto flex gap-1.5">
                  <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => download(`${base}?file=${encodeURIComponent(file.path)}&download=1`)}>{t('common.download')}</Button>
                  <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={async () => {
                    if (!window.confirm(t('skills.removeFileConfirm', { path: file.path }))) return;
                    try { await api(base, { method: 'POST', json: { action: 'delete-file', path: file.path } }); await reload(); } catch (e) { notify((e as Error).message, 'error'); }
                  }}>{t('common.remove')}</Button>
                </div>
              </div>
              {VIEWABLE.test(file.mime ?? '')
                ? <div className="grid place-items-center rounded-xl border border-line bg-[conic-gradient(#f4f1ee_25%,#fff_0_50%,#f4f1ee_0_75%,#fff_0)] bg-[length:16px_16px] p-6"><img src={`${base}?file=${encodeURIComponent(file.path)}`} alt={file.path} className="max-h-[50vh] max-w-full" /></div>
                : <Card className="p-5 text-sm text-muted">{rich('skills.binaryFile', { type: kind(file.mime), path: <span className="font-mono">{file.path}</span> })}</Card>}
            </div>
          )}
          {file && !file.binary && (
            <div className="mx-auto max-w-4xl p-3 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="min-w-0 break-all font-mono text-xs text-muted">{file.path} · {t('skills.chars', { count: file.body.length })}</span>
                <div className="ms-auto flex gap-1.5">
                  {editing === null ? <Button size="sm" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(file.body)}>{t('common.edit')}</Button> : (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{t('common.cancel')}</Button>
                      <Button size="sm" variant="primary" icon={<Save className="size-3.5" />} onClick={saveFile}>{t('common.save')}</Button>
                    </>
                  )}
                </div>
              </div>
              {editing !== null
                ? <Textarea value={editing} onChange={(e) => setEditing(e.target.value)} className="min-h-[65vh] font-mono text-xs leading-relaxed" spellCheck={false} />
                : /\.md$/.test(file.path) ? <Markdown source={file.body} /> : <pre className="overflow-auto whitespace-pre-wrap rounded-md bg-gray-50 p-3 font-mono text-[11.5px]">{file.body}</pre>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** A file attached to a description: uploaded here (so taken out of the evidence again if removed) or chosen from the evidence. */
type Attached = { e: Evidence; fresh: boolean };

/**
 * "Describe your own": the person's words for the job and the files those words refer to ("reconcile these two workbooks…").
 * New files go into the evidence as they are attached, like an upload on the Evidence tab; the plan names them, and the forge
 * reads them first and builds the skill around them.
 */
function DescribeOwn({ onStarted }: { onStarted: (target?: string) => void }) {
  const { workshop, run, active, reload, notify } = useWorkshop();
  const [approvedAssetIds, approve] = useState<string[]>([]);
  const { t, locale } = useT();
  const [brief, setBrief] = useState('');
  const [files, setFiles] = useState<Attached[]>([]);
  const [uploading, setUploading] = useState(0);
  const [drag, setDrag] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [starting, setStarting] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const full = active >= MAX_PARALLEL;
  const others = workshop.evidence.filter((e) => !files.some((f) => f.e.id === e.id));

  const upload = async (list: FileList | File[] | null) => {
    const all = [...(list ?? [])];
    if (!all.length) return;
    setUploading(all.length);
    try {
      for (const file of all) {
        const form = new FormData();
        form.append('files', file);
        const data = await api<{ added: Evidence[] }>(`/api/workshops/${workshop.id}/evidence`, { method: 'POST', body: form });
        setFiles((current) => [...current, ...data.added.map((e) => ({ e, fresh: true }))]);
        setUploading((n) => n - 1);
      }
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setUploading(0); if (picker.current) picker.current.value = ''; await reload(); }
  };
  const remove = async (f: Attached) => {
    setFiles((current) => current.filter((x) => x.e.id !== f.e.id));
    if (!f.fresh) return;
    try { await api(`/api/workshops/${workshop.id}/evidence?eid=${f.e.id}`, { method: 'DELETE' }); await reload(); }
    catch (e) { notify((e as Error).message, 'error'); }
  };
  const create = async () => {
    setStarting(true);
    try {
      const job = await run({ kind: 'forge', brief: brief.trim(), approvedAssetIds, ...(files.length ? { files: files.map((f) => f.e.id) } : {}) });
      if (job) { setBrief(''); setFiles([]); onStarted(job.target); }
    } finally { setStarting(false); }
  };

  return (
    <div className={cx('surface space-y-2.5 rounded-2xl p-3', drag && 'ring-2 ring-brand')}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files); }}>
      <p className="text-[13px] text-body">{t('field.fitHint')}</p>
      <p className="text-[13px] text-muted"><strong>Copilot Chat:</strong> {t('field.chat')}</p>
      <Textarea rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder={t('skills.briefPlaceholder')} autoFocus />
      {(files.length > 0 || uploading > 0) && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t('skills.ownFiles')}>
          {files.map((f) => (
            <li key={f.e.id} className="flex max-w-full items-center gap-1 rounded-full border border-line bg-white py-0.5 ps-2 pe-1 text-[12px]">
              {f.e.type.startsWith('image/') ? <FileImage className="size-3.5 shrink-0 text-muted" /> : <FileText className="size-3.5 shrink-0 text-muted" />}
              <span className="min-w-0 truncate" title={`${f.e.name} · ${size(f.e.size, locale)}`}>{f.e.name}</span>
              {f.e.status !== 'read' && <span title={f.e.message}><AlertTriangle className="size-3.5 shrink-0 text-amber-600" /></span>}
              <button type="button" onClick={() => void remove(f)} className="rounded-full p-0.5 text-muted hover:bg-gray-100 hover:text-ink"
                title={t(f.fresh ? 'skills.ownRemoveNew' : 'skills.ownRemoveChosen')} aria-label={t(f.fresh ? 'skills.ownRemoveNew' : 'skills.ownRemoveChosen')}><X className="size-3" /></button>
            </li>
          ))}
          {uploading > 0 && <li className="flex items-center gap-1.5 px-1 text-[12px] text-muted"><Loader2 className="size-3.5 animate-spin" />{t('skills.ownUploading')}</li>}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <input ref={picker} type="file" multiple className="hidden" onChange={(e) => void upload(e.target.files)} />
        <Button size="sm" variant="ghost" icon={<Paperclip className="size-3.5" />} disabled={uploading > 0} onClick={() => picker.current?.click()}>{t('skills.ownAttach')}</Button>
        {others.length > 0 && (
          <Button size="sm" variant="ghost" icon={<FileText className="size-3.5" />} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
            {t('skills.ownFromEvidence', { count: others.length })}
          </Button>
        )}
      </div>
      {choosing && others.length > 0 && (
        <ul className="max-h-44 space-y-0.5 overflow-auto rounded-lg border border-line bg-white p-1 scroll-thin">
          {others.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => setFiles((current) => [...current, { e, fresh: false }])}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-start text-[12.5px] hover:bg-wash">
                <Plus className="size-3.5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate" title={e.name}>{e.name}</span>
                <bdi className="shrink-0 text-[11px] text-muted">{size(e.size, locale)}</bdi>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11.5px] leading-snug text-muted">{drag ? t('skills.ownDrop') : t('skills.ownFilesHint')}</p>
      <AssetPicker ids={approvedAssetIds} select={approve} />
      <Button size="sm" variant="primary" icon={<Sparkles className="size-3.5" />} busy={starting} disabled={!brief.trim() || starting || uploading > 0 || full}
        title={full ? t('skills.runsFull', { max: MAX_PARALLEL }) : undefined} onClick={() => void create()}>{t('skills.forge')}</Button>
    </div>
  );
}

/** Skills or a plugin built with the customer in Cowork, brought back: each becomes its skill's current version, kept when the demo is updated. */
function ImportFromCowork() {
  const { workshop, reload, notify } = useWorkshop();
  const { t } = useT();
  const [importing, setImporting] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await api<ImportResult>(`/api/workshops/${workshop.id}/skills/import`, { method: 'POST', body: form });
      await reload();
      const fresh = r.imported.filter((i) => !i.unchanged);
      const same = r.imported.filter((i) => i.unchanged);
      const left = r.skipped.slice(0, 3).map((s) => s.path.replace(/\/$/, '').split('/').pop()).join(', ');
      notify([
        fresh.length ? t('skills.imported', { count: fresh.length, names: fresh.map((i) => i.title).join(', ') }) : '',
        same.length ? t('skills.importUnchanged', { names: same.map((i) => i.title).join(', ') }) : '',
        r.skipped.length ? t('skills.importSkipped', { count: r.skipped.length, paths: r.skipped.length > 3 ? `${left}, …` : left }) : '',
      ].filter(Boolean).join(' '));
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setImporting(false); if (picker.current) picker.current.value = ''; }
  };
  return (
    <>
      <input ref={picker} type="file" accept=".zip,.md" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <Button size="sm" variant="ghost" busy={importing} icon={<Upload className="size-3.5" />} title={t('skills.importHint')} onClick={() => picker.current?.click()}>{t('skills.import')}</Button>
    </>
  );
}

/**
 * The workshop's Skills tab: the planned skills, each with its package once created, and packages whose plan is gone, beside the one
 * chosen; describing a skill of the person's own; and importing skills built in Cowork.
 */
export function SkillsTab() {
  const { workshop, jobs, active, openTab } = useWorkshop();
  const { t } = useT();
  const [selected, setSelected] = useState<string | null>(null);
  const [custom, setCustom] = useState(false);
  const dirty = useRef(false);
  const watching = useRef(new Set<string>());
  const forged = useMemo(() => forgedBySuggestion(workshop.suggestions, workshop.skills), [workshop.suggestions, workshop.skills]);
  // Planned skills first, each with its package once created; then packages whose plan is gone.
  const items = useMemo<Item[]>(() => {
    const linked = new Set([...forged.values()].map((k) => k.id));
    return [
      ...workshop.suggestions.map((s) => ({ key: s.id, suggestion: s, skill: forged.get(s.id) })),
      ...workshop.skills.filter((k) => !linked.has(k.id)).map((k) => ({ key: k.id, skill: k })),
    ];
  }, [workshop.suggestions, workshop.skills, forged]);
  useEffect(() => {
    if (selected && items.some((i) => i.key === selected)) return;
    setSelected(items.find((i) => i.skill)?.key ?? items[0]?.key ?? null);
  }, [items, selected]);
  const item = items.find((i) => i.key === selected);
  // A create seen running here opens its skill when it is done, unless the person is editing or refining another one.
  useEffect(() => {
    for (const j of jobs) {
      if (j.kind !== 'forge' || !j.target) continue;
      if (j.status === 'running' || j.status === 'queued') { watching.current.add(j.id); continue; }
      if (!watching.current.has(j.id)) continue;
      const made = forged.get(j.target);
      if (j.status === 'failed') watching.current.delete(j.id);
      else if (made && made.updatedAt >= j.startedAt) {
        watching.current.delete(j.id);
        if (!dirty.current) setSelected(j.target);
      }
    }
  }, [jobs, forged]);
  const created = workshop.skills.length;
  const alternative = !workshop.suggestions.length && !designStale(workshop) && workshop.qualification;
  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="flex max-h-[45%] w-full shrink-0 flex-col border-b border-line md:max-h-none md:w-[min(400px,40%)] md:border-b-0 md:border-e">
        <div className="space-y-3 overflow-auto p-3 scroll-thin sm:p-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold">{t('skills.title')}</h2>
              <div className="flex flex-wrap items-center gap-1">
                <ImportFromCowork />
                <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setCustom(!custom)}>{t('skills.describe')}</Button>
              </div>
            </div>
            <p className="mt-1 text-[13px] leading-snug text-muted">{t('skills.hint')}</p>
            {active > 0 && <p className="mt-1 text-[11.5px] text-muted" title={t('skills.runningHint')}>{t('skills.running', { count: active, max: MAX_PARALLEL })}</p>}
          </div>
          {custom && <DescribeOwn onStarted={(target) => { setCustom(false); if (target) setSelected(target); }} />}
          {items.length === 0 && !custom && !alternative && (
            <div className="space-y-2 rounded-xl bg-canvas p-3 text-[13px] text-muted">
              <p>{t('skills.afterAnalyse')}</p>
              {!workshop.analysedAt && openTab && <Button size="sm" onClick={() => openTab('evidence')}>{t('tools.goEvidence')}</Button>}
            </div>
          )}
          <div className="space-y-1.5">
            {items.map((i) => <SkillRow key={i.key} item={i} selected={i.key === selected} onSelect={() => setSelected(i.key)} />)}
          </div>
        </div>
        <div className="mt-auto space-y-1.5 border-t border-line bg-white/60 p-3 sm:p-4">
          <Button variant="primary" className="w-full" icon={<Download className="size-4" />} disabled={!created} onClick={() => openTab?.('downloads')}>{t('skills.downloadPlugin')}</Button>
          <p className="text-[12px] leading-snug text-muted">{created ? t('skills.downloadHint') : t('skills.downloadFirst')}</p>
        </div>
      </aside>
      {alternative ? <section className="intro min-w-0 flex-1 overflow-auto p-6">
        <Card className="mx-auto mt-5 max-w-3xl space-y-4 p-6">
          <h2 className="text-2xl font-semibold">{t('field.fit')}</h2>
          <Badge tone="blue">{alternative.route === 'chat' ? 'Copilot Chat' : alternative.route === 'clarify' ? t('diagnosis.question') : t(`skills.routing.${alternative.route}`)}</Badge>
          <p dir="auto">{alternative.reason}</p>
          <p className="eyebrow">{t('home.nextStep')}</p>
          <p dir="auto" className="select-text rounded-xl bg-wash p-4">{alternative.next}</p>
          <Button onClick={() => openTab?.('evidence')}>{t('tools.goEvidence')}</Button>
        </Card>
      </section> : item?.skill ? <SkillView key={item.skill.id} skill={item.skill} suggestion={item.suggestion} dirty={dirty} />
        : item?.suggestion ? <PlanView key={item.suggestion.id} s={item.suggestion} onPlanned={setSelected} />
          : <div className="flex-1"><Empty icon={<Sparkles className="size-8 text-brand" />} title={t('skills.noneForged')} /></div>}
    </div>
  );
}
