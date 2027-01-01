'use client';

import { ArrowLeft, Check, ChevronDown, RefreshCw, Search, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { useT } from './i18n';
import { cx } from './ui';

/** A colleague's workspace a service owner has opened: its partition, and its owner's name and email. */
export type WorkspaceRef = { partition: string; name: string; email: string };
type Person = { partition: string; name: string; email: string; lastSeen: string | null; workshops: number; customers: number };

/** Go to a workspace (null: the service owner's own) and start again from the home page, where its organisations are. */
async function open(partition: string | null) {
  await api('/api/admin/workspace', { method: 'PUT', json: { partition } });
  window.location.assign('/');
}

/**
 * The service owners' workspace switch on the home screen: open a colleague's workspace to see what they have built and work in it,
 * or go back to your own. Only service owners see it; the server honours the choice for them alone.
 */
export function WorkspaceSwitch({ current }: { current?: WorkspaceRef }) {
  const { t, f, error } = useT();
  const [shown, setShown] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [mine, setMine] = useState<string>();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string>();
  const [problem, setProblem] = useState('');
  const box = useRef<HTMLDivElement>(null);

  const load = (fresh = false) => api<{ me: string; people: Person[] }>(`/api/admin/people${fresh ? '?fresh=1' : ''}`)
    .then((r) => { setPeople(r.people); setMine(r.me); setProblem(''); })
    .catch((e) => setProblem(error((e as Error).message)));
  useEffect(() => { if (shown && !people) void load(); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!shown) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setShown(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setShown(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [shown]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (people ?? []).filter((p) => p.partition !== mine && (!q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)));
  }, [people, mine, query]);

  const choose = async (partition: string | null) => {
    setBusy(partition ?? 'mine');
    try { await open(partition); } catch (e) { setProblem(error((e as Error).message)); setBusy(undefined); }
  };

  const label = current ? (current.name || current.email || t('workspace.unnamed')) : t('workspace.mine');
  return (
    <div ref={box} className="relative">
      <button onClick={() => setShown(!shown)} aria-expanded={shown} title={t('workspace.hint')}
        className={cx('surface flex items-center gap-2 rounded-full px-3 py-1 text-sm transition hover:border-brand/40', current && 'border-amber-300 bg-amber-50')}>
        <Users className={cx('size-3.5', current ? 'text-amber-700' : 'text-brand')} />
        <span className="eyebrow !text-[10px]">{t('workspace.label')}</span>
        <span className="max-w-56 truncate font-medium" title={label}>{label}</span>
        <ChevronDown className="size-3.5 text-muted" />
      </button>
      {shown && (
        <div className="surface absolute end-0 z-40 mt-2 w-[min(26rem,calc(100vw-2rem))] rounded-xl p-2 shadow-xl">
          <p className="px-2 pb-2 pt-1 text-xs leading-relaxed text-muted">{t('workspace.hint')}</p>
          <div className="flex items-center gap-2 rounded-lg border border-line px-2">
            <Search className="size-4 text-muted" />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('workspace.search')}
              className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
            <button onClick={() => { setPeople(null); void load(true); }} className="rounded p-1 text-muted hover:text-ink" title={t('common.refresh')} aria-label={t('common.refresh')}>
              <RefreshCw className="size-3.5" />
            </button>
          </div>
          <ul className="mt-2 max-h-80 overflow-y-auto">
            <li>
              <button onClick={() => void choose(null)} disabled={Boolean(busy)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-sm hover:bg-gray-100 disabled:opacity-60">
                {current ? <ArrowLeft className="size-4 text-brand" /> : <Check className="size-4 text-brand" />}
                <span className="font-medium">{t('workspace.mine')}</span>
                {busy === 'mine' && <span className="ms-auto text-xs text-muted">{t('workspace.opening')}</span>}
              </button>
            </li>
            {people === null && !problem && <li className="px-2 py-3 text-sm text-muted">{t('common.loading')}</li>}
            {people !== null && list.length === 0 && <li className="px-2 py-3 text-sm text-muted">{t('workspace.none')}</li>}
            {list.map((p) => (
              <li key={p.partition}>
                <button onClick={() => void choose(p.partition)} disabled={Boolean(busy)}
                  className={cx('flex w-full items-start gap-2 rounded-lg px-2 py-2 text-start hover:bg-gray-100 disabled:opacity-60', current?.partition === p.partition && 'bg-amber-50')}>
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand/10 text-[11px] font-semibold text-brand">
                    {(p.name || p.email || '?').trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1" title={[p.name || p.email || t('workspace.unnamed'), p.email && p.name ? p.email : ''].filter(Boolean).join('\n')}>
                    <span className="block truncate text-sm font-medium">{p.name || p.email || t('workspace.unnamed')}</span>
                    <span className="block truncate text-xs text-muted">
                      {[p.email && p.name ? p.email : '', t('workspace.workshops', { count: p.workshops }), p.lastSeen ? t('workspace.lastSeen', { when: f.date(p.lastSeen, { day: 'numeric', month: 'short' }) }) : '']
                        .filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {busy === p.partition && <span className="text-xs text-muted">{t('workspace.opening')}</span>}
                </button>
              </li>
            ))}
          </ul>
          {problem && <p className="px-2 pt-2 text-xs text-red-700">{problem}</p>}
        </div>
      )}
    </div>
  );
}

/** Shown on every page while a service owner works in a colleague's workspace. */
export function WorkspaceBanner({ workspace }: { workspace: WorkspaceRef }) {
  const { t, error } = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const back = async () => {
    setBusy(true);
    try { await open(null); } catch (e) { setProblem(error((e as Error).message)); setBusy(false); }
  };
  return (
    <div role="status" className="sticky top-14 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50/95 px-5 py-1.5 text-xs text-amber-900">
      <Users className="size-3.5 shrink-0" />
      <span className="min-w-0 flex-1">
        {t('workspace.banner', { name: workspace.name || workspace.email || t('workspace.unnamed') })}
        {workspace.email && workspace.name ? <span className="text-amber-800/80"> ({workspace.email})</span> : null}
      </span>
      {problem && <span className="text-red-700">{problem}</span>}
      <button onClick={() => void back()} disabled={busy} className="flex items-center gap-1 rounded-full border border-amber-300 bg-white/70 px-2.5 py-0.5 font-medium hover:bg-white disabled:opacity-60">
        <ArrowLeft className="size-3.5" />{busy ? t('workspace.opening') : t('workspace.back')}
      </button>
    </div>
  );
}
