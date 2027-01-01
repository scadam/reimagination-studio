'use client';

import { BriefcaseBusiness, Check, ChevronRight, Copy, FolderOpen, GripVertical, MoreHorizontal, Plus, Presentation, Search, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ReviewStatus, Tree } from '@/lib/model';
import { inOrder, workshopsOf } from '@/lib/order';
import { isAccountProcess } from '@/lib/position/customer';
import type { AreaStatus, CustomerAreas } from '@/lib/position/load';
import { hideName } from '@/lib/hide-name';
import { api, importPack } from './api';
import { ownDirection } from './direction';
import { Discover, type Reference } from './discovery';
import { useT } from './i18n';
import { PluginCard } from './plugin-card';
import { usePresenter } from './presenter';
import { TopBar, useMe } from './topbar';
import { Badge, Button, cx, Input, Modal, Toast } from './ui';
import { WorkspaceSwitch } from './workspace';

type Kind = 'customer' | 'process' | 'workshop';
/** A piece of work, not the account plan that Cowork keeps under its own process for an organisation (plan-account): that one is read-only. */
const isWork = (p: { name: string }) => !isAccountProcess(p.name);
type Created = { id: string; name?: string; customerId?: string; processId?: string; outsideSample?: boolean };
/** What a row being dragged carries: only the studio's own rows can be dropped in a list, and only in their own. */
const ROW = 'application/x-studio-row';
const DROP_LINE = 'pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-full bg-brand';
/** From this many rows, a column has a box to find one. */
const FIND_FROM = 7;
const STATUS_TONE: Record<ReviewStatus, 'green' | 'amber' | 'red' | 'blue'> = { on_track: 'green', at_risk: 'amber', blocked: 'red', done: 'blue' };

type Action = { label: string; run: () => void; danger?: boolean };
type Row = { id: string; name: string; tag?: string; meta?: ReactNode; sub?: ReactNode; sample?: boolean; actions: Action[] };
type CustomerDraft = { name: string; tpid: string };
type AreaDraft = { name: string; unit: string };
type Editing = { kind: 'customer'; id: string; name: string; tpid?: number } | { kind: 'process'; id: string; name: string; unit?: string };

/** The tree with one list in the order the person gave it, as the server saves it. */
function arrange(tree: Tree, kind: Kind, parentId: string | undefined, ids: string[]): Tree {
  if (kind === 'customer') return { ...tree, customers: inOrder(tree.customers, ids) };
  if (kind === 'process') return { ...tree, processes: inOrder(tree.processes, ids) };
  return { ...tree, workshops: inOrder(tree.workshops, ids), processes: tree.processes.map((p) => (p.id === parentId ? { ...p, workshopsOrdered: true } : p)) };
}

/** Open a workshop pack someone shared: it lands under its organisation and process, ready to carry on. */
function ImportButton({ onImported, onError }: { onImported: (workshopId: string) => void; onError: (message: string) => void }) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { onImported(await importPack(file)); }
    catch (e) { onError((e as Error).message); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  return (
    <>
      <input ref={input} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <Button size="sm" busy={busy} icon={<Upload className="size-3.5" />} title={t('home.importHint')} onClick={() => input.current?.click()}>
        {busy ? t('home.importing') : t('home.import')}
      </Button>
    </>
  );
}

/** A row's menu (rename, copy, move, delete…): always visible, so it can be found and used on a touch screen too. */
function ItemMenu({ actions }: { actions: Action[] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!actions.length) return null;
  return (
    <div ref={box} className="relative" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button className="rounded p-1 text-muted hover:bg-gray-100 hover:text-ink" onClick={() => setOpen(!open)} aria-label={t('common.more')} aria-haspopup="menu" aria-expanded={open}>
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div role="menu" className="absolute end-0 z-20 mt-1 w-48 rounded-md border border-line bg-white py-1 text-sm shadow-lg">
          {actions.map((a) => (
            <button key={a.label} role="menuitem" className={cx('block w-full px-3 py-1.5 text-start', a.danger ? 'text-red-700 hover:bg-red-50' : 'hover:bg-wash')}
              onClick={() => { setOpen(false); a.run(); }}>{a.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Copies the words to say in Cowork. */
function CopyButton({ text, onCopied }: { text: string; onCopied: (message: string) => void }) {
  const { t } = useT();
  return (
    <button className="inline-flex shrink-0 rounded p-0.5 align-middle text-muted hover:bg-gray-100 hover:text-brand" title={t('home.progress.copy')} aria-label={t('home.progress.copy')}
      onClick={(e) => { e.stopPropagation(); void navigator.clipboard?.writeText(text).then(() => onCopied(t('home.progress.copied')), () => undefined); }}>
      <Copy className="size-3.5" />
    </button>
  );
}

/** The four moments of a team's work (the demo, Workshop 1, Workshop 2, the pilot), filled in as each is done. */
function Dots({ done, total }: { done: number; total: number }) {
  const { t } = useT();
  const said = t('home.progress.steps', { done, total });
  return (
    <span className="flex shrink-0 gap-0.5" role="img" aria-label={said} title={said}>
      {Array.from({ length: total }, (_, i) => <span key={i} className={cx('size-1.5 rounded-full', i < done ? 'bg-brand' : 'bg-line')} />)}
    </span>
  );
}

/** How far a team, process or function has got: its furthest workshop's moment and its latest monthly review. */
function AreaLine({ status, count, sample }: { status?: AreaStatus; count: number; sample?: boolean }) {
  const { t, f } = useT();
  if (!count) return <span className="text-xs text-muted">{t('home.noWorkshopYet')}</span>;
  if (!status || sample) return null;
  const review = status.review;
  const said = review && (review.blockers ?? review.help_needed ?? review.next_steps ?? review.learnings);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Dots done={status.done} total={status.total} />
      <span className="min-w-0 truncate text-xs text-muted" title={t(`start.stage.${status.current}`)}>{t(`home.moment.${status.current}`)}</span>
      {review?.status && (
        <Badge tone={STATUS_TONE[review.status]} className="shrink-0" title={[f.date(review.date), said].filter(Boolean).join(' · ')}>
          {t(`home.progress.status.${review.status}`)}
        </Badge>
      )}
    </span>
  );
}

/** The account plan Cowork keeps for the organisation: read-only, with the date of its figures. */
function AccountLink({ account }: { account: { workshop_id: string; as_at?: string } }) {
  const { t, f } = useT();
  return (
    <Link href={`/w/${account.workshop_id}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand">
      <BriefcaseBusiness className="size-3.5" />{account.as_at ? t('home.progress.account', { date: f.date(account.as_at) }) : t('account.plan')}
    </Link>
  );
}

/**
 * The selected team's next step, as the words to say in Cowork. The copy names the workshop too ([w_…], as the start card's Continue
 * does), so that Cowork goes straight to this team's workshop when the organisation has many.
 */
function NextStep({ say, workshopId, onCopied }: { say: string; workshopId: string; onCopied: (message: string) => void }) {
  const { t } = useT();
  return (
    <div className="mb-2 rounded-xl border border-brand/25 bg-brand-soft/50 px-3 py-2">
      <p className="flex flex-wrap items-baseline gap-x-1.5"><span className="eyebrow">{t('home.nextStep')}</span><span className="text-[11.5px] text-muted">· {t('home.sayInCowork')}</span></p>
      <p className="mt-0.5 flex items-start gap-1.5 text-[13px] font-medium text-ink"><span className="min-w-0 flex-1">“{say}”</span><CopyButton text={`${say} [${workshopId}]`} onCopied={onCopied} /></p>
    </div>
  );
}

/** The add button at the top of a column; it opens the column's own small form in its place. */
function Adder({ label, next, children }: { label: string; next?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return <div className="mb-2 space-y-2 rounded-xl border border-brand/30 bg-white p-2.5">{children(() => setOpen(false))}</div>;
  return (
    <button onClick={() => setOpen(true)} className={cx('mb-1 flex w-full items-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-start text-sm transition',
      next ? 'border-brand/60 bg-brand-soft font-medium text-brand-dark hover:border-brand' : 'border-line text-muted hover:border-brand/40 hover:text-brand-dark')}>
      <Plus className="size-4 shrink-0" />{label}
    </button>
  );
}

function FormButtons({ busy, label, onCancel, onSubmit }: { busy: boolean; label: string; onCancel: () => void; onSubmit: () => void }) {
  const { t } = useT();
  return (
    <div className="flex justify-end gap-2">
      <Button size="sm" variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>
      <Button size="sm" variant="primary" busy={busy} onClick={onSubmit}>{label}</Button>
    </div>
  );
}

/** Runs a form's save once at a time; a refusal leaves the form open with what was typed (the toast says why). */
function useSubmit<V>(save: (value: V) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const submit = async (value: V) => {
    if (busy) return;
    setBusy(true);
    try { await save(value); } catch { /* shown in a toast */ } finally { setBusy(false); }
  };
  return { busy, submit };
}

/** An organisation: its name and, so that Cowork finds the same organisation, its account number. */
function CustomerForm({ initial, label, onCancel, onSave }: { initial?: CustomerDraft; label: string; onCancel: () => void; onSave: (value: CustomerDraft) => Promise<void> }) {
  const { t } = useT();
  const [v, setV] = useState<CustomerDraft>(initial ?? { name: '', tpid: '' });
  const { busy, submit } = useSubmit(onSave);
  const go = () => { if (v.name.trim()) void submit(v); };
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') onCancel(); };
  return (
    <>
      <Input autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={t('home.customerName')} aria-label={t('home.customerName')} onKeyDown={keys} />
      <Input value={v.tpid} onChange={(e) => setV({ ...v, tpid: e.target.value })} placeholder={t('home.tpidOptional')} aria-label={t('home.tpid')} inputMode="numeric" onKeyDown={keys} />
      <FormButtons busy={busy} label={label} onCancel={onCancel} onSubmit={go} />
    </>
  );
}

/** A team, process or function: its name and, when it helps to tell them apart, the part of the business it is in. */
function AreaForm({ initial, label, onCancel, onSave }: { initial?: AreaDraft; label: string; onCancel: () => void; onSave: (value: AreaDraft) => Promise<void> }) {
  const { t } = useT();
  const [v, setV] = useState<AreaDraft>(initial ?? { name: '', unit: '' });
  const { busy, submit } = useSubmit(onSave);
  const go = () => { if (v.name.trim()) void submit(v); };
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') onCancel(); };
  return (
    <>
      <Input autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={t('home.processName')} aria-label={t('home.newProcess')} onKeyDown={keys} />
      <Input value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value })} placeholder={t('home.unitPlaceholder')} aria-label={t('home.unit')} onKeyDown={keys} />
      <FormButtons busy={busy} label={label} onCancel={onCancel} onSubmit={go} />
    </>
  );
}

/** A new workshop: a copy of the team's latest one (its evidence, analysis, case and skills), or an empty one. */
function WorkshopForm({ latest, initial = '', onCancel, onSave }: { latest?: { id: string; name: string }; initial?: string; onCancel: () => void; onSave: (value: { name: string; from?: string }) => Promise<void> }) {
  const { t } = useT();
  const [name, setName] = useState(initial);
  const [copy, setCopy] = useState(Boolean(latest));
  const { busy, submit } = useSubmit(onSave);
  const go = () => void submit({ name: name.trim(), ...(copy && latest ? { from: latest.id } : {}) });
  return (
    <>
      <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('home.workshopName')} aria-label={t('home.workshopName')}
        onKeyDown={(e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') onCancel(); }} />
      {latest && (
        <div role="radiogroup" aria-label={t('home.newWorkshop')} className="space-y-1.5 px-0.5 text-[13px]">
          <label className="flex cursor-pointer items-start gap-2">
            <input type="radio" name="new-workshop" className="mt-1 accent-brand" checked={copy} onChange={() => setCopy(true)} />
            <span className="min-w-0"><span className="font-medium">{t('home.copyLatest', { name: latest.name })}</span><span className="block text-xs text-muted">{t('home.copyLatestHint')}</span></span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="new-workshop" className="accent-brand" checked={!copy} onChange={() => setCopy(false)} />
            <span>{t('home.startEmpty')}</span>
          </label>
        </div>
      )}
      <FormButtons busy={busy} label={t('home.create')} onCancel={onCancel} onSubmit={go} />
    </>
  );
}

/** An organisation's name and account number, or a team's name and part of the business. */
function EditDialog({ editing, onClose, onSave }: { editing: Editing; onClose: () => void; onSave: (value: CustomerDraft | AreaDraft) => Promise<void> }) {
  const { t } = useT();
  return (
    <Modal open onClose={onClose} title={t('home.editTitle', { name: editing.name })}>
      <div className="space-y-2">
        {editing.kind === 'customer'
          ? <CustomerForm initial={{ name: editing.name, tpid: editing.tpid ? String(editing.tpid) : '' }} label={t('common.save')} onCancel={onClose} onSave={onSave} />
          : <AreaForm initial={{ name: editing.name, unit: editing.unit ?? '' }} label={t('common.save')} onCancel={onClose} onSave={onSave} />}
      </div>
    </Modal>
  );
}

/** One of the three steps: an organisation, then a team, process or function at it, then a workshop for that. */
function Column({ step, title, hint, next, items, selected, onSelect, href, adder, lead, footer, onReorder, empty, find }: {
  step: number;
  title: string;
  hint: string;
  /** The step to take now. */
  next?: boolean;
  items: Row[];
  selected?: string;
  onSelect?: (id: string) => void;
  /** Rows that open a page rather than select. */
  href?: (id: string) => string;
  /** The add button and its form, at the top of the list. */
  adder?: ReactNode;
  /** Above the add button: what to do next here. */
  lead?: ReactNode;
  footer?: ReactNode;
  /** The person moved a row (by dragging it, or with Alt+↑ and Alt+↓): every item's id, in the new order. */
  onReorder?: (ids: string[]) => void;
  empty: string;
  /** The placeholder of the box to find a row, shown once the list is long. */
  find?: string;
}) {
  const { t, dir } = useT();
  const router = useRouter();
  const [said, setSaid] = useState('');
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState<string>();
  /** Where the dragged row would land: before the row at this index, or after the last one at `items.length`. */
  const [gap, setGap] = useState<number>();
  const dragged = useRef<string | undefined>(undefined);
  const rows = useRef(new Map<string, HTMLDivElement>());
  const refocus = useRef<string | undefined>(undefined);
  // A row moved with the keyboard keeps the focus wherever it lands.
  useEffect(() => {
    if (!refocus.current) return;
    rows.current.get(refocus.current)?.focus();
    refocus.current = undefined;
  });
  const q = query.trim().toLocaleLowerCase();
  const shown = q ? items.filter((x) => `${x.name} ${x.tag ?? ''}`.toLocaleLowerCase().includes(q)) : items;
  // Rows are moved in the whole list, so not while it is narrowed down.
  const movable = Boolean(onReorder) && items.length > 1 && !q;
  const move = (from: number, to: number) => {
    if (!onReorder || from < 0 || to < 0 || to >= items.length || to === from) return false;
    const ids = items.map((x) => x.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    onReorder(ids);
    setSaid(t('home.reordered', { name: items[from].name, position: to + 1, count: items.length }));
    return true;
  };
  const ours = (types: readonly string[]) => Boolean(dragged.current) && types.includes(ROW);
  /** The gap a row dropped at this height goes into, or nothing when dropping it there would not move it. */
  const landing = (y: number) => {
    const from = items.findIndex((x) => x.id === dragged.current);
    if (from < 0) return undefined;
    let at = items.findIndex((x) => { const r = rows.current.get(x.id)?.getBoundingClientRect(); return Boolean(r && y < r.top + r.height / 2); });
    if (at < 0) at = items.length;
    return at === from || at === from + 1 ? undefined : at;
  };
  return (
    <section className={cx('surface flex min-h-0 flex-col rounded-2xl', next && 'outline-2 -outline-offset-1 outline-brand/50')}>
      <div className="flex items-start gap-3 px-4 pb-2 pt-3.5">
        <span className={cx('mt-px flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold', next ? 'bg-brand text-white' : 'bg-brand-soft text-brand-dark')}>{step}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="eyebrow">{title}</h2>
            {next && <Badge tone="purple">{t('home.nextStep')}</Badge>}
          </div>
          <p className="mt-1 text-[12.5px] leading-snug text-muted">{hint}</p>
        </div>
      </div>
      {find && items.length >= FIND_FROM && (
        <div className="px-3 pb-1">
          <div className="flex items-center gap-2 rounded-lg border border-line bg-white/90 px-2 focus-within:border-brand">
            <Search className="size-3.5 shrink-0 text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={find} aria-label={find} className="h-8 min-w-0 flex-1 bg-transparent text-sm"
              // The box around it shows the focus, so the input draws no outline of its own.
              style={{ outline: 'none' }} />
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto p-2 scroll-thin"
        onDragEnter={(e) => { if (ours(e.dataTransfer.types)) e.preventDefault(); }}
        onDragOver={(e) => {
          if (!ours(e.dataTransfer.types)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          setGap(landing(e.clientY));
        }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setGap(undefined); }}
        onDrop={(e) => {
          if (!ours(e.dataTransfer.types)) return;
          e.preventDefault();
          const from = items.findIndex((x) => x.id === dragged.current), at = landing(e.clientY);
          setGap(undefined);
          if (at !== undefined) move(from, at > from ? at - 1 : at);
        }}>
        {lead}
        {adder}
        {!items.length && <p className="px-3 py-6 text-center text-sm text-muted">{empty}</p>}
        {q && !shown.length && <p className="px-3 py-4 text-center text-sm text-muted">{t('home.findNone')}</p>}
        {shown.map((item) => {
          const index = items.indexOf(item);
          const open = () => (href ? router.push(href(item.id)) : onSelect?.(item.id));
          return (
            <div key={item.id} ref={(el) => { if (el) rows.current.set(item.id, el); else rows.current.delete(item.id); }}
              role="button" tabIndex={0} onClick={open}
              className={cx('group relative flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-start text-sm transition',
                selected === item.id ? 'bg-brand-soft font-medium text-brand-dark shadow-[inset_3px_0_0_var(--color-brand)] rtl:shadow-[inset_-3px_0_0_var(--color-brand)]' : 'hover:bg-wash', dragging === item.id && 'opacity-40')}
              draggable={movable} aria-keyshortcuts={movable ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target === e.currentTarget) open();
                if (movable && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target === e.currentTarget) {
                  e.preventDefault();
                  if (move(index, index + (e.key === 'ArrowUp' ? -1 : 1))) refocus.current = item.id;
                }
              }}
              onDragStart={(e) => {
                dragged.current = item.id;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData(ROW, item.id);
                // Faded a moment later, so the picture of the row the browser drags is not.
                setTimeout(() => { if (dragged.current === item.id) setDragging(item.id); });
              }}
              onDragEnd={() => { dragged.current = undefined; setDragging(undefined); setGap(undefined); }}>
              {movable && (
                <span aria-hidden title={t('home.reorderHint')} className="absolute inset-y-0 start-0 flex w-3 cursor-grab items-center justify-center text-gray-300 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <GripVertical className="size-3.5 shrink-0" />
                </span>
              )}
              {gap === index && <span aria-hidden className={cx(DROP_LINE, '-top-px')} />}
              {gap === items.length && index === items.length - 1 && <span aria-hidden className={cx(DROP_LINE, '-bottom-px')} />}
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-2">
                  {/* A name reads in its own direction (a Latin name in a Hebrew or Arabic page too), so it is cut at its end. */}
                  <span dir={ownDirection(item.name, dir)} className="min-w-0 truncate" title={item.name}>{item.name}</span>
                  {item.tag && <span dir={ownDirection(item.tag, dir)} className="max-w-[45%] shrink-0 truncate rounded-md bg-slate-100 px-1.5 py-px text-[11px] font-normal text-muted" title={item.tag}>{item.tag}</span>}
                  {item.sample && <Badge tone="blue">{t('common.sample')}</Badge>}
                </span>
                {item.sub && <span className="mt-0.5 block font-normal">{item.sub}</span>}
              </span>
              {item.meta !== undefined && <span className="shrink-0 text-xs font-normal text-muted">{item.meta}</span>}
              <ItemMenu actions={item.actions} />
              {!href && <ChevronRight className="size-4 shrink-0 text-gray-300" />}
            </div>
          );
        })}
      </div>
      {footer}
      <p aria-live="polite" className="sr-only">{said}</p>
    </section>
  );
}

/**
 * Where a workshop can go: every team, process or function of every organisation in this workspace, grouped by organisation and searchable.
 * Moving brings together the work of an organisation entered twice; the workshop takes everything in it along.
 */
function MoveDialog({ tree, workshop, onMove, onClose }: { tree: Tree; workshop: { id: string; name: string }; onMove: (processId: string) => Promise<void>; onClose: () => void }) {
  const { t, dir } = useT();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string>();
  const here = tree.workshops.find((w) => w.id === workshop.id)?.processId;
  const groups = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return tree.customers.map((c) => {
      const all = tree.processes.filter((p) => p.customerId === c.id && isWork(p));
      const hit = !q || c.name.toLocaleLowerCase().includes(q);
      return { customer: c, processes: hit ? all : all.filter((p) => `${p.name} ${p.businessUnit ?? ''}`.toLocaleLowerCase().includes(q)) };
    }).filter((g) => g.processes.length);
  }, [tree, query]);
  const choose = async (processId: string) => {
    setBusy(processId);
    try { await onMove(processId); } finally { setBusy(undefined); }
  };
  return (
    <Modal open onClose={onClose} title={t('home.moveTitle', { name: workshop.name })}>
      <p className="mb-3 text-sm text-muted">{t('home.moveHint')}</p>
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-line px-2">
        <Search className="size-4 text-muted" />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('home.moveSearch')} className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </div>
      <div className="max-h-[50vh] overflow-y-auto pe-1 scroll-thin">
        {!groups.length && <p className="px-2 py-4 text-sm text-muted">{t('home.moveNone')}</p>}
        {groups.map((g) => (
          <div key={g.customer.id} className="mb-2">
            <p className="eyebrow px-2 pb-1 pt-2">{g.customer.name}</p>
            {g.processes.map((p) => (
              <button key={p.id} disabled={p.id === here || Boolean(busy)} onClick={() => void choose(p.id)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-sm hover:bg-wash disabled:cursor-default disabled:hover:bg-transparent">
                <ChevronRight className="size-3.5 shrink-0 text-gray-300" />
                {/* The name is cut at its own end; the list stays aligned with the page. */}
                <span dir={ownDirection(p.name, dir)} className="align-list min-w-0 flex-1 truncate" title={p.name}>{p.name}{p.businessUnit ? <span className="text-muted"> · {p.businessUnit}</span> : null}</span>
                {p.id === here && <span className="flex items-center gap-1 text-xs text-muted"><Check className="size-3.5" />{t('home.moveCurrent')}</span>}
                {busy === p.id && <span className="text-xs text-muted">{t('home.moving')}</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
    </Modal>
  );
}

/**
 * Where a team, process or function can go: another organisation in this workspace (not the sample), searchable. All its workshops go with it.
 */
function MoveProcessDialog({ tree, process, onMove, onClose }: { tree: Tree; process: { id: string; name: string }; onMove: (customerId: string) => Promise<void>; onClose: () => void }) {
  const { t, dir } = useT();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string>();
  const here = tree.processes.find((p) => p.id === process.id)?.customerId;
  const q = query.trim().toLocaleLowerCase();
  const customers = tree.customers.filter((c) => !c.sample && (!q || c.name.toLocaleLowerCase().includes(q)));
  const choose = async (customerId: string) => {
    setBusy(customerId);
    try { await onMove(customerId); } finally { setBusy(undefined); }
  };
  return (
    <Modal open onClose={onClose} title={t('home.moveProcessTitle', { name: process.name })}>
      <p className="mb-3 text-sm text-muted">{t('home.moveProcessHint')}</p>
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-line px-2">
        <Search className="size-4 text-muted" />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('home.findCustomer')} aria-label={t('home.findCustomer')} className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </div>
      <div className="max-h-[50vh] overflow-y-auto pe-1 scroll-thin">
        {!customers.length && <p className="px-2 py-4 text-sm text-muted">{t('home.moveNone')}</p>}
        {customers.map((c) => (
          <button key={c.id} disabled={c.id === here || Boolean(busy)} onClick={() => void choose(c.id)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-sm hover:bg-wash disabled:cursor-default disabled:hover:bg-transparent">
            <ChevronRight className="size-3.5 shrink-0 text-gray-300" />
            <span dir={ownDirection(c.name, dir)} className="align-list min-w-0 flex-1 truncate" title={c.name}>{c.name}</span>
            {c.id === here && <span className="flex items-center gap-1 text-xs text-muted"><Check className="size-3.5" />{t('home.moveCurrent')}</span>}
            {busy === c.id && <span className="text-xs text-muted">{t('home.moving')}</span>}
          </button>
        ))}
      </div>
    </Modal>
  );
}

/**
 * The home page: organisations (one for each account, by its number), the teams, processes and functions worked in at the chosen organisation, each
 * with how far it has got, and the workshops of the chosen one, with its next step to say in Cowork. With names hidden, only the chosen
 * organisation shows, as "Organisation", without its account number, account plan, recent work or menus.
 */
export function Home() {
  const { t, f, error, dir } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const [tree, setTree] = useState<Tree | null>(null);
  const [discover, setDiscover] = useState<boolean>();
  const [reference, setReference] = useState<Reference>();
  const [customer, setCustomer] = useState<string>();
  const [process, setProcess] = useState<string>();
  const [status, setStatus] = useState<CustomerAreas & { id: string }>();
  const [toast, setToast] = useState<{ message: string; tone?: 'info' | 'error' } | null>(null);
  const [moving, setMoving] = useState<{ id: string; name: string }>();
  const [movingProcess, setMovingProcess] = useState<{ id: string; name: string }>();
  const [editing, setEditing] = useState<Editing>();
  const { me } = useMe();
  const { presenting } = usePresenter();
  const notify = useCallback((message: string) => setToast({ message }), []);

  const load = useCallback(async () => {
    const data = await api<{ tree: Tree }>('/api/tree');
    setTree(data.tree);
    return data.tree;
  }, []);

  useEffect(() => {
    void load().then((loaded) => {
      const saved = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('studio.home') ?? '{}') as { c?: string; p?: string } : {};
      const c = loaded.customers.find((x) => x.id === saved.c)?.id ?? loaded.customers[0]?.id;
      setDiscover((current) => current ?? (params.get('view') === 'discover' || (params.get('view') !== 'customers' && !loaded.customers.some((x) => !x.sample))));
      setCustomer(c);
      const p = loaded.processes.find((x) => x.id === saved.p && x.customerId === c && isWork(x))?.id ?? loaded.processes.find((x) => x.customerId === c && isWork(x))?.id;
      setProcess(p);
    }).catch((e) => setToast({ message: error((e as Error).message), tone: 'error' }));
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = params.get('github');
    if (g === 'connected') setToast({ message: t('home.githubConnected') });
    if (g === 'failed') setToast({ message: error(params.get('why') ?? t('home.githubFailed')), tone: 'error' });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (tree) localStorage.setItem('studio.home', JSON.stringify({ c: customer, p: process })); }, [tree, customer, process]);

  const customers = tree?.customers ?? [];
  const chosen = customers.find((c) => c.id === customer);
  // With names hidden, the chosen organisation is "Organisation", and its name is hidden wherever another name repeats it.
  const alias = t('presenter.customer');
  const hide = (text: string) => (presenting ? hideName(text, chosen?.name, alias) : text);
  // How far each of the chosen organisation's teams has got, read again whenever the tree changes. The sample organisation has none.
  useEffect(() => {
    if (!customer || !chosen || chosen.sample) { setStatus(undefined); return; }
    let live = true;
    api<CustomerAreas>(`/api/journey?customer=${encodeURIComponent(customer)}`)
      .then((r) => { if (live) setStatus({ ...r, id: customer }); })
      .catch(() => { if (live) setStatus(undefined); });
    return () => { live = false; };
  }, [customer, tree]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (json: object) => {
    try { const r = await api<{ created?: Created; referenceFailed?: boolean }>('/api/tree', { method: 'POST', json }); await load(); return r; }
    catch (e) { setToast({ message: error((e as Error).message), tone: 'error' }); throw e; }
  };
  const del = async (kind: Kind, id: string, name: string) => {
    if (!window.confirm(t('home.deleteConfirm', { name }))) return;
    await act({ action: 'delete', kind, id }).catch(() => undefined);
  };
  /** Saves of new orders go one after another, so the last order given is the one kept. */
  const saving = useRef({ queue: Promise.resolve(), waiting: 0, failed: undefined as Error | undefined });
  /** Shown in the new order at once, then saved; if that fails, the tree is read again to show what was kept. */
  const reorder = (kind: Kind, parentId: string | undefined, ids: string[]) => {
    setTree((current) => current && arrange(current, kind, parentId, ids));
    const s = saving.current;
    s.waiting++;
    s.queue = s.queue
      .then(() => api('/api/tree', { method: 'POST', json: { action: 'reorder', kind, parentId, ids } }))
      .then(() => undefined, (e: Error) => { s.failed ??= e; })
      .then(async () => {
        if (--s.waiting || !s.failed) return;
        const failed = s.failed;
        s.failed = undefined;
        setToast({ message: error(failed.message), tone: 'error' });
        await load().catch(() => undefined);
      });
  };

  const processes = useMemo(() => (tree?.processes ?? []).filter((p) => p.customerId === customer && isWork(p)), [tree, customer]);
  // The account plan's process is left out of the column, but a new order names it too (at the end), as the server checks every one.
  const accountProcesses = useMemo(() => (tree?.processes ?? []).filter((p) => p.customerId === customer && !isWork(p)).map((p) => p.id), [tree, customer]);
  const workshops = useMemo(() => (tree ? workshopsOf(tree, process) : []), [tree, process]);
  const latest = useMemo(() => [...workshops].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0], [workshops]);
  const recent = useMemo(() => {
    if (!tree) return [];
    const accounts = new Map(tree.customers.map((c) => [c.id, c]));
    const areas = new Map(tree.processes.filter(isWork).map((p) => [p.id, accounts.get(p.customerId)]));
    return tree.workshops.filter((w) => areas.has(w.processId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4)
      .map((w) => ({ ...w, sample: areas.get(w.processId)?.sample }));
  }, [tree]);
  const current = status?.id === customer ? status : undefined;
  const areaStatus = useMemo(() => new Map((current?.areas ?? []).map((a) => [a.process_id, a])), [current]);
  const workshopStatus = useMemo(() => new Map((current?.workshops ?? []).map((w) => [w.workshop_id, w])), [current]);
  const chosenArea = process ? areaStatus.get(process) : undefined;
  const programme = chosen && !chosen.sample && current?.areas.length ? `Programme update for ${chosen.name}` : undefined;
  // A new person has only the sample: their own first organisation is the step to take; then a team at it, then its first workshop.
  const next = !customers.some((c) => !c.sample) ? 1 : customer && !processes.length ? 2 : process && !workshops.length ? 3 : 0;

  const duplicate = async (id: string, name: string) => {
    const from = chosen?.name ?? '';
    setToast({ message: t('home.copying') });
    const made = (await act({ action: 'duplicate', kind: 'workshop', id, name: t('home.copyName', { name }) }).catch(() => null))?.created;
    if (!made?.customerId || !made.processId) return;
    setCustomer(made.customerId);
    setProcess(made.processId);
    setToast({ message: made.outsideSample ? t('home.copiedOutsideSample', { name: made.name, customer: from }) : t('home.copied', { name: made.name }) });
  };

  /** A new workshop opens at once: a copy of the team's latest one, or an empty one named after the team when no name was given. */
  const newWorkshop = async ({ name, from }: { name: string; from?: string }) => {
    if (!process) return;
    if (from) {
      setToast({ message: t('home.copying') });
      const made = (await act({ action: 'duplicate', kind: 'workshop', id: from, name: name || t('home.copyName', { name: latest?.name ?? '' }) })).created;
      if (made?.id) router.push(`/w/${made.id}`);
      return;
    }
    const r = await act({ action: 'create', kind: 'workshop', parentId: process, name: name || processes.find((p) => p.id === process)?.name || '', reference: reference?.skill });
    if (r.created?.id) router.push(`/w/${r.created.id}${r.referenceFailed ? '?reference=failed' : ''}`);
  };

  const resetSample = async () => {
    if (!window.confirm(t('home.resetConfirm'))) return;
    const loaded = await act({ action: 'reset-sample' }).then(() => load()).catch(() => null);
    if (!loaded) return;
    setCustomer(loaded.customers.find((c) => c.sample)?.id); setProcess(undefined);
    setToast({ message: t('home.resetDone') });
  };

  const saveEdit = async (e: Editing, v: CustomerDraft | AreaDraft) => {
    await act(e.kind === 'customer'
      ? { action: 'edit', kind: 'customer', id: e.id, name: v.name, tpid: (v as CustomerDraft).tpid }
      : { action: 'edit', kind: 'process', id: e.id, name: v.name, businessUnit: (v as AreaDraft).unit });
    setEditing(undefined);
  };

  /** After a move the columns follow the workshop; an emptied organisation is pointed out, since merging duplicates is the usual reason. */
  const moveWorkshop = async (id: string, name: string, processId: string) => {
    const from = tree?.workshops.find((w) => w.id === id)?.processId;
    const fromCustomer = tree?.processes.find((p) => p.id === from)?.customerId;
    const r = await act({ action: 'move', kind: 'workshop', id, parentId: processId }).catch(() => null) as { moved?: { customerId: string; processId: string; customer: string; process: string } } | null;
    if (!r?.moved) return;
    setMoving(undefined);
    const loaded = await load();
    setCustomer(r.moved.customerId);
    setProcess(r.moved.processId);
    const left = fromCustomer && fromCustomer !== r.moved.customerId
      && !loaded.workshops.some((w) => loaded.processes.find((p) => p.id === w.processId)?.customerId === fromCustomer);
    const emptied = left ? loaded.customers.find((c) => c.id === fromCustomer)?.name : undefined;
    setToast({ message: [t('home.moved', { name, customer: r.moved.customer, process: r.moved.process }), emptied ? t('home.movedEmpty', { customer: emptied }) : ''].filter(Boolean).join(' ') });
  };

  /** A team, process or function moves to another organisation with all its workshops; the columns follow it. */
  const moveProcess = async (id: string, name: string, customerId: string) => {
    const r = await act({ action: 'move', kind: 'process', id, parentId: customerId }).catch(() => null) as { moved?: { customerId: string; processId: string; customer: string } } | null;
    if (!r?.moved) return;
    setMovingProcess(undefined);
    setCustomer(r.moved.customerId);
    setProcess(r.moved.processId);
    setToast({ message: t('home.movedProcess', { name, customer: r.moved.customer }) });
  };

  const browse = discover && !presenting;
  const manage = (selection?: Reference) => {
    setReference(selection);
    setDiscover(false);
    if (selection && chosen?.sample) {
      const account = customers.find((c) => !c.sample);
      setCustomer(account?.id);
      setProcess(tree?.processes.find((p) => p.customerId === account?.id && isWork(p))?.id);
    }
  };
  const navigation = !presenting && (
    <nav className="flex gap-5 text-sm">
      <button aria-pressed={browse} onClick={() => { setReference(undefined); setDiscover(true); }} className="border-b-2 border-transparent py-2 aria-pressed:border-brand aria-pressed:font-semibold aria-pressed:text-eyebrow">{t('discover.nav')}</button>
      <button aria-pressed={!browse} onClick={() => manage()} className="border-b-2 border-transparent py-2 aria-pressed:border-brand aria-pressed:font-semibold aria-pressed:text-eyebrow">{t('home.customers')}</button>
    </nav>
  );
  return (
    <div className="flex h-dvh flex-col">
      <TopBar crumbs={<div className="hidden border-s border-line ps-6 lg:block">{navigation}</div>} right={<ImportButton
        onImported={(id) => router.push(`/w/${id}`)}
        onError={(message) => setToast({ message: error(message), tone: 'error' })} />} />
      {navigation && <div className="flex justify-center border-b border-line bg-white lg:hidden">{navigation}</div>}
      {browse ? (
        <main className="discovery min-h-0 flex-1 overflow-auto scroll-thin">
          <Discover recent={recent} manage={manage} />
          <div className="mx-auto max-w-6xl px-5 pb-8"><PluginCard variant="banner" /></div>
        </main>
      ) : <main className="intro min-h-0 flex-1 overflow-y-auto scroll-thin">
      <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col gap-3 p-4">
        {reference && !presenting && <div className="surface flex items-center gap-4 rounded-xl p-4">
          <div className="flex-1"><p className="font-semibold" dir="auto">{reference.title}</p><p className="text-sm text-muted">{t('discover.reference')}</p></div>
          <Button size="sm" onClick={() => setReference(undefined)}>{t('common.cancel')}</Button>
        </div>}
        {!presenting && (recent.length > 0 || me?.user.admin) && (
          <div className="flex min-w-0 items-center gap-2">
            {recent.length > 0 && <span className="eyebrow me-1 shrink-0">{t('home.recent')}</span>}
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
              {recent.map((w) => (
                <Link key={w.id} href={`/w/${w.id}`} title={w.name} className="surface flex min-w-0 max-w-[16rem] shrink items-center gap-1.5 rounded-full px-3 py-1 text-sm transition hover:border-brand/40">
                  <Presentation className="size-3.5 shrink-0 text-brand" /><span dir={ownDirection(w.name, dir)} className="truncate">{w.name}</span>
                </Link>
              ))}
            </div>
            {me?.user.admin && <div className="shrink-0"><WorkspaceSwitch current={me.workspace} /></div>}
          </div>
        )}
        <PluginCard variant="banner" />
        {tree ? (
          // The three columns keep a height a person can work in; on a short window the page scrolls rather than squeezing them.
          <div className="grid min-h-[30rem] flex-1 grid-cols-1 gap-4 md:h-[calc(100dvh-13rem)] md:flex-none md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1.15fr)]">
            <Column step={1} title={t('home.customers')} hint={t('home.customersHint')} next={next === 1} empty={t('home.noCustomers')} selected={customer}
              find={t('home.findCustomer')}
              adder={presenting ? undefined : (
                <Adder label={t('home.newCustomer')} next={next === 1}>
                  {(close) => <CustomerForm label={t('common.add')} onCancel={close} onSave={async (v) => {
                    const r = await act({ action: 'create', kind: 'customer', name: v.name, tpid: v.tpid });
                    setCustomer(r.created?.id); setProcess(undefined); close();
                  }} />}
                </Adder>
              )}
              items={(presenting ? customers.filter((c) => c.id === customer) : customers).map((c) => {
                const account = c.id === customer ? current?.account : undefined;
                if (presenting) return { id: c.id, name: alias, sample: c.sample, actions: [] };
                return {
                  id: c.id, name: c.name, sample: c.sample,
                  // The account number and the account plan go below the name, so the name keeps the width.
                  ...(c.tpid || account ? {
                    sub: (
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted">
                        {c.tpid ? <span>{t('home.tpidValue', { tpid: String(c.tpid) })}</span> : null}
                        {account ? <AccountLink account={account} /> : null}
                      </span>
                    ),
                  } : {}),
                  actions: [
                    { label: t('home.editDetails'), run: () => setEditing({ kind: 'customer', id: c.id, name: c.name, tpid: c.tpid }) },
                    ...(c.sample ? [{ label: t('home.resetSample'), run: () => void resetSample() }] : []),
                    { label: t('common.delete'), run: () => void del('customer', c.id, c.name), danger: true },
                  ],
                };
              })}
              onSelect={(id) => { setCustomer(id); setProcess(tree.processes.find((p) => p.customerId === id && isWork(p))?.id); }}
              onReorder={(ids) => reorder('customer', undefined, ids)} />
            <Column step={2} title={t('home.processes')} hint={t('home.processesHint')} next={next === 2}
              empty={customer ? t('home.noProcesses') : t('home.chooseCustomer')} selected={process} find={t('home.findArea')}
              adder={customer ? (
                <Adder label={t('home.newProcess')} next={next === 2}>
                  {(close) => <AreaForm label={t('common.add')} onCancel={close} onSave={async (v) => {
                    const r = await act({ action: 'create', kind: 'process', parentId: customer, name: v.name, businessUnit: v.unit });
                    setProcess(r.created?.id); close();
                  }} />}
                </Adder>
              ) : undefined}
              items={processes.map((p) => {
                const count = tree.workshops.filter((w) => w.processId === p.id).length;
                return {
                  id: p.id, name: hide(p.name), ...(p.businessUnit ? { tag: hide(p.businessUnit) } : {}), ...(count ? { meta: count } : {}),
                  sub: <AreaLine status={areaStatus.get(p.id)} count={count} sample={chosen?.sample} />,
                  actions: presenting ? [] : [
                    { label: t('home.editDetails'), run: () => setEditing({ kind: 'process', id: p.id, name: p.name, unit: p.businessUnit }) },
                    ...(customers.some((c) => !c.sample && c.id !== customer) ? [{ label: t('home.move'), run: () => setMovingProcess({ id: p.id, name: p.name }) }] : []),
                    { label: t('common.delete'), run: () => void del('process', p.id, p.name), danger: true },
                  ],
                };
              })}
              onSelect={setProcess}
              onReorder={customer ? (ids) => reorder('process', customer, [...ids, ...accountProcesses]) : undefined}
              footer={programme && !presenting ? (
                <p className="flex items-center gap-1 border-t border-line px-4 py-2 text-xs text-muted">
                  <span className="min-w-0">{t('home.progress.reviewHow', { prompt: programme })}</span>
                  <CopyButton text={programme} onCopied={notify} />
                </p>
              ) : undefined} />
            <Column step={3} title={t('home.workshops')} hint={t('home.workshopsHint')} next={next === 3}
              empty={process ? t('home.noWorkshops') : t('home.chooseProcess')}
              lead={chosenArea ? <NextStep say={hide(chosenArea.next.say)} workshopId={chosenArea.workshop_id} onCopied={notify} /> : undefined}
              adder={process && !(reference && (presenting || chosen?.sample)) ? (
                <Adder label={t('home.newWorkshop')} next={next === 3}>
                  {(close) => <WorkshopForm key={reference?.skill} latest={reference ? undefined : latest} initial={reference?.title} onCancel={close} onSave={newWorkshop} />}
                </Adder>
              ) : undefined}
              items={workshops.map((w) => {
                const s = workshopStatus.get(w.id);
                return {
                  id: w.id, name: hide(w.name),
                  // The workshop's own moment and its last change below its name, so the name keeps the width.
                  sub: (
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted">
                      {s && <><Dots done={s.done} total={s.total} /><span className="truncate" title={t(`start.stage.${s.current}`)}>{t(`home.moment.${s.current}`)}</span><span aria-hidden>·</span></>}
                      <span className="shrink-0">{f.date(w.updatedAt, { day: 'numeric', month: 'short' })}</span>
                    </span>
                  ),
                  actions: presenting ? [] : [
                    { label: t('common.rename'), run: () => { const renamed = window.prompt(t('common.rename'), w.name); if (renamed?.trim()) void act({ action: 'rename', kind: 'workshop', id: w.id, name: renamed.trim() }).catch(() => undefined); } },
                    { label: t('home.duplicate'), run: () => void duplicate(w.id, w.name) },
                    { label: t('home.move'), run: () => setMoving({ id: w.id, name: w.name }) },
                    { label: t('common.delete'), run: () => void del('workshop', w.id, w.name), danger: true },
                  ],
                };
              })}
              href={(id) => `/w/${id}`}
              onReorder={process ? (ids) => reorder('workshop', process, ids) : undefined} />
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center text-muted"><FolderOpen className="size-6 animate-pulse" /></div>
        )}
      </div>
      </main>}
      {moving && tree && <MoveDialog tree={tree} workshop={moving} onClose={() => setMoving(undefined)} onMove={(processId) => moveWorkshop(moving.id, moving.name, processId)} />}
      {movingProcess && tree && <MoveProcessDialog tree={tree} process={movingProcess} onClose={() => setMovingProcess(undefined)} onMove={(customerId) => moveProcess(movingProcess.id, movingProcess.name, customerId)} />}
      {editing && <EditDialog editing={editing} onClose={() => setEditing(undefined)} onSave={(v) => saveEdit(editing, v)} />}
      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}
