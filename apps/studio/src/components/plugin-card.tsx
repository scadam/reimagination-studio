'use client';

import { CircleHelp, Download, Puzzle } from 'lucide-react';
import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api, download } from './api';
import { useT } from './i18n';
import { Button, Modal } from './ui';

/** A plugin the studio offers to download: its version, its file name and its size in bytes. */
export type PluginInfo = { version: string; file: string; bytes: number };
type Offered = { plugin: PluginInfo | null; launchpad: PluginInfo | null };

let asked: Promise<Offered> | undefined;
/** What the studio offers for Cowork: its plugin and Launchpad for Cowork. Asked once while the page lives; nothing when this build has none. */
function offered(): Promise<Offered> {
  asked ??= api<Partial<Offered>>('/api/plugin/info').then((r) => ({ plugin: r.plugin ?? null, launchpad: r.launchpad ?? null }))
    .catch(() => { asked = undefined; return { plugin: null, launchpad: null }; });
  return asked;
}

/** The studio's plugin or Launchpad for Cowork as this build offers it: undefined while asking, null when it has none. */
export function useOffered<K extends keyof Offered>(key: K): PluginInfo | null | undefined {
  const [info, setInfo] = useState<PluginInfo | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void offered().then((o) => { if (live) setInfo(o[key]); });
    return () => { live = false; };
  }, [key]);
  return info;
}
const usePlugin = () => useOffered('plugin');
/** A size in megabytes, to one decimal place. */
export const megabytes = (bytes: number) => Math.round(bytes / 104_857.6) / 10;
/** Downloads the Reimagination Studio plugin. */
export const getPlugin = (info: PluginInfo) => download('/api/plugin', info.file);

const STEPS = ['plugin.step1', 'plugin.step2', 'plugin.step3', 'plugin.step4', 'plugin.step5'] as const;

/** The Evidence tab takes any file dropped inside it as evidence; a file dropped on this dialog is not meant for that. */
const ignoreDrop = (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); e.stopPropagation(); };

/** How to put the plugin into Cowork, in a few steps. */
function Install({ info, onGet, onClose }: { info: PluginInfo; onGet: () => void; onClose: () => void }) {
  const { t } = useT();
  return (
    <div onDragEnter={ignoreDrop} onDragOver={ignoreDrop} onDragLeave={ignoreDrop} onDrop={ignoreDrop}>
      <Modal open onClose={onClose} title={t('plugin.installTitle')}>
        <p className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-brand-dark">{t('plugin.installWhy')}</p>
        <ol className="mt-4 space-y-3">
          {STEPS.map((key, i) => (
            <li key={key} className="flex gap-3 text-[13.5px] leading-relaxed">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand-dark">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p>{t(key)}</p>
                {i === 0 && <Button size="sm" variant="primary" className="mt-1.5" icon={<Download className="size-3.5" />} onClick={onGet}>{t('plugin.download')}</Button>}
              </div>
            </li>
          ))}
        </ol>
        <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-[12px] leading-snug text-muted">
          <li>{t('plugin.noteInternal')}</li>
          <li>{t('plugin.noteOther')}</li>
        </ul>
        <p className="mt-3 text-[11px] text-muted">{t('plugin.meta', { version: info.version, size: megabytes(info.bytes) })}</p>
      </Modal>
    </div>
  );
}

/**
 * The plugin's install steps on demand: `show` opens them, and `dialog` goes beside the button that does. The dialog is drawn in the page
 * body, since a panel with a blur filter would otherwise hold it inside itself.
 */
export function useInstallSteps(info: PluginInfo | null | undefined): { show: () => void; dialog: ReactNode } {
  const [open, setOpen] = useState(false);
  const dialog = open && info ? createPortal(<Install info={info} onGet={() => getPlugin(info)} onClose={() => setOpen(false)} />, document.body) : null;
  return { show: () => setOpen(true), dialog };
}

/**
 * Where a person gets the Reimagination Studio plugin for Cowork: the plugin that builds a demo for a customer meeting, logs work in
 * the studio and fetches a customer's files, which they install themselves (the studio installs nothing). One slim line on the home
 * page, and on the Evidence tab a card while the workshop has no evidence and a single row after. The Downloads tab lists it too.
 */
export function PluginCard({ variant }: { variant: 'banner' | 'card' | 'row' }) {
  const { t } = useT();
  const info = usePlugin();
  const { show, dialog } = useInstallSteps(info);
  if (!info) return null;
  const get = () => getPlugin(info);

  if (variant === 'banner') {
    // One slim line on the home page, so the customers, teams and workshops below keep the room: the description is its tooltip.
    return (
      <section aria-label={t('plugin.homeTitle')} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[12.5px] text-muted">
        <span className="flex min-w-0 items-center gap-2" title={t('plugin.homeBody')}>
          <Puzzle className="size-3.5 shrink-0 text-brand" aria-hidden />
          <span className="min-w-0"><span className="font-medium text-ink">{t('plugin.homeTitle')}</span> · <span className="whitespace-nowrap">{t('plugin.version', { version: info.version })}</span></span>
        </span>
        <span className="flex items-center gap-1">
          <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} aria-label={t('plugin.download')} onClick={get}>{t('common.download')}</Button>
          <Button size="sm" variant="ghost" icon={<CircleHelp className="size-3.5" />} onClick={show}>{t('plugin.howTo')}</Button>
        </span>
        {dialog}
      </section>
    );
  }

  if (variant === 'card') {
    return (
      <div className="mt-4 w-full max-w-md rounded-2xl border border-brand/25 bg-brand-soft/50 p-4 text-start">
        <div className="flex items-center gap-2">
          <Puzzle className="size-4 shrink-0 text-brand" />
          <h3 className="text-[14px] font-semibold text-ink">{t('plugin.cardTitle')}</h3>
        </div>
        <p className="mt-1.5 text-[13px] leading-snug text-muted">{t('plugin.cardBody')}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} onClick={get}>{t('plugin.download')}</Button>
          <Button size="sm" onClick={show}>{t('plugin.howTo')}</Button>
        </div>
        <p className="mt-2.5 text-[11.5px] text-muted">{t('plugin.meta', { version: info.version, size: megabytes(info.bytes) })}</p>
        {dialog}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 border-t border-line px-3 py-2">
      <Puzzle className="size-4 shrink-0 text-brand" />
      <span className="min-w-0 flex-1 break-words text-[12.5px] font-medium leading-tight text-ink" title={t('plugin.cardBody')}>{t('plugin.rowTitle', { version: info.version })}</span>
      <Button size="sm" icon={<Download className="size-3.5" />} onClick={get} title={t('plugin.download')}>{t('common.download')}</Button>
      <Button size="sm" variant="ghost" className="px-1.5" onClick={show} aria-label={t('plugin.howTo')} title={t('plugin.howTo')}><CircleHelp className="size-4" /></Button>
      {dialog}
    </div>
  );
}
