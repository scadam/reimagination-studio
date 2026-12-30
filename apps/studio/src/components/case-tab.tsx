'use client';

import { ArrowRight, ChevronDown, Equal, Info, Minus, Pencil, Plus, ShieldCheck, Sparkles, Star, Trash2, TrendingDown, TrendingUp, Undo2 } from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  annualBalance, BUILD_MONTHS, blankCase, type CaseResult, compute, CONSTRAINTS, defaultApp, figurePaths, type FigurePath, getFigure, GOALS, impliedTarget, INDICATORS, inputNumber, KINDS, LEVELS, needsTerms, normaliseCase, type OutcomeResult, parseNumber, setFigure, sizable, TEST_MONTHS, UNITS,
} from '@/lib/case';
import {
  budgetLines, capacityLine, capitalise, cash, cashAudit, cashOpen, cashRange, changeLine, chartData, complexityKey, constraintKey, costLines, count, creditRange, type Fmt, figureLabel, figureText, goalKey, hours, indicatorKey, kindKey, kpi, type Line,
  lineText, moneyAYear, moneyGaps, movement, outcomeLine, paybackText, percent, pillars, profileKey, profileLine, returnLines, riskTerm, sizeText, unitsText, verdictLine, verdictText,
} from '@/lib/case/explain';
import { againstTarget, computeRollout, nextWave, rolloutFor, type RolloutMilestone, type TargetFit } from '@/lib/case/rollout';
import { technologyOf } from '@/lib/case/technology';
import type { Key } from '@/lib/i18n/translate';
import type { Basis, Case, ComplexityLevel, Goal, Indicator, Labelled, Outcome, OutcomeUnit, Rollout, RolloutWave, SkillSuggestion } from '@/lib/model';
import type { AccountPosition } from '@/lib/position';
import { monthPlus, usd } from '@/lib/position/format';
import { api } from './api';
import { CostChart, CostLegend, RolloutChart } from './cost-chart';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { parseHours } from './parse-hours';
import { usePresenter } from './presenter';
import { Badge, Button, Card, cx, Empty, InlineEdit } from './ui';
import { useWorkshop, type JobView } from './workshop-state';

const basisDot: Record<Basis, string> = { evidence: 'bg-[#16A34A]', research: 'bg-[#116475]', assumption: 'bg-amber-400', input: 'bg-brand' };
const basisLabel: Record<Basis, Key> = { evidence: 'case.basis.evidence', research: 'case.basis.research', assumption: 'case.basis.assumption', input: 'case.basis.input' };
const kindStyle = { cash: 'bg-[#E7F6EC] text-[#1A7F37]', value: 'bg-brand-soft text-brand-dark', kpi: 'bg-slate-100 text-muted' } as const;
const goalStyle: Record<Goal, string> = { revenue: 'bg-[#E7F6EC] text-[#1A7F37]', cost: 'bg-brand-soft text-eyebrow', risk: 'bg-[#FFF3DC] text-[#8A5A00]' };
const goalIcon = { revenue: TrendingUp, cost: TrendingDown, risk: ShieldCheck } as const;
const indicatorStyle: Record<Indicator, string> = { lagging: 'bg-[#EEF0F4] text-muted', leading: 'bg-brand-soft text-brand-dark' };
const levelStyle = { low: 'bg-[#E7F6EC] text-[#1A7F37]', medium: 'bg-[#FFF3DC] text-[#8A5A00]', high: 'bg-[#FDECEC] text-[#B42318]' } as const;
const constraintTone = { capacity: 'blue', budget: 'peach', none: 'gray' } as const;
const unitKey: Record<OutcomeUnit, Key> = { '%': 'case.unit.percent', number: 'case.unit.number', days: 'case.unit.days', hours: 'case.unit.hours', minutes: 'case.unit.minutes', money: 'case.unit.money' };
const label = 'text-[11px] font-semibold uppercase tracking-[0.12em] text-eyebrow';
const VALUE_MAP = 'lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,0.9fr)]';
const usageInputs: FigurePath[] = ['work.people', 'work.perMonth', 'cost.runsPerItem', 'cost.run.low', 'cost.run.high', 'cost.pricePerCredit'];

const ADDRESS = /(https?:\/\/[^\s<>"'`)\]]*[^\s<>"'`)\].,;:!?])/g;
/** Text that may carry web addresses (a source the research found): each is a link that opens in a new tab. */
function Linked({ text }: { text: string }) {
  return (
    <>
      {text.split(ADDRESS).map((part, i) => {
        if (i % 2 === 0) return part;
        let shown = part;
        try { const u = new URL(part); shown = `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`; } catch { /* shown as written */ }
        return <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="break-all text-brand underline decoration-dotted underline-offset-2">{shown.length > 48 ? `${shown.slice(0, 47)}…` : shown}</a>;
      })}
    </>
  );
}

type SetFigure = (path: FigurePath, value: number | null) => void;

/** A number in the case: shows where it comes from, and can be typed over (it then becomes the person's own). */
function Num({ c, path, text, onSet, strong }: { c: Case; path: FigurePath; text: string; onSet: SetFigure; strong?: boolean }) {
  const { t, locale } = useT();
  const { hide, notify } = useWorkshop();
  const name = hide(figureLabel(c, path, { t, locale, currency: c.currency }));
  const fig = getFigure(c, path);
  const [draft, setDraft] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const outcome = path.startsWith('outcome.') ? c.outcomes.find((o) => o.id === path.split('.')[1]) : undefined;
  const isHours = path === 'work.hoursToday' || path === 'work.hoursWithAgent' || (outcome?.unit === 'hours' && /\.(baseline|target)$/.test(path));
  const v = fig?.value ?? null;
  const shown: 'min' | 'h' = v !== null && v < 1 ? 'min' : 'h';
  const start = () => setDraft(v === null ? '' : isHours ? (shown === 'min' ? `${Math.round(v * 60)} min` : `${inputNumber(v, locale)} h`) : inputNumber(v, locale));
  const commit = () => {
    if (draft === null) return;
    const typed = draft.trim();
    setDraft(null);
    const next = typed === '' ? null : isHours ? parseHours(typed, locale, shown) : parseNumber(typed, locale);
    if (typed !== '' && next === null) { notify(t('case.invalidNumber'), 'error'); return; }
    if (next !== v) onSet(path, next);
  };
  const basis = fig?.basis ?? 'assumption';
  const tip = hide([t(basisLabel[basis]), fig?.quote && `“${fig.quote}”`, fig?.source].filter(Boolean).join('\n'));
  if (draft !== null) {
    return (
      <input autoFocus value={draft} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)} onBlur={commit} aria-label={name}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return;
          if (e.key === 'Enter') e.currentTarget.blur();
          else setDraft(null);
          requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
        }}
        className="h-8 w-24 max-w-full rounded-md border border-brand bg-white px-1.5 text-end text-sm tabular-nums outline-none ring-3 ring-brand/15" />
    );
  }
  return (
    <button ref={trigger} type="button" onClick={start} title={`${tip}\n${t('case.editHint')}`} aria-label={`${name}: ${text}`} aria-description={tip}
      className={cx('group/num relative inline-flex max-w-full items-center gap-1 rounded-md tabular-nums transition hover:bg-brand-soft',
        strong ? 'min-h-8 border border-line bg-white px-2 font-semibold text-brand-dark hover:border-brand' : 'px-1 underline decoration-edge decoration-dotted underline-offset-4 hover:decoration-brand')}>
      <span className={cx('size-1.5 shrink-0 rounded-full', basisDot[basis])} /><bdi>{text}</bdi>
      <Pencil className="pointer-events-none absolute -end-1.5 -top-1.5 size-3.5 rounded-full bg-white p-0.5 text-brand opacity-0 shadow-sm transition group-hover/num:opacity-100" />
    </button>
  );
}

function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/more" onToggle={(e) => {
      if (e.target === e.currentTarget && e.currentTarget.open) e.currentTarget.firstElementChild?.scrollIntoView({ block: 'nearest' });
    }}>
      <summary className="surface flex scroll-mb-[min(44vh,20rem)] items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold hover:border-brand">
        {title}<ChevronDown className="size-4 shrink-0 text-brand group-open/more:rotate-180" />
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

/** Click-to-edit text that wraps, for sentences. */
function TextEdit({ value, placeholder, onSave, className }: { value: string; placeholder: string; onSave: (v: string) => void; className?: string }) {
  const { hide } = useWorkshop();
  const [draft, setDraft] = useState<string | null>(null);
  if (hide(value) !== value) return <span className={className}>{hide(value)}</span>;
  if (draft === null) {
    return (
      <button type="button" onClick={() => setDraft(value)} className={cx('w-full text-start decoration-dotted underline-offset-4 hover:underline', !value && 'italic text-muted', className)}>
        {value || placeholder}
      </button>
    );
  }
  const commit = () => { const v = draft.trim(); setDraft(null); if (v !== value) onSave(v); };
  return (
    <textarea autoFocus value={draft} rows={Math.min(5, Math.max(2, Math.ceil(draft.length / 80)))} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } if (e.key === 'Escape') setDraft(null); }}
      className={cx('w-full rounded-lg border border-brand bg-white px-2 py-1 outline-none ring-3 ring-brand/15', className)} />
  );
}

/** A formula as a sentence: every number with its words, the inputs editable, the result in bold. `hideResult` leaves the result to stand apart. */
function Formula({ line, c, onSet, className, hideResult }: { line: Line; c: Case; onSet: SetFigure; className?: string; hideResult?: boolean }) {
  const { hide } = useWorkshop();
  const last = line.terms.length - 1;
  const cut = Boolean(hideResult && line.terms[last]?.result);
  const terms = cut ? line.terms.slice(0, last) : line.terms;
  // A bracket that closed before the result stays with the formula.
  const closing = cut && line.ops[last - 1]?.startsWith(')');
  return (
    <p className={cx('flex flex-wrap items-baseline gap-x-1 gap-y-0.5 text-[13.5px] leading-relaxed text-ink', className)}>
      {terms.map((term, i) => (
        <Fragment key={i}>
          {i > 0 && <span className={cx('text-muted', line.ops[i - 1] === '–' ? '-mx-1' : 'px-0.5')}>{line.ops[i - 1]}</span>}
          <span className={cx('inline-flex flex-wrap items-baseline gap-x-1', term.result && 'font-semibold')}>
            {term.path ? <Num c={c} path={term.path} text={hide(term.text)} onSet={onSet} /> : <span className="tabular-nums">{hide(term.text)}</span>}
            {term.label && <span className="font-normal text-muted">{hide(term.label)}</span>}
            {closing && i === terms.length - 1 && <span className="-ms-1 font-normal text-muted">)</span>}
          </span>
        </Fragment>
      ))}
    </p>
  );
}

/** An expanded KPI's settings. */
function Cell({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <p className={cx(label, 'mb-1')}>{title}</p>
      {children}
    </div>
  );
}

const chip = 'h-6 cursor-pointer rounded-full border-0 px-2 text-[11.5px] font-medium outline-none';
const unsetChip = 'border border-dashed border-line bg-transparent text-muted';

/** The goal of an outcome as a chip that is also its picker. */
function GoalPicker({ goal, onChange, className }: { goal?: Goal; onChange: (goal: Goal) => void; className?: string }) {
  const { t } = useT();
  const Icon = goal ? goalIcon[goal] : null;
  return (
    <span className={cx('inline-flex h-7 max-w-full items-center rounded-full ps-2 text-[12.5px] font-medium', goal ? goalStyle[goal] : unsetChip, className)}>
      {Icon && <Icon className="size-3.5 shrink-0" />}
      <select value={goal ?? ''} onChange={(e) => e.target.value && onChange(e.target.value as Goal)} aria-label={t('case.goalLabel')}
        className="h-7 min-w-0 cursor-pointer rounded-full bg-transparent ps-1 pe-1 outline-none">
        {!goal && <option value="">{t('case.goal.none')}</option>}
        {GOALS.map((g) => <option key={g} value={g}>{t(goalKey[g])}</option>)}
      </select>
    </span>
  );
}

function ValueMapRow({ c, o, res, risk, largest, f, skills, job, update, onSet, onWorkOut }: { c: Case; o: Outcome; res: OutcomeResult; risk: number; largest: number; f: Fmt; skills: SkillSuggestion[]; job?: JobView; update: (next: Case) => void; onSet: SetFigure; onWorkOut: (o: Outcome) => void }) {
  const { t, locale } = useT();
  const { hide, notify } = useWorkshop();
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const rowTitle = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) rowTitle.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  const line = outcomeLine(o, res, f, riskTerm(c, risk));
  const gaps = moneyGaps(o);
  const patch = (p: Partial<Outcome>) => update({ ...c, outcomes: c.outcomes.map((x) => (x.id === o.id ? { ...x, ...p } : x)) });
  const lead = () => update({ ...c, outcomes: c.outcomes.map((x) => ({ ...x, headline: x.id === o.id || undefined })) });
  const add = (part: 'scale' | 'worth' | 'atStake') => {
    const words = window.prompt(t(`case.addPrompt.${part}`));
    if (!words?.trim()) return;
    // The number is asked for straight away: a figure with no number is not shown anywhere to type it into. What is at
    // stake may stay in words alone.
    const typed = window.prompt(t(`case.addNumber.${part}`, { words: words.trim(), currency: c.currency }));
    if (typed === null && part !== 'atStake') return;
    const value = typed?.trim() ? parseNumber(typed, locale) : null;
    if (value === null && part !== 'atStake') { notify(t('case.invalidNumber'), 'error'); return; }
    patch({ [part]: { value, basis: 'input', label: words.trim() } satisfies Labelled });
  };
  const p = (part: string) => `outcome.${o.id}.${part}` as FigurePath;
  const skill = skills.find((s) => s.name === o.skill)?.title;
  const change = <>{t('case.today')} <ArrowRight className="size-3.5" aria-hidden /> {t('case.target')}</>;
  const input = (part: 'baseline' | 'target' | 'scale' | 'worth') => (
    <Num c={c} path={p(part)} text={o[part]?.value == null ? t('common.add') : o.unit === 'money' && (part === 'baseline' || part === 'target')
      ? cash(o[part].value, f, false) : figureText(c, p(part), f)} onSet={onSet} strong />
  );
  return (
    <div>
      <div className={cx('grid grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3', VALUE_MAP, o.headline && 'bg-wash')}>
        <button ref={rowTitle} type="button" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)}
          className="col-span-2 flex min-w-0 scroll-mb-[min(44vh,20rem)] items-center gap-2 rounded-lg py-1 text-start hover:text-brand lg:col-span-1">
          <ChevronDown aria-hidden className={cx('size-4 shrink-0 text-brand transition', open && 'rotate-180')} />
          <span className="min-w-0">
            <span className="block font-semibold leading-snug">
              {o.headline && <Star className="me-1 inline size-3.5 fill-current text-brand" aria-label={t('case.headlineOutcome')} />}
              <bdi>{hide(o.name)}</bdi>
            </span>
            {o.skill && <span className="mt-0.5 flex items-center gap-1 text-xs text-eyebrow"><Sparkles className="size-3 shrink-0" /><bdi>{hide(skill || o.skill)}</bdi></span>}
          </span>
        </button>
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <span className={cx(label, 'mb-1 flex items-center gap-1 lg:hidden')}>{change}</span>
          <div className="flex flex-wrap items-center gap-1">
            {input('baseline')}<ArrowRight aria-hidden className="size-4 shrink-0 text-muted" />{input('target')}
          </div>
          {(o.unit === '%' || o.unit === 'number') && res.units !== null && res.delta !== 0 && <p className="mt-1 text-xs text-muted">{unitsText(res, f)}</p>}
        </div>
        {(['scale', 'worth'] as const).map((part) => {
          const applicable = part === 'scale' ? !!o.scale || gaps.includes(part) : o.kind !== 'kpi' && o.unit !== 'money';
          return (
            <div key={part} className={cx('min-w-0', !applicable && 'hidden lg:block')}>
              <span className={cx(label, 'mb-1 block lg:hidden')}>{t(part === 'scale' ? 'case.scaleYear' : 'case.unitWorth')}</span>
              {!applicable ? <span className="text-muted">—</span> : o[part] ? (
                <>
                  {input(part)}
                  {o[part].label && <p dir="auto" className="mt-1 text-xs leading-snug text-muted">{hide(o[part].label)}</p>}
                </>
              ) : <Button size="sm" onClick={() => add(part)}>{t(`case.add.${part}`)}</Button>}
            </div>
          );
        })}
        <div className="min-w-0 lg:text-end">
          {res.money === null ? (
            o.kind === 'kpi' ? <Badge>{t('case.kind.kpi')}</Badge> : <span className="text-sm font-medium text-amber-800">{t('case.missing')}</span>
          ) : (
            <>
              <span className={cx(label, 'mb-1 block lg:hidden')}>{t('case.benefitYear')}</span>
              <bdi className={cx('text-lg font-semibold tabular-nums', res.money < 0 ? 'text-red-800' : 'text-green-800')}>{cash(res.money, f, false)}</bdi>
              <div className="my-1 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                <div className={cx('h-full rounded-full', res.money < 0 ? 'bg-red-700' : 'bg-brand')} style={{ width: `${largest ? Math.abs(res.money) / largest * 100 : 0}%` }} />
              </div>
              <span className="text-xs text-muted">{t(kindKey[o.kind])}</span>
            </>
          )}
        </div>
      </div>
      <div id={detailsId} hidden={!open}>
        {open && <div className="grid gap-4 border-t border-line bg-canvas p-4 lg:grid-cols-3">
          <div className="space-y-3">
            <Cell title={t('case.col.goal')}><GoalPicker goal={o.goal} onChange={(goal) => patch({ goal })} /></Cell>
            <Cell title={t('case.col.strategy')}>
              <TextEdit value={o.strategy ?? ''} placeholder={t('case.strategyPlaceholder')} onSave={(v) => patch({ strategy: v })} className="text-[13.5px] italic leading-snug" />
            </Cell>
            <Cell title={t('case.col.tactic')} className="space-y-1.5">
              <TextEdit value={o.link} placeholder={t('case.linkPlaceholder')} onSave={(v) => patch({ link: v })} className="text-[13.5px] leading-relaxed" />
              {(skills.length > 0 || o.skill) && (
                <span className="inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-brand-soft ps-2 text-[12px] font-medium text-brand-dark">
                  <Sparkles className="size-3 shrink-0" />
                  <select value={o.skill ?? ''} onChange={(e) => patch({ skill: e.target.value || undefined })} aria-label={t('case.skillLabel')}
                    title={hide(skill ?? o.skill ?? t('case.skill.none'))}
                    className="h-6 min-w-0 max-w-[14rem] cursor-pointer truncate rounded-full bg-transparent ps-0.5 pe-1 outline-none">
                    <option value="">{t('case.skill.none')}</option>
                    {!skill && o.skill && <option value={o.skill}>{hide(o.skill)}</option>}
                    {skills.map((s) => <option key={s.id} value={s.name}>{hide(s.title)}</option>)}
                  </select>
                </span>
              )}
            </Cell>
          </div>
          <Cell title={t('case.col.kpi')}>
            <div className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-1.5">
              <button type="button" onClick={lead} disabled={o.headline} aria-label={o.headline ? t('case.headlineOutcome') : t('case.makeHeadline')} title={o.headline ? t('case.headlineOutcome') : t('case.makeHeadline')}
                className={cx('grid size-7 place-items-center rounded-full transition', o.headline ? 'text-brand' : 'text-edge hover:bg-brand-soft hover:text-brand')}>
                <Star className={cx('size-4', o.headline && 'fill-current')} />
              </button>
              <div className="min-w-0 space-y-1">
                <TextEdit value={o.name} placeholder={t('case.col.kpi')} onSave={(v) => v && patch({ name: v })} className="text-[14.5px] font-semibold text-ink" />
                <TextEdit value={o.measure} placeholder={t('case.measurePlaceholder')} onSave={(v) => patch({ measure: v })} className="text-[13px] leading-snug text-muted" />
                <WhyItMoves c={c} o={o} f={f} job={job} patch={patch} onSet={onSet} onWorkOut={onWorkOut} />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <select value={o.indicator ?? ''} onChange={(e) => e.target.value && patch({ indicator: e.target.value as Indicator })} aria-label={t('case.indicatorLabel')}
                    title={o.indicator ? t(`case.indicator.${o.indicator}Hint`) : undefined} className={cx(chip, o.indicator ? indicatorStyle[o.indicator] : unsetChip)}>
                    {!o.indicator && <option value="">{t('case.indicator.none')}</option>}
                    {INDICATORS.map((k) => <option key={k} value={k}>{t(indicatorKey[k])}</option>)}
                  </select>
                  {o.owner && <span className="text-[12.5px] text-muted">{hide(o.owner)}</span>}
                  <span className="flex flex-wrap items-center gap-1">
                    <select value={o.unit} onChange={(e) => patch({ unit: e.target.value as OutcomeUnit })} aria-label={t('case.unitLabel')} className="h-6 rounded-md border border-line bg-white px-1 text-[11.5px] text-muted">
                      {UNITS.map((u) => <option key={u} value={u}>{t(unitKey[u])}</option>)}
                    </select>
                    <select value={o.better} onChange={(e) => patch({ better: e.target.value as Outcome['better'] })} aria-label={t('case.betterLabel')} className="h-6 rounded-md border border-line bg-white px-1 text-[11.5px] text-muted">
                      <option value="up">{t('case.better.up')}</option>
                      <option value="down">{t('case.better.down')}</option>
                    </select>
                  </span>
                </div>
              </div>
            </div>
          </Cell>
          <Cell title={t('case.col.benefit')} className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <select value={o.kind} onChange={(e) => patch({ kind: e.target.value as Outcome['kind'] })} aria-label={t('case.kindLabel')} title={t(`case.kindHint.${o.kind}`)}
                className={cx(chip, kindStyle[o.kind])}>
                {KINDS.map((k) => <option key={k} value={k}>{t(kindKey[k])}</option>)}
              </select>
              {res.money !== null && <span className={cx('text-[17px] font-semibold leading-tight tabular-nums', res.money >= 0 ? 'text-[#1A7F37]' : 'text-[#B42318]')}>{moneyAYear(res.money, f)}</span>}
            </div>
            {line && <Formula line={line} c={c} onSet={onSet} hideResult={res.money !== null} className="text-[13px]" />}
            {o.kind === 'kpi' && (
              <div className="space-y-1">
                <p className="text-[12.5px] leading-snug text-muted">{o.noMoney ? t('case.noMoneyWhy', { reason: hide(o.noMoney) }) : t('case.noMoney')}</p>
                {!job && <Button size="sm" variant="ghost" icon={<Sparkles className="size-3.5" />} title={t('case.cash.findHint')} onClick={() => onWorkOut(o)}>{t('case.cash.rowFind')}</Button>}
              </div>
            )}
            {gaps.length > 0 && (
              <div role="note" className="space-y-1.5 rounded-lg border border-amber-200 bg-[#FFF8EC] px-2.5 py-2 text-[12.5px] leading-snug text-[#7A4B00]">
                <p>{t('case.needs.hint')}</p>
                {job ? <JobLine job={job} /> : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="primary" icon={<Sparkles className="size-3.5" />} title={t('case.needs.assistHint')} onClick={() => onWorkOut(o)}>{t('case.needs.assist')}</Button>
                    {gaps.includes('scale') && <Button size="sm" variant="ghost" onClick={() => add('scale')}>{t('case.add.scale')}</Button>}
                    {gaps.includes('worth') && <Button size="sm" variant="ghost" onClick={() => add('worth')}>{t('case.add.worth')}</Button>}
                  </div>
                )}
              </div>
            )}
            {o.atStake && (
              <div className="text-[13px] text-muted">
                <p className="flex flex-wrap items-baseline gap-x-1">
                  <span className="font-medium text-ink">{t('case.atStake')}:</span>
                  <Num c={c} path={p('atStake')} text={figureText(c, p('atStake'), f)} onSet={onSet} />
                  <span className="text-[12px]">· {t('case.atStakeHint')}</span>
                </p>
                <TextEdit value={o.atStake.label} placeholder={t('case.addPrompt.atStake')} className="leading-snug"
                  onSave={(v) => patch({ atStake: v || o.atStake?.value != null ? { ...o.atStake!, label: v, basis: 'input' } : undefined })} />
              </div>
            )}
            <span className="flex flex-wrap items-center gap-1">
              {!o.scale && !gaps.includes('scale') && <Button size="sm" variant="ghost" onClick={() => add('scale')}>{t('case.add.scale')}</Button>}
              {!o.worth && o.kind !== 'kpi' && o.unit !== 'money' && !gaps.includes('worth') && <Button size="sm" variant="ghost" onClick={() => add('worth')}>{t('case.add.worth')}</Button>}
              {!o.atStake && <Button size="sm" variant="ghost" onClick={() => add('atStake')}>{t('case.add.atStake')}</Button>}
              <button type="button" onClick={() => update({ ...c, outcomes: c.outcomes.filter((x) => x.id !== o.id) })} className="rounded p-1 text-muted hover:text-red-700" aria-label={t('common.remove')}>
                <Trash2 className="size-3.5" />
              </button>
            </span>
          </Cell>
        </div>}
      </div>
    </div>
  );
}

/**
 * Why the KPI moves and how far: the chain from the process problem to the KPI, in the person's words, and the sizing it rests
 * on (share of the shortfall × effect of the redesign), each driver a figure that can be typed over.
 */
function WhyItMoves({ c, o, f, job, patch, onSet, onWorkOut }: { c: Case; o: Outcome; f: Fmt; job?: JobView; patch: (p: Partial<Outcome>) => void; onSet: SetFigure; onWorkOut: (o: Outcome) => void }) {
  const { t } = useT();
  const line = changeLine(o, f);
  const implied = impliedTarget(o);
  const unsized = !o.mine && o.target.basis !== 'input' && (!o.why?.trim() || (sizable(o) && (o.share?.value == null || o.effect?.value == null)));
  return (
    <div className="mt-1 space-y-1 rounded-lg bg-wash px-2 py-1.5">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-brand">{t('case.change.title')}</p>
      <TextEdit value={o.why ?? ''} placeholder={t('case.change.placeholder')} onSave={(v) => patch({ why: v || undefined })} className="text-[12.5px] leading-snug" />
      {line && <Formula line={line} c={c} onSet={onSet} className="text-[12.5px]" />}
      {o.target.basis === 'input' && implied !== null && implied !== o.target.value && (
        <p className="text-[12px] leading-snug text-muted">{t('case.change.manual', { target: kpi(implied, o.unit, f) })}</p>
      )}
      {unsized && !job && (
        <Button size="sm" variant="ghost" icon={<Sparkles className="size-3.5" />} title={t('case.change.sizeHint')} onClick={() => onWorkOut(o)}>{t('case.change.size')}</Button>
      )}
    </div>
  );
}

function Stat({ title, value, sub, tone, inline }: { title: string; value: string; sub?: ReactNode; tone?: 'good' | 'brand' | 'bad'; inline?: boolean }) {
  return (
    <div className={cx('min-w-0', inline && 'max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-2')}>
      <p className="text-[12px] leading-snug text-muted">{title}</p>
      <p className={cx('mt-0.5 text-lg font-semibold leading-tight tracking-tight tabular-nums sm:text-[22px]', tone === 'good' && 'text-[#1A7F37]', tone === 'bad' && 'text-red-800', tone === 'brand' && 'text-brand-dark')}><bdi>{value}</bdi></p>
      {sub && <p className="col-span-2 mt-0.5 text-[12px] leading-snug text-muted">{sub}</p>}
    </div>
  );
}

/** A tile of the return: a figure with what it is and how it reads. */
function Tile({ title, value, sub, tone }: { title: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="min-w-0 rounded-xl bg-canvas px-3 py-2.5">
      <p className="text-[12px] leading-snug text-muted">{title}</p>
      <p className={cx('mt-0.5 text-[24px] font-semibold leading-tight tracking-tight tabular-nums', tone === 'good' && 'text-[#1A7F37]', tone === 'bad' && 'text-[#B42318]')}>{value}</p>
      {sub && <p className="mt-0.5 text-[12px] leading-snug text-muted">{sub}</p>}
    </div>
  );
}

/** Change only the value per unit of the largest positive driver, never the saved workshop. */
function Sensitivity({ c, r, f }: { c: Case; r: CaseResult; f: Fmt }) {
  const { t, f: fmt } = useT();
  const { hide } = useWorkshop();
  const [reduction, setReduction] = useState(0);
  const [id, setId] = useState('');
  const drivers = r.outcomes.filter((v) => (v.money ?? 0) > 0 && c.outcomes.some((o) => o.id === v.id && o.unit !== 'money' && (o.worth?.value ?? 0) > 0))
    .sort((a, b) => (b.money ?? 0) - (a.money ?? 0));
  const driver = c.outcomes.find((o) => o.id === (drivers.find((v) => v.id === id) ?? drivers[0])?.id);
  if (!r.ret || !driver?.worth?.value) return null;
  const worth = driver.worth.value * (100 - reduction) / 100;
  const test = compute({ ...c, outcomes: c.outcomes.map((o) => o === driver && o.worth ? { ...o, worth: { ...o.worth, value: worth } } : o) });
  const net = test.money - r.ret.cost.high;
  return (
    <Card className="grid items-start gap-4 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
      <div className="min-w-0 space-y-2">
        <h3 className="text-lg font-semibold">{t('field.sensitivity')}</h3>
        {drivers.length > 1 ? <select className="w-full rounded-lg border border-edge px-2 py-1.5 text-sm" value={driver.id} aria-label={t('case.col.kpi')} onChange={(e) => { setId(e.target.value); setReduction(0); }}>
          {drivers.map((v) => <option key={v.id} value={v.id}>{hide(c.outcomes.find((o) => o.id === v.id)!.name)}</option>)}
        </select> : <p className="text-sm font-medium">{hide(driver.name)}</p>}
        <details className="text-sm text-body">
          <summary className="text-eyebrow">{t('case.source')} · {t(basisLabel[driver.worth.basis])}</summary>
          <p>{hide(driver.worth.label)}</p>
          {driver.worth.source && <Linked text={hide(driver.worth.source)} />}
        </details>
      </div>
      <div className="space-y-2 rounded-xl bg-wash p-4">
        <label className="block text-sm font-medium">{t('field.lower', { pct: percent(reduction / 100, f) })}
          <input type="range" min="0" max="100" step="1" value={reduction} onChange={(e) => setReduction(Number(e.target.value))} className="mt-2 block w-full" />
        </label>
        <button className="text-sm font-medium text-eyebrow hover:underline" onClick={() => setReduction(0)}>{t('field.reset')}</button>
      </div>
      <div aria-live="polite" className="space-y-1 text-sm text-muted">
        <p>{t('case.unitWorth')}: {fmt.money(worth, f.currency, 2)}</p>
        <p>{t('case.return.netLine')}</p>
        <p className={cx('text-2xl font-semibold tabular-nums', net < 0 ? 'text-red-800' : 'text-brand-dark')}>{cash(net, f, false)}</p>
      </div>
    </Card>
  );
}

/** A labelled line of the headline card: the title on the left, what it holds on the right. */
function FrameRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-3 gap-y-1 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
      <p className={cx(label, 'pt-1.5')}>{title}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The goal as a chip with the money it brings after the risk adjustment; a goal with no money is KPI only, and without `money` it is the goal alone. */
function GoalChip({ goal, money, f }: { goal: Goal; money?: number; f: Fmt }) {
  const Icon = goalIcon[goal];
  const paid = money === undefined || money !== 0;
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12.5px] font-medium', paid ? goalStyle[goal] : 'bg-slate-100 text-muted')}>
      <Icon className="size-3.5 shrink-0" />{f.t(goalKey[goal])}
      {money !== undefined && <span className={paid ? 'font-semibold' : undefined}>{paid ? cash(money, f) : `· ${f.t('case.kind.kpi')}`}</span>}
    </span>
  );
}

const WORKING_KEY = 'studio.case.working';
const monthYear = (locale: string) => new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthOf = (ym: string) => new Date(`${ym.slice(0, 7)}-01T00:00:00Z`);
const field = 'h-8 rounded-md border border-line bg-white px-2 text-[13.5px] outline-none focus:border-brand focus:ring-3 focus:ring-brand/15';

/** A box for text or a whole number, saved on Enter or on leaving it (a number within its bounds); Escape puts it back. */
function Field({ value, label, onCommit, min, max, className }: { value: string | number; label: string; onCommit: (v: string | number) => void; min?: number; max?: number; className?: string }) {
  const { locale } = useT();
  const numeric = typeof value === 'number';
  const shown = numeric ? inputNumber(value, locale) : value;
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const commit = () => {
    const typed = draft;
    setDraft(null);
    if (cancelled.current || typed === null) { cancelled.current = false; return; }
    if (!numeric) { if (typed.trim() && typed.trim() !== value) onCommit(typed.trim()); return; }
    const n = parseNumber(typed, locale);
    if (n === null) return;
    const v = Math.min(max ?? Infinity, Math.max(min ?? 0, Math.round(n)));
    if (v !== value) onCommit(v);
  };
  return (
    <input value={draft ?? shown} aria-label={label} inputMode={numeric ? 'numeric' : undefined} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); } }}
      className={cx(field, numeric && 'text-end tabular-nums', className)} />
  );
}

/** The milestones of a rollout: each wave going live, with its date, its people and what it adds a month at full use. */
export function MilestoneList({ milestones, f }: { milestones: RolloutMilestone[]; f: Fmt }) {
  const month = monthYear(f.locale);
  return (
    <ol className="divide-y divide-line">
      {milestones.map((m) => (
        <li key={m.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5 text-[13.5px]">
          <span className="font-semibold">{f.t('case.milestone.live', { wave: m.name })}</span>
          <span className="text-muted">{month.format(monthOf(m.due))}</span>
          <span className="text-muted">{f.t('case.rollout.people', { count: m.users })}</span>
          <span className="ms-auto tabular-nums">{f.t('case.creditsAMonth', { n: creditRange(m.credits, f) })} · {f.t('case.aMonthOf', { amount: cashRange(m.cost, f) })}</span>
        </li>
      ))}
    </ol>
  );
}

/** The milestones against the account's target and gap, in US dollars as the account's figures are. For the seller only. */
export function TargetFitNote({ fit, f }: { fit: TargetFit; f: Fmt }) {
  const year = fit.year ?? '';
  const dollars = (v: number) => usd(Math.round(v));
  return (
    <div className="mt-2 space-y-0.5 rounded-xl border border-dashed border-line bg-canvas px-3 py-2 text-[13px] leading-snug">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge tone="gray">{f.t('workshop.fileInternal')}</Badge>
        {fit.target !== undefined && fit.gap !== undefined && <span>{f.t('case.milestone.target', { year, target: dollars(fit.target), gap: dollars(fit.gap) })}</span>}
      </p>
      <p>
        {f.t('case.milestone.monthly', { amount: dollars(fit.monthly) })}{' '}
        {year && (fit.share !== undefined
          ? f.t('case.milestone.inYear', { amount: dollars(fit.inYear), year, share: percent(fit.share, f, fit.share < 0.1 ? 1 : 0) })
          : f.t('case.milestone.inYearNoGap', { amount: dollars(fit.inYear), year }))}
      </p>
    </div>
  );
}

function UsageInputs({ c, f, onSet, paths = usageInputs }: { c: Case; f: Fmt; onSet: SetFigure; paths?: FigurePath[] }) {
  const { hide } = useWorkshop();
  return (
    <div className="flex flex-wrap gap-2">
      {paths.map((path) => (
        <div key={path} className="min-w-0 flex-1 basis-32 rounded-xl bg-wash px-3 py-2">
          <p className="mb-1 text-xs text-muted">{hide(figureLabel(c, path, f))}</p>
          <Num c={c} path={path} text={getFigure(c, path)?.value == null ? f.t('common.add') : figureText(c, path, f)} onSet={onSet} strong />
        </div>
      ))}
    </div>
  );
}

/**
 * The rollout: the finished skill going to more people in waves over 24 months, filled in from the case so that a person only changes
 * the numbers (saved with the case at the first change, or on Confirm); the month-by-month chart, the totals, a milestone for each wave
 * and, with the account's position, the milestones against its target.
 */
function RolloutCard({ c, f, update, onSet, position }: { c: Case; f: Fmt; update: (next: Case) => void; onSet: SetFigure; position?: AccountPosition }) {
  const { t, locale } = useT();
  const { hide } = useWorkshop();
  const { rollout, filled } = useMemo(() => rolloutFor(c, t), [c, t]);
  const result = useMemo(() => computeRollout(c, rollout), [c, rollout]);
  if (!result) {
    const missing = usageInputs.filter((path) => path !== 'cost.pricePerCredit' && (getFigure(c, path)?.value == null || (path === 'work.people' && (c.work.people.value ?? 0) <= 0)));
    return (
      <Card className="space-y-2 p-4 sm:p-5">
        <h3 className="eyebrow">{t('case.rollout.title')}</h3>
        <p className="text-sm text-body">{t('case.rollout.needsPeople')}</p>
        <div className="max-w-lg"><UsageInputs c={c} f={f} onSet={onSet} paths={missing} /></div>
      </Card>
    );
  }
  const fit = result && position ? againstTarget(result, position) : undefined;
  const month = monthYear(locale);
  const save = (next: Rollout) => update({ ...c, rollout: next });
  const wave = (id: string, p: Partial<RolloutWave>) => save({ ...rollout, waves: rollout.waves.map((w) => (w.id === id ? { ...w, ...p } : w)) });
  const added = nextWave(rollout, c, t);
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const firstMonths = [...new Set([rollout.start, ...Array.from({ length: 25 }, (_, i) => monthPlus(thisMonth, i))])].sort();
  // Each heading names its own alignment: two in one class list would depend on the order Tailwind writes them in.
  const th = 'pb-1 pe-2 text-[11.5px] font-medium uppercase tracking-wide text-muted';
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-72">
          <h3 className="eyebrow">{t('case.rollout.title')}</h3>
          <p className="mt-0.5 text-[13px] text-muted">{t('case.rollout.sub')}</p>
        </div>
        {filled && <Button size="sm" onClick={() => save(rollout)}>{t('view.confirm')}</Button>}
      </div>
      {filled && <p className="mt-2 text-[12.5px] text-[#7A4B00]">{t('case.rollout.filled')}</p>}
      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="min-w-0 space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr><th className={cx(th, 'text-start')}>{t('case.rollout.name')}</th><th className={cx(th, 'text-end')}>{t('case.people')}</th><th className={cx(th, 'text-start')}>{t('case.rollout.start')}</th><th className="w-8" /></tr>
              </thead>
              <tbody>
                {rollout.waves.map((w) => (
                  <tr key={w.id}>
                    <td className="py-1 pe-2">{hide(w.name) !== w.name ? hide(w.name) : <Field value={w.name} label={t('case.rollout.name')} onCommit={(name) => wave(w.id, { name: String(name) })} className="w-full min-w-[4rem]" />}</td>
                    <td className="py-1 pe-2 text-end">
                      <Field value={w.users} min={0} max={10_000_000} label={`${hide(w.name)}: ${t('case.people')}`} onCommit={(users) => wave(w.id, { users: Number(users) })} className="w-16 sm:w-20" />
                    </td>
                    <td className="py-1 pe-2">
                      <select value={w.start} onChange={(e) => wave(w.id, { start: Number(e.target.value) })} aria-label={`${hide(w.name)}: ${t('case.rollout.start')}`} className={cx(field, 'px-1')}>
                        {Array.from({ length: 24 }, (_, i) => <option key={i} value={i + 1}>{month.format(monthOf(monthPlus(rollout.start, i)))}</option>)}
                      </select>
                    </td>
                    <td className="py-1">
                      <button type="button" onClick={() => save({ ...rollout, waves: rollout.waves.filter((x) => x.id !== w.id) })} aria-label={t('case.rollout.remove', { wave: hide(w.name) })}
                        title={t('case.rollout.remove', { wave: hide(w.name) })} className="rounded p-1.5 text-muted hover:text-red-700"><Trash2 className="size-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
            {added && <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => save({ ...rollout, waves: [...rollout.waves, added] })}>{t('case.rollout.add')}</Button>}
            <label className="flex items-center gap-1.5">
              {t('case.rollout.firstMonth')}
              <select value={rollout.start} onChange={(e) => save({ ...rollout, start: e.target.value })} className={cx(field, 'px-1 text-ink')}>
                {firstMonths.map((m) => <option key={m} value={m}>{month.format(monthOf(m))}</option>)}
              </select>
            </label>
            <span className="flex items-center gap-1.5">
              {t('case.rollout.ramp')}
              <Field value={rollout.ramp} min={0} max={24} label={t('case.rollout.ramp')} onCommit={(ramp) => save({ ...rollout, ramp: Number(ramp) })} className="w-14 text-ink" />
            </span>
          </div>
        </div>
        <div className="order-first min-w-0 lg:order-last">
          <RolloutChart months={result.months} f={f} />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 md:grid-cols-4">
        <Stat title={t('case.rollout.total.users')} value={count(result.totals.users, f)} />
        <Stat title={t('case.rollout.total.credits')} value={creditRange(result.totals.credits, f)} />
        <Stat title={t('case.rollout.total.cost')} value={cashRange(result.totals.cost, f)} />
        <Stat title={t('case.rollout.total.value')} value={cash(result.totals.value, f)} tone={result.totals.value > 0 ? 'good' : undefined} />
      </div>
      {result.milestones.length > 0 && (
        <details className="mt-4">
          <summary className="text-[13px] font-medium text-brand">{t('case.milestone.title')}</summary>
          <MilestoneList milestones={result.milestones.map((m) => ({ ...m, name: hide(m.name) }))} f={f} />
          {fit && <TargetFitNote fit={fit} f={f} />}
        </details>
      )}
      <details className="mt-3">
        <summary className="cursor-pointer text-[13px] font-medium text-brand">{t('case.rollout.each')}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-[13px] tabular-nums">
            <thead>
              <tr>
                {(['case.rollout.month', 'case.people', 'case.rollout.runs', 'case.rollout.credits', 'case.chartCost', 'case.rollout.benefit'] as const).map((k, i) => (
                  <th key={k} className={cx(th, i > 0 ? 'text-end' : 'text-start')}>{t(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {result.months.map((m) => (
                <tr key={m.date}>
                  <td className="py-1 pe-2">{month.format(monthOf(m.date))}</td>
                  <td className="py-1 pe-2 text-end">{count(Math.round(m.users), f)}</td>
                  <td className="py-1 pe-2 text-end">{count(Math.round(m.runs), f)}</td>
                  <td className="py-1 pe-2 text-end">{creditRange(m.credits, f)}</td>
                  <td className="py-1 pe-2 text-end">{cashRange(m.cost, f)}</td>
                  <td className="py-1 text-end">{cash(m.value, f)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}

function Headline({ c, r, f }: { c: Case; r: CaseResult; f: Fmt }) {
  const { t, locale } = f;
  const { workshop, hide } = useWorkshop();
  const lead = r.headline;
  if (!lead) return null;
  const actual = workshop.pilot?.kpis.find((k) => k.name === lead.name)?.actual;
  const paid = r.outcomes.filter((o) => o.money !== null);
  const main = paid.filter((o) => (o.money ?? 0) > 0).sort((a, b) => (b.money ?? 0) - (a.money ?? 0))[0];
  const driver = c.outcomes.find((o) => o.id === main?.id);
  const balance = r.ret ?? annualBalance(r);
  const cost = balance?.cost ?? r.year;
  const stake = !paid.length && r.atStake;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="eyebrow">{t('case.headlineOutcome')}</p>
          {c.team.role && <span className="text-xs text-muted">{hide(c.team.role)}</span>}
        </div>
        <h2 className="mt-1 text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{hide(lead.name)}</h2>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr_1.4fr] gap-2 sm:gap-4">
          <Stat title={t('goal.today')} value={kpi(lead.baseline.value, lead.unit, f)} sub={t(basisLabel[lead.baseline.basis])} />
          <ArrowRight aria-hidden className="mt-6 size-4 text-muted" />
          <Stat title={t('goal.target')} value={kpi(lead.target.value, lead.unit, f)} tone="brand" sub={t(basisLabel[lead.target.basis])} />
          <Stat title={t('pack.col.actual')} value={actual ? hide(actual) : t('pack.verdict.notMeasured')} />
        </div>
      </div>
      <div className="min-w-0 rounded-xl bg-wash px-3 py-3 sm:px-4" aria-live="polite">
        <h3 className="eyebrow">{t('case.yearTeam')}</h3>
        <div className={cx('mt-2 grid gap-2 sm:gap-3', balance ? 'grid-cols-[1rem_minmax(0,1fr)] sm:grid-cols-[1fr_auto_1fr_auto_1fr]' : 'sm:grid-cols-2')}>
          {balance && <span aria-hidden className="sm:hidden" />}
          {stake ? (
            <Stat inline title={t('case.atStake')} value={stake.amount === null ? t('case.stake.notQuantified') : cash(stake.amount, f)}
              sub={hide(capitalise(stake.label, locale))} />
          ) : (
            <Stat inline title={t('case.worthLabel')} value={paid.length ? cash(r.money, f, false) : '—'} tone={r.money < 0 ? 'bad' : undefined}
              sub={paid.length ? r.risk && r.gross > r.money ? t('case.afterRisk', { risk: percent(r.risk, f, 1), gross: cash(r.gross, f) }) : undefined
                : c.outcomes.some((o) => o.kind !== 'kpi') ? t('case.missing') : t('case.noMoney')} />
          )}
          {balance && <Minus className="mt-1.5 size-4 text-muted sm:mt-6" aria-hidden />}
          <Stat inline title={t('case.highCost')} value={cash(cost?.high, f, false)} sub={cost && cashRange(cost, f)} />
          {balance && (
            <>
              <Equal className="mt-1.5 size-4 text-muted sm:mt-6" aria-hidden />
              <Stat inline title={t('case.return.net')} value={cash(balance.net.low, f, false)} tone={balance.net.low < 0 ? 'bad' : 'good'}
                sub={r.ret && `${t('case.return.roi')} ${percent(r.ret.roi.low, f)}`} />
            </>
          )}
        </div>
        {driver && driver.id !== lead.id && <p className="mt-2 text-sm text-brand-dark">{t('case.mainBenefit', { name: hide(driver.name) })} <strong>{movement(driver, f)}</strong></p>}
      </div>
    </div>
  );
}

/** One team's annual case and the separate 24-month rollout. Only the sensitivity test is a preview. */
export function CaseTab() {
  const { t, locale } = useT();
  const { workshop, caseDraft, saveCase, run, busy, reload, notify, hide } = useWorkshop();
  const { presenting } = usePresenter();
  const [instruction, setInstruction] = useState('');
  const [open, setOpen] = useState(false);
  const mapTitle = useRef<HTMLHeadingElement>(null);
  const workingId = useId();
  useEffect(() => { try { setOpen(sessionStorage.getItem(WORKING_KEY) === '1'); } catch { /* storage blocked: closed */ } }, []);
  useEffect(() => { if (open) mapTitle.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  const working = (on: boolean) => { setOpen(on); try { sessionStorage.setItem(WORKING_KEY, on ? '1' : '0'); } catch { /* storage blocked */ } };
  const job = busy('adjust');
  const c = useMemo(() => caseDraft ?? (workshop.case ? normaliseCase(workshop.case, t) : null), [caseDraft, workshop.case, t]);
  const r = useMemo(() => (c ? compute(c) : null), [c]);

  if (!c || !r) {
    return <Empty title={workshop.analysisDepth === 'quick' ? t('case.emptyQuick') : t('case.empty')} action={<Button onClick={() => saveCase(blankCase(t))}>{t('case.startBlank')}</Button>} />;
  }
  const f: Fmt = { t, locale, currency: c.currency };
  const update = (next: Case) => saveCase(normaliseCase(next, t));
  // A typed share or effect hands the target back to the mechanism: the person changed why it moves, so it follows.
  const onSet: SetFigure = (path, value) => {
    const next = setFigure(c, path, { value, basis: 'input' });
    const driver = /^outcome\.(.+)\.(share|effect)$/.exec(path);
    update(driver ? { ...next, outcomes: next.outcomes.map((o) => (o.id === driver[1] && o.target.basis === 'input' ? { ...o, target: { value: o.target.value, basis: 'assumption' as const } } : o)) } : next);
  };
  const lead = r.headline;
  const audit = cashAudit(c);
  const adjust = async () => {
    if (!instruction.trim() || caseDraft || job) return;
    const started = await run({ kind: 'adjust', instruction });
    if (started) setInstruction('');
  };
  // One click, no words: the model researches the evidence and the web for the money behind a KPI (or all of them), and
  // proposes figures, each marked as its own proposal.
  const workOut = (o: Outcome) => void run({ kind: 'find-cash', outcomeId: o.id });
  const addOutcome = () => {
    const name = window.prompt(t('case.outcomePrompt'));
    if (!name?.trim()) return;
    let n = c.outcomes.length + 1;
    while (c.outcomes.some((o) => o.id === `m${n}`)) n++;
    update({ ...c, outcomes: [...c.outcomes, { id: `m${n}`, name: name.trim(), measure: '', unit: '%', better: 'up', baseline: { value: null, basis: 'input' }, target: { value: null, basis: 'input' }, kind: 'kpi', link: '', mine: true }] });
  };
  const largest = Math.max(0, ...r.outcomes.map((o) => Math.abs(o.money ?? 0)));

  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-4 p-3 [overflow-wrap:anywhere] sm:p-5">
      {c.legacy && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-[#FFF8EC] px-4 py-2.5 text-[13.5px] text-[#7A4B00]">
          <Info className="mt-0.5 size-4 shrink-0" />{t('case.legacyNotice')}
        </p>
      )}
      {needsTerms(c) && (
        <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-wash px-4 py-2.5 text-[13.5px] leading-relaxed text-ink">
          <Info className="size-4 shrink-0 text-brand" />
          <p className="min-w-0 flex-1">{t('case.update.notice')}</p>
          {job ? <JobLine job={job} /> : <Button size="sm" variant="primary" icon={<Sparkles className="size-3.5" />} onClick={() => void run({ kind: 'update-terms' })}>{t('case.update.action')}</Button>}
        </div>
      )}

      <Card className="relative overflow-hidden p-4 sm:p-5">
        <span className="bg-brand absolute inset-x-0 top-0 h-[3px]" />
        {lead ? <Headline c={c} r={r} f={f} /> : (
          <div className="flex flex-col items-start gap-3 py-4">
            <p className="text-[14px] text-muted">{t('case.noOutcomes')}</p>
            <Button icon={<Plus className="size-4" />} onClick={addOutcome}>{t('case.addOutcome')}</Button>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button variant="primary" aria-expanded={open} aria-controls={workingId} onClick={() => working(!open)} icon={<ChevronDown className={cx('size-4 transition', open && 'rotate-180')} />}>
            {t('case.working')}
          </Button>
          <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} disabled={!workshop.caseHistory?.length || Boolean(job || caseDraft)}
            onClick={async () => { try { await api(`/api/workshops/${workshop.id}/case`, { method: 'POST' }); await reload(); } catch (e) { notify((e as Error).message, 'error'); } }}>{t('common.undo')}</Button>
          {caseDraft ? <span role="status" className="text-sm text-muted">{t('job.saving')}</span> : job ? <JobLine job={job} /> : !open && cashOpen(audit) && (
            <Button size="sm" icon={<Sparkles className="size-3.5" />} title={t('case.cash.findHint')} onClick={() => void run({ kind: 'find-cash' })}>{t('case.cash.find')}</Button>
          )}
          {r.creditsPerItem && (
            <span className="ms-auto text-sm text-muted">
              {t('seller.credits', { range: creditRange(r.creditsPerItem, f), item: hide(c.work.item) })}
              {r.perItem && <> · <bdi>{cashRange(r.perItem, f)}</bdi></>}
            </span>
          )}
        </div>
      </Card>

      <section id={workingId} hidden={!open} aria-label={t('case.working')} className="space-y-3">
        {open && (
          <>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 ref={mapTitle} className="scroll-mt-24 scroll-mb-[min(50vh,24rem)] text-lg font-semibold lg:scroll-mb-60">{t('case.outcomesTitle')}</h3>
                  <span className="flex items-center gap-1.5 text-sm text-muted"><Pencil className="size-3.5 shrink-0 text-brand" />{t('case.outcomesHint')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="inline-flex items-center gap-2" title={t('case.riskHint')}>{t('case.riskLabel')}<Num c={c} path="riskAdjustment" text={figureText(c, 'riskAdjustment', f)} onSet={onSet} strong /></span>
                  <select value={c.currency} onChange={(e) => update({ ...c, currency: e.target.value })} className="h-8 rounded-lg border border-line bg-white px-2" aria-label={t('case.currency')}>
                    {['GBP', 'USD', 'EUR', 'AUD', 'CAD', 'JPY', 'CNY', 'INR', 'CHF', 'SEK', 'NOK', 'DKK', 'ZAR', 'SGD', 'AED', 'BRL', 'MXN'].map((x) => <option key={x}>{x}</option>)}
                  </select>
                </div>
              </div>
              <div className={cx('hidden items-center gap-x-3 border-y border-line bg-canvas px-4 py-2 lg:grid', label, VALUE_MAP)}>
                <span>{t('case.col.kpi')}</span>
                <span className="flex items-center gap-1">{t('case.today')}<ArrowRight className="size-3.5" />{t('case.target')}</span>
                <span>{t('case.scaleYear')}</span>
                <span>{t('case.unitWorth')}</span>
                <span className="text-end">{t('case.benefitYear')}</span>
              </div>
              <div className="divide-y divide-line">
                {c.outcomes.map((o, i) => <ValueMapRow key={o.id} c={c} o={o} res={r.outcomes[i]} risk={r.risk} largest={largest} f={f} skills={workshop.suggestions} job={job} update={update} onSet={onSet} onWorkOut={workOut} />)}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2 text-xs text-muted">
                {(['evidence', 'research', 'assumption', 'input'] as const).map((b) => (
                  <span key={b} className="flex items-center gap-1.5"><span className={cx('size-2 rounded-full', basisDot[b])} />{t(basisLabel[b])}</span>
                ))}
                <div className="ms-auto flex flex-wrap items-center gap-1">
                  <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={addOutcome}>{t('case.addOutcome')}</Button>
                  <Button size="sm" icon={<Sparkles className="size-3.5" />} title={t('case.cash.findHint')} disabled={Boolean(job || caseDraft)} onClick={() => void run({ kind: 'find-cash' })}>{t('case.cash.find')}</Button>
                </div>
              </div>
            </Card>

            <Card className="space-y-2 p-4">
              <h3 className="eyebrow">{t('case.costTitle')}</h3>
              <UsageInputs c={c} f={f} onSet={onSet} />
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="ms-1 size-4 shrink-0 text-brand" />
                <input value={instruction} onChange={(e) => setInstruction(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void adjust()}
                  placeholder={t('case.adjustPlaceholder')} aria-label={t('case.adjustPlaceholder')}
                  className="h-9 min-w-0 flex-1 bg-transparent px-1 text-sm" disabled={Boolean(job)} />
                <Button size="sm" onClick={adjust} disabled={Boolean(job || caseDraft) || !instruction.trim()}>{t('common.apply')}</Button>
              </div>
            </Card>

            <AnnualComparison c={c} r={r} f={f} update={update} onSet={onSet} />
            <CostBreakdown c={c} r={r} f={f} update={update} onSet={onSet} />
            <Sources c={c} r={r} f={f} />
          </>
        )}
      </section>
      <RolloutCard c={c} f={f} update={update} onSet={onSet} position={presenting ? undefined : workshop.position} />
      <Sensitivity c={c} r={r} f={f} />
    </div>
  );
}

type WorkingProps = { c: Case; r: CaseResult; f: Fmt; update: (next: Case) => void; onSet: SetFigure };

function AnnualComparison({ c, r, f, update, onSet }: WorkingProps) {
  const { t } = f;
  const { workshop, hide } = useWorkshop();
  const lead = r.headline;
  const chart = chartData(c, r, f);
  for (const segment of [...chart.cost, ...chart.value]) segment.label = hide(segment.label);
  const verdictMath = verdictLine(r, f);
  const goals = pillars(r);
  const technology = technologyOf(workshop, t);
  const rated = c.complexity;
  const rate = (p: Partial<NonNullable<Case['complexity']>>) => update({ ...c, complexity: { level: rated?.level ?? 'medium', reason: rated?.reason ?? '', ...p } });
  return (
    <More title={t('case.chartTitle')}>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card className="flex flex-col p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={constraintTone[c.team.constraint]} title={t(`case.constraintHint.${c.team.constraint}`)}>{t(constraintKey[c.team.constraint])}</Badge>
          </div>
          {lead && (
            <>
              {c.headline && <p className="mt-2 text-[14px] leading-relaxed text-muted">{hide(c.headline)}</p>}
              <div className="mt-3 grid gap-x-6 gap-y-3 md:grid-cols-2">
                <div>
                  <p className={label}>{t('case.challenge')}</p>
                  <TextEdit value={c.challenge ?? ''} placeholder={t('case.challengePlaceholder')} onSave={(v) => update({ ...c, challenge: v })} className="mt-1 text-[14px] leading-relaxed" />
                </div>
                <div>
                  <p className={label}>{t('case.solution')}</p>
                  <TextEdit value={c.solution ?? ''} placeholder={t('case.solutionPlaceholder')} onSave={(v) => update({ ...c, solution: v })} className="mt-1 text-[14px] leading-relaxed" />
                </div>
              </div>
              <div className="mt-4 space-y-3 border-t border-line pt-3">
                {goals.length > 0 && (
                  <FrameRow title={t('case.pillars')}>
                    <div className="flex flex-wrap gap-2">{goals.map((g) => <GoalChip key={g.goal} goal={g.goal} money={g.money} f={f} />)}</div>
                  </FrameRow>
                )}
                {technology.chips.length > 0 && (
                  <FrameRow title={t('case.technology')}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {technology.chips.map((chipText) => <span key={chipText} className="rounded-full bg-brand-soft px-2.5 py-1 text-[12.5px] font-medium text-brand-dark">{hide(chipText)}</span>)}
                      {technology.more > 0 && <span className="text-[12.5px] text-muted">{t('case.tech.more', { n: technology.more })}</span>}
                    </div>
                  </FrameRow>
                )}
                <FrameRow title={t('case.complexity')}>
                  {rated ? (
                    <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1.5">
                      <select value={rated.level} onChange={(e) => rate({ level: e.target.value as ComplexityLevel })} aria-label={t('case.complexity')} className={cx(chip, 'mt-0.5', levelStyle[rated.level])}>
                        {LEVELS.map((k) => <option key={k} value={k}>{t(complexityKey[k])}</option>)}
                      </select>
                      <div className="min-w-0 flex-1 basis-64">
                        <TextEdit value={rated.reason} placeholder={t('case.complexityPlaceholder')} onSave={(v) => rate({ reason: v })} className="text-[13.5px] leading-relaxed" />
                        <p className="text-[12px] text-muted">{t('case.complexityHint')}</p>
                      </div>
                    </div>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => rate({})} title={t('case.complexityHint')}>{t('case.complexity.set')}</Button>
                  )}
                </FrameRow>
              </div>
            </>
          )}
        </Card>

        <Card className="flex min-h-[360px] flex-col gap-3 p-4">
          {r.ret && (
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h3 className="eyebrow">{t('case.return.title')}</h3>
                <span className="text-[12px] text-muted">{t('case.return.sub')}</span>
              </div>
              <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
                <Tile title={t('case.return.net')} value={cash(r.ret.net.low, f)} sub={t('case.return.netSub', { amount: cash(r.ret.net.high, f) })} tone={r.ret.net.low >= 0 ? 'good' : 'bad'} />
                <Tile title={t('case.return.roi')} value={percent(r.ret.roi.low, f)} sub={t('case.return.roiSub')} tone={r.ret.roi.low >= 0 ? undefined : 'bad'} />
                <Tile title={t('case.return.payback')} value={paybackText(r.ret, f)} sub={t('case.return.paybackSub', { n: r.ret.rampMonths })} />
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 className="eyebrow">{t('case.chartTitle')}</h3>
            <span className="text-[12px] text-muted">{t('case.chartSub')}</span>
          </div>
          <CostChart data={chart} f={f} />
          <CostLegend data={chart} f={f} />
          <p className="text-sm text-body">{hide(verdictText(c, r, f))}</p>
          {verdictMath && (
            <div className={cx('rounded-xl px-3 py-2', r.verdict.kind === 'over' ? 'bg-[#FDECEC] text-[#B42318]' : 'bg-brand-soft text-brand-dark')}>
              <Formula line={verdictMath} c={c} onSet={onSet} className="text-[12.5px]" />
            </div>
          )}
        </Card>
      </div>
    </More>
  );
}

function CostBreakdown({ c, r, f, update, onSet }: WorkingProps) {
  const { t } = f;
  const { hide } = useWorkshop();
  const { presenting } = usePresenter();
  const team = (p: Partial<Case['team']>) => update({ ...c, team: { ...c.team, ...p } });
  const work = (p: Partial<Case['work']>) => update({ ...c, work: { ...c.work, ...p } });
  const addApp = () => {
    const words = window.prompt(t('case.app.addPrompt'));
    if (words?.trim()) update({ ...c, cost: { ...c.cost, app: defaultApp(t, words.trim(), c.work.people.value) } });
  };
  const removeApp = () => update({ ...c, cost: { ...c.cost, app: undefined } });
  const addOneOff = () => {
    const words = window.prompt(t('case.addPrompt.oneOff'));
    if (words?.trim()) update({ ...c, cost: { ...c.cost, oneOff: { value: null, basis: 'input', label: words.trim() } } });
  };
  // Older cases count building and testing all year until a person chooses to count just their months.
  const countMonths = () => update({
    ...c, cost: {
      ...c.cost,
      builders: { ...c.cost.builders, months: { value: BUILD_MONTHS, basis: 'input' } },
      earlyAdopters: { ...c.cost.earlyAdopters, months: { value: TEST_MONTHS, basis: 'input' } },
    },
  });
  const capacity = capacityLine(c, r, f);
  const how = returnLines(c, r, f);
  const howRows: [Key, Line][] = [];
  if (how?.benefit) howRows.push(['case.return.benefitLine', how.benefit]);
  if (how) howRows.push(['case.return.netLine', how.net], ['case.return.roiLine', how.roi], ['case.return.paybackLine', how.payback]);
  return (
    <More title={t('case.breakdown')}>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card className="p-4">
          <h3 className="eyebrow">{t('case.workTitle')}</h3>
          <dl className="mt-3 grid gap-x-4 gap-y-1 text-[14px] max-sm:[&>dd]:mb-2 sm:grid-cols-[minmax(6.5rem,auto)_minmax(0,1fr)] sm:gap-y-2.5">
            <dt className="text-muted">{t('case.team')}</dt>
            <dd><TextEdit value={c.team.role} placeholder={t('case.rolePlaceholder')} onSave={(v) => team({ role: v })} className="font-medium" /></dd>
            <dt className="text-muted">{t('case.owner')}</dt>
            <dd><TextEdit value={c.team.owner} placeholder={t('case.ownerPlaceholder')} onSave={(v) => team({ owner: v })} /></dd>
            <dt className="text-muted">{t('case.industry')}</dt>
            <dd><TextEdit value={c.team.industry} placeholder={t('case.industryPlaceholder')} onSave={(v) => team({ industry: v })} /></dd>
            <dt className="text-muted">{t('case.constraint')}</dt>
            <dd className="space-y-1">
              <select value={c.team.constraint} onChange={(e) => team({ constraint: e.target.value as Case['team']['constraint'] })} aria-label={t('case.constraint')}
                className="h-8 max-w-full rounded-lg border border-line bg-white px-2 text-[13.5px]">
                {CONSTRAINTS.map((k) => <option key={k} value={k}>{t(constraintKey[k])}</option>)}
              </select>
              <TextEdit value={c.team.note} placeholder={t(`case.constraintHint.${c.team.constraint}`)} onSave={(v) => team({ note: v })} className="text-[12.5px] leading-snug text-muted" />
            </dd>
            <dt className="text-muted">{t('case.volume')}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-1">
              <Num c={c} path="work.perMonth" text={count(c.work.perMonth.value, f)} onSet={onSet} />
              <span className="text-muted">{t('case.itemsAMonth', { items: hide(c.work.items) })}</span>
              <span className="text-[12px] text-muted">
                {presenting ? `(${hide(c.work.item)} / ${hide(c.work.items)})` : <>(<InlineEdit value={c.work.item} onSave={(v) => v && work({ item: v })} className="text-[12px]" /> / <InlineEdit value={c.work.items} onSave={(v) => v && work({ items: v })} className="text-[12px]" />)</>}
              </span>
            </dd>
            <dt className="text-muted">{t('case.effort')}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-1">
              <Num c={c} path="work.hoursToday" text={hours(c.work.hoursToday.value, f)} onSet={onSet} />
              <span className="text-muted">{t('case.eachToday')}</span>
              <ArrowRight className="mx-0.5 size-3.5 self-center text-muted" />
              <Num c={c} path="work.hoursWithAgent" text={hours(c.work.hoursWithAgent.value, f)} onSet={onSet} />
              <span className="text-muted">{t('case.withTheAgent')}</span>
            </dd>
            <dt className="text-muted">{t('case.people')}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-1">
              <Num c={c} path="work.people" text={count(c.work.people.value, f)} onSet={onSet} />
              <span className="text-muted">{t('case.peopleDo')}</span>
            </dd>
          </dl>
          <div className="mt-4 rounded-xl bg-canvas px-3 py-2.5 text-[13.5px] leading-relaxed">
            {capacity ? (
              <>
                <p className="font-semibold">{t('case.capacityTitle')}</p>
                <Formula line={capacity} c={c} onSet={onSet} />
                <TextEdit value={c.team.use ?? ''} placeholder={t('case.usePlaceholder')} onSave={(v) => team({ use: v })} className="mt-1 text-[13px]" />
                <p className="mt-1 text-[12.5px] text-muted">{t('case.capacityMeans')}</p>
              </>
            ) : (
              <p className="text-muted">{r.hoursToday !== null ? t('case.scaleOfWork', { hours: t('case.hoursAMonth', { n: count(Math.round(r.hoursToday), f) }) }) : t(`case.constraintHint.${c.team.constraint}`)}</p>
            )}
          </div>
        </Card>

        <Card className="p-4 xl:row-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="eyebrow">{t('case.costTitle')}</h3>
            <span className="text-[12.5px] text-muted">{t('case.costHint')}</span>
          </div>
          <div className="mt-2 divide-y divide-line">
            {r.profiles.map((p) => (
              <div key={p.key} className="grid gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold leading-snug">{p.key === 'team' && c.team.role ? hide(c.team.role) : p.key === 'app' && c.cost.app?.label ? hide(c.cost.app.label) : t(profileKey[p.key])}</p>
                  <p className="text-[12px] leading-snug text-muted">{t(`case.profileHint.${p.key}`)}</p>
                </div>
                <Formula line={profileLine(c, p, f)} c={c} onSet={onSet} />
                <div className="flex items-start gap-2 sm:justify-end">
                  <div className="text-end">
                    <p className="text-[14px] font-semibold tabular-nums">{cashRange(p.cost, f)}</p>
                    <p className="text-[12px] text-muted">{t('case.aMonth')}</p>
                  </div>
                  {p.size && <span title={sizeText(p.size, c.cost.pricePerCredit.value, f)} className="grid h-7 min-w-7 place-items-center rounded-md bg-brand-soft px-1.5 text-[12px] font-bold text-brand-dark">{p.size}</span>}
                  {p.key === 'app' && (
                    <button type="button" onClick={removeApp} className="rounded p-1 text-muted hover:text-red-700" aria-label={t('case.app.remove')} title={t('case.app.remove')}>
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {!c.cost.app && (
              <div className="flex flex-wrap items-center gap-x-3 py-2">
                <Button size="sm" variant="ghost" className="max-sm:h-auto max-sm:whitespace-normal max-sm:py-1.5" icon={<Plus className="size-3.5" />} onClick={addApp}>{t('case.app.add')}</Button>
                <span className="min-w-0 flex-1 text-[12.5px] text-muted">{t('case.app.addHint')}</span>
              </div>
            )}
            {c.cost.other && (
              <div className="grid gap-x-4 py-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto]">
                <p className="text-[14px] font-semibold">{t('case.label.otherCost')}</p>
                <p className="flex flex-wrap items-baseline gap-x-1 text-[13.5px]">
                  <Num c={c} path="cost.other" text={figureText(c, 'cost.other', f)} onSet={onSet} /><span className="text-muted">{hide(c.cost.other.label)}</span>
                </p>
                <p className="text-end text-[14px] font-semibold tabular-nums">{cash(r.other, f)}<span className="block text-[12px] font-normal text-muted">{t('case.aMonth')}</span></p>
              </div>
            )}
            {c.cost.oneOff ? (
              <div className="grid gap-x-4 py-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold leading-snug">{t('case.label.oneOff')}</p>
                  <p className="text-[12px] leading-snug text-muted">{t('case.oneOffHint')}</p>
                </div>
                <p className="flex flex-wrap items-baseline gap-x-1 text-[13.5px]">
                  <Num c={c} path="cost.oneOff" text={figureText(c, 'cost.oneOff', f)} onSet={onSet} /><span className="text-muted">{hide(c.cost.oneOff.label)}</span>
                </p>
                <p className="text-end text-[14px] font-semibold tabular-nums">{cash(r.oneOff, f)}</p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 py-2">
                <Button size="sm" variant="ghost" onClick={addOneOff}>{t('case.add.oneOff')}</Button>
                <span className="text-[12.5px] text-muted">{t('case.oneOffHint')}</span>
              </div>
            )}
            <div className="space-y-1 py-2.5">
              {costLines(c, r, f).map((l, i) => <Formula key={i} line={l} c={c} onSet={onSet} />)}
              {r.months.builders === null && r.months.earlyAdopters === null && (r.pilot?.high ?? 0) > 0 && (
                <Button size="sm" variant="ghost" className="max-sm:h-auto max-sm:whitespace-normal max-sm:py-1.5" title={t('case.months.addHint')} onClick={countMonths}>{t('case.months.add')}</Button>
              )}
            </div>
          </div>
          <div className="mt-2 grid gap-4 border-t border-line pt-3 lg:grid-cols-2">
            <div>
              <h4 className={label}>{t('case.drivers')}</h4>
              <dl className="mt-1.5 space-y-1.5 text-[13px] leading-snug">
                {(['model', 'context', 'reasoning', 'tools', 'iterations'] as const).map((k) => (
                  <div key={k} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                    <dt className="font-medium">{t(`case.driver.${k}`)}</dt>
                    <dd className="text-muted">
                      <TextEdit value={c.cost.drivers[k]} placeholder={t(`case.driverHint.${k}`)} onSave={(v) => update({ ...c, cost: { ...c.cost, drivers: { ...c.cost.drivers, [k]: v } } })} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <h4 className={label}>{t('case.budgetTitle')}</h4>
              <ul className="mt-1.5 space-y-1.5 text-[13px] leading-snug">
                {budgetLines(c, r, f).map((text) => <li key={text} className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />{hide(text)}</li>)}
              </ul>
            </div>
          </div>
        </Card>

        {how && r.ret && (
          <Card className="p-4">
            <h3 className="eyebrow">{t('case.return.howTitle')}</h3>
            <dl className="mt-3 space-y-3">
              {howRows.map(([title, line]) => (
                <div key={title}>
                  <dt className="text-[12.5px] text-muted">{t(title)}</dt>
                  <dd><Formula line={line} c={c} onSet={onSet} /></dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {([['riskAdjustment', 'case.riskLabel', 'case.riskHint'], ['rampMonths', 'case.rampLabel', 'case.rampHint']] as const).map(([path, title, hint]) => {
                const fig = getFigure(c, path)!;
                return (
                  <div key={path} className="rounded-xl bg-canvas px-3 py-2.5">
                    <p className="text-[12.5px] text-muted">{t(title)}</p>
                    <p className="mt-0.5 text-[22px] font-semibold leading-tight tabular-nums"><Num c={c} path={path} text={figureText(c, path, f)} onSet={onSet} strong /></p>
                    <p className="mt-1 text-[12px] leading-snug text-muted">{fig.source ? <Linked text={hide(fig.source)} /> : t(hint)}</p>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[12.5px] leading-snug text-muted">{t('case.return.note')}</p>
          </Card>
        )}
      </div>
    </More>
  );
}

function Sources({ c, r, f }: Pick<WorkingProps, 'c' | 'r' | 'f'>) {
  const { t } = f;
  const { hide } = useWorkshop();
  return (
    <More title={t('case.sourcesTitle')}>
      <Card className="space-y-4 p-4">
        <p className="text-sm text-muted">{t('case.sourcesHint', { count: figurePaths(c).length })}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-start text-[13px]">
            <thead className="text-[11.5px] uppercase tracking-wide text-muted">
              <tr>
                <th className="w-44 py-1.5 pe-3 font-medium">{t('case.col.goal')}</th><th className="w-56 py-1.5 pe-3 font-medium">{t('case.col.kpi')}</th>
                <th className="py-1.5 pe-3 font-medium">{t('case.col.logic')}</th><th className="py-1.5 font-medium">{t('case.col.sources')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {c.outcomes.map((o, i) => {
                const own = figurePaths(c).filter((path) => path.startsWith(`outcome.${o.id}.`));
                const paths = r.outcomes[i].money !== null && r.risk > 0 ? [...own, 'riskAdjustment' as FigurePath] : own;
                const line = outcomeLine(o, r.outcomes[i], f, riskTerm(c, r.risk));
                return (
                  <tr key={o.id} className="align-top">
                    <td className="py-2 pe-3">{o.goal ? <GoalChip goal={o.goal} f={f} /> : <span className="text-muted">—</span>}</td>
                    <td className="py-2 pe-3"><p className="font-medium">{hide(o.name)}</p>{o.strategy && <p className="text-muted">{hide(o.strategy)}</p>}</td>
                    <td className="py-2 pe-3">
                      {line ? hide(lineText(line)) : movement(o, f)}
                      {o.kind === 'kpi' && <span className="block text-muted">{t('case.noMoney')}</span>}
                      {o.why && <span className="mt-1 block"><span className="font-medium">{t('case.change.title')}:</span> {hide(o.why)}</span>}
                      {changeLine(o, f) && <span className="block text-muted">{lineText(changeLine(o, f)!)}</span>}
                    </td>
                    <td className="py-2">
                      <ul className="space-y-0.5">
                        {paths.map((path) => {
                          const fig = getFigure(c, path)!;
                          const name = figureLabel(c, path, f);
                          return (
                            <li key={path} className="flex gap-1.5">
                              <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', basisDot[fig.basis])} title={t(basisLabel[fig.basis])} />
                              <span><span className="font-medium">{hide(name.startsWith(`${o.name}: `) ? name.slice(o.name.length + 2) : name)}:</span> {figureText(c, path, f)}
                                {(fig.quote || fig.source) && <span className="text-muted"> — {fig.quote && <q className="italic text-ink">{hide(fig.quote)}</q>} {fig.source && <Linked text={hide(fig.source)} />}</span>}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <details>
          <summary className="cursor-pointer text-[13px] font-medium text-brand">{t('case.allFigures')}</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-start text-[13px]">
              <thead className="text-[11.5px] uppercase tracking-wide text-muted">
                <tr><th className="py-1.5 pe-3 font-medium">{t('case.figure')}</th><th className="py-1.5 pe-3 text-end font-medium">{t('case.value')}</th><th className="py-1.5 pe-3 font-medium">{t('case.basis')}</th><th className="py-1.5 font-medium">{t('case.source')}</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {figurePaths(c).map((path) => {
                  const fig = getFigure(c, path)!;
                  return (
                    <tr key={path} className="align-top">
                      <td className="py-1.5 pe-3">{hide(figureLabel(c, path, f))}</td>
                      <td className="py-1.5 pe-3 text-end tabular-nums">{figureText(c, path, f)}</td>
                      <td className="whitespace-nowrap py-1.5 pe-3"><span className="inline-flex items-center gap-1.5"><span className={cx('size-2 rounded-full', basisDot[fig.basis])} />{t(basisLabel[fig.basis])}</span></td>
                      <td className="py-1.5 text-muted">{fig.quote && <q className="italic text-ink">{hide(fig.quote)}</q>} {fig.source && <Linked text={hide(fig.source)} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
        {c.notes.length > 0 && <ul className="list-disc space-y-1 ps-5 text-[13px] text-muted">{c.notes.map((n) => <li key={n}>{hide(n)}</li>)}</ul>}
      </Card>
    </More>
  );
}
