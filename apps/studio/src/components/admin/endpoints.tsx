'use client';

import { AppWindow, Check, Copy, Download, FileCode2, Globe, KeyRound, Plug, Radio, ShieldCheck, Terminal } from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { appFindings, appUriOf, coworkAllow, coworkPolicy, visibilityOf } from '@/lib/admin/cowork-rules';
import type { Key } from '@/lib/i18n/translate';
import { saveBlob } from '../api';
import { useT } from '../i18n';
import { Badge, Button, Card, cx, Textarea } from '../ui';
import type { AppDoc } from './app-host';
import {
  byteLength, kb, loadInfo, loadListing, reach, readApp as fetchApp, send, sendRaw,
  type CallOutcome, type EndpointInfo, type Listing, type Reach, type Resource, type Tool,
} from './endpoint-client';
import { EFFECT_STYLE, ToolPanel } from './endpoint-tool';
import { JsonView } from './json-view';
import { SearchBox } from './parts';

type Selection = { kind: 'tool'; name: string; args?: Record<string, unknown>; seq: number } | { kind: 'resource'; uri: string } | { kind: 'protocol' };

/** Try the Studio connector's tools and apps as Cowork calls them. */
export function Endpoints() {
  const { t } = useT();
  const [info, setInfo] = useState<EndpointInfo | null>(null);
  const [error, setError] = useState('');
  const reloadInfo = useCallback(() => {
    loadInfo().then((r) => { setInfo(r); setError(''); }, (e: Error) => setError(e.message));
  }, []);
  useEffect(reloadInfo, [reloadInfo]);

  if (!info && !error) return <p className="p-4 text-sm text-muted">{t('admin.ep.loading')}</p>;
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">{t('admin.ep.intro')}</p>
      {error && <p role="alert" className="rounded-xl bg-[#FDECEC] px-4 py-3 text-sm text-[#B42318]">{error}</p>}
      {info && <EndpointView endpoint={info} reloadInfo={reloadInfo} />}
    </div>
  );
}

function EndpointView({ endpoint, reloadInfo }: { endpoint: EndpointInfo; reloadInfo: () => void }) {
  const [listing, setListing] = useState<Listing | undefined>();
  const [loading, setLoading] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [query, setQuery] = useState('');
  const apps = useRef(new Map<string, Promise<AppDoc>>());
  const seq = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    let l: Listing;
    try { l = await loadListing(); } catch (e) { l = { status: 0, ms: 0, tools: [], resources: [], toolBytes: 0, error: (e as Error).message }; }
    setListing(l);
    setLoading(false);
    return l;
  }, []);

  const first = (l: Listing): Selection => (l.tools[0] ? { kind: 'tool', name: l.tools[0].name, seq: ++seq.current } : { kind: 'protocol' });
  useEffect(() => { void load().then((l) => setSelection(first(l))); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  const readApp = useCallback((uri: string, fresh = false) => {
    if (fresh) apps.current.delete(uri);
    let p = apps.current.get(uri);
    if (!p) {
      p = fetchApp(uri);
      p.catch(() => apps.current.delete(uri));
      apps.current.set(uri, p);
    }
    return p;
  }, []);

  const refresh = async () => {
    apps.current.clear();
    reloadInfo();
    const l = await load();
    if (selection?.kind === 'tool' && !l.tools.some((x) => x.name === selection.name)) setSelection(first(l));
  };
  const openTool = (name: string, args?: Record<string, unknown>) => setSelection({ kind: 'tool', name, args, seq: ++seq.current });
  const tool = selection?.kind === 'tool' ? listing?.tools.find((x) => x.name === selection.name) : undefined;
  const resource = selection?.kind === 'resource' ? listing?.resources.find((r) => r.uri === selection.uri) : undefined;

  return (
    <div className="space-y-4">
      <Summary endpoint={endpoint} listing={listing} loading={loading} onRefresh={() => void refresh()} />
      <div className="grid items-start gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
        <ToolList endpoint={endpoint} listing={listing} query={query} setQuery={setQuery} selection={selection} setSelection={setSelection} openTool={openTool} />
        <div className="min-w-0">
          {!listing ? <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
            : tool && selection?.kind === 'tool' ? (
              <ToolPanel key={`${tool.name}:${selection.seq}`} endpoint={endpoint} tool={tool}
                tools={listing.tools} initialArgs={selection.args} readApp={readApp} openTool={openTool} onChanged={reloadInfo} />
            ) : resource ? (
              <ResourcePanel key={resource.uri} resource={resource} tools={listing.tools} readApp={readApp} openTool={openTool} />
            ) : (
              <ProtocolPanel endpoint={endpoint} listing={listing} />
            )}
        </div>
      </div>
    </div>
  );
}

/** An address that wraps after a slash or a dot, never in the middle of a word. */
function Url({ href, className }: { href: string; className?: string }) {
  return <span className={cx('font-mono', className)}>{href.split(/(?<=[/.])/).map((part, i) => <Fragment key={i}>{part}<wbr /></Fragment>)}</span>;
}

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted">{icon}{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-ink">{children}</dd>
    </div>
  );
}

function Summary({ endpoint, listing, loading, onRefresh }: { endpoint: EndpointInfo; listing?: Listing; loading: boolean; onRefresh: () => void }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [reached, setReached] = useState<Reach | null>(null);
  const [reaching, setReaching] = useState(false);
  const tools = listing?.tools ?? [];
  const forModel = tools.filter((x) => visibilityOf(x).model).length;
  const withApps = tools.filter((x) => appUriOf(x).uri).length;
  const init = listing?.init;
  const copy = () => void navigator.clipboard?.writeText(endpoint.url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => undefined);
  const check = async () => {
    setReaching(true);
    try { setReached(await reach()); } catch (e) { setReached({ url: endpoint.url, status: 0, ms: 0, error: (e as Error).message }); } finally { setReaching(false); }
  };
  const verdict = (r: Reach) => {
    if (r.status === 0) return t('admin.ep.reach.down', { error: r.error ?? '' });
    if (r.status === 401 && r.challenge) return t('admin.ep.reach.asks', { ms: r.ms });
    if (r.status === 503) return t('admin.ep.reach.unavailable', { ms: r.ms });
    return t('admin.ep.reach.status', { status: r.status, ms: r.ms });
  };
  const good = (r: Reach) => r.status === 401 && Boolean(r.challenge);

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-ink">{t('admin.ep.studio')}</h3>
        <Badge tone="gray">{endpoint.server.name} {endpoint.server.version}</Badge>
        {endpoint.ready ? <Badge tone="green">{t('admin.ep.ready')}</Badge> : <Badge tone="amber" title={endpoint.reason}>{t('admin.ep.notReady')}</Badge>}
        <Button size="sm" variant="ghost" className="ms-auto" busy={loading} onClick={onRefresh}>{t('admin.ep.reload')}</Button>
      </div>
      {!endpoint.ready && endpoint.reason && <p className="mb-3 rounded-xl bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#7A4B00]">{endpoint.reason} {t('admin.ep.inProcess')}</p>}
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
        <Fact icon={<Globe className="size-3.5" />} label={t('admin.ep.address')}>
          <Url href={endpoint.url} className="text-[13px]" />
          <button type="button" onClick={copy} title={t('admin.ep.copy')} aria-label={t('admin.ep.copy')} className="ms-1.5 inline-flex align-[-2px] text-muted hover:text-ink">
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          </button>
        </Fact>
        <Fact icon={<KeyRound className="size-3.5" />} label={t('admin.ep.signIn')}>
          {t('admin.ep.auth.entra', { scope: endpoint.scope })}
          <Url href={endpoint.metadataUrl} className="block text-[12px] text-muted" />
        </Fact>
        <Fact icon={<Radio className="size-3.5" />} label={t('admin.ep.protocol')}>
          {init ? <>{init.serverInfo?.name} {init.serverInfo?.version} · {init.protocolVersion}</> : '…'}
          <span className="block text-[13px] text-muted">{t('admin.ep.contract', { version: endpoint.contract })}</span>
        </Fact>
        <Fact icon={<Plug className="size-3.5" />} label={t('admin.ep.tools')}>
          {listing ? t('admin.ep.counts', { tools: tools.length, model: forModel, appOnly: tools.length - forModel, apps: listing.resources.length, opening: withApps }) : '…'}
          {listing && <span className="block text-[13px] text-muted">{t('admin.ep.listSize', { size: kb(listing.toolBytes), ms: listing.ms })}</span>}
        </Fact>
        <Fact icon={<Download className="size-3.5" />} label={t('admin.ep.plugin')}>
          {endpoint.plugin ? <a href={endpoint.plugin.href} className="text-brand-dark hover:underline">{endpoint.plugin.file}</a> : t('admin.ep.noPlugin')}
          {endpoint.plugin && <span className="block text-[13px] text-muted">{kb(endpoint.plugin.bytes)}</span>}
        </Fact>
        <Fact icon={<ShieldCheck className="size-3.5" />} label={t('admin.ep.outside')}>
          <Button size="sm" busy={reaching} onClick={() => void check()}>{t('admin.ep.reach.check')}</Button>
          {reached && (
            <details className="mt-1.5">
              <summary className={cx('cursor-pointer text-[13px]', good(reached) ? 'text-[#1A7F37]' : 'text-[#9A5B00]')}>{verdict(reached)}</summary>
              <JsonView value={reached} open={2} className="mt-1" />
            </details>
          )}
        </Fact>
      </dl>
      {listing?.error && <p className="mt-3 rounded-xl bg-[#FDECEC] px-3 py-2 text-[13px] text-[#B42318]">{listing.error}</p>}
      {init?.instructions && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-ink">{t('admin.ep.instructions', { count: init.instructions.length })}</summary>
          <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-canvas p-3 text-[13px] leading-6 text-ink">{init.instructions}</p>
        </details>
      )}
    </Card>
  );
}

function ToolList({ endpoint, listing, query, setQuery, selection, setSelection, openTool }: {
  endpoint: EndpointInfo; listing?: Listing; query: string; setQuery: (v: string) => void;
  selection: Selection | null; setSelection: (s: Selection) => void; openTool: (name: string) => void;
}) {
  const { t } = useT();
  const q = query.trim().toLowerCase();
  const match = (x: Tool) => !q || x.name.toLowerCase().includes(q) || (x.title ?? '').toLowerCase().includes(q) || (x.description ?? '').toLowerCase().includes(q);
  const tools = (listing?.tools ?? []).filter(match);
  const groups: { key: Key; items: Tool[] }[] = [
    { key: 'admin.ep.list.model', items: tools.filter((x) => visibilityOf(x).model) },
    { key: 'admin.ep.list.appOnly', items: tools.filter((x) => !visibilityOf(x).model) },
  ];
  const resources = (listing?.resources ?? []).filter((r) => !q || r.uri.toLowerCase().includes(q) || (r.name ?? '').toLowerCase().includes(q));
  const row = 'flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-start text-[13px] transition';
  const on = (yes: boolean) => (yes ? 'bg-brand-soft text-brand-dark' : 'text-ink hover:bg-white');
  return (
    <Card className="p-3 lg:sticky lg:top-0">
      <SearchBox value={query} onChange={setQuery} placeholder={t('admin.ep.search')} className="mb-2" />
      {!listing ? <div className="h-40 animate-pulse rounded-xl bg-gray-100" /> : (
        <nav className="space-y-3" aria-label={t('admin.tab.endpoints')}>
          {groups.filter((g) => g.items.length).map((g) => (
            <div key={g.key}>
              <h4 className="eyebrow mb-1 px-2">{t(g.key, { count: g.items.length })}</h4>
              {g.items.map((x) => {
                const effect = endpoint.effects[x.name] ?? 'read';
                return (
                  <button key={x.name} type="button" onClick={() => openTool(x.name)} className={cx(row, on(selection?.kind === 'tool' && selection.name === x.name))}>
                    <span className={cx('mt-[7px] size-2 shrink-0 rounded-full', EFFECT_STYLE[effect].dot)} title={t(EFFECT_STYLE[effect].key)} />
                    <span className="min-w-0 flex-1 break-all font-mono text-[12.5px]">{x.name}</span>
                    {appUriOf(x).uri && <AppWindow className="mt-0.5 size-3.5 shrink-0 text-eyebrow" aria-label={t('admin.ep.opensApp')} />}
                  </button>
                );
              })}
            </div>
          ))}
          {resources.length > 0 && (
            <div>
              <h4 className="eyebrow mb-1 px-2">{t('admin.ep.list.apps', { count: resources.length })}</h4>
              {resources.map((r) => (
                <button key={r.uri} type="button" onClick={() => setSelection({ kind: 'resource', uri: r.uri })} className={cx(row, on(selection?.kind === 'resource' && selection.uri === r.uri))}>
                  <FileCode2 className="mt-0.5 size-3.5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 break-all font-mono text-[12px]">{r.uri}</span>
                </button>
              ))}
            </div>
          )}
          <div>
            <h4 className="eyebrow mb-1 px-2">{t('admin.ep.list.protocol')}</h4>
            <button type="button" onClick={() => setSelection({ kind: 'protocol' })} className={cx(row, on(selection?.kind === 'protocol'))}>
              <Terminal className="mt-0.5 size-3.5 shrink-0 text-muted" /><span className="flex-1">{t('admin.ep.list.console')}</span>
            </button>
          </div>
          <p className="px-2 text-[11px] leading-4 text-muted">
            {(['read', 'change', 'model'] as const).map((k) => (
              <span key={k} className="me-3 inline-flex items-center gap-1 whitespace-nowrap"><span className={cx('size-2 rounded-full', EFFECT_STYLE[k].dot)} />{t(EFFECT_STYLE[k].key)}</span>
            ))}
          </p>
        </nav>
      )}
    </Card>
  );
}

function ResourcePanel({ resource, tools, readApp, openTool }: { resource: Resource; tools: Tool[]; readApp: (uri: string) => Promise<AppDoc>; openTool: (name: string) => void }) {
  const { t } = useT();
  const [doc, setDoc] = useState<AppDoc | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { readApp(resource.uri).then(setDoc, (e: Error) => setError(e.message)); }, [resource.uri, readApp]);
  const openers = tools.filter((x) => appUriOf(x).uri === resource.uri);
  const findings = doc ? appFindings(undefined, { uri: doc.uri, mimeType: doc.mimeType, text: doc.html, blob: doc.blob, ui: doc.ui }) : [];
  const name = (resource.uri.split('/').pop() || 'app').replace(/[^\w.-]/g, '_');
  return (
    <Card className="p-4">
      <h3 className="break-all font-mono text-base font-semibold text-ink">{resource.uri}</h3>
      {(resource.title || resource.name) && <p className="text-sm text-muted">{resource.title ?? resource.name}</p>}
      {resource.description && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-ink">{resource.description}</p>}
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      {!doc && !error && <div className="mt-3 h-24 animate-pulse rounded-xl bg-gray-100" />}
      {doc && (
        <>
          <p className="mt-3 text-[13px] text-muted">{t('admin.ep.res.facts', { mime: doc.mimeType ?? '–', size: kb(byteLength(doc.html)), lines: doc.html.split('\n').length })}</p>
          {findings.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#7A4B00]">
              {findings.map((f, i) => <li key={i}>{t(f.key as Key, f.params)}</li>)}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{t('admin.ep.res.openedBy')}</span>
            {openers.length ? openers.map((x) => <Button key={x.name} size="sm" icon={<AppWindow className="size-3.5" />} onClick={() => openTool(x.name)}><span className="font-mono">{x.name}</span></Button>)
              : <span className="text-sm text-muted">{t('admin.ep.res.noOpener')}</span>}
            <Button size="sm" variant="ghost" className="ms-auto" icon={<Download className="size-3.5" />} onClick={() => saveBlob(new Blob([doc.html], { type: 'text/html' }), name.endsWith('.html') ? name : `${name}.html`)}>{t('admin.ep.res.download')}</Button>
          </div>
          <h4 className="eyebrow mb-1 mt-4">{t('admin.ep.res.meta')}</h4>
          <JsonView value={doc.ui ? { ui: doc.ui } : {}} open={3} />
          <h4 className="eyebrow mb-1 mt-4">{t('admin.ep.app.policy')}</h4>
          <p className="break-words rounded-xl bg-canvas p-3 font-mono text-[12px] text-ink">{coworkPolicy(doc.ui).policy}</p>
          {coworkAllow(doc.ui?.permissions).allow && <p className="mt-1 break-words font-mono text-[12px] text-muted">allow=&quot;{coworkAllow(doc.ui?.permissions).allow}&quot;</p>}
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-ink">{t('admin.ep.res.source')}</summary>
            <pre className="scroll-thin mt-2 max-h-[560px] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-canvas p-3 font-mono text-[11.5px] leading-5 text-ink">{doc.html}</pre>
          </details>
        </>
      )}
    </Card>
  );
}

function ProtocolPanel({ endpoint, listing }: { endpoint: EndpointInfo; listing: Listing }) {
  const { t } = useT();
  const first = listing.resources[0]?.uri ?? 'ui://';
  const presets = useMemo(() => {
    const m = (method: string, params?: unknown) => JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(params !== undefined ? { params } : {}) }, null, 2);
    return [
      { key: 'initialize', text: m('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'endpoint-tester', version: '1.0.0' } }) },
      { key: 'ping', text: m('ping') },
      { key: 'tools/list', text: m('tools/list', {}) },
      { key: 'resources/list', text: m('resources/list', {}) },
      { key: 'resources/templates/list', text: m('resources/templates/list', {}) },
      { key: 'resources/read', text: m('resources/read', { uri: first }) },
      { key: t('admin.ep.proto.batch'), text: JSON.stringify([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, { jsonrpc: '2.0', method: 'notifications/initialized' }], null, 2) },
      { key: t('admin.ep.proto.notification'), text: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }, null, 2) },
      { key: t('admin.ep.proto.unknown'), text: m('prompts/list', {}) },
      { key: t('admin.ep.proto.badArgs'), text: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: listing.tools[0]?.name ?? 'tool', arguments: { not_an_argument: true } } }, null, 2) },
      { key: t('admin.ep.proto.notJson'), text: '{"jsonrpc": "2.0", "id": 1, "method": ' },
    ];
  }, [first, listing.tools, t]);
  const [text, setText] = useState(presets[0].text);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<CallOutcome | null>(null);
  const [failure, setFailure] = useState('');
  const go = async () => {
    setBusy(true); setFailure('');
    try {
      let message: unknown;
      try { message = JSON.parse(text); } catch { message = undefined; }
      // Text that is not JSON goes as it is, to see how the endpoint answers it.
      setOut(message === undefined || typeof message !== 'object' || message === null ? await sendRaw(text) : await send(message));
    } catch (e) { setFailure((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card className="p-4">
      <h3 className="text-base font-semibold text-ink">{t('admin.ep.list.console')}</h3>
      <p className="mt-1 text-sm text-muted">{t('admin.ep.proto.hint', { batch: endpoint.limits.batch, size: kb(endpoint.limits.bodyBytes) })}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button key={p.key} type="button" onClick={() => { setText(p.text); setOut(null); }}
            className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', text === p.text ? 'border-brand bg-brand-soft text-brand-dark' : 'border-line bg-white text-ink hover:border-brand/40')}>
            {p.key}
          </button>
        ))}
      </div>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label={t('admin.ep.list.console')}
        rows={Math.min(20, Math.max(6, text.split('\n').length + 1))} className="mt-3 font-mono text-[12px] leading-5" />
      <div className="mt-3 flex items-center gap-2">
        <Button variant="primary" busy={busy} icon={<Terminal className="size-4" />} onClick={() => void go()}>{t('admin.ep.proto.send')}</Button>
        {out && <span className="text-xs text-muted">HTTP {out.status} · {t('admin.ep.ms', { ms: out.ms })} · {kb(out.bytes)}{out.contentType ? ` · ${out.contentType}` : ''}</span>}
      </div>
      {failure && <p className="mt-2 text-[13px] text-red-700">{failure}</p>}
      {out && (
        <div className="mt-3">
          {out.body === null || out.body === '' ? <p className="text-sm text-muted">{t('admin.ep.proto.empty')}</p>
            : typeof out.body === 'string' ? <pre className="whitespace-pre-wrap break-words rounded-xl border border-line bg-canvas p-3 font-mono text-[12px]">{out.body}</pre>
              : <JsonView value={out.body} open={3} />}
        </div>
      )}
    </Card>
  );
}
