'use client';

import { BookOpenCheck, Check, ChevronDown, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { PrimerEntry } from '@/lib/analysis/primer';
import { localeInfo } from '@/lib/i18n/locales';
import type { PrimerRecord } from '@/lib/model';
import { api } from '../api';
import { PrimerBody } from '../grounding-panel';
import { useT } from '../i18n';
import { Badge, Button, Card, cx, Empty } from '../ui';
import { labels } from './format';

/**
 * The grounding library, for the service owners: the process primers analyses with web research wrote, how often each served, and
 * whether a service owner approved it. An approved primer serves every workshop of the same kind of process, under other names too;
 * removing one leaves the workshops that used it their own copy.
 */
export function GroundingLibrary() {
  const { t } = useT();
  const L = labels(t);
  const [primers, setPrimers] = useState<PrimerEntry[] | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [full, setFull] = useState<Record<string, PrimerRecord>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setPrimers((await api<{ primers: PrimerEntry[] }>('/api/admin/grounding')).primers); setError(''); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const view = async (id: string) => {
    if (open === id) { setOpen(null); return; }
    setOpen(id);
    if (!full[id]) {
      try { const { primer } = await api<{ primer: PrimerRecord }>(`/api/admin/grounding/${id}`); setFull((m) => ({ ...m, [id]: primer })); }
      catch (e) { setError((e as Error).message); }
    }
  };
  const approve = async (id: string, yes: boolean) => {
    setBusy(id);
    try { await api(`/api/admin/grounding/${id}`, { method: 'POST', json: { approve: yes } }); await load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  };
  const remove = async (id: string) => {
    setBusy(id);
    try { await api(`/api/admin/grounding/${id}`, { method: 'DELETE' }); setConfirm(null); if (open === id) setOpen(null); await load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><BookOpenCheck className="size-5 text-brand" />{t('admin.grounding.title')}</h2>
          <p className="mt-1 text-sm text-muted">{t('admin.grounding.hint')}</p>
        </div>
        <Button size="sm" variant="ghost" busy={loading} icon={<RefreshCw className="size-3.5" />} onClick={() => void load()}>{t('common.refresh')}</Button>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-[#FEF3F2] px-4 py-2 text-[13px] text-[#B42318]">{error}</p>}
      {!primers ? <p className="text-sm text-muted">{t('admin.loading')}</p> : !primers.length ? <Empty title={t('admin.grounding.empty')} /> : (
        <ul className="space-y-2">
          {primers.map((e) => (
            <li key={e.id}>
              <Card className="p-0">
                <div className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <button type="button" className="flex min-w-0 flex-1 items-start gap-2 text-start" onClick={() => void view(e.id)} aria-expanded={open === e.id}>
                    <ChevronDown className={cx('mt-0.5 size-4 shrink-0 text-muted transition', open === e.id && 'rotate-180')} />
                    <span className="min-w-0">
                      <span className="block font-semibold leading-snug text-ink">{e.process}</span>
                      <span className="mt-0.5 block text-[12px] text-muted">
                        {t('admin.grounding.asked', { process: e.asked.process })}{e.asked.industry || e.industry ? ` · ${e.asked.industry || e.industry}` : ''}
                        {e.region ? ` · ${e.region}` : ''} · {localeInfo(e.locale).label}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted">
                        {t('grounding.counts', { stages: e.counts.stages, data: e.counts.data, sources: e.counts.sources })}
                        {' · '}{t('admin.grounding.uses', { count: e.uses })}{' · '}{t('admin.grounding.made', { when: L.ago(e.createdAt) })}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {e.approved
                      ? <Badge tone="green" title={e.approved.by}><Check className="size-3" />{t('grounding.approved')}</Badge>
                      : <Badge tone="gray">{t('admin.grounding.unapproved')}</Badge>}
                    <Button size="sm" busy={busy === e.id && confirm !== e.id} onClick={() => void approve(e.id, !e.approved)}>
                      {t(e.approved ? 'admin.grounding.withdraw' : 'admin.grounding.approve')}
                    </Button>
                    {confirm === e.id ? (
                      <span className="flex items-center gap-1.5 text-[12.5px]">
                        {t('admin.grounding.confirm')}
                        <Button size="sm" variant="danger" busy={busy === e.id} onClick={() => void remove(e.id)}>{t('common.remove')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => setConfirm(e.id)} aria-label={t('common.remove')} />
                    )}
                  </div>
                </div>
                {open === e.id && (
                  <div className="border-t border-line px-4 py-3">
                    {full[e.id] ? (
                      <>
                        <PrimerBody primer={full[e.id]} />
                        {(full[e.id].searches?.length || full[e.id].learned?.length) ? (
                          <p className="mt-3 border-t border-line pt-2 text-[11.5px] leading-snug text-muted">
                            {full[e.id].searches?.length ? <>{t('admin.grounding.searched')}: {full[e.id].searches!.join(' · ')}</> : null}
                            {full[e.id].learned?.length ? <><br />{t('admin.grounding.learned')}: {full[e.id].learned!.join(' · ')}</> : null}
                          </p>
                        ) : null}
                      </>
                    ) : <p className="text-sm text-muted">{t('admin.loading')}</p>}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
