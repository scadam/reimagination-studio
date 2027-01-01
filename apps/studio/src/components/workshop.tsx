'use client';

import { ArrowRight, Boxes, Check, ChevronRight, Clapperboard, Download, FileStack, Sparkles, Target, Workflow } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Key } from '@/lib/i18n/translate';
import { hideName } from '@/lib/hide-name';
import type { Workshop } from '@/lib/model';
import { isAccountProcess } from '@/lib/position/customer';
import { nextStage, STAGES, stagesDone, type Stage } from '@/lib/stages';
import { AccountPlanView } from './account-plan';
import { CaseTab } from './case-tab';
import { DemoTab } from './demo-tab';
import { DiagramTab } from './diagram-tab';
import { DownloadsTab } from './downloads-tab';
import { EvidenceTab } from './evidence-tab';
import { GoalTab } from './goal-tab';
import { takePendingRun } from './api';
import { ownDirection } from './direction';
import { useT } from './i18n';
import { PeopleChecks } from './people-checks';
import { usePresenter } from './presenter';
import { SkillsTab } from './skills-tab';
import { ToolsTab } from './tools-tab';
import { TopBar } from './topbar';
import { Badge, cx, Toast } from './ui';
import { useWorkshopState, WorkshopContext, type WorkshopTab } from './workshop-state';

/** The stages of the work, in order, as the page's tabs: Today and With agent reuse the words the maps have always had. */
const TABS: { id: Stage; label: Key; icon: typeof Target }[] = [
  { id: 'goal', label: 'tab.goal', icon: Target },
  { id: 'evidence', label: 'tab.evidence', icon: FileStack },
  { id: 'today', label: 'diagram.today', icon: Workflow },
  { id: 'design', label: 'diagram.withAgent', icon: Sparkles },
  { id: 'build', label: 'tab.build', icon: Boxes },
  { id: 'demo', label: 'tab.demo', icon: Clapperboard },
  { id: 'downloads', label: 'tab.downloads', icon: Download },
];
const LABEL = Object.fromEntries(TABS.map((x) => [x.id, x.label])) as Record<Stage, Key>;

/** The parts of With agent and Build. */
type DesignPart = 'map' | 'decisions' | 'case';
type BuildPart = 'skills' | 'connections';
/** Tab names from before the stages (links from Cowork, a tab saved in this browser) and where they are now. */
const MOVED: Record<string, [Stage, DesignPart | BuildPart]> = {
  case: ['design', 'case'], decisions: ['design', 'decisions'], diagram: ['design', 'map'], tools: ['build', 'connections'], skills: ['build', 'skills'],
};
const placeOf = (name: string | null | undefined): [Stage, (DesignPart | BuildPart)?] | undefined =>
  name && (STAGES as readonly string[]).includes(name) ? [name as Stage] : name ? MOVED[name] : undefined;

/** Switch between views without leaving the current stage. */
function Parts<P extends string>({ value, options, onChange }: { value: P; options: { id: P; label: string }[]; onChange: (p: P) => void }) {
  return (
    <div role="tablist" className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={cx('rounded-md px-3 py-1 text-sm transition', value === o.id ? 'bg-white font-medium text-ink shadow-sm' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The choice in a bar on top, the part below it. */
function WithParts({ bar, children, part }: { bar: ReactNode; children: ReactNode; part?: DesignPart }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 overflow-x-auto border-b border-line bg-white/70 px-4 py-2 backdrop-blur">{bar}</div>
      <div key={part} className="min-h-0 flex-1 overflow-auto scroll-thin">{children}</div>
    </div>
  );
}

/** A library curator reached this workshop through the Cowork connector, to publish a de-identified copy of its pack: its owner is told who, and when. */
function CuratorNotice({ access }: { access: NonNullable<Workshop['curatorAccess']> }) {
  const { t, f } = useT();
  return (
    <div role="status" className="border-b border-line bg-wash px-4 py-2 text-xs text-muted">
      {access.slice(-3).map((a) => <p key={`${a.at}-${a.scenario_id}`}>{t('workshop.curatorAccess', { name: a.by, date: f.date(a.at) })}</p>)}
    </div>
  );
}

/**
 * The workshop page (/w/<id>): its stages as tabs, from Goal to Downloads, each ticked when done, with the next step one click away; or
 * the organisation's account plan read-only. Back from GitHub it says how connecting went and carries on with the run started before; a
 * link's ?tab= opens that tab (earlier tab names too), otherwise the one last open here.
 */
export function WorkshopView({ id }: { id: string }) {
  const { t, error, dir } = useT();
  const [toast, setToast] = useState<{ message: string; tone?: 'info' | 'error' } | null>(null);
  // Messages that started in English (from the server or a calculation) are shown in the person's language.
  const notify = useCallback((message: string, tone: 'info' | 'error' = 'info') => setToast({ message: error(message), tone }), [error]);
  const state = useWorkshopState(id, notify);
  const [tab, setTab] = useState<Stage>('goal');
  const [design, setDesign] = useState<DesignPart>('map');
  const [build, setBuild] = useState<BuildPart>('skills');

  const open = useCallback((to: WorkshopTab | string) => {
    const [stage, part] = placeOf(to) ?? ['evidence'];
    setTab(stage);
    if (part === 'map' || part === 'case' || part === 'decisions') setDesign(part);
    if (part === 'skills' || part === 'connections') setBuild(part);
  }, []);

  // Back from GitHub: say how connecting went, and carry on with the run the person started before connecting.
  const back = useRef(false);
  useEffect(() => {
    if (back.current || !state.workshop) return;
    const query = new URLSearchParams(window.location.search);
    if (query.get('reference') === 'failed') {
      notify(t('discover.failed'), 'error');
      query.delete('reference');
      window.history.replaceState(null, '', window.location.pathname);
    }
    const outcome = query.get('github');
    if (!outcome) return;
    back.current = true;
    window.history.replaceState(null, '', window.location.pathname);
    const pending = takePendingRun(window.location.pathname);
    if (outcome !== 'connected') { notify(query.get('why') ?? t('home.githubFailed'), 'error'); return; }
    notify(t('home.githubConnected'));
    if (pending) void state.run(pending.payload);
  }, [state.workshop]); // eslint-disable-line react-hooks/exhaustive-deps

  // A link may open a tab (?tab=demo, from the Cowork connector); otherwise the tab the person last had open here.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const asked = query.get('tab');
    if (placeOf(asked)) {
      open(asked!);
      query.delete('tab');
      const rest = query.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
      return;
    }
    const saved = sessionStorage.getItem(`studio.tab.${id}`);
    if (placeOf(saved)) open(saved!);
  }, [id, open]);
  useEffect(() => {
    sessionStorage.setItem(`studio.tab.${id}`, tab === 'design' ? (design === 'map' ? 'design' : design) : tab === 'build' ? (build === 'connections' ? 'tools' : 'build') : tab);
  }, [id, tab, design, build]);

  const w = state.workshop;
  const { presenting } = usePresenter();
  // With names hidden the organisation is "Organisation", and its name is hidden wherever the process or the workshop's name repeats it.
  const alias = t('presenter.customer');
  const hide = (text: string) => (presenting && w ? hideName(text, w.context.customer, alias) : text);
  const customerName = w ? (presenting ? alias : w.context.customer) : '';
  // The account plan Cowork keeps for an organisation is not a piece of work: it opens read-only, without the tabs.
  const plan = Boolean(w && isAccountProcess(w.context.process));
  const counts: Partial<Record<Stage, number>> = w ? { evidence: w.evidence.length, build: w.skills.length, downloads: state.files.length } : {};
  const done = w ? stagesDone(w) : undefined;
  const next = w ? nextStage(w) : undefined;
  // Everything to download is on the Downloads tab, which pulses while a deck or a pack is being made.
  const making = Boolean(state.busy('produce') || state.busy('deck'));
  const designViews = <Parts<DesignPart> value={design} onChange={setDesign} options={[
    { id: 'map', label: t('tab.process') }, { id: 'decisions', label: t('diagnosis.tab.people') }, { id: 'case', label: t('tab.case') },
  ]} />;

  return (
    <div className="flex h-dvh flex-col">
      <TopBar
        stage={w && !plan ? tab : undefined}
        crumbs={w && (plan ? (
          <>
            <Link href="/" dir={ownDirection(customerName, dir)} className="truncate hover:text-ink" title={customerName}>{customerName}</Link>
            <ChevronRight className="size-3.5 shrink-0" />
            <span className="truncate font-medium text-ink">{t('account.plan')}</span>
          </>
        ) : (
          <>
            {/* Names read in their own direction, so a long one is cut at its end. */}
            <Link href="/" dir={ownDirection(customerName, dir)} className="truncate hover:text-ink" title={customerName}>{customerName}</Link>
            <ChevronRight className="size-3.5 shrink-0" />
            <span dir={ownDirection(hide(w.context.process), dir)} className="truncate" title={hide(w.context.process)}>{hide(w.context.process)}</span>
            <ChevronRight className="size-3.5 shrink-0" />
            <span dir={ownDirection(hide(w.name), dir)} className="truncate font-medium text-ink" title={hide(w.name)}>{hide(w.name)}</span>
            {w.sample && <Badge tone="blue">{t('common.sample')}</Badge>}
          </>
        ))}
      />
      {state.error && <p className="p-8 text-center text-sm text-red-700">{error(state.error)}</p>}
      {w && plan && (presenting
        ? <p className="p-8 text-center text-sm text-muted">{t('presenter.planHidden')}</p>
        : <AccountPlanView w={w} files={state.files} notify={notify} />)}
      {w && !plan && (
        <WorkshopContext.Provider value={{ ...state, workshop: w, hide, notify, openTab: open }}>
          {w.curatorAccess?.length ? <CuratorNotice access={w.curatorAccess} /> : null}
          <div className="bg-white flex items-center border-b border-line">
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden px-4 scroll-thin" aria-label={t('workshop.stages')}>
            {TABS.map((x) => {
              const Icon = x.icon;
              const running = (x.id === 'goal' && state.busy('brief')) || (x.id === 'evidence' && (state.busy('analyse') || state.busy('media'))) || (x.id === 'design' && state.busy('adjust')) ||
                (x.id === 'build' && (state.busy('server') || state.busy('forge') || state.busy('refine'))) ||
                (x.id === 'demo' && (state.busy('kit') || state.busy('film') || state.busy('walkthrough'))) || (x.id === 'downloads' && making);
              return (
                <button key={x.id} onClick={() => setTab(x.id)} aria-current={tab === x.id ? 'page' : undefined}
                  className={cx('relative flex shrink-0 items-center gap-2 whitespace-nowrap px-2 py-3 text-sm transition xl:px-3', tab === x.id ? 'font-semibold text-ink' : 'text-muted hover:text-ink')}>
                  <Icon className={cx('size-4', tab === x.id && 'text-brand')} />{t(x.label)}
                  {done?.[x.id] && <Check className="size-3.5 text-[#1A7F37]" aria-label={t('common.done')} />}
                  {counts[x.id] ? <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-medium text-muted">{counts[x.id]}</span> : null}
                  {running && <span className="bg-brand size-1.5 animate-pulse rounded-full" />}
                  {tab === x.id && <span className="bg-brand absolute inset-x-2 bottom-0 h-[3px] rounded-full" />}
                </button>
              );
            })}
          </nav>
          {/* Outside the scrolling tabs, so the next step stays in view on small screens. */}
          {next && next !== tab && (
            <button onClick={() => setTab(next)} aria-label={t('workshop.nextStep', { step: t(LABEL[next]) })}
              className="me-4 flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-dark hover:brightness-95">
              <span className="hidden xl:inline">{t('workshop.nextStep', { step: t(LABEL[next]) })}</span>
              <span className="xl:hidden">{t('home.nextStep')}</span>
              <ArrowRight className="size-3.5" />
            </button>
          )}
          </div>
          <div key={tab} className={cx('min-h-0 flex-1 overflow-auto scroll-thin', ['goal', 'demo', 'downloads'].includes(tab) && 'intro')}>
            {tab === 'goal' && <GoalTab />}
            {tab === 'evidence' && <EvidenceTab />}
            {tab === 'today' && <DiagramTab view="asIs" />}
            {tab === 'design' && (design === 'map'
              ? <DiagramTab view="toBe" toolbar={designViews} />
              : (
                <WithParts part={design} bar={designViews}>
                  {design === 'case' ? <CaseTab /> : <PeopleChecks />}
                </WithParts>
              ))}
            {tab === 'build' && (
              <WithParts bar={<Parts value={build} onChange={setBuild} options={[{ id: 'skills', label: t('tab.skills') }, { id: 'connections', label: t('tab.connections') }]} />}>
                {build === 'skills' ? <SkillsTab /> : <ToolsTab />}
              </WithParts>
            )}
            {tab === 'demo' && <DemoTab />}
            {tab === 'downloads' && <DownloadsTab />}
          </div>
        </WorkshopContext.Provider>
      )}
      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}
