'use client';

import { ArrowRight, CalendarClock, Check, ChevronDown, CircleCheck, CircleMinus, CircleX, Coins, Pencil, Play, Plus, SearchCheck, Sparkles, Target, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Key, T } from '@/lib/i18n/translate';
import { normaliseCase } from '@/lib/case';
import { kpi } from '@/lib/case/explain';
import { hideName } from '@/lib/hide-name';
import { FILM_VISUAL, filmKey } from '@/lib/kit/basis';
import type { HypothesisVerdict, WorkshopBrief } from '@/lib/model';
import { ownDirection } from './direction';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { usePresenter } from './presenter';
import { Button, cx, Input, Textarea } from './ui';
import { useWorkshop } from './workshop-state';

type Row = { minutes: string; item: string };
type Measure = { name: string; today: string; target: string; by: string };
type Form = { outcome: string; measures: Measure[]; objective: string; agenda: Row[]; minutes: string; attendees: string; expect: string };

/** The same limits the server keeps to (lib/brief.ts). */
const MAX = { outcome: 400, measures: 3, measureName: 80, measureValue: 40, objective: 300, rows: 12, item: 160, attendees: 300 };
const NO_MEASURE: Measure = { name: '', today: '', target: '', by: '' };
const blank = (m: Measure) => !`${m.name}${m.today}${m.target}${m.by}`.trim();

const formOf = (b?: WorkshopBrief): Form => ({
  outcome: b?.outcome ?? '',
  // With no measure yet, one empty row shows what to write; it is saved only once something is written in it.
  measures: b?.measures?.length ? b.measures.map((m) => ({ name: m.name, today: m.today ?? '', target: m.target ?? '', by: m.by ?? '' })) : [NO_MEASURE],
  objective: b?.objective ?? '',
  agenda: (b?.agenda ?? []).map((r) => ({ minutes: r.minutes ? String(r.minutes) : '', item: r.item })),
  minutes: b?.minutes ? String(b.minutes) : '',
  attendees: b?.attendees ?? '',
  expect: (b?.expect ?? []).join('\n'),
});
const briefOf = (f: Form, saved?: WorkshopBrief) => ({
  outcome: f.outcome,
  ...(saved?.measures?.length || f.measures.length > 1 || !blank(f.measures[0] ?? NO_MEASURE) ? { measures: f.measures } : {}),
  objective: f.objective, agenda: f.agenda.map((r) => ({ minutes: Number(r.minutes) || 0, item: r.item })),
  minutes: Number(f.minutes) || 0, attendees: f.attendees, expect: f.expect,
});
const digits = (s: string) => s.replace(/[^0-9]/g, '').slice(0, 4);
/** A text field of one line that wraps and grows with its text instead of cutting it off. */
const GROW = 'field-sizing-content min-h-9 resize-none';
/** Enter does not start a new line in a field that holds one line of text. */
const oneLine = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter') e.preventDefault(); };

/** The session plan in a few words, for its folded heading: "6 items · 60 min". */
const sessionLine = (t: T, items: number, minutes: number) =>
  [items ? t('goal.sessionItems', { count: items }) : '', minutes ? t('goal.minutesValue', { minutes }) : ''].filter(Boolean).join(' · ');

/** An idea as the analysis matches it to its verdict: the same words, whatever their case and punctuation. */
const ideaKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** What the evidence says about one of the user's ideas: the Today tab's icons and colours, in words that stand on their own. */
const VERDICT: Record<HypothesisVerdict['verdict'], { icon: typeof CircleCheck; key: Key; tone: string }> = {
  yes: { icon: CircleCheck, key: 'goal.verdict.yes', tone: 'bg-[#E7F6EC] text-[#1A7F37]' },
  partly: { icon: CircleMinus, key: 'goal.verdict.partly', tone: 'bg-[#FFF3DC] text-[#8A5A00]' },
  no: { icon: CircleX, key: 'goal.verdict.no', tone: 'bg-[#FDECEC] text-[#B42318]' },
};

/** How the Studio builds on the goal, one line each. */
const USES: [typeof Target, Key][] = [[Target, 'goal.uses.work'], [Coins, 'goal.uses.case'], [SearchCheck, 'goal.uses.ideas']];

/** The folded heading of the session plan: its title, a line saying what is in it, and a chevron that turns as it opens. */
function PlanSummary({ title, line }: { title: string; line: string }) {
  return (
    <summary className="flex cursor-pointer list-none items-start gap-2.5 rounded-2xl px-4 py-3 outline-none transition hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand/40 [&::-webkit-details-marker]:hidden">
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold leading-snug">{title}</span>
        {line && <span className="block text-[12.5px] text-muted">{line}</span>}
      </span>
      <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
    </summary>
  );
}

/** A value of a measure on its card, under its label. */
function Figure({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const { dir } = useT();
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p dir={ownDirection(value, dir)} className={cx('break-words text-[20px] font-semibold leading-tight tabular-nums', strong ? 'text-brand-dark' : 'text-ink')}>{value}</p>
    </div>
  );
}

/**
 * The confirmed goal, read only: the outcome as the headline of the whole piece of work, the measures as cards, each idea with what the
 * evidence says about it, and the session plan folded away. A goal confirmed before the outcome led asks for the outcome, and shows its
 * session plan open.
 */
function Confirmed({ brief, verdicts, onEdit }: { brief: WorkshopBrief; verdicts: HypothesisVerdict[]; onEdit: () => void }) {
  const { t, f, dir } = useT();
  // What the user wrote reads in its own direction: an English goal stays left to right in a Hebrew or Arabic page.
  const own = (text?: string) => ownDirection(text, dir);
  const measures = (brief.measures ?? []).filter((m) => m.name);
  const ideas = brief.expect ?? [];
  const rows = brief.agenda.filter((r) => r.item);
  const found = new Map(verdicts.map((v) => [ideaKey(v.idea), v]));
  const checked = ideas.some((idea) => found.has(ideaKey(idea)));
  const session = Boolean(brief.objective || rows.length || brief.minutes || brief.attendees);
  return (
    <div className="space-y-5">
      <section className="surface rounded-2xl p-5 sm:p-7">
        {brief.outcome ? (
          <>
            <h2 className="eyebrow">{t('goal.outcome')}</h2>
            <p dir={own(brief.outcome)} className="mt-2 max-w-4xl text-[24px] font-semibold leading-snug tracking-tight text-ink sm:text-[28px]">{brief.outcome}</p>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-[15px] leading-snug">{t('goal.noOutcome')}</p>
            <Button variant="primary" icon={<Pencil className="size-4" />} onClick={onEdit}>{t('goal.addOutcome')}</Button>
          </div>
        )}
        {measures.length > 0 && (
          <div className="mt-6">
            <h2 className="eyebrow">{t('goal.measures')}</h2>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {measures.map((m, i) => (
                <li key={i} className="rounded-xl border border-line bg-canvas p-4">
                  <p dir={own(m.name)} className="text-[14px] font-semibold leading-snug">{m.name}</p>
                  {(m.today || m.target) && (
                    <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1">
                      {m.today && <Figure label={t('goal.today')} value={m.today} />}
                      {m.today && m.target && <ArrowRight className="mb-1 size-4 shrink-0 text-muted" aria-hidden />}
                      {m.target && <Figure label={t('goal.target')} value={m.target} strong />}
                    </div>
                  )}
                  {m.by && <p dir={own(m.by)} className="mt-2 text-[12.5px] text-muted">{t('goal.byValue', { by: m.by })}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {ideas.length > 0 && (
        <section className="surface rounded-2xl p-5 sm:px-7">
          <h2 className="text-[15px] font-semibold">{t('goal.ideas')}</h2>
          {!checked && <p className="mt-0.5 text-[13px] text-muted">{t('goal.ideasLater')}</p>}
          <ul className="mt-2 divide-y divide-line">
            {ideas.map((idea, i) => {
              const v = found.get(ideaKey(idea));
              const s = v ? VERDICT[v.verdict] : undefined;
              const Icon = s?.icon;
              return (
                <li key={i} className="py-3">
                  <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
                    <p dir={own(idea)} className="min-w-0 flex-1 text-[14px] font-medium leading-snug">{idea}</p>
                    {s && Icon && (
                      <span className={cx('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold', s.tone)}>
                        <Icon className="size-3.5" aria-hidden />{t(s.key)}
                      </span>
                    )}
                  </div>
                  {v?.why && <p dir={own(v.why)} className="mt-1 text-[13px] leading-snug text-muted">{v.why}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {session && (
        <details className="surface group rounded-2xl" open={!brief.outcome}>
          <PlanSummary title={t('goal.sessionPlan')} line={sessionLine(t, rows.length, brief.minutes ?? 0)} />
          <div className="space-y-4 border-t border-line px-5 py-4">
            {brief.objective && (
              <div>
                <h3 className="eyebrow">{t('goal.objective')}</h3>
                <p dir={own(brief.objective)} className="mt-1 text-[15px] font-semibold leading-snug">{brief.objective}</p>
              </div>
            )}
            {rows.length > 0 && (
              <div>
                <h3 className="eyebrow">{t('goal.agenda')}</h3>
                <ol className="mt-1.5 space-y-1 text-sm">
                  {rows.map((r, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="w-16 shrink-0 tabular-nums text-muted">{r.minutes ? t('goal.minutesValue', { minutes: r.minutes }) : ''}</span>
                      <span dir={own(r.item)} className="min-w-0">{r.item}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {(brief.minutes || brief.attendees) && (
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {brief.minutes ? <div><dt className="eyebrow">{t('goal.length')}</dt><dd className="mt-0.5 tabular-nums">{f.num(brief.minutes)}</dd></div> : null}
                {brief.attendees ? <div><dt className="eyebrow">{t('goal.attendees')}</dt><dd dir={own(brief.attendees)} className="mt-0.5">{brief.attendees}</dd></div> : null}
              </dl>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

/** The page's title and the line on what it is for; the date it was confirmed, or the way past it for work that is only a demo for now. */
function Header({ confirmed, skip, aside }: { confirmed?: string; skip?: boolean; aside?: ReactNode }) {
  const { t, f, locale } = useT();
  const { openTab, workshop: w } = useWorkshop();
  const { presenting } = usePresenter();
  const hide = (text: string) => presenting ? hideName(text, w.context.customer, t('presenter.customer')) : text;
  const c = w.case && normaliseCase(w.case);
  const lead = c?.outcomes.find((o) => o.headline) ?? c?.outcomes[0];
  const kit = w.demoKit;
  const role = w.engagement?.persona || kit?.persona || c?.team.role;
  return (
    <header className="space-y-1">
      {(role || c?.challenge || w.summary) && <div className="mb-6 flex flex-wrap items-center gap-6 py-4">
        <div className="min-w-[min(20rem,100%)] flex-1 space-y-3">
          {role && <p className="eyebrow" dir="auto">{hide(role)}</p>}
          <h2 className="text-3xl font-semibold leading-tight" dir="auto">{hide(w.name)}</h2>
          <p dir="auto" className="text-body">{hide(c?.challenge || w.summary?.headline || '')}</p>
          {lead && c && <div>
            <p className="text-sm text-muted">{t('goal.measure')}</p>
            <p className="font-semibold" dir="auto">{hide(lead.name)}</p>
            <p className="mt-1 text-sm text-brand-dark">
              {t('goal.today')}: {kpi(lead.baseline.value, lead.unit, { t, locale, currency: c.currency })} · {t('goal.target')}: {kpi(lead.target.value, lead.unit, { t, locale, currency: c.currency })}
            </p>
          </div>}
        </div>
        {kit && !presenting && <button type="button" onClick={() => openTab?.('demo')} className="surface w-full overflow-hidden rounded-2xl p-2 text-start hover:ring-2 hover:ring-brand sm:max-w-xs">
          {kit.media?.poster && kit.media.visual === FILM_VISUAL && kit.media.key === filmKey(kit)
            ? <img className="aspect-video w-full rounded-xl object-cover" alt="" src={`/api/workshops/${w.id}/demo/media/poster?k=${encodeURIComponent(filmKey(kit))}&at=${encodeURIComponent(kit.media.at)}`} />
            : <span className="block rounded-xl bg-wash p-5 text-lg font-semibold" dir="auto">{kit.title}</span>}
          <span className="mt-1 inline-flex items-center gap-2 rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white"><Play className="size-4" />{t('demo.filmTitle')}</span>
        </button>}
      </div>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-semibold text-white">1</span>
        <h1 className="text-[24px] font-semibold leading-tight tracking-tight text-ink">{t('goal.title')}</h1>
        {confirmed && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F6EC] px-2.5 py-0.5 text-sm font-medium text-[#1A7F37]">
            <Check className="size-4" aria-hidden />{t('goal.confirmed', { date: f.date(confirmed) })}
          </span>
        )}
        {aside}
      </div>
      <p className="text-[14px] text-muted">{t('goal.lead')}</p>
      {skip && openTab && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
          <span>{t('goal.optional')}</span>
          <button type="button" onClick={() => openTab('evidence')}
            className="inline-flex items-center gap-1 rounded font-medium text-brand-dark outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand/40">
            {t('goal.skip')}<ArrowRight className="size-3.5" aria-hidden />
          </button>
        </p>
      )}
    </header>
  );
}

/**
 * The Goal tab, the first step: what success looks like. The outcome the organisation wants (the end state when the work is done the new way),
 * up to three measures that show it (today, the target, by when) and, if the user wants, what they expect to find (the analysis checks
 * each idea against the evidence). The plan of a working session about it (objective, agenda, length, who attends) is there too, folded
 * away. The model can draft it all; the user confirms it with the organisation, and the analysis, the skills and the value case build on it.
 * Changes are saved as the person leaves each field.
 */
export function GoalTab() {
  const { t } = useT();
  const id = useId();
  const { workshop, save, run, busy, notify, openTab } = useWorkshop();
  const brief = workshop.brief;
  const [form, setForm] = useState<Form>(() => formOf(brief));
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const latest = useRef(form);
  const dirty = useRef(false);
  const drafting = busy('brief');

  // The saved goal shows unless the person has changes not yet saved: a draft from the model arrives this way.
  useEffect(() => {
    if (dirty.current) return;
    latest.current = formOf(brief);
    setForm(latest.current);
  }, [brief]);

  const change = (next: Form) => { dirty.current = true; latest.current = next; setForm(next); };
  const persist = async (extra: { signOff?: boolean } = {}) => {
    const sent = latest.current;
    try {
      await save({ brief: { ...briefOf(sent, brief), ...extra } });
      // Typing that went on while it saved stays, and is saved when the person leaves the field.
      if (latest.current === sent) dirty.current = false;
      return true;
    } catch (e) {
      notify((e as Error).message, 'error');
      return false;
    }
  };
  const leave = () => { if (dirty.current) void persist(); };
  const setMeasure = (i: number, patch: Partial<Measure>) => change({ ...form, measures: form.measures.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const removeMeasure = (i: number) => { change({ ...form, measures: form.measures.filter((_, j) => j !== i) }); void persist(); };
  const setRow = (i: number, patch: Partial<Row>) => change({ ...form, agenda: form.agenda.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const removeRow = (i: number) => { change({ ...form, agenda: form.agenda.filter((_, j) => j !== i) }); void persist(); };
  const confirm = async () => {
    setConfirming(true);
    if (await persist({ signOff: true })) setEditing(false);
    setConfirming(false);
  };
  const draft = async () => {
    if (dirty.current && !(await persist())) return;
    await run({ kind: 'brief' });
  };

  if (brief?.signedOffAt && !editing) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-6">
        <Header confirmed={brief.signedOffAt}
          aside={<Button size="sm" className="ms-auto" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(true)}>{t('common.edit')}</Button>} />
        <Confirmed brief={brief} verdicts={workshop.verdicts ?? []} onEdit={() => setEditing(true)} />
        <Button icon={<ArrowRight className="size-4" />} variant="primary" onClick={() => openTab?.('evidence')}>{t('workshop.nextStep', { step: t('tab.evidence') })}</Button>
      </div>
    );
  }

  const ready = Boolean(form.outcome.trim());
  const off = Boolean(drafting);
  const items = form.agenda.filter((r) => r.item.trim()).length;
  const remove = 'shrink-0 rounded-md p-2 text-muted outline-none transition hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-50';
  // A grid, not flex: the Input's own w-full would otherwise win over a narrower width and squeeze the measure to nothing. On a narrow
  // screen the measure takes the first line (with its remove button) and today, the target and the date the second.
  const columns = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.25rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_7rem_2.25rem]';
  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-6">
      {/* The goal is for work with the organisation: until one is confirmed, work that is only a demo for now goes straight on. */}
      <Header skip={!brief?.signedOffAt} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]" onBlur={leave}>
        <section className="surface space-y-6 rounded-2xl p-4 sm:p-6">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-outcome`} className="block text-[15px] font-semibold">{t('goal.outcome')}</label>
            <p id={`${id}-outcome-hint`} className="text-[13px] text-muted">{t('goal.outcomeHint')}</p>
            <Textarea id={`${id}-outcome`} rows={3} value={form.outcome} maxLength={MAX.outcome} placeholder={t('goal.outcomeExample')} disabled={off}
              aria-describedby={`${id}-outcome-hint`} onChange={(e) => change({ ...form, outcome: e.target.value })} />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-[15px] font-semibold">{t('goal.measures')}</legend>
            <p className="text-[13px] text-muted">{t('goal.measuresHint')}</p>
            <div aria-hidden className="hidden gap-2 text-xs font-medium text-muted sm:grid sm:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_7rem_2.25rem]">
              <span>{t('goal.measure')}</span><span>{t('goal.today')}</span><span>{t('goal.target')}</span><span>{t('goal.by')}</span>
            </div>
            {form.measures.map((m, i) => {
              // The first row shows an example in each field; later rows say what each field is.
              const hint = (example: Key, label: Key) => t(i === 0 ? example : label);
              return (
                <div key={i} className={columns}>
                  <Input className="col-span-3 row-start-1 sm:col-span-1 sm:row-start-auto" aria-label={t('goal.measure')} placeholder={hint('goal.measureExample', 'goal.measure')}
                    maxLength={MAX.measureName} disabled={off} value={m.name} onChange={(e) => setMeasure(i, { name: e.target.value })} />
                  <Input aria-label={t('goal.today')} placeholder={hint('goal.todayExample', 'goal.today')} maxLength={MAX.measureValue} disabled={off}
                    value={m.today} onChange={(e) => setMeasure(i, { today: e.target.value })} />
                  <Input aria-label={t('goal.target')} placeholder={hint('goal.targetExample', 'goal.target')} maxLength={MAX.measureValue} disabled={off}
                    value={m.target} onChange={(e) => setMeasure(i, { target: e.target.value })} />
                  <Input aria-label={t('goal.by')} placeholder={hint('goal.byExample', 'goal.by')} maxLength={MAX.measureValue} disabled={off}
                    value={m.by} onChange={(e) => setMeasure(i, { by: e.target.value })} />
                  {/* The one empty row stays: it is where the first measure goes. */}
                  <button type="button" onClick={() => removeMeasure(i)} disabled={off} aria-label={t('common.remove')} title={t('common.remove')}
                    className={cx(remove, 'col-start-4 row-start-1 sm:col-start-auto sm:row-start-auto', form.measures.length === 1 && blank(m) && 'invisible')}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              );
            })}
            <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} disabled={off || form.measures.length >= MAX.measures}
              onClick={() => change({ ...form, measures: [...form.measures, NO_MEASURE] })}>{t('goal.addMeasure')}</Button>
          </fieldset>

          <div className="space-y-1.5">
            <label htmlFor={`${id}-expect`} className="block text-[15px] font-semibold">{t('goal.expect')}</label>
            <Textarea id={`${id}-expect`} rows={3} value={form.expect} disabled={off} onChange={(e) => change({ ...form, expect: e.target.value })} aria-describedby={`${id}-expect-hint`} />
            <p id={`${id}-expect-hint`} className="text-xs text-muted">{t('goal.expectHint')}</p>
          </div>

          {/* The actions stay in view at the foot of the screen while the form is longer than the screen. */}
          <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-2 rounded-b-2xl border-t border-line bg-white/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:-mb-6 sm:px-6 sm:py-4">
            <Button variant={ready ? 'primary' : 'quiet'} icon={<Check className="size-4" />} busy={confirming} disabled={!ready || off} onClick={() => void confirm()}>
              {t('goal.confirm')}
            </Button>
            <Button variant={ready ? 'quiet' : 'primary'} icon={<Sparkles className="size-4" />} busy={off} onClick={() => void draft()}>{t('goal.draft')}</Button>
            {drafting && <JobLine job={drafting} className="min-w-0 flex-1" />}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-line bg-brand-soft/70 p-4">
            <h2 className="text-[13.5px] font-semibold text-brand-dark">{t('goal.usesTitle')}</h2>
            <ul className="mt-2.5 space-y-2.5 text-[13px] leading-snug">
              {USES.map(([Icon, key]) => (
                <li key={key} className="flex items-start gap-2.5"><Icon className="mt-px size-4 shrink-0 text-brand" aria-hidden />{t(key)}</li>
              ))}
            </ul>
          </div>

          {/* Facilitation for an in-person working session: there when the user wants it, out of the way when not. Its text fields grow
              with their text, so nothing is cut off in the narrow column. */}
          <details className="surface group rounded-2xl">
            <PlanSummary title={t('goal.session')} line={sessionLine(t, items, Number(form.minutes) || 0)} />
            <div className="space-y-4 border-t border-line p-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">{t('goal.objective')}</span>
                <Textarea rows={1} className={GROW} value={form.objective} maxLength={MAX.objective} placeholder={t('goal.objectiveHint')} disabled={off}
                  onKeyDown={oneLine} onChange={(e) => change({ ...form, objective: e.target.value })} />
              </label>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{t('goal.agenda')}</legend>
                {form.agenda.map((r, i) => (
                  <div key={i} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-start gap-1.5">
                    <Input className="tabular-nums" inputMode="numeric" aria-label={t('goal.rowMinutes')} placeholder={t('goal.rowMinutes')} disabled={off}
                      value={r.minutes} onChange={(e) => setRow(i, { minutes: digits(e.target.value) })} />
                    <Textarea rows={1} className={GROW} aria-label={t('goal.item')} placeholder={t('goal.item')} maxLength={MAX.item} disabled={off}
                      onKeyDown={oneLine} value={r.item} onChange={(e) => setRow(i, { item: e.target.value })} />
                    <button type="button" onClick={() => removeRow(i)} disabled={off} aria-label={t('common.remove')} title={t('common.remove')} className={remove}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                ))}
                <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} disabled={off || form.agenda.length >= MAX.rows}
                  onClick={() => change({ ...form, agenda: [...form.agenda, { minutes: '', item: '' }] })}>{t('goal.addItem')}</Button>
              </fieldset>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">{t('goal.length')}</span>
                <Input inputMode="numeric" className="tabular-nums" value={form.minutes} disabled={off} onChange={(e) => change({ ...form, minutes: digits(e.target.value) })} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">{t('goal.attendees')}</span>
                <Textarea rows={1} className={GROW} value={form.attendees} maxLength={MAX.attendees} disabled={off}
                  onKeyDown={oneLine} onChange={(e) => change({ ...form, attendees: e.target.value })} />
              </label>
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}
