'use client';

import { BriefcaseBusiness, ClipboardList, Copy, Download, FileStack, Presentation } from 'lucide-react';
import { useEffect, useState } from 'react';
import { normaliseCase } from '@/lib/case';
import type { Fmt } from '@/lib/case/explain';
import { againstTarget, computeRollout, type RolloutResult, type TargetFit } from '@/lib/case/rollout';
import type { T } from '@/lib/i18n/translate';
import type { Tree, Workshop, WorkshopFile } from '@/lib/model';
import type { AccountPosition } from '@/lib/position';
import { isAccountProcess } from '@/lib/position/customer';
import { api, download, fetchDownload, trackUse } from './api';
import { MilestoneList, TargetFitNote } from './case-tab';
import { useT } from './i18n';
import { Badge, Button } from './ui';

/** One team's confirmed rollout: its workshop, its work, how its case writes numbers, and the rollout worked out. */
type TeamRollout = { id: string; process: string; f: Fmt; result: RolloutResult };

/** The rollouts the organisation's teams confirmed on their Case tabs, read from their newest twelve workshops; null while they load. */
function useTeamRollouts(w: Workshop, t: T, locale: string, wanted: boolean): TeamRollout[] | null {
  const [teams, setTeams] = useState<TeamRollout[] | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void (async () => {
      try {
        const { tree } = await api<{ tree: Tree }>('/api/tree');
        const work = new Set(tree.processes.filter((p) => p.customerId === w.customerId && !isAccountProcess(p.name)).map((p) => p.id));
        const refs = tree.workshops.filter((x) => work.has(x.processId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
        const read = await Promise.all(refs.map((ref) => api<{ workshop: Workshop }>(`/api/workshops/${ref.id}`).then((d) => d.workshop, () => null)));
        const out: TeamRollout[] = [];
        for (const x of read) {
          const c = x?.case ? normaliseCase(x.case, t) : null;
          const result = c?.rollout ? computeRollout(c, c.rollout) : null;
          if (x && c && result?.milestones.length) out.push({ id: x.id, process: x.context.process, f: { t, locale, currency: c.currency }, result });
        }
        if (live) setTeams(out);
      } catch {
        if (live) setTeams([]);
      }
    })();
    return () => { live = false; };
  }, [w.customerId, t, locale, wanted]);
  return teams;
}

/** Every team's milestones together against the account's target: what they add a month at full use and in the fiscal year. */
function together(teams: TeamRollout[], p: AccountPosition): TargetFit | undefined {
  const fits = teams.flatMap((x) => againstTarget(x.result, p) ?? []);
  if (!fits.length) return undefined;
  const inYear = fits.reduce((n, x) => n + x.inYear, 0);
  const { share: _s, ...base } = fits[0];
  return { ...base, monthly: fits.reduce((n, x) => n + x.monthly, 0), inYear, ...(base.gap !== undefined && base.gap > 0 ? { share: inYear / base.gap } : {}) };
}

/**
 * The account plan that Cowork keeps for an organisation (plan-account, under its own process): the account's figures, its deck drawn fresh from
 * them, the milestones of the rollouts its teams confirmed against the account's target, and the files made in Cowork, read-only. It is not
 * a piece of work, so it has no tabs, no next step and nothing to edit; planning the account again in Cowork brings it up to date.
 */
export function AccountPlanView({ w, files, notify }: { w: Workshop; files: WorkshopFile[]; notify: (message: string, tone?: 'info' | 'error') => void }) {
  const { t, f, locale } = useT();
  const [making, setMaking] = useState(false);
  const teams = useTeamRollouts(w, t, locale, Boolean(w.position));
  const fit = teams && w.position ? together(teams, w.position) : undefined;
  const customer = w.context.customer;
  const prompt = `Plan the account for ${customer}`;
  const headline = w.notes.trim().split('\n')[0];
  const copy = () => { void navigator.clipboard?.writeText(prompt).then(() => notify(t('home.progress.copied')), () => undefined); };
  const deck = async () => {
    if (making) return;
    setMaking(true);
    try {
      await fetchDownload(`/api/workshops/${w.id}/deck?style=account_briefing&variant=internal`);
      trackUse('export.deck', w.id);
    } catch (e) { notify((e as Error).message, 'error'); } finally { setMaking(false); }
  };
  return (
    <div className="min-h-0 flex-1 overflow-auto scroll-thin">
      <div className="mx-auto w-full max-w-3xl space-y-4 p-6">
        <section className="surface space-y-3 rounded-2xl p-6">
          <div className="flex flex-wrap items-center gap-2">
            <BriefcaseBusiness className="size-5 text-brand" />
            <h1 className="text-lg font-semibold text-ink">{t('account.title', { customer })}</h1>
            <Badge tone="gray">{t('workshop.fileInternal')}</Badge>
          </div>
          {w.position?.as_at && <p className="text-xs text-muted">{t('account.asAt', { date: f.date(w.position.as_at) })}</p>}
          {headline && <p className="text-[15px] leading-relaxed text-ink">{headline}</p>}
          <p className="text-sm text-muted">{t('account.what')}</p>
          <p className="text-sm text-muted">
            {t('account.update', { prompt })}
            <button className="ms-1 inline-flex rounded p-0.5 align-middle hover:bg-gray-100 hover:text-brand" title={t('home.progress.copy')} aria-label={t('home.progress.copy')} onClick={copy}>
              <Copy className="size-3.5" />
            </button>
          </p>
          {w.position && (
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
              <Presentation className="size-5 shrink-0 text-brand" />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-ink">{t('downloads.accountBriefing.title')}</span>
                <span className="block text-[12.5px] leading-snug text-muted">{t('downloads.accountBriefing.what')}</span>
              </span>
              <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} busy={making} onClick={() => void deck()}>
                {making ? t('downloads.making') : t('downloads.download')}
              </Button>
            </div>
          )}
        </section>
        {w.position && (
          <section className="surface space-y-2 rounded-2xl p-6">
            <h2 className="eyebrow">{t('account.milestones.title')}</h2>
            {teams === null ? <p className="text-[13px] text-muted">{t('common.loading')}</p>
              : !teams.length ? <p className="text-[13px] text-muted">{t('account.milestones.none')}</p>
                : (
                  <>
                    {fit && <TargetFitNote fit={fit} f={teams[0].f} />}
                    {teams.map((x) => (
                      <div key={x.id} className="pt-2">
                        <p className="text-[13.5px] font-semibold text-ink">{x.process}</p>
                        <MilestoneList milestones={x.result.milestones} f={x.f} />
                      </div>
                    ))}
                  </>
                )}
          </section>
        )}
        <section className="space-y-2">
          <h2 className="eyebrow">{t('workshop.coworkFiles')}</h2>
          {files.length ? files.map((file) => {
            const Icon = file.kind === 'presentation' ? Presentation : FileStack;
            const meta = [file.version > 1 ? t('workshop.fileVersion', { version: file.version }) : '', f.date(file.createdAt)].filter(Boolean).join(' · ');
            return (
              <div key={file.id} className="surface flex items-center gap-3 rounded-2xl px-4 py-3">
                <Icon className="size-5 shrink-0 text-brand" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium text-ink" title={file.name}>{file.name}</span><span className="block text-xs text-muted">{meta}</span></span>
                <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => download(`/api/workshops/${w.id}/files/${file.id}`)}>{t('downloads.download')}</Button>
              </div>
            );
          }) : <p className="text-[13px] text-muted"><ClipboardList className="me-1.5 inline size-4" />{t('downloads.coworkNone')}</p>}
        </section>
      </div>
    </div>
  );
}
