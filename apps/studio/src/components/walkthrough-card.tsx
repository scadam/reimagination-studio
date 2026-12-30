'use client';

import { AlertTriangle, Presentation, RefreshCw } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { hideName } from '@/lib/hide-name';
import { localeInfo } from '@/lib/i18n/locales';
import type { DemoKit, Workshop } from '@/lib/model';
import { walkthroughFresh } from '@/lib/walkthrough/basis';
import { hideScenes } from '@/lib/walkthrough/hide';
import { ownDirection } from './direction';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { usePresenter } from './presenter';
import { Button, Card } from './ui';
import { isChallenge, WalkthroughPlayer } from './walkthrough';
import { useWorkshop } from './workshop-state';

/**
 * The walkthrough on the Demo tab: Present the walkthrough (full screen, from the first scene or the one chosen in the list), the list of
 * its scenes, and whether it is out of date. With none yet, presenting writes it first and shows its progress full screen meanwhile.
 * Names are hidden in it as everywhere else while Hide names is on.
 */
export function WalkthroughCard({ w, kit }: { w: Workshop; kit: DemoKit }) {
  const { t, f, locale, dir, error: say } = useT();
  const { run, busy, jobs } = useWorkshop();
  const { presenting } = usePresenter();
  // The scene the presenter opened at, while it is open.
  const [open, setOpen] = useState<number | null>(null);
  // The run written for this presentation, to say so if it fails.
  const [asked, setAsked] = useState<string | null>(null);
  const wt = w.walkthrough;
  const job = busy('walkthrough');
  const alias = t('presenter.customer');
  const scenes = useMemo(() => (wt ? (presenting ? hideScenes(wt.scenes, w.context.customer, alias) : wt.scenes) : null), [wt, presenting, w.context.customer, alias]);
  const failed = asked ? jobs.find((j) => j.id === asked && j.status === 'failed') : undefined;
  const fresh = walkthroughFresh(w, locale);
  const challenge = scenes?.findIndex(isChallenge) ?? -1;
  const title = presenting ? hideName(kit.title, w.context.customer, alias) : kit.title;

  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    setOpen(null);
    setAsked(null);
  }, []);
  const write = async (presentAfter: boolean) => {
    const started = await run({ kind: 'walkthrough' });
    if (started) setAsked(started.id);
    // A run that could not start says why on the page, under the presentation: the presentation gives way to it.
    else if (presentAfter) close();
  };
  const present = (at: number) => {
    // Full screen needs the click itself, so it is asked for first; the scenes follow, written first when there are none yet.
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    setOpen(at);
    if (!wt && !job) void write(true);
  };

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <span className="bg-brand flex size-10 shrink-0 items-center justify-center rounded-xl text-white"><Presentation className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-baseline gap-x-2 font-semibold text-ink">
            <span>{t('walkthrough.title')}</span>
            {wt && <span className="text-xs font-normal text-muted">{t('walkthrough.scenes', { count: wt.scenes.length })}</span>}
          </h3>
          <p className="mt-0.5 max-w-3xl text-[13px] text-muted">{t('walkthrough.hint')}</p>
        </div>
        <Button variant="primary" icon={<Presentation className="size-4" />} onClick={() => present(0)}>{t('walkthrough.present')}</Button>
      </div>
      {job ? <JobLine job={job} className="mt-3" /> : !wt ? <p className="mt-3 text-xs text-muted">{t('walkthrough.none')}</p> : !fresh && (
        <p role="status" className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#7A4B00]">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{wt.locale !== locale ? t('walkthrough.otherLanguage', { language: localeInfo(wt.locale).label }) : t('walkthrough.stale')}</span>
          <button type="button" className="font-medium underline" onClick={() => void write(false)}>{t('walkthrough.writeAgain')}</button>
        </p>
      )}
      {scenes && (
        <details className="mt-3">
          <summary className="text-sm font-medium text-eyebrow">{t('walkthrough.scenes', { count: scenes.length })} · {t('common.more')}</summary>
          {challenge >= 0 && <Button className="mt-2" size="sm" onClick={() => present(challenge)}>{t('demo.tryChallenge')}</Button>}
          <ol className="mt-3 grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
            {scenes.map((s, i) => (
              <li key={i} className="min-w-0">
                <button type="button" onClick={() => present(i)} title={s.title} aria-label={t('walkthrough.goTo', { n: i + 1, title: s.title })}
                  className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-start text-[13px] transition hover:bg-wash">
                  <span className="w-5 shrink-0 text-end text-xs tabular-nums text-muted">{i + 1}</span>
                  <span dir={ownDirection(s.title, dir)} className="align-list min-w-0 flex-1 truncate text-ink">{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
          {fresh && !job && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 ps-2 text-xs text-muted">
              <span>{wt!.model ? t('walkthrough.writtenBy', { model: wt!.model, date: f.date(wt!.createdAt) }) : t('walkthrough.madeWithout', { date: f.date(wt!.createdAt) })}</span>
              <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={() => void write(false)}>{t('walkthrough.writeAgain')}</Button>
            </p>
          )}
        </details>
      )}
      {open !== null && createPortal(
        <WalkthroughPlayer title={title} scenes={scenes} documents={fresh ? kit.documents : undefined} locale={wt?.locale} start={open} hidden={presenting} job={job} error={failed ? say(failed.error ?? t('error.runFailed')) : undefined}
          onRetry={() => void write(true)} onClose={close} />,
        document.body,
      )}
    </Card>
  );
}
