'use client';

import { AlertTriangle, AppWindow, Play, RotateCcw, Timer, WandSparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appFindings, appUriOf, COWORK, visibilityOf } from '@/lib/admin/cowork-rules';
import { isKey, type Key } from '@/lib/i18n/translate';
import { useT } from '../i18n';
import { Badge, Button, Card, cx, Select, Textarea } from '../ui';
import { AppHost, type AppDoc } from './app-host';
import { byteLength, callForApp, callTool, kb, readResource, type CallOutcome, type EndpointInfo, type Schema, type Tool } from './endpoint-client';
import { JsonView } from './json-view';
import { Segmented } from './parts';

type Effect = EndpointInfo['effects'][string];
type Done = { outcome: CallOutcome; args: Record<string, unknown>; result?: { content: unknown[]; structuredContent?: Record<string, unknown>; isError?: boolean; _meta?: Record<string, unknown> }; error?: { code?: number; message?: string; data?: unknown } };
type Tab = 'app' | 'structured' | 'content' | 'raw';

/** How each kind of call shows in the tester: a green dot for a read, amber for a change, purple for a model run, with its label. */
export const EFFECT_STYLE: Record<Effect, { dot: string; tone: 'green' | 'amber' | 'purple'; key: Key }> = {
  read: { dot: 'bg-[#1A7F37]', tone: 'green', key: 'admin.ep.effect.read' },
  change: { dot: 'bg-[#C27803]', tone: 'amber', key: 'admin.ep.effect.change' },
  model: { dot: 'bg-brand', tone: 'purple', key: 'admin.ep.effect.model' },
};

const typeOf = (s: Schema): string => {
  if (s.enum?.length) return s.enum.map((v) => JSON.stringify(v)).join(' | ');
  const base = Array.isArray(s.type) ? s.type.join(' | ') : s.type ?? '';
  return base === 'array' && s.items ? `${typeOf(s.items)}[]` : base || 'any';
};

/**
 * One tool of an endpoint: what Cowork reads about it, its arguments with ready-made examples, a call made as Cowork makes it, and what
 * came back: the app it opens, shown as Cowork shows it, the structured content, the content and the raw JSON-RPC.
 */
export function ToolPanel({ endpoint, tool, tools, initialArgs, readApp, openTool, onChanged }: {
  endpoint: EndpointInfo; tool: Tool; tools: Tool[]; initialArgs?: Record<string, unknown>;
  readApp: (uri: string, fresh?: boolean) => Promise<AppDoc>; openTool: (name: string, args?: Record<string, unknown>) => void; onChanged?: () => void;
}) {
  const { t } = useT();
  const examples = endpoint.examples[tool.name] ?? [];
  const [example, setExample] = useState(initialArgs ? -1 : 0);
  const [text, setText] = useState(() => JSON.stringify(initialArgs ?? examples[0]?.args ?? {}, null, 2));
  const [problem, setProblem] = useState('');
  /** The arguments a call that changes something or runs a model is waiting to be confirmed with. */
  const [confirming, setConfirming] = useState<Record<string, unknown> | null>(null);
  // The text as an example last set it: when the examples are read again (a workshop was just created), an untouched text follows them.
  const fromExample = useRef(text);
  const exampleText = JSON.stringify(examples[Math.max(0, example)]?.args ?? {}, null, 2);
  useEffect(() => {
    if (example >= 0 && text === fromExample.current && text !== exampleText) { setText(exampleText); fromExample.current = exampleText; setConfirming(null); }
  }, [exampleText]); // eslint-disable-line react-hooks/exhaustive-deps
  const edit = (next: string) => { setText(next); setConfirming(null); };
  const takeExample = (i: number) => {
    const next = JSON.stringify(examples[Math.max(0, i)]?.args ?? {}, null, 2);
    setExample(i); edit(next); fromExample.current = next; setProblem('');
  };
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [failure, setFailure] = useState('');
  const [tab, setTab] = useState<Tab>('raw');
  const [doc, setDoc] = useState<AppDoc | null>(null);
  const [docError, setDocError] = useState('');
  const effect: Effect = endpoint.effects[tool.name] ?? 'read';
  const style = EFFECT_STYLE[effect];
  const { uri } = appUriOf(tool);
  const vis = visibilityOf(tool);
  const schema = tool.inputSchema ?? {};
  const props = Object.entries(schema.properties ?? {});
  const pickers = endpoint.pickers.filter((p) => schema.properties?.[p.prop] && (!p.tools || p.tools.includes(tool.name)));
  const label = (key: string, params?: Record<string, string>) => (isKey(key) ? t(key as Key, params) : key);

  useEffect(() => {
    if (!uri || doc || docError) return;
    readApp(uri).then(setDoc, (e: Error) => setDocError(e.message));
  }, [uri, doc, docError, readApp]);
  /** The app read again from its endpoint, for Reload: a change to it shows at once. */
  const reloadApp = async () => {
    if (!uri) return;
    try { setDoc(await readApp(uri, true)); setDocError(''); } catch (e) { setDocError((e as Error).message); }
  };

  const parsed = (): Record<string, unknown> | null => {
    try {
      const v = text.trim() ? JSON.parse(text) : {};
      if (!v || typeof v !== 'object' || Array.isArray(v)) { setProblem(t('admin.ep.args.object')); return null; }
      setProblem('');
      return v as Record<string, unknown>;
    } catch (e) {
      setProblem(t('admin.ep.args.notJson', { message: (e as Error).message }));
      return null;
    }
  };

  const pick = (prop: string, value: string) => {
    const v = parsed();
    if (!v) return;
    v[prop] = schema.properties?.[prop]?.type === 'array' ? [value] : value;
    edit(JSON.stringify(v, null, 2));
  };

  /** What a call that changes something works on, from the owner's own workspace; an ID it does not hold may be a colleague's. */
  const notesFor = (args: Record<string, unknown>): string[] => {
    const known = (prop: string, id: string) => endpoint.pickers.find((p) => p.prop === prop)?.options.find((o) => o.value === id)?.label;
    const on: string[] = [], notes: string[] = [];
    for (const prop of ['workshop_id', 'process_id']) {
      const id = args[prop];
      if (typeof id !== 'string' || !id.trim() || /^<[\s\S]*>$/.test(id)) continue;
      const where = known(prop, id);
      if (where) on.push(where);
      else notes.push(t('admin.ep.confirm.elsewhere', { id }));
    }
    if (on.length) notes.unshift(t('admin.ep.confirm.on', { target: on.join('; ') }));
    if (typeof args.as_user === 'string' && args.as_user.trim()) notes.push(t('admin.ep.confirm.asUser', { who: args.as_user.trim() }));
    return notes;
  };

  const go = async (confirmed = false) => {
    const args = parsed();
    if (!args) return;
    if (effect !== 'read' && !confirmed) { setConfirming(args); return; }
    setConfirming(null); setBusy(true); setFailure('');
    try {
      const r = await callTool(tool.name, args);
      setDone({ ...r, args });
      setTab(r.result && uri ? 'app' : r.result?.structuredContent ? 'structured' : r.result ? 'content' : 'raw');
      if (effect !== 'read' && r.result && !r.result.isError) onChanged?.();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const findings = uri ? appFindings(tool, doc ? { uri: doc.uri, mimeType: doc.mimeType, text: doc.html, blob: doc.blob, ui: doc.ui } : undefined) : [];
  const ann = tool.annotations ?? {};
  const meta = tool._meta;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="break-all font-mono text-base font-semibold text-ink">{tool.name}</h3>
            {(tool.title || typeof ann.title === 'string') && <p className="text-sm text-muted">{tool.title ?? String(ann.title)}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={style.tone} title={effect === 'read' ? undefined : t('admin.ep.effect.annotated')}>{t(style.key)}</Badge>
            {uri && <Badge tone="blue"><AppWindow className="size-3" />{t('admin.ep.opensApp')}</Badge>}
            {vis.declared && !vis.model && <Badge tone="gray">{t('admin.ep.appOnly')}</Badge>}
          </div>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-ink">{tool.description}</p>
        <p className="mt-1 text-xs text-muted">{t('admin.ep.descLength', { count: (tool.description ?? '').length })}{uri && <> · <span className="font-mono">{uri}</span></>}</p>
        {findings.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#7A4B00]">
            {findings.map((f, i) => <li key={i} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{t(f.key as Key, f.params)}</li>)}
          </ul>
        )}
        <details className="mt-3" open={props.length > 0 && props.length <= 8}>
          <summary className="cursor-pointer text-sm font-medium text-ink">{t('admin.ep.args.title', { count: props.length })}</summary>
          {props.length > 0 ? (
            <table className="mt-2 w-full text-start text-[13px]">
              <thead className="text-xs text-muted"><tr><th className="py-1 pe-3 font-medium">{t('admin.ep.args.name')}</th><th className="py-1 pe-3 font-medium">{t('admin.ep.args.type')}</th><th className="py-1 font-medium">{t('admin.ep.args.about')}</th></tr></thead>
              <tbody>
                {props.map(([k, p]) => (
                  <tr key={k} className="border-t border-line/70 align-top">
                    <td className="py-1.5 pe-3 font-mono text-[12px]">{k}{schema.required?.includes(k) && <span className="ms-1 text-red-700" title={t('admin.ep.args.required')}>*</span>}</td>
                    <td className="max-w-[260px] break-words py-1.5 pe-3 font-mono text-[12px] text-muted">{typeOf(p)}</td>
                    <td className="py-1.5 text-muted">{p.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="mt-1 text-sm text-muted">{t('admin.ep.args.none')}</p>}
        </details>
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-medium text-ink">{t('admin.ep.definition')}</summary>
          <JsonView value={{ annotations: ann, ...(meta ? { _meta: meta } : {}), inputSchema: schema, ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}) }} open={1} className="mt-2" />
        </details>
      </Card>

      <Card className="p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="eyebrow">{t('admin.ep.args.send')}</h4>
          <div className="flex flex-wrap items-center gap-2">
            {examples.length > 0 && (
              <Select value={String(example)} className="h-8 max-w-[320px]"
                onChange={(v) => { const i = Number(v); if (examples[i]) takeExample(i); }}
                options={[...(example === -1 ? [{ value: '-1', label: t('admin.ep.args.given') }] : []), ...examples.map((x, i) => ({ value: String(i), label: label(x.key, x.params) }))]} />
            )}
            <Button size="sm" variant="ghost" icon={<WandSparkles className="size-3.5" />} onClick={() => { const v = parsed(); if (v) edit(JSON.stringify(v, null, 2)); }}>{t('admin.ep.args.format')}</Button>
            <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={() => takeExample(Math.max(0, example))}>{t('admin.ep.args.reset')}</Button>
          </div>
        </div>
        {pickers.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {pickers.map((p) => (
              <label key={p.prop} className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
                <span className="font-mono">{p.prop}</span>
                <Select value="" className="h-8 max-w-[360px]" onChange={(v) => v && pick(p.prop, v)}
                  options={[{ value: '', label: t('admin.ep.args.pick') }, ...p.options]} />
              </label>
            ))}
          </div>
        )}
        <Textarea value={text} onChange={(e) => edit(e.target.value)} spellCheck={false} aria-label={t('admin.ep.args.send')}
          rows={Math.min(24, Math.max(5, text.split('\n').length + 1))} className="font-mono text-[12px] leading-5" />
        {problem && <p className="mt-1.5 text-[13px] text-red-700">{problem}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!confirming && <Button variant="primary" busy={busy} icon={<Play className="size-4" />} onClick={() => void go()}>{t('admin.ep.call')}</Button>}
          {confirming && (
            <div className="w-full rounded-xl border border-amber-200 bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#7A4B00]">
              <div className="flex flex-wrap items-center gap-2">
                <AlertTriangle className="size-4 shrink-0" />
                <span className="min-w-0 flex-1">{effect === 'model' ? t('admin.ep.confirm.model') : t('admin.ep.confirm.change')}</span>
                <Button size="sm" variant="primary" onClick={() => void go(true)}>{t('admin.ep.confirm.go')}</Button>
                <Button size="sm" onClick={() => setConfirming(null)}>{t('common.cancel')}</Button>
              </div>
              {notesFor(confirming).map((note, i) => <p key={i} className="mt-1 break-words ps-6">{note}</p>)}
            </div>
          )}
          {busy && <span className="text-xs text-muted">{effect === 'model' ? t('admin.ep.calling.model') : t('admin.ep.calling')}</span>}
        </div>
        {failure && <p className="mt-2 text-[13px] text-red-700">{failure}</p>}
      </Card>

      {done && <ResultCard done={done} tool={tool} tools={tools} uri={uri} doc={doc} docError={docError} tab={tab} setTab={setTab} openTool={openTool} reloadApp={reloadApp} />}
    </div>
  );
}

function ResultCard({ done, tool, tools, uri, doc, docError, tab, setTab, openTool, reloadApp }: {
  done: Done; tool: Tool; tools: Tool[]; uri?: string; doc: AppDoc | null; docError: string; tab: Tab; setTab: (t: Tab) => void;
  openTool: (name: string, args?: Record<string, unknown>) => void; reloadApp: () => Promise<void>;
}) {
  const { t } = useT();
  const { outcome, result, error } = done;
  const sizes = useMemo(() => ({
    total: byteLength(result ?? error ?? outcome.body),
    structured: result?.structuredContent ? byteLength(result.structuredContent) : 0,
    content: result?.content ? byteLength(result.content) : 0,
  }), [result, error, outcome.body]);
  const structured = result?.structuredContent;
  const jobId = typeof structured?.job_id === 'string' ? structured.job_id : undefined;
  const toolError = result?.isError ? (structured?.error as { code?: string; message?: string; remediation?: string } | undefined) : undefined;
  const slow = outcome.ms > COWORK.callSeconds * 1000;
  const big = Boolean(uri) && sizes.total > COWORK.resultBytes;
  const tabs: { value: Tab; label: string }[] = [
    ...(uri && result ? [{ value: 'app' as const, label: t('admin.ep.tab.app') }] : []),
    ...(structured ? [{ value: 'structured' as const, label: t('admin.ep.tab.structured') }] : []),
    ...(result ? [{ value: 'content' as const, label: t('admin.ep.tab.content') }] : []),
    { value: 'raw', label: t('admin.ep.tab.raw') },
  ];
  const current = tabs.some((x) => x.value === tab) ? tab : tabs[0].value;

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h4 className="eyebrow me-1">{t('admin.ep.result')}</h4>
        {error ? <Badge tone="red">{t('admin.ep.rpcError', { code: error.code ?? '–' })}</Badge>
          : result?.isError ? <Badge tone="red">{t('admin.ep.toolError')}</Badge> : <Badge tone="green">{t('admin.ep.ok')}</Badge>}
        <span className="text-xs text-muted">HTTP {outcome.status} · {t('admin.ep.ms', { ms: outcome.ms })} · {kb(sizes.total)}</span>
        {structured && <span className="text-xs text-muted">· {t('admin.ep.sizes', { structured: kb(sizes.structured), content: kb(sizes.content) })}</span>}
        {jobId && (
          <Button size="sm" className="ms-auto" icon={<Timer className="size-3.5" />} onClick={() => openTool('get_job', { job_id: jobId, wait_seconds: 25 })}>{t('admin.ep.followJob')}</Button>
        )}
      </div>
      {(slow || big) && (
        <ul className="mb-3 space-y-1 rounded-xl border border-amber-200 bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#7A4B00]">
          {slow && <li className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{t('admin.ep.warn.slow', { seconds: Math.round(outcome.ms / 100) / 10 })}</li>}
          {big && <li className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{t('admin.ep.warn.big', { size: kb(sizes.total) })}</li>}
        </ul>
      )}
      {error && <p className="mb-3 rounded-xl bg-[#FDECEC] px-3 py-2 text-[13px] text-[#B42318]">{error.message}</p>}
      {toolError && (
        <div className="mb-3 rounded-xl bg-[#FDECEC] px-3 py-2 text-[13px] text-[#B42318]">
          <p><span className="font-mono">{toolError.code}</span> {toolError.message}</p>
          {toolError.remediation && <p className="mt-0.5 text-[#7A1F14]">{toolError.remediation}</p>}
        </div>
      )}
      <div className="mb-3"><Segmented value={current} onChange={setTab} label={t('admin.ep.result')} options={tabs} /></div>
      {current === 'app' && result && (
        docError ? <p className="text-sm text-red-700">{docError}</p>
          : !doc ? <div className="h-64 animate-pulse rounded-xl bg-gray-100" />
            : <AppHost doc={doc} tool={tool as never} tools={tools as never} args={done.args} result={result as never} reload={reloadApp}
              call={callForApp} read={readResource} />
      )}
      {current === 'structured' && structured && <JsonView value={structured} open={2} />}
      {current === 'content' && result && <ContentView content={result.content} />}
      {current === 'raw' && <JsonView value={outcome.body} open={3} />}
    </Card>
  );
}

function ContentView({ content }: { content: unknown[] }) {
  const { t } = useT();
  if (!content?.length) return <p className="text-sm text-muted">{t('admin.ep.noContent')}</p>;
  return (
    <div className="space-y-2">
      {content.map((c, i) => {
        const block = c as { type?: string; text?: string };
        return (
          <div key={i}>
            <p className="mb-1 text-xs text-muted">{t('admin.ep.block', { n: i + 1, type: block.type ?? '?', size: kb(byteLength(c)) })}</p>
            {block.type === 'text' && typeof block.text === 'string'
              ? <pre className={cx('whitespace-pre-wrap break-words rounded-xl border border-line bg-canvas p-3 font-mono text-[12px] leading-5 text-ink')}>{block.text}</pre>
              : <JsonView value={c} open={2} />}
          </div>
        );
      })}
    </div>
  );
}
