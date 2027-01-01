'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Report } from '@/lib/insights/types';
import { api, ApiError, askToConnect } from '../api';
import { useT } from '../i18n';
import { TopBar } from '../topbar';
import { Button, cx, Empty } from '../ui';
import { Activity } from './activity';
import { Customers, type CustomerFilter } from './customers';
import { Endpoints } from './endpoints';
import { GroundingLibrary } from './grounding';
import { Impact, type CheckState } from './impact';
import { labels } from './format';
import { ScenarioLibrary } from './library';
import { Segmented } from './parts';

type Tab = 'impact' | 'customers' | 'activity' | 'grounding' | 'library' | 'endpoints';
/** Tabs that read their own data rather than the usage report. */
const OWN_DATA: Tab[] = ['grounding', 'library', 'endpoints'];
type Checked = { checked: number; real: number; demo: number; unsure: number; remaining: number };

/**
 * The admin page's tabs: impact, organisations and activity from the usage report over 7, 30 or 90 days, and the grounding library, the
 * scenario library (promoting a workshop's skill into it) and the MCP endpoint tester, which read their own data. Anyone who is not a
 * service owner sees only that usage is for the owners. When the page opens with organisations nobody has decided on, a model checks them at
 * once, with the owner's own GitHub Copilot.
 */
export function AdminView() {
  const { t } = useT();
  const L = labels(t);
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<Tab>('impact');
  const [filter, setFilter] = useState<CustomerFilter>('real');
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  const [connect, setConnect] = useState(false);
  // Goes up when the owner refreshes, so that the Impact tab reads the scenario library again as well.
  const [fresh, setFresh] = useState(0);
  // The endpoint tester stays as it was (an app running, its log) while the owner looks at another tab.
  const [testerOpened, setTesterOpened] = useState(false);
  const auto = useRef(false);

  const load = useCallback(async (fresh = false) => {
    setLoading(true);
    try { setData(await api<Report>(`/api/admin/usage?days=${days}${fresh ? '&fresh=1' : ''}`)); setError(null); }
    catch (e) { setError({ message: (e as Error).message, status: e instanceof ApiError ? e.status : undefined }); }
    finally { setLoading(false); }
  }, [days]);
  useEffect(() => { void load(); }, [load]);

  const decide = useCallback(async (keys: string[], kind: 'real' | 'demo' | null) => {
    try { await api('/api/admin/customers', { method: 'POST', json: { action: 'decide', keys, kind } }); await load(true); }
    catch (e) { setNote((e as Error).message); }
  }, [load]);

  /** Ask a model about the organisations nobody has decided on, a batch at a time, using the owner's own GitHub Copilot. */
  const run = useCallback(async (again = false) => {
    if (connect) { askToConnect(); return; }
    setChecking(true); setNote('');
    try {
      let total = 0, real = 0, demo = 0, unsure = 0;
      for (let round = 0; round < 8; round++) {
        const r = await api<Checked>('/api/admin/customers', { method: 'POST', json: { action: 'check', again } });
        total += r.checked; real += r.real; demo += r.demo; unsure += r.unsure;
        setNote(t('admin.review.checking') + (r.remaining ? ` ${t('admin.review.more', { count: r.remaining })}` : ''));
        await load(true);
        if (!r.remaining || !r.checked) break;
      }
      setNote(total ? t('admin.review.checked', { count: total, real, demo, unsure }) : t('admin.review.nothing'));
    } catch (e) {
      if (e instanceof ApiError && e.reason === 'github') { setConnect(true); setNote(''); }
      else setNote((e as Error).message);
    } finally { setChecking(false); }
  }, [connect, load, t]);

  // The first time the owner looks, organisations nobody has decided on are checked without being asked.
  useEffect(() => {
    if (data && data.classifier.pending > 0 && !auto.current) { auto.current = true; void run(); }
  }, [data, run]);

  const crumbs = <span className="font-medium text-ink">{t('admin.usage')}</span>;
  // Only a person who is not a service owner loses the whole page: any other failure to read the report stays in its own tabs.
  if (error?.status === 403) return <div className="flex h-screen flex-col"><TopBar crumbs={crumbs} /><Empty title={t('admin.ownersOnly')} /></div>;

  const check: CheckState = { running: checking, note, connect, run: (again) => void run(again) };
  const openCustomers = (f: CustomerFilter) => { setFilter(f); setTab('customers'); };
  const choose = (next: Tab) => { if (next === 'endpoints') setTesterOpened(true); setTab(next); };
  return (
    <div className="flex h-screen flex-col">
      <TopBar crumbs={crumbs} right={OWN_DATA.includes(tab) ? undefined : (
        <div className="flex items-center gap-1">
          {[7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={cx('rounded-md px-2.5 py-1 text-sm', days === d ? 'bg-brand-soft font-medium text-brand-dark' : 'text-muted hover:bg-white')}>{t('admin.days', { n: d })}</button>
          ))}
          <Button size="sm" variant="ghost" busy={loading} icon={<RefreshCw className="size-3.5" />} onClick={() => { setFresh((n) => n + 1); void load(true); }}>{t('common.refresh')}</Button>
        </div>
      )} />
      <main className="scroll-thin min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-[1500px] space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              value={tab} onChange={choose} label={t('admin.usage')}
              options={[
                { value: 'impact', label: t('admin.tab.impact') },
                { value: 'customers', label: <>{t('admin.tab.customers')} {data && <span className="text-xs opacity-60">{data.customerRows.length}</span>}</> },
                { value: 'activity', label: t('admin.tab.activity') },
                { value: 'grounding', label: t('admin.tab.grounding'), title: t('admin.tab.groundingHint') },
                { value: 'library', label: t('admin.tab.library'), title: t('admin.tab.libraryHint') },
                { value: 'endpoints', label: t('admin.tab.endpoints'), title: t('admin.tab.endpointsHint') },
              ]}
            />
            {data && !OWN_DATA.includes(tab) && <span className="text-xs text-muted" title={data.generatedAt}>{t('admin.updated', { when: L.ago(data.generatedAt) })}</span>}
          </div>
          {!OWN_DATA.includes(tab) && (error ? <Empty title={error.message} /> : !data ? <p className="text-sm text-muted">{t('admin.loading')}</p> : (
            <>
              {data.data.unreadable ? (
                <p role="status" className="flex items-center gap-2 rounded-xl border border-amber-200 bg-[#FFF8EC] px-4 py-2 text-[13px] text-[#7A4B00]"><AlertTriangle className="size-4 shrink-0" />{t('admin.unreadable')}</p>
              ) : null}
              {tab === 'impact' && <Impact data={data} check={check} openCustomers={openCustomers} fresh={fresh} />}
              {tab === 'customers' && <Customers data={data} check={check} decide={decide} filter={filter} setFilter={setFilter} />}
              {tab === 'activity' && <Activity data={data} />}
            </>
          ))}
          {tab === 'grounding' && <GroundingLibrary />}
          {tab === 'library' && <ScenarioLibrary />}
          {testerOpened && <div hidden={tab !== 'endpoints'}><Endpoints /></div>}
        </div>
      </main>
    </div>
  );
}
