'use client';

import { Bot } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { useT } from './i18n';
import { Button } from './ui';

type Status = { enabled: boolean; paired: { name: string; upn?: string; pairedAt: string } | null };
type Code = { code: string; minutes: number };

/**
 * The Autopilot part of the Settings dialog: whether the person's Autopilot is paired with their workspace, a button that
 * gives a one-time code to send it, and Unpair. While a code is shown it looks every few seconds for the Autopilot to use it. Nothing
 * shows while Autopilot is switched off in this Studio.
 */
export function AutopilotSettings() {
  const { t } = useT();
  const [status, setStatus] = useState<Status | null>(null);
  const [code, setCode] = useState<Code | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => api<Status>('/api/autopilot')
    .then((next) => { setStatus(next); if (next.paired) setCode(null); })
    .catch(() => setStatus(null)), []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!code) return;
    const poll = setInterval(() => { void load(); }, 5_000);
    const end = setTimeout(() => setCode(null), code.minutes * 60_000);
    return () => { clearInterval(poll); clearTimeout(end); };
  }, [code, load]);
  if (!status?.enabled) return null;

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const pair = () => act(async () => setCode(await api<Code>('/api/autopilot', { method: 'POST' })));
  const unpair = () => act(async () => { await api('/api/autopilot', { method: 'DELETE' }); setCode(null); await load(); });
  const paired = status.paired;
  return (
    <section className="space-y-2 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Bot className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{paired ? t('autopilot.paired', { name: paired.name }) : t('autopilot.notPaired')}</span>
        </div>
        {paired
          ? <Button size="sm" busy={busy} onClick={unpair}>{t('autopilot.unpair')}</Button>
          : <Button size="sm" variant="primary" busy={busy} onClick={pair}>{t('autopilot.pair')}</Button>}
      </div>
      <p className="text-xs leading-relaxed text-muted">{t('autopilot.about')}</p>
      {!paired && code && (
        <div role="status" className="space-y-1 rounded-lg bg-brand-soft/60 px-3 py-2 text-brand-dark">
          <p className="select-all font-mono text-lg font-semibold tracking-widest">{code.code}</p>
          <p className="text-xs leading-relaxed">{t('autopilot.code', { minutes: code.minutes })}</p>
        </div>
      )}
      {error && <p className="text-red-700">{error}</p>}
    </section>
  );
}
