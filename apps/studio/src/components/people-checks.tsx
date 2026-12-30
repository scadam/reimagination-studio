'use client';

import { ArrowRight, ChevronDown, ShieldCheck, Target, Users, Workflow } from 'lucide-react';
import { useState } from 'react';
import { evidenceKey, FIRM, redesignKey } from '@/lib/diagnosis';
import { iconFor, iconSvg } from '@/lib/diagram/icons';
import { chipFor, clipTo, handoffs } from '@/lib/diagram/layout';
import type { Diagnosis, DiagramNode } from '@/lib/model';
import { ownDirection } from './direction';
import { useT } from './i18n';
import { Badge, Card, cx } from './ui';
import { useWorkshop } from './workshop-state';

function Notes({ kind, lines }: { kind: 'human' | 'controls'; lines: string[] }) {
  const { t, dir, f } = useT();
  const { hide } = useWorkshop();
  const [index, setIndex] = useState<number | null>(0);
  const selected = index === null ? null : Math.min(index, lines.length - 1);
  const Icon = kind === 'human' ? Users : ShieldCheck;
  const title = t(`diagnosis.${kind}`);
  const choice = (active: boolean) => cx('min-h-8 min-w-8 rounded-lg border px-2 text-sm font-medium',
    active ? 'border-brand bg-brand text-white' : 'border-line text-brand-dark hover:bg-wash');
  return (
    <Card className="min-w-0 p-4">
      <h3 className="flex items-center gap-2 font-semibold"><Icon className="size-5 shrink-0 text-brand" />{title}</h3>
      {lines.length > 1 && (
        <div role="group" aria-label={title} className="mt-3 flex flex-wrap gap-1.5">
          {lines.map((line, i) => (
            <button key={i} type="button" className={choice(selected === i)} aria-pressed={selected === i}
              aria-label={`${title} ${f.num(i + 1)}`} title={clipTo(hide(line), 90)} onClick={() => setIndex(i)}>{f.num(i + 1)}</button>
          ))}
          <button type="button" className={choice(selected === null)} aria-pressed={selected === null} onClick={() => setIndex(null)}>{t('view.all')}</button>
        </div>
      )}
      <ol aria-live="polite" className={cx('mt-3 space-y-2 text-sm leading-relaxed text-body', selected === null && 'list-decimal ps-5 marker:text-brand')}>
        {lines.map((line, i) => (selected === null || selected === i) && <li key={i} dir={ownDirection(line, dir)}>{hide(line)}</li>)}
      </ol>
    </Card>
  );
}

export function PeopleNotes({ diagnosis }: { diagnosis: Diagnosis }) {
  return (
    <>
      {diagnosis.human.length > 0 && <Notes kind="human" lines={diagnosis.human} />}
      {diagnosis.controls.length > 0 && <Notes kind="controls" lines={diagnosis.controls} />}
    </>
  );
}

function Step({ node, destination }: { node: DiagramNode; destination?: boolean }) {
  const { t } = useT();
  const { workshop, hide } = useWorkshop();
  const kind = t(`diagram.kind.${node.kind}`);
  const caption = chipFor(node, workshop.toBe?.lanes ?? [], (k) => t(`diagram.kind.${k}`));
  return (
    <span className={cx('flex min-w-0 items-center gap-2 rounded-xl p-2', destination ? 'bg-brand-soft text-brand-dark' : 'bg-canvas text-body')}>
      <span aria-hidden className={cx('grid size-8 shrink-0 place-items-center rounded-full', destination ? 'bg-brand text-white' : 'bg-white text-brand')}
        dangerouslySetInnerHTML={{ __html: iconSvg(iconFor(node), 'currentColor', 17) }} />
      <span className="min-w-0">
        <span className="block text-xs text-muted">{caption === kind ? kind : <>{kind} · <bdi>{hide(caption)}</bdi></>}</span>
        <bdi className="text-sm font-semibold leading-snug">{hide(node.label)}</bdi>
      </span>
    </span>
  );
}

export function PeopleChecks() {
  const { t, f } = useT();
  const { workshop: w, hide } = useWorkshop();
  const d = w.diagnosis;
  const rows = w.toBe ? handoffs(w.toBe) : [];
  const notes = d && (d.human.length > 0 || d.controls.length > 0);
  const changes = d?.problems.filter((p) => p.change) ?? [];
  if (!rows.length && !notes && !changes.length && !d?.outcome) return <p className="p-8 text-center text-muted">{t('error.analyseFirst')}</p>;
  return (
    <section aria-label={t('diagnosis.tab.people')} className="mx-auto max-w-[1360px] space-y-4 p-3 [overflow-wrap:anywhere] sm:p-5">
      <div className={cx('grid items-start gap-4', !!rows.length && notes && 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')}>
        {rows.length > 0 && (
          <Card className="min-w-0 p-3 sm:p-5">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Workflow className="size-5 text-brand" />{t('people.handoffs')}<Badge tone="blue">{f.num(rows.length)}</Badge></h2>
            <div className="divide-y divide-line">
              {rows.map(({ node, inputs }) => {
                const more = node.detail || inputs.some(({ from }) => from.detail);
                const pair = (
                  <>
                    {inputs.length > 0 && (
                      <>
                        <span className="grid min-w-0 gap-1">
                          {inputs.map(({ edge, from }) => (
                            <span key={edge.id}>
                              <Step node={from} />
                              {edge.label && <bdi className="block px-2 text-xs text-muted">{hide(edge.label)}</bdi>}
                            </span>
                          ))}
                        </span>
                        <ArrowRight className="size-4 text-brand" aria-hidden />
                      </>
                    )}
                    <span className={cx(!inputs.length && 'col-span-3')}><Step node={node} destination /></span>
                    {more && <ChevronDown className="size-4 text-muted transition group-open:rotate-180" aria-hidden />}
                  </>
                );
                const grid = 'grid grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)_1rem] items-center gap-1.5 py-2 sm:gap-3';
                return more ? (
                  <details key={node.id} className="group">
                    <summary className={cx(grid, 'rounded-lg hover:bg-wash')}>{pair}</summary>
                    <div className="space-y-2 px-2 pb-4 text-sm leading-relaxed text-body">
                      {node.detail && <p dir="auto">{hide(node.detail)}</p>}
                      {inputs.map(({ from, edge }) => from.detail && <p key={edge.id} dir="auto" className="text-muted"><strong>{hide(from.label)}:</strong> {hide(from.detail)}</p>)}
                    </div>
                  </details>
                ) : <div key={node.id} className={grid}>{pair}</div>;
              })}
            </div>
          </Card>
        )}
        {notes && <div className={cx('grid min-w-0 gap-4', !rows.length && d.human.length && d.controls.length && 'md:grid-cols-2')}><PeopleNotes diagnosis={d} /></div>}
      </div>
      {d?.outcome && (
        <details className="surface group rounded-xl px-4">
          <summary className="flex items-center gap-2 py-3 font-semibold"><Target className="size-4 text-brand" />{t('diagnosis.outcome')}<ChevronDown className="ms-auto size-4 group-open:rotate-180" /></summary>
          <p dir="auto" className="pb-4 text-body">{hide(d.outcome)}</p>
        </details>
      )}
      {changes.length > 0 && (
        <details className="surface group/changes rounded-xl px-4">
          <summary className="flex items-center gap-2 py-3 font-semibold">{t('diagnosis.titleAgent')}<Badge tone="blue">{f.num(changes.length)}</Badge><ChevronDown className="ms-auto size-4 group-open/changes:rotate-180" /></summary>
          {changes.map((p) => (
            <details key={p.id} className="border-t border-line py-3 text-sm">
              <summary className="font-medium"><bdi>{hide(p.title)}</bdi></summary>
              <div className="mt-3 grid gap-4 text-body md:grid-cols-2">
                <div className="space-y-1">
                  <Badge tone={FIRM.includes(p.evidence.class) ? 'green' : 'amber'}>{t(evidenceKey[p.evidence.class])}</Badge>
                  <p dir="auto">{hide(p.evidence.text)}</p>
                  {p.evidence.quote && <q dir="auto" className="block italic">{hide(p.evidence.quote)}</q>}
                  {p.evidence.source && <p dir="auto" className="text-eyebrow">{hide(p.evidence.source)}</p>}
                  {p.cause && <p>{t('diagnosis.cause')}: <bdi>{hide(p.cause)}</bdi></p>}
                </div>
                <div className="space-y-1">
                  <Badge tone="blue">{t(redesignKey[p.redesign])}</Badge>
                  <p dir="auto">{hide(p.change)}</p>
                  {p.outcomes.length > 0 && <p className="font-medium text-brand-dark">{t('diagnosis.moves')}: <bdi>{hide(p.outcomes.join(' · '))}</bdi></p>}
                  {p.question && <p>{t('diagnosis.question')}: <bdi>{hide(p.question)}</bdi></p>}
                </div>
              </div>
            </details>
          ))}
        </details>
      )}
    </section>
  );
}
