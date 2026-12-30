'use client';

import '@xyflow/react/dist/style.css';
import {
  Background, BaseEdge, Controls, EdgeLabelRenderer, getSmoothStepPath, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Connection, type Edge, type EdgeChange, type EdgeProps, type Node, type NodeChange, type NodeProps, applyNodeChanges,
} from '@xyflow/react';
import { AlertTriangle, AppWindow, ArrowRight, BookOpenCheck, Check, ChevronDown, CircleCheck, CircleMinus, CircleX, ClipboardCheck, Download, LayoutGrid, Plus, Quote, RefreshCw, Sparkles, Stethoscope, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { evidenceKey, FIRM, flagKey, problemKey, redesignKey } from '@/lib/diagnosis';
import { iconFor, iconSvg } from '@/lib/diagram/icons';
import {
  cellAt, cellKey, diagramSvg, foldPath, FRAME_STYLE, frameTitle, freeCellNear, freeze, KIND_STYLE, MARK_H, moveTo, NODE_H, NODE_W, PITCH_X, PITCH_Y, place, returnTags, roundedPath, shapePath, skillInfo, TAG_H, toolMarks, type DiagramText, type Pt, type ToolMark,
} from '@/lib/diagram/layout';
import type { Key } from '@/lib/i18n/translate';
import type { Diagnosis, Diagram, DiagramNode, HypothesisVerdict, Lane, NodeFlag, NodeKind, ProblemKind, ProcessProblem, Redesign, SkillSuggestion } from '@/lib/model';
import { designStale, hasToday, stagesDone, undrawnSkills } from '@/lib/stages';
import { saveBlob, trackUse } from './api';
import { diagramDeck } from './deck';
import { ownDirection } from './direction';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { PeopleNotes } from './people-checks';
import { Button, cx, Empty, Input, Select } from './ui';
import { useWorkshop } from './workshop-state';

type CardData = { node: DiagramNode; chip: string; mark?: ToolMark; tags: { x: number; y: number; w: number; text: string; title: string; edge: string }[]; onRemoveLoop: (edge: string) => void; lit?: boolean };
type FrameData = { w: number; h: number };
type FrameTitleData = { text: string; title: string; w: number; h: number };
type RouteData = { points: Pt[]; back: boolean; label?: string; short?: string; labelAt?: Pt };

const TEXT_RIGHT: Partial<Record<NodeKind, number>> = { user: 26, decision: 20, file: 14 };

/** Flags on today's steps: amber for flow (waiting, hand-offs, the bottleneck), rose for quality, grey for work that could go. */
const FLAG_STYLE: Record<NodeFlag, string> = {
  bottleneck: 'bg-[#FFE7D6] text-[#9A3412]', waiting: 'bg-[#FFF3DC] text-[#8A5A00]', handoff: 'bg-[#FFF3DC] text-[#8A5A00]',
  rework: 'bg-brand-soft text-brand-dark', variation: 'bg-brand-soft text-brand-dark', check: 'bg-brand-soft text-brand-dark', removable: 'bg-[#EEF0F4] text-muted',
};
/** The families of problems, for their colour: flow and delay, work that need not happen, and quality. */
const PROBLEM_STYLE: Record<ProblemKind, string> = {
  waiting: FLAG_STYLE.waiting, handoff: FLAG_STYLE.waiting, backlog: FLAG_STYLE.waiting, bottleneck: FLAG_STYLE.bottleneck, timing: FLAG_STYLE.waiting,
  searching: FLAG_STYLE.removable, rekeying: FLAG_STYLE.removable, duplication: FLAG_STYLE.removable, overprocessing: FLAG_STYLE.removable, unused: FLAG_STYLE.removable, unnecessary: FLAG_STYLE.removable,
  rework: FLAG_STYLE.rework, 'late-defect': FLAG_STYLE.rework, incomplete: FLAG_STYLE.rework, variation: FLAG_STYLE.rework,
};
const REDESIGN_STYLE: Record<Redesign, string> = {
  remove: 'bg-[#E7F6EC] text-[#1A7F37]', prevent: 'bg-[#E7F6EC] text-[#1A7F37]', delegate: 'bg-brand-soft text-brand-dark',
  prepare: 'bg-brand-soft text-brand-dark', keep: 'bg-[#EEF0F4] text-muted', control: 'bg-brand-soft text-eyebrow',
};
/** What the evidence says about one of the seller's ideas: an icon and a word for each answer, never the colour alone. */
const VERDICT: Record<HypothesisVerdict['verdict'], { icon: typeof CircleCheck; key: Key; tone: string }> = {
  yes: { icon: CircleCheck, key: 'today.verdict.yes', tone: 'text-[#1A7F37]' },
  partly: { icon: CircleMinus, key: 'today.verdict.partly', tone: 'text-[#8A5A00]' },
  no: { icon: CircleX, key: 'today.verdict.no', tone: 'text-[#B42318]' },
};
const CHIP = 'rounded-full px-2 text-[11px] font-semibold leading-[18px]';

/** One problem: its kind, how sure we are, its title and one line; what we saw, why, what changes and the question to ask on demand. */
function ProblemItem({ p, view, lit, onFocus }: { p: ProcessProblem; view: 'asIs' | 'toBe'; lit: boolean; onFocus: (id: string | null) => void }) {
  const { t, dir } = useT();
  const [open, setOpen] = useState(false);
  const more = useId();
  // What the analysis wrote reads in its own direction (an English problem in a Hebrew or Arabic page keeps its start and its full stop).
  const own = ownDirection([p.title, p.change, p.evidence.text].join(' '), dir);
  const change = p.change ? (
    <div className="flex items-start gap-1.5 text-[12.5px] leading-snug">
      <span className={cx(CHIP, 'shrink-0', REDESIGN_STYLE[p.redesign])}>{t(redesignKey[p.redesign])}</span>
      <span dir={own} className="min-w-0">{p.change}</span>
    </div>
  ) : null;
  return (
    <li onMouseEnter={() => onFocus(p.id)} onMouseLeave={() => onFocus(null)} onFocus={() => onFocus(p.id)} onBlur={() => onFocus(null)}
      className={cx('space-y-1.5 px-4 py-3 transition', lit ? 'bg-wash' : 'hover:bg-canvas')}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cx(CHIP, PROBLEM_STYLE[p.kind])}>{t(problemKey[p.kind])}</span>
        <span className={cx(CHIP, FIRM.includes(p.evidence.class) ? 'bg-[#E7F6EC] text-[#1A7F37]' : 'bg-[#FFF8EC] text-[#7A4B00]')}>{t(evidenceKey[p.evidence.class])}</span>
      </div>
      <p dir={own} className="text-[13.5px] font-semibold leading-snug">{p.title}</p>
      {view === 'toBe' ? change : p.steps.length > 0 && (
        <p dir={own} className="truncate text-[12.5px] text-muted" title={p.steps.join(' · ')}><span className="font-medium text-ink">{t('today.steps')}:</span> {p.steps.join(' · ')}</p>
      )}
      <button type="button" aria-expanded={open} aria-controls={more} onClick={() => setOpen(!open)}
        className="rounded text-[12px] font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand/40">
        {open ? t('common.less') : t('common.more')}
      </button>
      {open && (
        <div id={more} className="space-y-1.5">
          <p dir={own} className="text-[12.5px] leading-snug"><span className="font-medium">{t('diagnosis.saw')}:</span> <span className="text-muted">{p.evidence.text}</span></p>
          {(p.evidence.quote || p.evidence.source) && (
            <p dir={ownDirection(p.evidence.quote || p.evidence.source, dir)} className="border-s-2 border-line ps-2 text-[12px] leading-snug text-muted">{p.evidence.quote ? `“${p.evidence.quote}”` : ''}{p.evidence.quote && p.evidence.source ? ' — ' : ''}{p.evidence.source}</p>
          )}
          {p.cause && <p dir={own} className="text-[12.5px] leading-snug"><span className="font-medium">{t('diagnosis.cause')}:</span> {p.cause}</p>}
          {view === 'asIs' && change}
          {p.outcomes.length > 0 && <p dir={own} className="text-[12px] leading-snug text-muted"><span className="font-medium text-ink">{t('diagnosis.moves')}:</span> {p.outcomes.join(' · ')}</p>}
          {p.question && <p dir={own} className="rounded-md bg-[#FFF8EC] px-2 py-1 text-[12px] leading-snug text-[#7A4B00]"><span className="font-medium">{t('diagnosis.question')}:</span> {p.question}</p>}
        </div>
      )}
    </li>
  );
}

/** One idea the seller expected to find, on one line with the evidence's answer; why, the evidence and what it changes on demand. */
function VerdictItem({ v }: { v: HypothesisVerdict }) {
  const { t, dir } = useT();
  const [open, setOpen] = useState(false);
  const more = useId();
  const s = VERDICT[v.verdict];
  const Icon = s.icon;
  const own = ownDirection([v.why, v.evidence, v.effect].join(' '), dir);
  return (
    <li className="px-4 py-2.5">
      <button type="button" aria-expanded={open} aria-controls={more} onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-2 rounded text-start text-[13px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
        <span className={cx('inline-flex shrink-0 items-center gap-1 font-semibold', s.tone)}><Icon className="size-4" aria-hidden />{t(s.key)}</span>
        <span dir={ownDirection(v.idea, dir)} className="min-w-0 flex-1">{v.idea}</span>
        <ChevronDown className={cx('mt-0.5 size-3.5 shrink-0 text-muted transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div id={more} className="mt-1.5 space-y-1 ps-6 text-[12.5px] leading-snug">
          <p dir={own}>{v.why}</p>
          {v.evidence && <p dir={own} className="text-muted"><span className="font-medium text-ink">{t('diagnosis.saw')}:</span> {v.evidence}</p>}
          {v.effect && <p dir={own}><span className="font-medium">{t('today.effect')}:</span> {v.effect}</p>}
        </div>
      )}
    </li>
  );
}

/**
 * Today's process through a Lean and Six Sigma lens, in plain words: what goes wrong, how sure we are, and what the evidence says about the
 * seller's ideas; with Cowork, what it does about each problem, what people still decide and how we check it works. Its sections are tabs
 * with their counts, so none is hidden below the fold; each problem opens for its detail. Pointing at a problem lights up its steps on the
 * canvas. Beside the canvas on a wide screen, below it on a narrow one.
 */
function DiagnosisPanel({ diagnosis, verdicts, view, focus, onFocus }: { diagnosis?: Diagnosis; verdicts: HypothesisVerdict[]; view: 'asIs' | 'toBe'; focus: string | null; onFocus: (id: string | null) => void }) {
  const { t, dir } = useT();
  const order: Redesign[] = ['remove', 'prevent', 'delegate', 'prepare', 'control', 'keep'];
  const all = diagnosis?.problems ?? [];
  const problems = view === 'toBe' ? [...all].sort((a, b) => order.indexOf(a.redesign) - order.indexOf(b.redesign)) : all;
  const practices = diagnosis?.practices ?? [];
  const people = view === 'toBe' && diagnosis ? diagnosis.human.length + diagnosis.controls.length : 0;
  type Section = 'problems' | 'ideas' | 'practices' | 'people';
  const sections: { id: Section; label: string; count: number }[] = [
    ...(problems.length ? [{ id: 'problems' as const, label: t(view === 'toBe' ? 'diagnosis.tab.changes' : 'diagnosis.tab.problems'), count: problems.length }] : []),
    ...(verdicts.length ? [{ id: 'ideas' as const, label: t('today.ideas'), count: verdicts.length }] : []),
    ...(practices.length ? [{ id: 'practices' as const, label: t('diagnosis.tab.practices'), count: practices.length }] : []),
    ...(people ? [{ id: 'people' as const, label: t('diagnosis.tab.people'), count: people }] : []),
  ];
  const [open, setOpen] = useState<Section>('problems');
  const shown = sections.some((s) => s.id === open) ? open : sections[0]?.id ?? 'problems';
  return (
    <aside className="flex max-h-[45%] w-full shrink-0 flex-col overflow-hidden border-t border-line bg-white/80 lg:max-h-none lg:w-[min(26rem,36vw)] lg:border-s lg:border-t-0"
      aria-label={t(view === 'toBe' ? 'diagnosis.titleAgent' : 'diagnosis.title')}>
      <div className="border-b border-line px-4 pb-2 pt-3">
        <h3 className="eyebrow">{t(view === 'toBe' ? 'diagnosis.titleAgent' : 'diagnosis.title')}</h3>
        <p className="mt-1 text-[12.5px] leading-snug text-muted">{t(view === 'toBe' ? 'diagnosis.hintAgent' : 'diagnosis.hint')}</p>
        {diagnosis?.outcome && <p dir={ownDirection(diagnosis.outcome, dir)} className="mt-2 text-[13px] leading-snug"><span className="font-semibold">{t('diagnosis.outcome')}:</span> {diagnosis.outcome}</p>}
        {sections.length > 1 && (
          <div role="tablist" aria-label={t('diagnosis.show')} className="mt-2.5 flex flex-wrap gap-1">
            {sections.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={shown === s.id} onClick={() => setOpen(s.id)}
                className={cx('rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition', shown === s.id ? 'border-brand bg-brand-soft text-ink' : 'border-line text-muted hover:text-ink')}>
                {s.label} <span className="tabular-nums text-muted">{s.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-thin" role="tabpanel">
        {shown === 'problems' && (
          <ul className="divide-y divide-line">
            {problems.map((p) => <ProblemItem key={p.id} p={p} view={view} lit={focus === p.id} onFocus={onFocus} />)}
          </ul>
        )}
        {shown === 'ideas' && <ul className="divide-y divide-line">{verdicts.map((v) => <VerdictItem key={v.idea} v={v} />)}</ul>}
        {shown === 'practices' && (
          <div className="px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold"><BookOpenCheck className="size-3.5 shrink-0 text-brand" />{t('diagnosis.practices')}</p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{t('diagnosis.practicesHint')}</p>
            <ul className="mt-2 space-y-3">
              {practices.map((g) => (
                <li key={g.id} dir={ownDirection([g.practice, g.today, g.change, g.why].join(' '), dir)} className="space-y-1 text-[12.5px] leading-snug">
                  <p className="font-semibold">{g.practice}</p>
                  {view === 'asIs'
                    ? <p><span className="font-medium">{t('diagnosis.today')}:</span> {g.today}</p>
                    : <p><span className="font-medium">{t('diagnosis.change')}:</span> {g.change}</p>}
                  <p className="text-muted">{g.why}</p>
                  <p className="text-[11.5px] text-muted">
                    {t('diagnosis.source')}: {g.url ? <a href={g.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">{g.source}</a> : g.source}
                    {' · '}{t(evidenceKey[g.evidence])}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {shown === 'people' && diagnosis && <div className="grid gap-3 p-3"><PeopleNotes diagnosis={diagnosis} /></div>}
      </div>
    </aside>
  );
}

/** A skill, drawn behind its own steps and the tool calls it makes. */
function FrameNode({ data }: NodeProps<Node<FrameData>>) {
  return (
    <div className="pointer-events-none rounded-[18px] border-[1.5px] border-dashed"
      style={{ width: data.w, height: data.h, background: `${FRAME_STYLE.fill}d9`, borderColor: `${FRAME_STYLE.stroke}73` }} />
  );
}

/** The skill's name, over any line that passes behind it. */
function FrameTitleNode({ data }: NodeProps<Node<FrameTitleData>>) {
  return (
    <div dir={ownDirection(data.text, 'ltr')} className="pointer-events-none truncate rounded-full px-2 text-[10.5px] font-bold" title={data.title}
      style={{ width: data.w, height: data.h, lineHeight: `${data.h}px`, background: FRAME_STYLE.fill, color: FRAME_STYLE.text }}>{data.text}</div>
  );
}

function Marks({ mark }: { mark: ToolMark }) {
  const { t } = useT();
  const purpose = (p: string) => (['collect', 'review', 'present', 'record'].includes(p) ? t(`tools.purpose.${p as 'collect'}`) : p);
  const pill = 'flex items-center gap-0.5 rounded-full px-1.5 text-[9.5px] font-bold';
  return (
    <div className="flex shrink-0 gap-1" style={{ height: MARK_H }}>
      {mark.form && (
        <span title={mark.form.picks.length ? t('tools.pickTitle', { args: mark.form.picks.join(', ') }) : t('tools.confirmsBeforeRun')}
          className={cx(pill, 'border border-line bg-white text-brand')} style={{ lineHeight: `${MARK_H - 2}px` }}>
          <ClipboardCheck className="size-2.5" />{t('diagram.form')}
        </span>
      )}
      {mark.app && (
        <span title={mark.app.suggested ? t('tools.appSuggested', { purpose: purpose(mark.app.purpose) }) : t('tools.appTitle', { title: mark.app.title ?? purpose(mark.app.purpose) })}
          className={cx(pill, mark.app.suggested ? 'border border-dashed border-[#116475]/70 bg-white text-[#116475]' : 'border border-[#116475] bg-[#116475] text-white')} style={{ lineHeight: `${MARK_H - 2}px` }}>
          <AppWindow className="size-2.5" />{t('diagram.app')}
        </span>
      )}
    </div>
  );
}

function CardNode({ data, selected }: NodeProps<Node<CardData>>) {
  const { t } = useT();
  const n = data.node;
  const s = KIND_STYLE[n.kind] ?? KIND_STYLE.step;
  return (
    <div className={cx('relative transition-opacity', data.lit === false && 'opacity-35')} style={{ width: NODE_W, height: NODE_H }}
      title={[data.chip, n.detail || n.label, n.tool, ...(n.flags ?? []).map((fl) => t(flagKey[fl]))].filter(Boolean).join('\n')}>
      <svg width={NODE_W} height={NODE_H} className="absolute inset-0 overflow-visible" aria-hidden>
        <path d={shapePath(n.kind)} fill={s.tint} stroke={data.lit ? '#123D70' : s.accent} strokeOpacity={selected || data.lit ? 1 : 0.55} strokeWidth={selected || data.lit ? 2.2 : 1.4}
          style={{ filter: 'drop-shadow(0 1px 2px rgba(18,61,112,0.10))' }} />
        {n.kind === 'file' && <path d={foldPath()} fill="none" stroke={s.accent} strokeOpacity={0.55} strokeWidth={1.4} />}
      </svg>
      <span className="absolute top-1/2 grid size-[30px] -translate-y-1/2 place-items-center rounded-full shadow-sm" style={{ left: 13, background: s.accent }}
        dangerouslySetInnerHTML={{ __html: iconSvg(iconFor(n), '#FFFFFF', 16, 2.2) }} />
      <div className="absolute inset-y-0 flex flex-col justify-center" style={{ left: 52, right: TEXT_RIGHT[n.kind] ?? 10 }}>
        <div className="flex min-w-0 items-center gap-1">
          <span dir={ownDirection(data.chip, 'ltr')} className="min-w-0 flex-1 truncate text-[9.5px] font-semibold uppercase tracking-[0.08em]" style={{ color: s.accent }}>{data.chip}</span>
          {data.mark && <Marks mark={data.mark} />}
          {(n.flags ?? []).slice(0, 2).map((fl) => (
            <span key={fl} className={cx('shrink-0 rounded-full px-1.5 text-[9px] font-bold leading-[14px]', FLAG_STYLE[fl])}>{t(flagKey[fl])}</span>
          ))}
        </div>
        <span dir={ownDirection(n.label, 'ltr')} className="line-clamp-2 text-[13.5px] font-medium leading-[1.18]" style={{ color: s.text }}>{n.label}</span>
        {n.tool && <span className="truncate font-mono text-[10.5px]" style={{ color: s.accent }}>{n.tool}</span>}
      </div>
      {data.tags.map((tag) => (
        <button key={tag.edge} dir={ownDirection(tag.text, 'ltr')} title={`${tag.title}\n${t('diagram.removeLoop')}`} onDoubleClick={(e) => { e.stopPropagation(); data.onRemoveLoop(tag.edge); }}
          className="nodrag absolute truncate rounded-full border border-dashed border-[#AEB5C2] bg-white px-2 text-center text-[10px] leading-[15px] text-muted shadow-sm"
          style={{ left: tag.x, top: tag.y, width: tag.w, height: TAG_H }}>{tag.text}</button>
      ))}
      {n.source && (
        // Where the step comes from: its quote on hover; a click selects the step, and its panel shows the quote and the file.
        <button type="button" title={n.quote ? `“${n.quote}”\n— ${n.source}` : n.source} aria-label={t('today.source', { source: n.source })}
          className="nodrag absolute -end-1.5 -top-1.5 grid size-[18px] place-items-center rounded-full border border-[#C9CEDA] bg-white text-muted shadow-sm outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-brand/40">
          <Quote className="size-2.5" aria-hidden />
        </button>
      )}
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      {/* Anchors only, for a line straight down from the information a step reads into the step below it. */}
      <Handle type="target" position={Position.Top} id="top" isConnectable={false} style={{ opacity: 0, pointerEvents: 'none' }} />
      <Handle type="source" position={Position.Bottom} id="bottom" isConnectable={false} style={{ opacity: 0, pointerEvents: 'none' }} />
    </div>
  );
}

/** Draws the routed path from the layout; while a box is being dragged its lines follow it as simple elbows. */
function RoutedEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, markerEnd, selected }: EdgeProps<Edge<RouteData>>) {
  const pts = data?.points;
  const first = pts?.[0], last = pts?.[pts.length - 1];
  const aligned = Boolean(first && last && Math.abs(first.x - sourceX) < 10 && Math.abs(first.y - sourceY) < 10 && Math.abs(last.x - targetX) < 10 && Math.abs(last.y - targetY) < 10);
  const [elbow] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 9 });
  const at = aligned ? data?.labelAt : undefined;
  return (
    <>
      <BaseEdge id={id} path={aligned ? roundedPath(pts!) : elbow} markerEnd={markerEnd} interactionWidth={14}
        style={{ stroke: selected ? '#2464B4' : data?.back ? '#AEB5C2' : '#61778B', strokeWidth: selected ? 2.2 : data?.back ? 1.4 : 1.6, strokeDasharray: data?.back ? '6 5' : undefined }} />
      {data?.short && at && (
        <EdgeLabelRenderer>
          <div dir={ownDirection(data.short, 'ltr')} className="nodrag nopan pointer-events-auto absolute max-w-[200px] truncate rounded-full border border-line bg-white px-2 text-[10.5px] leading-[17px] text-muted shadow-sm"
            style={{ transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)` }} title={data.label}>{data.short}</div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const nodeTypes = { card: CardNode, frame: FrameNode, frameTitle: FrameTitleNode };
const NO_MARKS: Record<string, ToolMark> = {};
const edgeTypes = { routed: RoutedEdge };
const KINDS: NodeKind[] = ['step', 'decision', 'skill', 'workiq', 'connector', 'mcp', 'file', 'user', 'system'];
let counter = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;
const cellOf = (n: { x?: number; y?: number }) => cellAt(n.x ?? 0, n.y ?? 0);

function Canvas({ initial, view, onSave, workshopId, highlight }: { initial: Diagram; view: 'asIs' | 'toBe'; onSave: (d: Diagram) => void; workshopId: string; highlight?: string[] }) {
  const { workshop } = useWorkshop();
  const i18n = useT();
  const { t } = i18n;
  // Each skill is drawn around its own steps and the tool calls it makes; tools show the app or form they open.
  const words = useMemo<DiagramText>(() => ({
    kind: (k) => t(`diagram.kind.${k}`), returnsTo: (label) => t('diagram.returnsTo', { label }),
    ...(view === 'toBe' ? { skills: skillInfo(workshop), marks: toolMarks(workshop), markLabel: { app: t('diagram.app'), form: t('diagram.form') } } : {}),
  }), [t, view, workshop.suggestions, workshop.toolNeeds, workshop.servers]); // eslint-disable-line react-hooks/exhaustive-deps
  const marks = words.marks ?? NO_MARKS;
  const [diagram, setDiagram] = useState<Diagram>(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const flow = useReactFlow();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef(false);
  const placed = useMemo(() => place(diagram, words), [diagram, words]);

  // A save in flight returns the version already on screen; never let it overwrite newer local edits.
  useEffect(() => { if (!pending.current) setDiagram(initial); }, [initial]);

  const commit = useCallback((next: Diagram) => {
    setDiagram(next);
    pending.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { pending.current = false; onSave(next); }, 700);
  }, [onSave]);

  // Pin every box to the cell it shows now, so one move leaves the rest of the picture exactly as it is.
  const frozen = useCallback((d: Diagram): Diagram => freeze(d, words), [words]);

  const removeLoop = useCallback((edge: string) => commit({ ...diagram, edges: diagram.edges.filter((e) => e.id !== edge) }), [diagram, commit]);

  const nodes: Node[] = useMemo(() => [
    // Frames first, so they sit behind the boxes and their lines; their titles sit over the lines.
    ...placed.frames.flatMap((f, i): Node[] => {
      const title = frameTitle(f);
      const fixed = { draggable: false, selectable: false, focusable: false, connectable: false, style: { pointerEvents: 'none' as const } };
      return [
        { id: `frame:${i}`, type: 'frame', position: { x: f.x, y: f.y }, data: { w: f.w, h: f.h } satisfies FrameData, zIndex: -1, ...fixed },
        { id: `frame-title:${i}`, type: 'frameTitle', position: { x: title.x, y: title.y }, data: { text: title.text, title: f.title, w: title.w, h: title.h } satisfies FrameTitleData, ...fixed },
      ];
    }),
    ...placed.nodes.map((n): Node => ({
      id: n.id, type: 'card', position: { x: n.x, y: n.y }, selected: n.id === selected,
      data: {
        node: n, chip: n.chip, ...(n.tool && marks[n.tool] ? { mark: marks[n.tool] } : {}), tags: returnTags(n, words).map((tag) => ({ ...tag, x: tag.x - n.x, y: tag.y - n.y })), onRemoveLoop: removeLoop,
        ...(highlight ? { lit: highlight.includes(n.label.trim().toLowerCase()) } : {}),
      } satisfies CardData,
    })),
  ], [placed, selected, removeLoop, words, marks, highlight]);

  const edges: Edge[] = useMemo(() => placed.routes.map((r) => ({
    id: r.id, source: r.from, target: r.to, type: 'routed', ...(r.drop ? { sourceHandle: 'bottom', targetHandle: 'top' } : {}),
    data: { points: r.points, back: r.back, label: r.label, short: r.short, labelAt: r.labelAt } satisfies RouteData,
    markerEnd: { type: MarkerType.ArrowClosed, color: r.back ? '#AEB5C2' : '#61778B', width: 14, height: 14 },
  })), [placed.routes]);

  const [liveNodes, setLiveNodes] = useState<Node[]>(nodes);
  useEffect(() => setLiveNodes(nodes), [nodes]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setLiveNodes((ns) => applyNodeChanges(changes, ns));
    const removed = changes.filter((c) => c.type === 'remove').map((c) => (c as { id: string }).id);
    if (removed.length) {
      commit({ ...diagram, nodes: diagram.nodes.filter((n) => !removed.includes(n.id)), edges: diagram.edges.filter((e) => !removed.includes(e.from) && !removed.includes(e.to)) });
      setSelected(null);
    }
    const sel = changes.find((c) => c.type === 'select' && (c as { selected: boolean }).selected) as { id: string } | undefined;
    if (sel) setSelected(sel.id);
  }, [diagram, commit]);

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    const removed = changes.filter((c) => c.type === 'remove').map((c) => (c as { id: string }).id);
    if (removed.length) commit({ ...diagram, edges: diagram.edges.filter((e) => !removed.includes(e.id)) });
  }, [diagram, commit]);

  // Boxes snap to cells; a box dropped onto another swaps places with it.
  const onNodeDragStop = useCallback((_: unknown, _node: Node, moved: Node[]) => {
    commit(moveTo(diagram, moved.filter((m) => m.type === 'card').map((m) => ({ id: m.id, x: m.position.x, y: m.position.y })), words));
  }, [diagram, commit, words]);

  const onConnect = useCallback((c: Connection) => {
    if (!c.source || !c.target || c.source === c.target) return;
    commit({ ...diagram, edges: [...diagram.edges, { id: uid('e'), from: c.source, to: c.target }] });
  }, [diagram, commit]);

  const laneFor = (kind: NodeKind, lanes: Lane[]): { lanes: Lane[]; lane: string } => {
    const wanted = kind === 'user' ? 'user' : kind === 'workiq' ? 'workiq' : kind === 'connector' ? 'connector' : kind === 'file' ? 'file' : kind === 'mcp' || kind === 'system' ? 'system' : kind === 'skill' ? 'skill' : undefined;
    const found = lanes.find((l) => l.kind === wanted) ?? lanes[0];
    if (found) return { lanes, lane: found.id };
    const lane = { id: uid('l'), label: view === 'toBe' ? t('diagram.laneUser') : t('diagram.laneTeam'), kind: (view === 'toBe' ? 'user' : 'role') as Lane['kind'] };
    return { lanes: [...lanes, lane], lane: lane.id };
  };

  const addNode = (kind: NodeKind) => {
    const base = frozen(diagram);
    const centre = flow.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const c = freeCellNear(cellAt(Math.max(0, centre.x - NODE_W / 2), Math.max(0, centre.y - NODE_H / 2)), new Set(base.nodes.map((n) => cellKey(cellOf(n)))));
    const { lanes, lane } = laneFor(kind, base.lanes);
    const node: DiagramNode = { id: uid('n'), lane, kind, label: kind === 'decision' ? t('diagram.newDecision') : t('diagram.newStep'), x: c.col * PITCH_X, y: c.row * PITCH_Y };
    commit({ ...base, lanes, nodes: [...base.nodes, node] });
    setSelected(node.id);
  };

  const tidy = () => {
    const next = { ...diagram, grid: false, nodes: diagram.nodes.map(({ x: _x, y: _y, ...n }) => n) };
    commit(next);
    const p = place(next, words);
    setTimeout(() => void flow.fitBounds({ x: p.minX, y: p.minY, width: p.width, height: p.height }, { padding: 0.03, duration: 300 }), 60);
  };

  const current = diagram.nodes.find((n) => n.id === selected);
  const setCurrent = (patch: Partial<DiagramNode>) => {
    if (!current) return;
    commit({ ...diagram, nodes: diagram.nodes.map((n) => (n.id === current.id ? { ...n, ...patch } : n)) });
  };
  const setOwner = (value: string) => {
    if (value !== '__new') return setCurrent({ lane: value });
    const label = window.prompt(t('diagram.ownerPrompt'));
    if (!label?.trim() || !current) return;
    const lane: Lane = { id: uid('l'), label: label.trim(), kind: view === 'toBe' ? 'skill' : 'role' };
    commit({ ...diagram, lanes: [...diagram.lanes, lane], nodes: diagram.nodes.map((n) => (n.id === current.id ? { ...n, lane: lane.id } : n)) });
  };

  const title = view === 'asIs' ? t('diagram.today') : t('diagram.withAgent');
  const file = view === 'asIs' ? 'today' : 'with-agent';
  const exportSvg = () => { saveBlob(new Blob([diagramSvg(diagram, title, words)], { type: 'image/svg+xml' }), `${file}.svg`); trackUse('export.diagram-svg', workshopId); };
  const exportPng = async () => {
    trackUse('export.diagram-png', workshopId);
    const url = URL.createObjectURL(new Blob([diagramSvg(diagram, title, words)], { type: 'image/svg+xml' }));
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = img.width * 2; canvas.height = img.height * 2;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2, 2);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => blob && saveBlob(blob, `${file}.png`), 'image/png');
  };

  return (
    <div className="relative h-full">
      {/* The map reads left to right in every language; the buttons over it follow the page. */}
      <ReactFlow dir="ltr"
        nodes={liveNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onNodeDragStop={onNodeDragStop} onConnect={onConnect}
        onPaneClick={() => setSelected(null)}
        onEdgeDoubleClick={(_, edge) => {
          const label = window.prompt(t('diagram.connectionLabel'), String((edge.data as RouteData | undefined)?.label ?? ''));
          if (label !== null) commit({ ...diagram, edges: diagram.edges.map((e) => (e.id === edge.id ? { ...e, label: label.trim() || undefined } : e)) });
        }}
        snapToGrid snapGrid={[PITCH_X, PITCH_Y]}
        onInit={(instance) => void instance.fitBounds({ x: placed.minX, y: placed.minY, width: placed.width, height: placed.height }, { padding: 0.03 })}
        minZoom={0.2} maxZoom={2} deleteKeyCode={['Delete', 'Backspace']}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} color="#EFE9E6" />
        <Controls showInteractive={false} position={i18n.dir === 'rtl' ? 'bottom-left' : 'bottom-right'} />
      </ReactFlow>

      <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
        <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => addNode(view === 'toBe' ? 'skill' : 'step')}>{t('diagram.step')}</Button>
        <Button size="sm" onClick={() => addNode('decision')}>{t('diagram.decision')}</Button>
        <Button size="sm" icon={<LayoutGrid className="size-3.5" />} onClick={tidy}>{t('diagram.tidy')}</Button>
      </div>
      <div className="absolute end-3 top-3 flex gap-1.5">
        <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => { void diagramDeck(diagram, title, i18n, file, workshop); trackUse('export.diagram-pptx', workshopId); }}>PowerPoint</Button>
        <Button size="sm" onClick={() => void exportPng()}>PNG</Button>
        <Button size="sm" onClick={exportSvg}>SVG</Button>
      </div>

      {current && (
        <div className="surface absolute bottom-3 start-3 w-[min(20rem,calc(100%-1.5rem))] space-y-2 rounded-2xl p-3">
          {current.source && (
            <p className="flex items-start gap-1.5 rounded-lg bg-wash px-2.5 py-1.5 text-[12px] leading-snug text-muted">
              <Quote className="mt-0.5 size-3 shrink-0" aria-hidden />
              <span className="min-w-0">{current.quote ? `“${current.quote}” — ` : ''}<span className="font-medium text-ink">{current.source}</span></span>
            </p>
          )}
          <Input value={current.label} onChange={(e) => setCurrent({ label: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Select value={current.kind} onChange={(v) => setCurrent({ kind: v as NodeKind })} options={KINDS.map((k) => ({ value: k, label: t(`diagram.kind.${k}`) }))} />
            <Select value={current.lane} onChange={setOwner} options={[...diagram.lanes.map((l) => ({ value: l.id, label: l.label })), { value: '__new', label: t('diagram.newOwner') }]} />
          </div>
          {(current.kind === 'workiq' || current.kind === 'mcp' || current.kind === 'skill') && (
            <Input value={current.tool ?? ''} onChange={(e) => setCurrent({ tool: e.target.value || undefined })} placeholder={current.kind === 'skill' ? t('diagram.toolOptional') : t('diagram.toolName')} />
          )}
          <div className="flex justify-between">
            <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={() => { commit({ ...diagram, nodes: diagram.nodes.filter((n) => n.id !== current.id), edges: diagram.edges.filter((e) => e.from !== current.id && e.to !== current.id) }); setSelected(null); }}>{t('common.delete')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>{t('common.done')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Legend({ kinds, frames, app, form }: { kinds: NodeKind[]; frames?: boolean; app?: boolean; form?: boolean }) {
  const { t } = useT();
  return (
    <div className="ms-auto flex flex-wrap items-center gap-3.5 text-[11px] text-muted">
      {frames && (
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-6 rounded-[5px] border border-dashed" style={{ background: FRAME_STYLE.fill, borderColor: `${FRAME_STYLE.stroke}99` }} />
          {t('diagram.legendSkill')}
        </span>
      )}
      {kinds.map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className="grid size-[18px] place-items-center rounded-full" style={{ background: KIND_STYLE[k].accent }}
            dangerouslySetInnerHTML={{ __html: iconSvg(iconFor({ kind: k, label: '' }), '#FFFFFF', 11, 2.4) }} />
          {t(`diagram.kind.${k}`)}
        </span>
      ))}
      {form && (
        <span className="flex items-center gap-1.5">
          <span className="flex items-center gap-0.5 rounded-full border border-line bg-white px-1 text-[9.5px] font-semibold leading-[14px] text-brand"><ClipboardCheck className="size-2.5" />{t('diagram.form')}</span>
          {t('tools.legendForm')}
        </span>
      )}
      {app && (
        <span className="flex items-center gap-1.5">
          <span className="flex items-center gap-0.5 rounded-full bg-[#116475] px-1 text-[9.5px] font-semibold leading-[14px] text-white"><AppWindow className="size-2.5" />{t('diagram.app')}</span>
          {t('tools.legendApp')}
        </span>
      )}
    </div>
  );
}

/**
 * The one thing to do with today's process: check it with the customer and confirm it, which makes the new way from it (or only confirms it,
 * when the new way already follows it). Once confirmed it says so, and offers to make the new way if there is none yet.
 */
function TodayBar() {
  const { t, f } = useT();
  const { workshop: w, save, run, busy, notify } = useWorkshop();
  const [confirming, setConfirming] = useState(false);
  const job = busy('analyse');
  const done = stagesDone(w);
  if (!hasToday(w) || (!job && done.today && done.design && !w.todayConfirmedAt)) return null;
  const confirm = async () => {
    setConfirming(true);
    try {
      await save({ confirmToday: true });
      if (!done.design) await run({ kind: 'analyse', scope: 'design' });
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setConfirming(false);
    }
  };
  const confirmed = w.todayConfirmedAt && (
    <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-[#1A7F37]"><Check className="size-4 shrink-0" aria-hidden />{t('today.confirmed', { date: f.date(w.todayConfirmedAt) })}</p>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-white/80 px-4 py-2">
      {job ? <JobLine job={job} className="min-w-0 flex-1" />
        : !done.today ? (
          <>
            <p className="min-w-0 flex-1 text-sm text-muted">{t('today.check')}</p>
            <Button variant="primary" size="sm" icon={<Check className="size-3.5" />} busy={confirming} onClick={() => void confirm()}>
              {t(done.design ? 'today.confirm' : 'today.confirmAndDesign')}
            </Button>
          </>
        ) : !done.design ? (
          <>
            {confirmed || <span className="flex-1" />}
            <Button variant="primary" size="sm" icon={<Sparkles className="size-3.5" />} onClick={() => void run({ kind: 'analyse', scope: 'design' })}>{t('today.design')}</Button>
          </>
        ) : confirmed}
    </div>
  );
}

/** The new way was made before today was drawn again: a short notice, and the way to make it again from today. */
function StaleBar() {
  const { t } = useT();
  const { run, busy } = useWorkshop();
  const job = busy('analyse');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-200 bg-[#FFF8EC] px-4 py-2">
      {job ? <JobLine job={job} className="min-w-0 flex-1" /> : (
        <>
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-[#7A4B00]"><RefreshCw className="size-3.5 shrink-0" aria-hidden />{t('design.stale')}</p>
          <Button size="sm" variant="primary" icon={<Sparkles className="size-3.5" />} onClick={() => void run({ kind: 'analyse', scope: 'design' })}>{t('design.again')}</Button>
        </>
      )}
    </div>
  );
}

/**
 * Planned skills the picture does not draw: ones the person described after the new way was made, or ones a run left out of it. They
 * are built and named to each other all the same, so the notice says which, and offers to make the new way again so that it draws them.
 */
function UndrawnBar({ skills }: { skills: SkillSuggestion[] }) {
  const { t, locale } = useT();
  const { run, busy } = useWorkshop();
  const job = busy('analyse');
  const names = new Intl.ListFormat(locale, { type: 'conjunction' }).format(skills.map((s) => s.title));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-200 bg-[#FFF8EC] px-4 py-2">
      {job ? <JobLine job={job} className="min-w-0 flex-1" /> : (
        <>
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-[#7A4B00]"><AlertTriangle className="size-3.5 shrink-0" aria-hidden />{t('design.undrawn', { count: skills.length, names })}</p>
          <Button size="sm" variant="primary" icon={<Sparkles className="size-3.5" />} onClick={() => void run({ kind: 'analyse', scope: 'design' })}>{t('design.again')}</Button>
        </>
      )}
    </div>
  );
}

/**
 * A process map of the workshop on a canvas whose edits are saved: today's process (the Today tab, with the confirmation that makes the new
 * way) or the process with the agent (the With agent tab, with a notice when today has changed since), with the diagnosis and the verdicts
 * on the seller's ideas beside it, or below it on a narrow screen (it can be hidden). `toolbar` adds controls at the start of its bar.
 */
export function DiagramTab({ view, toolbar }: { view: 'toBe' | 'asIs'; toolbar?: ReactNode }) {
  const { t } = useT();
  const { workshop, save, busy, openTab } = useWorkshop();
  const diagram = view === 'toBe' ? workshop.toBe : workshop.asIs;
  const onSave = useCallback((d: Diagram) => void save({ [view]: d }), [save, view]);
  const kinds = useMemo(() => KINDS.filter((k) => diagram?.nodes.some((n) => n.kind === k)), [diagram]);
  const extras = useMemo(() => {
    if (view !== 'toBe' || !diagram) return {};
    const marks = toolMarks(workshop);
    const shown = diagram.nodes.flatMap((n) => (n.tool && marks[n.tool] ? [marks[n.tool]] : []));
    return { frames: diagram.nodes.some((n) => n.kind === 'skill'), app: shown.some((m) => m.app), form: shown.some((m) => m.form) };
  }, [view, diagram, workshop]);
  const diagnosis = useMemo(() => {
    const d = workshop.diagnosis;
    if (!d?.problems?.length) return undefined;
    if (view === 'asIs') return d;
    // With the agent, only what the new way has decided: a problem from today alone has no change yet.
    const problems = d.problems.filter((p) => p.change);
    return problems.length ? { ...d, problems, practices: (d.practices ?? []).filter((g) => g.change) } : undefined;
  }, [workshop.diagnosis, view]);
  const verdicts = useMemo(() => (view === 'asIs' ? workshop.verdicts ?? [] : []), [workshop.verdicts, view]);
  const undrawn = useMemo(() => (view === 'toBe' ? undrawnSkills(workshop.suggestions ?? [], diagram) : []), [view, workshop.suggestions, diagram]);
  const side = Boolean(diagnosis || verdicts.length);
  // Beside the canvas on a wide screen; on a narrow one it starts hidden, so the map has room.
  const [panel, setPanel] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches);
  const [focus, setFocus] = useState<string | null>(null);
  // The steps of the problem pointed at, lit up on today's canvas.
  const highlight = useMemo(() => {
    const p = view === 'asIs' && focus ? diagnosis?.problems.find((x) => x.id === focus) : undefined;
    return p ? p.steps.map((s) => s.trim().toLowerCase()) : undefined;
  }, [view, focus, diagnosis]);
  const job = busy('analyse');
  const empty = view === 'asIs' || !hasToday(workshop)
    ? <Empty title={t('today.empty')} action={job ? <JobLine job={job} /> : <Button icon={<ArrowRight className="size-4" />} onClick={() => openTab?.('evidence')}>{t('today.goEvidence')}</Button>} />
    : <Empty title={t('design.empty')} action={job ? <JobLine job={job} /> : <Button icon={<ArrowRight className="size-4" />} onClick={() => openTab?.('today')}>{t('design.goToday')}</Button>} />;
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b border-line bg-white/70 px-4 py-2 backdrop-blur">
        {toolbar}
        {side && (
          <button type="button" onClick={() => setPanel(!panel)} aria-pressed={panel} className={cx('ms-1 inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm', panel ? 'bg-[#F1F8FC] font-medium text-brand-dark' : 'text-muted hover:bg-wash')}>
            <Stethoscope className="size-3.5" />{t('diagnosis.show')}
          </button>
        )}
        <Legend kinds={kinds} {...extras} />
      </div>
      {diagram && view === 'asIs' && <TodayBar />}
      {diagram && view === 'toBe' && designStale(workshop) && <StaleBar />}
      {diagram && view === 'toBe' && !designStale(workshop) && undrawn.length > 0 && <UndrawnBar skills={undrawn} />}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-[18rem] min-w-0 flex-1">
          {diagram ? (
            <ReactFlowProvider key={view}>
              <Canvas initial={diagram} view={view} onSave={onSave} workshopId={workshop.id} highlight={highlight} />
            </ReactFlowProvider>
          ) : empty}
        </div>
        {side && panel && <DiagnosisPanel diagnosis={diagnosis} verdicts={verdicts} view={view} focus={focus} onFocus={setFocus} />}
      </div>
    </div>
  );
}
