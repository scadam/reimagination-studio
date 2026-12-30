'use client';

import { BookOpenCheck, ChevronDown, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type { Key } from '@/lib/i18n/translate';
import { SOURCE_AUTHORITIES, type Grounding, type Primer, type SourceAuthority } from '@/lib/model';
import { useT } from './i18n';
import { cx } from './ui';

/** The words for who stands behind a source of the grounding (a regulator, a standards body, a vendor…), shown after its publisher. */
export const AUTHORITY_KEY: Record<SourceAuthority, Key> = {
  regulator: 'grounding.authority.regulator', government: 'grounding.authority.government', standards: 'grounding.authority.standards',
  professional: 'grounding.authority.professional', vendor: 'grounding.authority.vendor', academic: 'grounding.authority.academic',
  industry: 'grounding.authority.industry', other: 'grounding.authority.misc',
};

/** A primer in full: its stages, roles, terms, rules, documents and data with their real fields, practice, measures and sources. */
export function PrimerBody({ primer: p }: { primer: Primer }) {
  const { t } = useT();
  const cite = (i?: number) => {
    const s = i ? p.sources[i - 1] : undefined;
    return s ? <sup className="ms-0.5 text-[10px] font-semibold text-brand" title={s.title}>[{i}]</sup> : null;
  };
  const head = (key: Key) => <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t(key)}</h4>;
  return (
    <div className="space-y-4 text-[13px] leading-snug">
      {p.summary && <p className="text-muted">{p.summary}</p>}
      {p.stages.length > 0 && (
        <div>
          {head('grounding.stages')}
          <ol className="mt-1.5 space-y-1.5">
            {p.stages.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="bg-brand mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold text-white">{i + 1}</span>
                <span className="min-w-0">
                  <span className="font-semibold">{s.name}</span>{cite(s.source)} — {s.what}
                  <span className="block text-[12px] text-muted">{s.who}{s.outputs.length ? ` · ${s.outputs.join(', ')}` : ''}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {p.roles.length > 0 && (
          <div>
            {head('grounding.roles')}
            <ul className="mt-1.5 space-y-1">{p.roles.map((r, i) => <li key={i}><span className="font-medium">{r.role}</span>: <span className="text-muted">{r.does}</span></li>)}</ul>
          </div>
        )}
        {p.terms.length > 0 && (
          <div>
            {head('grounding.terms')}
            <ul className="mt-1.5 space-y-1">{p.terms.map((x, i) => <li key={i}><span className="font-medium">{x.term}</span>: <span className="text-muted">{x.means}</span></li>)}</ul>
          </div>
        )}
      </div>
      {p.data.length > 0 && (
        <div>
          {head('grounding.data')}
          <ul className="mt-1.5 space-y-2">
            {p.data.map((d, i) => (
              <li key={i}>
                <span className="font-medium">{d.name}</span>{cite(d.source)}
                <span className="text-muted">{[d.system, d.format].filter(Boolean).length ? ` · ${[d.system, d.format].filter(Boolean).join(' · ')}` : ''}</span>
                {d.fields.length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {d.fields.map((x) => <span key={x} className="rounded bg-slate-100 px-1.5 font-mono text-[11px] text-ink">{x}</span>)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.rules.length > 0 && (
        <div>
          {head('grounding.rules')}
          <ul className="mt-1.5 list-disc space-y-1 ps-4">{p.rules.map((r, i) => <li key={i}>{r.rule}{cite(r.source)}</li>)}</ul>
        </div>
      )}
      {p.practices.length > 0 && (
        <div>
          {head('grounding.practices')}
          <ul className="mt-1.5 list-disc space-y-1 ps-4">{p.practices.map((x, i) => <li key={i}><span className="font-medium">{x.practice}</span>{cite(x.source)} <span className="text-muted">{x.why}</span></li>)}</ul>
        </div>
      )}
      {p.measures.length > 0 && (
        <div>
          {head('grounding.measures')}
          <ul className="mt-1.5 list-disc space-y-1 ps-4">{p.measures.map((m, i) => <li key={i}>{m.kpi}{m.typical ? <span className="text-muted"> · {m.typical}</span> : null}{cite(m.source)}</li>)}</ul>
        </div>
      )}
      {p.sources.length > 0 && (
        <div>
          {head('grounding.sources')}
          <ol className="mt-1.5 space-y-1">
            {SOURCE_AUTHORITIES.flatMap((a) => p.sources.map((s, i) => ({ s, i })).filter(({ s }) => s.authority === a)).map(({ s, i }) => (
              <li key={i} className="flex gap-2">
                <span className="w-6 shrink-0 text-end text-[11px] font-semibold text-brand">[{i + 1}]</span>
                <span className="min-w-0">
                  {s.url
                    ? <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">{s.title}<ExternalLink className="ms-1 inline size-3" /></a>
                    : <span className="font-medium">{s.title}</span>}
                  <span className="text-muted">{[s.publisher, s.year].filter(Boolean).length ? ` · ${[s.publisher, s.year].filter(Boolean).join(', ')}` : ''} · {t(AUTHORITY_KEY[s.authority])}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** How this kind of process works, from authoritative public sources: what the analysis, the demo and the skills were grounded in. */
export function GroundingPanel({ grounding }: { grounding: Grounding }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const p = grounding.primer;
  return (
    <section className="mt-6 rounded-2xl border border-line bg-white/80">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-4 py-3 text-start" aria-expanded={open}>
        <BookOpenCheck className="mt-0.5 size-4 shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="eyebrow block">{t('grounding.title')}</span>
          <span className="mt-0.5 block text-[13.5px] font-semibold leading-snug text-ink">{p.process}</span>
          <span className="mt-0.5 block text-[12px] text-muted">
            {t('grounding.counts', { stages: p.stages.length, data: p.data.length, sources: p.sources.length })}{p.region ? ` · ${p.region}` : ''}
          </span>
        </span>
        <span className={cx('shrink-0 rounded-full px-2 text-[11px] font-semibold leading-[18px]', grounding.approved ? 'bg-[#E7F6EC] text-[#1A7F37]' : 'bg-brand-soft text-brand-dark')}>
          {t(grounding.approved ? 'grounding.approved' : grounding.reused ? 'grounding.library' : 'grounding.researched')}
        </span>
        <ChevronDown className={cx('mt-0.5 size-4 shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-line px-4 py-3">
          <PrimerBody primer={p} />
          <p className="border-t border-line pt-2 text-[11.5px] leading-snug text-muted">{t('grounding.note')}</p>
        </div>
      )}
    </section>
  );
}
