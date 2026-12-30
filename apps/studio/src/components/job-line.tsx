'use client';

import { Loader2 } from 'lucide-react';
import { useT } from './i18n';
import type { JobView } from './workshop-state';

/** One quiet line: spinner, the latest step, elapsed time. */
export function JobLine({ job, className }: { job?: JobView; className?: string }) {
  const { t, note } = useT();
  if (!job) return null;
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(job.startedAt)) / 1000));
  const elapsed = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
  const latest = job.notes[job.notes.length - 1];
  const text = job.status === 'queued' ? t('job.waiting') : latest ? note(latest) : t('job.starting');
  return (
    <div className={`flex items-center gap-2 text-xs text-muted ${className ?? ''}`}>
      <Loader2 className="size-3.5 animate-spin text-brand" />
      <span className="truncate" title={text}>{text}</span>
      <span className="tabular-nums">{elapsed}</span>
    </div>
  );
}
