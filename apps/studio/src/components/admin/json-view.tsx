'use client';

import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';
import { useState } from 'react';
import { useT } from '../i18n';
import { cx } from '../ui';

/** Strings longer than this show their start and how much more there is, with a button that shows the rest. */
const LONG = 280;

/**
 * A JSON value as a tree that opens and closes, for the endpoint tester's results. Nothing is cut silently: a long string says how many
 * characters it holds back and shows them on request, and a closed object or list says how many entries it holds.
 */
export function JsonView({ value, open = 2, className }: { value: unknown; open?: number; className?: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(JSON.stringify(value, null, 2)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => undefined);
  };
  return (
    <div className={cx('relative rounded-xl border border-line bg-canvas py-2.5 ps-3 pe-20 font-mono text-[12px] leading-5 text-ink', className)}>
      <button type="button" onClick={copy} className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-md border border-line bg-white px-1.5 py-0.5 font-sans text-[11px] text-muted hover:text-ink">
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}{copied ? t('admin.copied') : t('admin.ep.copy')}
      </button>
      {/* JSON reads left to right in every language. */}
      <div dir="ltr"><Node value={value} level={0} open={open} /></div>
    </div>
  );
}

function Node({ name, index, value, level, open }: { name?: string; index?: number; value: unknown; level: number; open: number }) {
  const { t } = useT();
  const [expanded, setExpanded] = useState(level < open);
  const label = name !== undefined
    ? <span className="text-brand-dark">{JSON.stringify(name)}<span className="text-muted">: </span></span>
    : index !== undefined ? <span className="text-muted">{index}: </span> : null;
  if (value && typeof value === 'object') {
    const list = Array.isArray(value);
    const entries: [string, unknown][] = list ? (value as unknown[]).map((v, i) => [String(i), v]) : Object.entries(value as Record<string, unknown>);
    const [o, c] = list ? ['[', ']'] : ['{', '}'];
    if (!entries.length) return <div>{label}<span className="text-muted">{o}{c}</span></div>;
    const count = list ? t('admin.ep.json.items', { count: entries.length }) : t('admin.ep.json.keys', { count: entries.length });
    return (
      <div>
        <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} className="-ms-4 inline-flex max-w-full items-start rounded text-start hover:bg-brand-soft/60">
          {expanded ? <ChevronDown className="mt-[3px] size-3.5 shrink-0 text-muted" /> : <ChevronRight className="mt-[3px] size-3.5 shrink-0 text-muted" />}
          <span className="ps-0.5">{label}<span className="text-muted">{o}</span>{!expanded && <span className="text-muted"> {count} {c}</span>}</span>
        </button>
        {expanded && (
          <>
            <div className="ms-1.5 border-s border-line/80 ps-4">
              {entries.map(([k, v]) => <Node key={k} name={list ? undefined : k} index={list ? Number(k) : undefined} value={v} level={level + 1} open={open} />)}
            </div>
            <div className="text-muted">{c}</div>
          </>
        )}
      </div>
    );
  }
  return <div className="break-words">{label}<Leaf value={value} /></div>;
}

function Leaf({ value }: { value: unknown }) {
  const { t } = useT();
  const [all, setAll] = useState(false);
  if (typeof value === 'string') {
    const long = value.length > LONG;
    const shown = long && !all ? value.slice(0, LONG) : value;
    return (
      <span className="whitespace-pre-wrap text-[#1A7F37]">
        &quot;{shown}{long && !all ? '…' : ''}&quot;
        {long && (
          <button type="button" onClick={() => setAll(!all)} className="ms-1.5 rounded bg-brand-soft px-1.5 font-sans text-[11px] text-brand-dark hover:brightness-95">
            {all ? t('admin.ep.json.less') : t('admin.ep.json.more', { count: value.length - LONG })}
          </button>
        )}
      </span>
    );
  }
  if (typeof value === 'number') return <span className="text-eyebrow">{String(value)}</span>;
  if (typeof value === 'boolean' || value === null) return <span className="text-brand-dark">{String(value)}</span>;
  return <span className="text-muted">{String(value)}</span>;
}
