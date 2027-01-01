'use client';

import { AppWindow, Check, ChevronDown, ClipboardCheck, Copy, Database, KeyRound, Link2, Play, Plus, RefreshCw, Server, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { serverByNeed } from '@/lib/links';
import { AUTH_TYPES } from '@/lib/mcp/config';
import type { ToolResult } from '@/lib/mcp/apps-sdk';
import type { AppPurpose, ConnectorAuthType, ServerRef, ToolNeed, Workshop } from '@/lib/model';
import type { T } from '@/lib/i18n/translate';
import { api, download } from './api';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { Badge, Button, Card, cx, Input, Modal, Select, Textarea } from './ui';
import { ViewPreview } from './view-preview';
import { useWorkshop } from './workshop-state';

type FormPreview = { message: string; setup: boolean; fields: { arg: string; title: string; type: string; required: boolean; options?: { value: string; label: string }[] }[] };
type DemoDetail = {
  name: string; system: string; description: string; expiresAt: string; calls: number;
  tools: { name: string; title?: string; description: string; readOnly: boolean; inputSchema: { properties?: Record<string, { type?: string; description?: string }>; required?: string[] }; example: Record<string, unknown>; ask?: { message: string; fields: { arg: string; title: string }[] }; form?: FormPreview }[];
  collections: { name: string; count: number; fields: string[]; rows: Record<string, unknown>[] }[];
  recent: { at: string; tool: string; ok: boolean }[];
  brand?: { name: string; primary: string; accent: string; logoText: string; logo?: string };
  views?: { id: string; purpose: 'collect' | 'review' | 'present' | 'record'; title: string; subtitle?: string; moment?: string; skill?: string; tools: string[]; blocks: string[]; look?: 'app' | 'blocks'; note?: string; verdict?: string }[];
};

const PURPOSE_TONE: Record<string, 'blue' | 'amber' | 'green' | 'gray'> = { collect: 'blue', review: 'amber', present: 'green', record: 'gray' };

/** Read an image as a data URL, scaled down so it stays small. */
async function logoData(file: File, t: T): Promise<string> {
  if (file.type === 'image/svg+xml') {
    if (file.size > 200_000) throw new Error(t('tools.svgTooLarge'));
    return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error(t('tools.readFailed'))); r.readAsDataURL(file); });
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

/** "Name: value" as a header for listing a server's tools once; undefined when empty or not a header. */
function headerOf(line: string): Record<string, string> | undefined {
  const m = /^\s*([A-Za-z0-9][A-Za-z0-9-]*)\s*:\s*(.+?)\s*$/.exec(line);
  return m ? { [m[1]]: m[2] } : undefined;
}

/** How Cowork signs in to a connected server, and a way to change it. */
function SignIn({ server }: { server: ServerRef }) {
  const { workshop, reload, notify } = useWorkshop();
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [type, setType] = useState<ConnectorAuthType>(server.auth?.type ?? 'None');
  const [reference, setReference] = useState(server.auth?.referenceId ?? '');
  const [saving, setSaving] = useState(false);
  const current = server.auth?.type ?? 'None';
  const save = async () => {
    setSaving(true);
    try {
      await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'auth', serverId: server.id, auth: { type, ...(type !== 'None' ? { referenceId: reference.trim() } : {}) } } });
      notify(t('tools.authSaved'));
      setEditing(false);
      await reload();
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setSaving(false); }
  };
  if (!editing) {
    const label = `${t('tools.signIn', { type: t(`tools.authShort.${current}`) })}${server.auth?.referenceId ? ` · ${server.auth.referenceId}` : ''}`;
    return (
      <button onClick={() => setEditing(true)} title={`${label}\n${t('tools.editAuth')}`}
        className="mt-2 inline-flex max-w-full items-center gap-1.5 self-start rounded-full bg-gray-50 px-2 py-0.5 text-xs text-muted hover:bg-gray-100">
        <KeyRound className="size-3 shrink-0" />
        <span className="truncate">{label}</span>
      </button>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Select value={type} onChange={(v) => setType(v as ConnectorAuthType)} options={AUTH_TYPES.map((a) => ({ value: a, label: t(`tools.auth.${a}`) }))} className="h-8" />
      {type !== 'None' && <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={128} placeholder={t('tools.referenceId')} aria-label={t('tools.referenceId')} className="h-8 w-56" />}
      <Button size="sm" variant="primary" busy={saving} disabled={type !== 'None' && !reference.trim()} onClick={() => void save()}>{t('common.save')}</Button>
      <Button size="sm" onClick={() => { setEditing(false); setType(current); setReference(server.auth?.referenceId ?? ''); }}>{t('common.cancel')}</Button>
    </div>
  );
}

function CopyUrl({ url }: { url: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <button onClick={() => { void navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
      className="flex min-w-0 items-center gap-1.5 rounded-md bg-gray-50 px-2 py-1 font-mono text-[11px] text-gray-600 hover:bg-gray-100" title={t('tools.copyUrl')}>
      {copied ? <Check className="size-3 text-green-600" /> : <Copy className="size-3" />}
      <span className="truncate">{url.replace(/\/mcp\/(.{6}).*/, '/mcp/$1…')}</span>
    </button>
  );
}

function ServerDialog({ server, onClose }: { server: ServerRef; onClose: () => void }) {
  const { workshop, notify, reload } = useWorkshop();
  const { t, locale } = useT();
  const [detail, setDetail] = useState<DemoDetail | null>(null);
  const [tool, setTool] = useState<string>('');
  const [args, setArgs] = useState('{}');
  const [result, setResult] = useState<{ ok: boolean; result: unknown } | null>(null);
  const [collection, setCollection] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const data = await api<{ demo?: DemoDetail }>(`/api/workshops/${workshop.id}/servers/${server.id}`);
    setDetail(data.demo ?? null);
    if (data.demo && !tool) { setTool(data.demo.tools[0]?.name ?? ''); setArgs(JSON.stringify(data.demo.tools[0]?.example ?? {}, null, 2)); setCollection(data.demo.collections[0]?.name ?? ''); }
  };
  useEffect(() => { void load().catch((e) => notify((e as Error).message, 'error')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = detail?.tools.find((x) => x.name === tool);
  const call = async () => {
    setBusy(true);
    try {
      const parsed = JSON.parse(args || '{}');
      setResult(await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'try', serverId: server.id, tool, args: parsed } }));
      void load();
    } catch (e) { setResult({ ok: false, result: (e as Error).message }); }
    finally { setBusy(false); }
  };
  const col = detail?.collections.find((c) => c.name === collection);
  const [tab, setTab] = useState<'views' | 'forms' | 'tools' | 'data'>('views');
  const [view, setView] = useState<string>('');
  const forms = (detail?.tools ?? []).filter((x) => x.form).sort((a, b) => Number(b.form!.setup) - Number(a.form!.setup));
  useEffect(() => {
    if (detail?.views?.length && !view) setView(detail.views[0].id);
    if (detail && !detail.views?.length && tab === 'views') setTab(forms.length ? 'forms' : 'tools');
  }, [detail]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = detail?.views?.find((x) => x.id === view);
  const launcher = v ? detail?.tools.find((x) => x.name === v.tools[0]) : undefined;
  const [previewMode, setPreviewMode] = useState<'inline' | 'fullscreen'>('inline');
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('light');
  const logoInput = useRef<HTMLInputElement>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const setLogo = async (file: File | null) => {
    try {
      const logo = file ? await logoData(file, t) : '';
      await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'logo', serverId: server.id, logo } });
      await load(); setPreviewKey((k) => k + 1);
      notify(file ? t('tools.logoAdded') : t('tools.logoRemoved'));
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { if (logoInput.current) logoInput.current.value = ''; }
  };
  return (
    <Modal open onClose={onClose} title={server.name} wide>
      {!detail ? <p className="text-sm text-muted">{t('common.loading')}</p> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {detail.brand?.logo
              ? <img src={detail.brand.logo} alt="" className="size-6 rounded-md bg-white object-contain p-0.5 ring-1 ring-line" />
              : <span className="flex size-6 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ background: `linear-gradient(120deg, ${detail.brand?.primary ?? '#0F6CBD'}, ${detail.brand?.accent ?? '#2464B4'})` }}>{detail.brand?.logoText}</span>}
            <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => void setLogo(e.target.files?.[0] ?? null)} />
            <button className="rounded px-1 text-[11px] text-muted hover:bg-brand-soft hover:text-brand-dark"             onClick={() => logoInput.current?.click()} title={t('tools.logoHint')}>{detail.brand?.logo ? t('tools.changeLogo') : t('tools.addLogo')}</button>
                        {detail.brand?.logo && <button className="rounded px-1 text-[11px] text-muted hover:bg-red-50 hover:text-red-700" onClick={() => void setLogo(null)}>{t('common.remove')}</button>}
                        <Badge tone="purple">{t('tools.syntheticData')}</Badge><span>{t('tools.standsInFor', { system: detail.system })}</span>
                        <span>· {t('tools.writes', { count: detail.calls })} · {t('tools.expires', { date: new Date(detail.expiresAt).toLocaleDateString(locale) })}</span>
            <div className="ms-auto flex gap-1.5">
                          <Button size="sm" icon={<RefreshCw className="size-3.5" />} onClick={async () => { await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'reset', serverId: server.id } }); await load(); notify(t('tools.dataReset')); }}>{t('tools.resetData')}</Button>
                          <Button size="sm" onClick={async () => { await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'extend', serverId: server.id } }); await load(); await reload(); }}>{t('tools.extend')}</Button>
            </div>
          </div>
          <div className="flex gap-1 border-b border-line">
            {(['views', 'forms', 'tools', 'data'] as const).map((k) => (
              <button key={k} onClick={() => setTab(k)} className={cx('-mb-px border-b-2 px-3 py-1.5 text-sm', tab === k ? 'border-brand font-semibold text-ink' : 'border-transparent text-muted hover:text-ink')}>
                {t(k === 'views' ? 'tools.tabViews' : k === 'forms' ? 'tools.tabForms' : k === 'tools' ? 'tools.tabTools' : 'tools.tabData')}{k === 'views' ? ` · ${detail.views?.length ?? 0}` : k === 'forms' ? ` · ${forms.length}` : k === 'tools' ? ` · ${detail.tools.length}` : ` · ${detail.collections.length}`}
              </button>
            ))}
          </div>

          {tab === 'forms' && (
            forms.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {forms.map((x) => <FormCard key={x.name} tool={x.name} form={x.form!} />)}
              </div>
            ) : <p className="py-8 text-center text-sm text-muted">{t('tools.noForms')}</p>
          )}

          {tab === 'views' && (
            detail.views?.length ? (
              <div className="grid gap-4 md:grid-cols-[15rem_1fr]">
                <div className="space-y-1">
                  {detail.views.map((x) => (
                    <button key={x.id} onClick={() => setView(x.id)} className={cx('w-full rounded-lg px-3 py-2 text-start text-sm', view === x.id ? 'bg-brand-soft text-brand-dark' : 'hover:bg-wash')}>
                      <div className="flex items-start justify-between gap-2"><span className="font-medium leading-snug">{x.title}</span><Badge tone={PURPOSE_TONE[x.purpose] ?? 'gray'}>{PURPOSE_TONE[x.purpose] ? t(`tools.purpose.${x.purpose}`) : x.purpose}</Badge></div>
                      {x.moment && <div className="mt-0.5 text-[11px] text-muted">{x.moment}</div>}
                      <div className="mt-0.5 font-mono text-[10.5px] text-muted">{x.tools[0]}</div>
                      <div className="mt-1 text-[11px]" title={x.look === 'app' ? t('tools.viewDesignedHint') : x.note ? t('tools.viewStandardHint', { reason: x.note }) : undefined}>
                        {x.look === 'app'
                          ? <span className="inline-flex items-center gap-1 text-green-700"><Check className="size-3" />{t('tools.viewDesigned')}</span>
                          : <span className="text-muted">{t('tools.viewStandard')}</span>}
                      </div>
                    </button>
                  ))}
                </div>
                {v && launcher && (
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-md border border-line p-0.5 text-xs">
                        {(['inline', 'fullscreen'] as const).map((m) => (
                          <button key={m} onClick={() => setPreviewMode(m)} className={cx('rounded px-2 py-0.5', previewMode === m ? 'bg-brand-soft font-semibold text-brand-dark' : 'text-muted hover:text-ink')}>
                            {t(m === 'inline' ? 'tools.previewInline' : 'tools.previewFull')}
                          </button>
                        ))}
                      </div>
                      <div className="inline-flex rounded-md border border-line p-0.5 text-xs">
                        {(['light', 'dark'] as const).map((m) => (
                          <button key={m} onClick={() => setPreviewTheme(m)} className={cx('rounded px-2 py-0.5', previewTheme === m ? 'bg-brand-soft font-semibold text-brand-dark' : 'text-muted hover:text-ink')}>
                            {t(m === 'light' ? 'tools.previewLight' : 'tools.previewDark')}
                          </button>
                        ))}
                      </div>
                      {v.look !== 'app' && v.note && <span className="min-w-0 truncate text-xs text-muted" title={v.note}>{t('tools.viewStandardHint', { reason: v.note })}</span>}
                    </div>
                    <ViewPreview key={`${v.id}:${detail.calls}:${previewKey}`} workshopId={workshop.id} serverId={server.id} viewId={v.id} tool={launcher.name} args={launcher.example ?? {}}
                      mode={previewMode} theme={previewTheme} onMode={setPreviewMode}
                      onMessage={(text) => notify(t('tools.viewToChat', { text }))} />
                  </div>
                )}
              </div>
            ) : <p className="py-8 text-center text-sm text-muted">{t('tools.noViews')}</p>
          )}

          {tab === 'tools' && (
            <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
              <div className="space-y-1">
                {detail.tools.map((x) => (
                  <button key={x.name} onClick={() => { setTool(x.name); setArgs(JSON.stringify(x.example ?? {}, null, 2)); setResult(null); }}
                    className={cx('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start font-mono text-xs', tool === x.name ? 'bg-brand-soft text-brand-dark' : 'hover:bg-wash')}>
                    <span className={cx('size-1.5 rounded-full', x.readOnly ? 'bg-green-500' : 'bg-amber-500')} />{x.name}
                    {x.ask && <ClipboardCheck className="ms-auto size-3.5 shrink-0 text-brand" aria-label={x.readOnly ? t('tools.formSetup') : t('tools.confirmsBeforeRun')} />}
                  </button>
                ))}
              </div>
              {sel && (
                <div className="min-w-0 space-y-2">
                  <p className="text-sm">{sel.description}</p>
                  {sel.ask && (
                    <div className="rounded-md bg-wash px-3 py-2 text-xs">
                      <div className="flex items-center gap-1.5 font-medium"><ClipboardCheck className="size-3.5 text-brand" />{sel.readOnly ? t('tools.formSetup') : t('tools.confirmsBeforeRun')}</div>
                      <p className="mt-1 text-muted">“{sel.ask.message}” · {sel.ask.fields.map((f) => f.title).join(' · ')}</p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">{Object.entries(sel.inputSchema.properties ?? {}).map(([k, p]) => <Badge key={k} title={p.description} tone={sel.inputSchema.required?.includes(k) ? 'blue' : 'gray'}>{k}</Badge>)}</div>
                  <Textarea rows={5} value={args} onChange={(e) => setArgs(e.target.value)} className="font-mono text-xs" />
                  <Button size="sm" variant="primary" busy={busy} icon={<Play className="size-3.5" />} onClick={call}>{t('tools.call')}</Button>
                  {result && <pre className={cx('max-h-72 overflow-auto rounded-md p-3 text-[11px]', result.ok ? 'bg-gray-50' : 'bg-red-50 text-red-800')}>{typeof result.result === 'string' ? result.result : JSON.stringify(result.result, null, 2)}</pre>}
                </div>
              )}
            </div>
          )}

          {tab === 'data' && (
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <Database className="size-4 text-muted" />
                {detail.collections.map((c) => (
                  <button key={c.name} onClick={() => setCollection(c.name)} className={cx('rounded-md px-2 py-1 text-xs', collection === c.name ? 'bg-gray-900 text-white' : 'bg-gray-100 hover:bg-gray-200')}>{c.name} · {c.count}</button>
                ))}
                {col && <Button size="sm" variant="ghost" className="ms-auto" onClick={() => download(`/api/workshops/${workshop.id}/servers/${server.id}?collection=${encodeURIComponent(col.name)}&format=csv`)}>CSV</Button>}
              </div>
              {col && (
                <div className="max-h-[55vh] overflow-auto rounded-md border border-line">
                  <table className="w-full text-[11px]">
                    <thead className="sticky top-0 bg-gray-50"><tr>{col.fields.map((f) => <th key={f} className="whitespace-nowrap px-2 py-1 text-start font-medium">{f}</th>)}</tr></thead>
                    <tbody>{col.rows.map((r, i) => <tr key={i} className="border-t border-line">{col.fields.map((f) => { const v = typeof r[f] === 'object' ? JSON.stringify(r[f]) : String(r[f] ?? ''); return <td key={f} className="max-w-56 truncate px-2 py-1" title={v}>{v}</td>; })}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {detail.recent.length > 0 && <p className="text-xs text-muted">{t('tools.recentCalls', { list: detail.recent.slice(0, 8).map((r) => `${r.tool} ${new Date(r.at).toLocaleTimeString(locale)}`).join(' · ') })}</p>}
        </div>
      )}
    </Modal>
  );
}

type ConnectedTool = { name: string; description: string; readOnly: boolean; app?: string; inputSchema: { properties?: Record<string, { type?: string; description?: string }>; required?: string[] } };
type ConnectedDetail = {
  name: string; system?: string; url: string; auth: { type: ConnectorAuthType; referenceId?: string };
  tools: ConnectedTool[];
  apps: { uri: string; name: string; description?: string }[];
  connector: unknown;
};
type AppCall = ToolResult;

/** Arguments to start from: each required argument, empty, in the type it takes. */
function startingArgs(schema: ConnectedTool['inputSchema']): Record<string, unknown> {
  const blank = (type?: string) => (type === 'number' || type === 'integer' ? 0 : type === 'boolean' ? false : type === 'array' ? [] : type === 'object' ? {} : '');
  return Object.fromEntries((schema.required ?? []).map((k) => [k, blank(schema.properties?.[k]?.type)]));
}

/** The required arguments still empty: a read that misses one is shown without calling it. */
const missingArgs = (tool: ConnectedTool, args: Record<string, unknown>) =>
  (tool.inputSchema.required ?? []).filter((k) => args[k] === undefined || args[k] === null || args[k] === '');

/** Of the tools that open an app, the one to show it with: a read needing nothing, then any read, then the first. */
const openerOf = (tools: ConnectedTool[]) =>
  tools.find((x) => x.readOnly && !x.inputSchema.required?.length) ?? tools.find((x) => x.readOnly) ?? tools[0];

/**
 * A connected server is the organisation's live system: its own apps (shown here live, as Cowork shows them), its own tools (reads and
 * changes), a read tried here when it needs no sign-in, and the connector entry the Cowork plugin carries for it. Its tools can be listed
 * again as the system changes.
 */
function ConnectedDialog({ server, onClose }: { server: ServerRef; onClose: () => void }) {
  const { workshop, notify, reload } = useWorkshop();
  const { t } = useT();
  const [detail, setDetail] = useState<ConnectedDetail | null>(null);
  const [tab, setTab] = useState<'apps' | 'tools' | 'plugin'>('tools');
  const [tool, setTool] = useState('');
  const [args, setArgs] = useState('{}');
  const [result, setResult] = useState<{ ok: boolean; result: unknown } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // The app on show: the tool it is shown with, its arguments as typed, and what the preview runs (n starts it again).
  const [app, setApp] = useState('');
  const [appArgs, setAppArgs] = useState('{}');
  const [shown, setShown] = useState<{ tool: string; args: Record<string, unknown>; run: boolean; n: number } | null>(null);
  const [appResult, setAppResult] = useState<AppCall | null | undefined>(undefined);
  const [appInfo, setAppInfo] = useState<{ flavour: 'mcp-apps' | 'apps-sdk'; domains: string[] } | null>(null);
  const pick = (x?: ConnectedTool) => { if (!x) return; setTool(x.name); setArgs(JSON.stringify(startingArgs(x.inputSchema), null, 2)); setResult(null); };
  const signsIn = Boolean(detail && detail.auth.type !== 'None');
  /** Shows an app with one of its tools: a read with all it needs is called live; anything else is shown without a call. */
  const showApp = (uri: string, opener: ConnectedTool, a: Record<string, unknown>, d: ConnectedDetail | null = detail) => {
    const live = Boolean(d && d.auth.type === 'None') && opener.readOnly && !missingArgs(opener, a).length;
    setApp(uri); setAppArgs(JSON.stringify(a, null, 2)); setAppResult(undefined); setAppInfo(null);
    setShown((s) => ({ tool: opener.name, args: a, run: live, n: (s?.n ?? 0) + 1 }));
    setTab('apps');
  };
  const openApp = (uri: string, d: ConnectedDetail | null = detail) => {
    const opener = openerOf(d?.tools.filter((x) => x.app === uri) ?? []);
    if (opener) showApp(uri, opener, startingArgs(opener.inputSchema), d);
  };
  const load = async () => {
    const data = await api<{ connected?: ConnectedDetail }>(`/api/workshops/${workshop.id}/servers/${server.id}`);
    setDetail(data.connected ?? null);
    return data.connected;
  };
  useEffect(() => {
    void load().then((d) => {
      pick(d?.tools.find((x) => x.readOnly) ?? d?.tools[0]);
      // A system with apps opens on them, on the first one a read shows live: they are what the person sees in Cowork.
      const live = d?.apps.find((a) => { const o = openerOf(d.tools.filter((x) => x.app === a.uri)); return o?.readOnly && !o.inputSchema.required?.length; });
      const first = live ?? d?.apps[0];
      if (first) openApp(first.uri, d);
    }).catch((e) => notify((e as Error).message, 'error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = detail?.tools.find((x) => x.name === tool);
  const parsed = (text: string): Record<string, unknown> | null => {
    try { const v = JSON.parse(text || '{}') as unknown; if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>; } catch { /* below */ }
    notify(t('tools.argsNotJson'), 'error');
    return null;
  };
  const call = async () => {
    setBusy(true);
    try {
      setResult(await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'try', serverId: server.id, tool, args: JSON.parse(args || '{}') } }));
    } catch (e) { setResult({ ok: false, result: (e as Error).message }); }
    finally { setBusy(false); }
  };
  const refresh = async () => {
    setRefreshing(true);
    try {
      const r = await api<{ server: ServerRef }>(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'refresh', serverId: server.id } });
      notify(t('tools.toolsRefreshed', { count: r.server.toolNames.length }));
      await load();
      await reload();
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setRefreshing(false); }
  };
  const reads = detail?.tools.filter((x) => x.readOnly).length ?? 0;
  const appOf = (uri?: string) => detail?.apps.find((a) => a.uri === uri);
  // The app on show stays in sight in the list, also when it was opened from the Tools tab.
  const appList = useRef<HTMLDivElement>(null);
  useEffect(() => { appList.current?.querySelector('[data-on="true"]')?.scrollIntoView({ block: 'nearest' }); }, [app, tab]);
  const openers = detail?.tools.filter((x) => x.app === app) ?? [];
  const opener = openers.find((x) => x.name === shown?.tool);
  const notCalled = opener && shown && !shown.run;
  const returned = appResult ? (appResult.structuredContent ?? appResult.content?.map((c) => c.text).join('\n')) : undefined;
  return (
    <Modal open onClose={onClose} title={server.name} wide>
      {!detail ? <p className="text-sm text-muted">{t('common.loading')}</p> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge tone="green"><Link2 className="size-3" />{t('tools.liveSystem')}</Badge>
            {detail.system && <span>{detail.system}</span>}
            <span>· {t('tools.signIn', { type: t(`tools.authShort.${detail.auth.type}`) })}{detail.auth.referenceId ? ` · ${detail.auth.referenceId}` : ''}</span>
            <span>· {t('tools.readsAndWrites', { reads, writes: detail.tools.length - reads })}</span>
            {detail.apps.length > 0 && <span>· {t('tools.views', { count: detail.apps.length })}</span>}
            <div className="ms-auto"><Button size="sm" busy={refreshing} icon={<RefreshCw className="size-3.5" />} onClick={() => void refresh()}>{t('tools.refreshTools')}</Button></div>
          </div>
          <p className="text-[13px] leading-relaxed text-muted">{t('tools.liveHint')}</p>
          <div className="flex gap-1 border-b border-line">
            {(detail.apps.length ? ['apps', 'tools', 'plugin'] as const : ['tools', 'plugin'] as const).map((k) => (
              <button key={k} onClick={() => setTab(k)} className={cx('-mb-px border-b-2 px-3 py-1.5 text-sm', tab === k ? 'border-brand font-semibold text-ink' : 'border-transparent text-muted hover:text-ink')}>
                {k === 'apps' ? `${t('tools.tabApps')} · ${detail.apps.length}` : k === 'tools' ? `${t('tools.tabTools')} · ${detail.tools.length}` : t('tools.tabPlugin')}
              </button>
            ))}
          </div>
          {tab === 'apps' && (
            <div className="grid gap-4 md:grid-cols-[15rem_1fr]">
              <div ref={appList} className="max-h-[62vh] space-y-1 overflow-auto pe-1">
                <p className="px-1 pb-1 text-[12px] leading-snug text-muted">{t('tools.appsHint')}</p>
                {detail.apps.map((x) => (
                  <button key={x.uri} onClick={() => openApp(x.uri)} title={x.uri} data-on={app === x.uri}
                    className={cx('w-full rounded-lg px-3 py-2 text-start text-sm', app === x.uri ? 'bg-brand-soft text-brand-dark' : 'hover:bg-wash')}>
                    <div className="flex items-start gap-1.5"><AppWindow className="mt-0.5 size-3.5 shrink-0 text-[#116475]" /><span className="font-medium leading-snug [overflow-wrap:anywhere]">{x.name}</span></div>
                    {x.description && <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{x.description}</div>}
                    <div className="mt-0.5 font-mono text-[10.5px] text-muted [overflow-wrap:anywhere]">{detail.tools.filter((y) => y.app === x.uri).map((y) => y.name).join(' · ')}</div>
                  </button>
                ))}
              </div>
              {app && shown && opener && (
                <div className="min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-muted">{t('tools.openedBy')}</span>
                    {openers.map((x) => (
                      <button key={x.name} onClick={() => showApp(app, x, startingArgs(x.inputSchema))} title={x.description}
                        className={cx('inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[11px]', x.name === shown.tool ? 'border-brand bg-brand-soft text-brand-dark' : 'border-line bg-white text-gray-700 hover:bg-wash')}>
                        <span className={cx('size-1.5 shrink-0 rounded-full', x.readOnly ? 'bg-green-500' : 'bg-amber-500')} />{x.name}
                      </button>
                    ))}
                    {appInfo && <span className="ms-auto"><Badge tone="gray" title={t(`tools.appKindHint.${appInfo.flavour}`)}>{t(`tools.appKind.${appInfo.flavour}`)}</Badge></span>}
                  </div>
                  {signsIn ? <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-muted">{t('tools.appSignIn')}</p> : (
                    <>
                      <p className={cx('rounded-md px-3 py-2 text-xs leading-relaxed', notCalled ? 'bg-amber-50 text-amber-900' : 'bg-[#EAF7F5] text-[#0B6E67]')}>
                        {!notCalled ? t('tools.appLive', { tool: opener.name })
                          : !opener.readOnly ? t('tools.appNotCalled', { tool: opener.name })
                            : t('tools.appNeedsArgs', { tool: opener.name, args: missingArgs(opener, shown.args).join(', ') })}
                      </p>
                      {opener.readOnly && Object.keys(opener.inputSchema.properties ?? {}).length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap gap-1.5">{Object.entries(opener.inputSchema.properties ?? {}).map(([k, p]) => <Badge key={k} title={p.description} tone={opener.inputSchema.required?.includes(k) ? 'blue' : 'gray'}>{k}</Badge>)}</div>
                          <Textarea rows={Math.min(5, 2 + Object.keys(opener.inputSchema.properties ?? {}).length)} value={appArgs} onChange={(e) => setAppArgs(e.target.value)} spellCheck={false} className="font-mono text-[12px]" aria-label={opener.name} />
                          <Button size="sm" variant="primary" icon={<Play className="size-3.5" />} onClick={() => { const a = parsed(appArgs); if (a) showApp(app, opener, a); }}>{t('tools.showLive')}</Button>
                        </div>
                      )}
                      {appInfo?.domains.length ? <p className="rounded-md bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">{t('tools.appOutside', { domains: appInfo.domains.join(', ') })}</p> : null}
                      <ViewPreview key={`${app}:${shown.n}`} workshopId={workshop.id} serverId={server.id} app={app} tool={shown.tool} args={shown.args} run={shown.run}
                        onMessage={(text) => notify(t('tools.viewToChat', { text }))} onResult={setAppResult} onApp={setAppInfo} />
                      {returned !== undefined && (
                        <details className="text-xs">
                          <summary className="cursor-pointer select-none text-muted hover:text-ink">{t('tools.appReturned', { tool: shown.tool })}</summary>
                          <pre className={cx('mt-1.5 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md p-3 text-[11px]', appResult?.isError ? 'bg-red-50 text-red-800' : 'bg-gray-50')}>{typeof returned === 'string' ? returned : JSON.stringify(returned, null, 2)}</pre>
                        </details>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          {tab === 'tools' && (
            <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
              <div className="max-h-[55vh] space-y-1 overflow-auto pe-1">
                {detail.tools.map((x) => (
                  <button key={x.name} onClick={() => pick(x)} title={[x.description, x.app ? t('tools.appTitle', { title: appOf(x.app)?.name ?? x.app }) : ''].filter(Boolean).join('\n')}
                    className={cx('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start font-mono text-xs', tool === x.name ? 'bg-brand-soft text-brand-dark' : 'hover:bg-wash')}>
                    <span className={cx('size-1.5 shrink-0 rounded-full', x.readOnly ? 'bg-green-500' : 'bg-amber-500')} /><span className="break-all">{x.name}</span>
                    {x.app && <AppWindow className="ms-auto size-3.5 shrink-0 text-[#116475]" aria-label={t('tools.appTitle', { title: appOf(x.app)?.name ?? x.app })} />}
                  </button>
                ))}
              </div>
              {sel && (
                <div className="min-w-0 space-y-2">
                  <p className="text-sm leading-relaxed">{sel.description}</p>
                  {sel.app && (
                    <div className="flex flex-wrap items-center gap-2 rounded-md bg-[#EAF7F5] px-3 py-2 text-xs text-[#0B6E67]">
                      <AppWindow className="size-3.5 shrink-0" /><span>{t('tools.opensApp', { name: appOf(sel.app)?.name ?? sel.app })}</span>
                      <button className="ms-auto font-medium underline-offset-2 hover:underline" onClick={() => { const a = sel.readOnly ? parsed(args) : startingArgs(sel.inputSchema); if (a) showApp(sel.app!, sel, a); }}>{t('tools.previewApp')}</button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">{Object.entries(sel.inputSchema.properties ?? {}).map(([k, p]) => <Badge key={k} title={p.description} tone={sel.inputSchema.required?.includes(k) ? 'blue' : 'gray'}>{k}</Badge>)}</div>
                  {!sel.readOnly ? <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('tools.writeInCowork')}</p>
                    : signsIn ? <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-muted">{t('tools.signsInCowork')}</p>
                      : (
                        <>
                          <Textarea rows={5} value={args} onChange={(e) => setArgs(e.target.value)} spellCheck={false} className="font-mono text-[12px]" aria-label={sel.name} />
                          <Button size="sm" variant="primary" busy={busy} icon={<Play className="size-3.5" />} onClick={() => void call()}>{t('tools.call')}</Button>
                        </>
                      )}
                  {result && <pre className={cx('max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md p-3 text-[11px]', result.ok ? 'bg-gray-50' : 'bg-red-50 text-red-800')}>{typeof result.result === 'string' ? result.result : JSON.stringify(result.result, null, 2)}</pre>}
                </div>
              )}
            </div>
          )}
          {tab === 'plugin' && (
            <div className="space-y-2">
              <p className="text-[13px] text-muted">{t('tools.pluginEntry')}</p>
              <pre className="max-h-[50vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-gray-50 p-3 font-mono text-[11.5px]">{JSON.stringify(detail.connector, null, 2)}</pre>
              <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => { void navigator.clipboard.writeText(JSON.stringify(detail.connector, null, 2)); notify(t('tools.entryCopied')); }}>{t('tools.copyEntry')}</Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/** A form as Cowork shows it: the message, the fields and, for a pick, the options read from the demo data now. */
function FormCard({ tool, form }: { tool: string; form: FormPreview }) {
  const { t } = useT();
  const picks = form.fields.filter((f) => f.required).map((f) => f.title).join(', ');
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_10px_30px_-24px_rgba(18,61,112,0.5)]">
      <div className="flex items-center gap-2 border-b border-line bg-canvas px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <ClipboardCheck className="size-3.5 text-brand" />{form.setup ? t('tools.formSetup') : t('tools.formConfirm')}
        <span className="ms-auto font-mono text-[10.5px] normal-case tracking-normal">{tool}</span>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-[14px] font-medium leading-snug">{form.message}</p>
        {form.fields.map((f) => (
          <label key={f.arg} className="block">
            <span className="mb-1 block text-xs font-medium text-muted">{f.title}{f.required && <span className="text-red-600"> *</span>}</span>
            {f.options?.length ? (
              <select className="h-9 w-full rounded-lg border border-line bg-white px-2 text-sm" defaultValue="">
                <option value="" disabled>{t('tools.formPick')}</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'boolean' ? <input type="checkbox" className="size-4 accent-brand" />
              : <Input type={f.type === 'date' ? 'date' : f.type === 'number' || f.type === 'integer' ? 'number' : 'text'} />}
          </label>
        ))}
        <div className="flex justify-end gap-2 pt-1" aria-hidden>
          <span className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted">{t('common.cancel')}</span>
          <span className="bg-brand rounded-lg px-3 py-1.5 text-xs font-medium text-white">{t('tools.formSubmit')}</span>
        </div>
      </div>
      <p className="border-t border-line bg-canvas px-4 py-2 text-[12px] leading-snug text-muted">{form.setup ? t('tools.formSetupWhen', { tool, args: picks }) : t('tools.formConfirmWhen', { tool })}</p>
    </div>
  );
}

type Chip = { name: string; readOnly: boolean; description?: string; form?: string; app?: { purpose: string; title?: string; suggested?: boolean } };

/** A tool: green reads, amber changes data; the form and app marks say what the person sees when it runs. */
function ToolChip({ chip }: { chip: Chip }) {
  const { t } = useT();
  const purpose = ['collect', 'review', 'present', 'record'].includes(chip.app?.purpose ?? '') ? t(`tools.purpose.${chip.app!.purpose as AppPurpose}`) : chip.app?.purpose ?? '';
  const app = chip.app && (chip.app.suggested ? t('tools.appSuggested', { purpose }) : t('tools.appTitle', { title: chip.app.title ?? purpose }));
  return (
    <span title={[chip.description, app, chip.form].filter(Boolean).join('\n')}
      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-1.5 py-0.5 font-mono text-[11px] text-gray-700">
      <span className={cx('size-1.5 shrink-0 rounded-full', chip.readOnly ? 'bg-green-500' : 'bg-amber-500')} />{chip.name}
      {chip.form && <ClipboardCheck className="size-3 text-brand" />}
      {chip.app && <AppWindow className={cx('size-3', chip.app.suggested ? 'text-muted' : 'text-[#116475]')} />}
    </span>
  );
}

/** The planned skills that call any of these tools. */
function usedBy(w: Workshop, tools: string[]): string[] {
  const names = new Set(tools);
  return w.suggestions.filter((s) => s.tools.some((x) => names.has(x)) || s.steps.some((x) => x.tool && names.has(x.tool))).map((s) => s.title);
}

const clean = (alternative: string) => alternative.replace(/^no-build( proof of concept| option)?\s*:\s*/i, '');

/** One system: what it is for, which skills use it, its tools, and its demo server once created. */
function SystemCard({ need, server, onOpen }: { need?: ToolNeed; server?: ServerRef; onOpen: (s: ServerRef) => void }) {
  const { workshop, run, busy, reload, notify, openTab } = useWorkshop();
  const { t } = useT();
  const [tuning, setTuning] = useState(false);
  const [instruction, setInstruction] = useState('');
  const job = (server && busy('server', server.id)) || (need && busy('server', need.id));
  const expired = Boolean(server?.expiresAt && Date.parse(server.expiresAt) < Date.now());
  const name = need?.system ?? server?.system ?? server?.name ?? '';
  const users = usedBy(workshop, server ? server.toolNames : need?.tools.map((x) => x.name) ?? []);
  const chips: Chip[] = server
    ? server.toolNames.map((n) => {
      const tool = server.tools?.find((x) => x.name === n);
      const view = server.views?.find((v) => v.tool === n);
      const own = tool?.app ? server.apps?.find((a) => a.uri === tool.app) : undefined;
      return {
        name: n, readOnly: tool?.readOnly !== false, description: tool?.description,
        form: tool?.picks?.length ? t('tools.pickTitle', { args: tool.picks.join(', ') }) : tool?.asks ? t('tools.confirmsInForm', { message: tool.asks }) : undefined,
        ...(view ? { app: { purpose: view.purpose, title: view.title } } : tool?.app ? { app: { purpose: 'present', title: own?.name ?? tool.app } } : {}),
      };
    })
    : (need?.tools ?? []).map((x) => ({ name: x.name, readOnly: x.readOnly, description: x.description, ...(x.app ? { app: { purpose: x.app, suggested: true } } : {}) }));
  const views = server?.kind === 'connected' ? new Set(server.tools?.map((x) => x.app).filter(Boolean)).size : server?.views?.length ?? 0;
  const forms = server?.tools?.filter((x) => x.asks).length ?? 0;
  const tune = async () => {
    if (!server || !instruction.trim()) return;
    if (await run({ kind: 'change-server', serverId: server.id, instruction })) { setInstruction(''); setTuning(false); }
  };
  const remove = async () => {
    if (!server || !window.confirm(t('tools.removeConfirm', { name: server.name }))) return;
    try { await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'remove', serverId: server.id } }); await reload(); } catch (e) { notify((e as Error).message, 'error'); }
  };
  return (
    <Card className="flex flex-col p-4">
      <div className="flex items-start gap-3">
        <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', server && !expired ? 'bg-[#EAF7F5] text-[#116475]' : 'bg-slate-100 text-muted')}>
          {server?.kind === 'connected' ? <Link2 className="size-[18px]" /> : <Server className="size-[18px]" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-semibold leading-snug">{name}</h3>
            {!job && (expired ? <Badge tone="red">{t('tools.expired')}</Badge>
              : server ? <Badge tone="green"><Check className="size-3" />{server.kind === 'demo' ? t('tools.readyDemo') : t('tools.connected')}</Badge>
                : <Badge tone="gray">{t('tools.notCreated')}</Badge>)}
          </div>
          {server && server.name !== name && <p className="truncate text-xs text-muted" title={server.name}>{server.name}</p>}
          {need?.why && <p className="mt-1 line-clamp-3 text-[13px] leading-relaxed text-muted" title={need.why}>{need.why}</p>}
          {server?.kind === 'connected' && <SignIn key={`${server.id}:${server.auth?.type ?? 'None'}:${server.auth?.referenceId ?? ''}`} server={server} />}
        </div>
        {server && !job && (
          <button className="shrink-0 rounded p-1 text-muted hover:bg-red-50 hover:text-red-700" aria-label={t('common.remove')} title={t('common.remove')} onClick={() => void remove()}><Trash2 className="size-4" /></button>
        )}
      </div>
      {users.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">{t('tools.usedBy')}</span>
          {users.map((u) => (
            <button key={u} onClick={() => openTab?.('skills')} title={t('tools.goSkills')} className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand-dark hover:brightness-95">{u}</button>
          ))}
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap gap-1.5">{chips.map((c) => <ToolChip key={c.name} chip={c} />)}</div>
      <div className="mt-auto pt-4">
        {job ? <JobLine job={job} /> : server ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" onClick={() => onOpen(server)}>{t('tools.open')}</Button>
            {server.kind === 'demo' && <Button size="sm" icon={<Wand2 className="size-3.5" />} onClick={() => setTuning(!tuning)}>{t('tools.tune')}</Button>}
            <CopyUrl url={server.url} />
            {(views > 0 || forms > 0) && <span className="text-xs text-muted">{[views > 0 && t('tools.views', { count: views }), forms > 0 && t('tools.forms', { count: forms })].filter(Boolean).join(' · ')}</span>}
          </div>
        ) : need ? (
          <div className="space-y-2">
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => void run({ kind: 'build-server', needId: need.id })}>{t('tools.buildServer')}</Button>
            {need.alternative && (
              <details className="text-xs text-muted">
                <summary className="cursor-pointer select-none hover:text-ink">{t('tools.noBuildTitle')}</summary>
                <p className="mt-1 leading-relaxed">{clean(need.alternative)}</p>
              </details>
            )}
          </div>
        ) : null}
        {tuning && !job && (
          <div className="mt-3 flex gap-2">
            <Input value={instruction} onChange={(e) => setInstruction(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void tune(); }} placeholder={t('tools.tunePlaceholder')} autoFocus />
            <Button size="sm" variant="primary" disabled={!instruction.trim()} onClick={() => void tune()}>{t('common.apply')}</Button>
          </div>
        )}
      </div>
    </Card>
  );
}

/**
 * One system in the default view, in plain words: whether it is ready, whether it is a demo with sample data or the organisation's live
 * system, what the skills need to do in it, the skills that use it, and the one thing to do next.
 */
function SystemRow({ need, server, onConnect }: { need?: ToolNeed; server?: ServerRef; onConnect: () => void }) {
  const { workshop, run, busy, reload, notify, openTab } = useWorkshop();
  const { t } = useT();
  const [extending, setExtending] = useState(false);
  const job = (server && busy('server', server.id)) || (need && busy('server', need.id));
  const expired = Boolean(server?.expiresAt && Date.parse(server.expiresAt) < Date.now());
  const name = need?.system ?? server?.system ?? server?.name ?? '';
  const users = usedBy(workshop, server ? server.toolNames : need?.tools.map((x) => x.name) ?? []);
  const writes = server?.tools?.length ? server.tools.some((x) => x.readOnly === false) : (need?.tools ?? []).some((x) => !x.readOnly);
  const live = server?.kind === 'connected';
  const extend = async () => {
    if (!server) return;
    setExtending(true);
    try { await api(`/api/workshops/${workshop.id}/servers`, { method: 'POST', json: { action: 'extend', serverId: server.id } }); await reload(); }
    catch (e) { notify((e as Error).message, 'error'); }
    finally { setExtending(false); }
  };
  return (
    <Card className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="min-w-0 font-semibold leading-snug [overflow-wrap:anywhere]">{name}</h3>
        {!job && (expired ? <Badge tone="red">{t('tools.expired')}</Badge>
          : server ? <Badge tone="green"><Check className="size-3" aria-hidden />{t('tools.stateReady')}</Badge>
            : <Badge tone="amber">{t('tools.stateBuild')}</Badge>)}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        {server && (
          <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-semibold', live ? 'bg-[#EAF7F5] text-[#0B6E67]' : 'bg-brand-soft text-eyebrow')}>
            {live ? <Link2 className="size-3.5" aria-hidden /> : <Database className="size-3.5" aria-hidden />}{t(live ? 'tools.labelLive' : 'tools.labelDemo')}
          </span>
        )}
        <span className="text-gray-700">{t(writes ? 'tools.permWrite' : 'tools.permRead')}</span>
        {live && <span className="text-muted">· {t('tools.signIn', { type: t(`tools.authShort.${server?.auth?.type ?? 'None'}`) })}</span>}
      </div>
      <p className="text-[13px] leading-snug text-muted">{t(!server ? 'tools.explainBuild' : live ? 'tools.explainLive' : 'tools.explainDemo')}</p>
      {users.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">{t('tools.usedBy')}</span>
          {users.map((u) => (
            <button key={u} type="button" onClick={() => openTab?.('skills')} title={t('tools.goSkills')}
              className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand-dark outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-brand/40">{u}</button>
          ))}
        </div>
      )}
      {(job || (!server && need) || (expired && !live)) && (
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
          {job ? <JobLine job={job} /> : expired ? (
            <Button variant="primary" busy={extending} onClick={() => void extend()}>{t('tools.extend')}</Button>
          ) : need && (
            <>
              <Button variant="primary" icon={<Plus className="size-4" aria-hidden />} onClick={() => void run({ kind: 'build-server', needId: need.id })}>{t('tools.createDemo')}</Button>
              <button type="button" onClick={onConnect} className="rounded text-[13px] font-medium text-brand-dark outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand/40">{t('tools.connectLive')}</button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

const SECTION = 'text-xs font-semibold uppercase tracking-wide text-muted';

/**
 * The workshop's Connections (Build → Connections): what the skills connect to, each system ready or to build, a demo with sample data or
 * the live system, and what the skills need in it. Advanced holds the rest, folded away: each server's address, tool calls, tuning, sign-in
 * and app previews, the tools built into Microsoft 365, and the form that connects a server of one's own.
 */
export function ToolsTab() {
  const { workshop, reload, notify, openTab } = useWorkshop();
  const { t } = useT();
  const [open, setOpen] = useState<ServerRef | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [config, setConfig] = useState('');
  const [auth, setAuth] = useState<ConnectorAuthType>('None');
  const [referenceId, setReferenceId] = useState('');
  const [header, setHeader] = useState('');
  const [connecting, setConnecting] = useState(false);
  const connectBox = useRef<HTMLTextAreaElement>(null);
  const [focusConnect, setFocusConnect] = useState(false);
  const builtins = [...new Set([...(workshop.summary?.builtins ?? []), ...workshop.suggestions.flatMap((s) => s.builtins)])];
  const looksRight = /^\s*(https:\/\/\S+|[{[])/.test(config) && (auth === 'None' || referenceId.trim().length > 0);
  const connect = async () => {
    setConnecting(true);
    try {
      const headers = headerOf(header);
      const r = await api<{ servers?: ServerRef[] }>(`/api/workshops/${workshop.id}/servers`, {
        method: 'POST',
        json: { action: 'connect', config, ...(auth !== 'None' ? { auth: { type: auth, referenceId: referenceId.trim() } } : {}), ...(headers ? { headers } : {}) },
      });
      setConfig(''); setHeader(''); setReferenceId(''); setAuth('None');
      if ((r.servers?.length ?? 0) > 1) notify(t('tools.connectedMany', { count: r.servers!.length }));
      await reload();
    }
    catch (e) { notify((e as Error).message, 'error'); }
    finally { setConnecting(false); }
  };
  // "Connect the live system" opens Advanced at the form that connects a server.
  const toConnect = () => { setAdvanced(true); setFocusConnect(true); };
  useEffect(() => {
    if (!advanced || !focusConnect) return;
    connectBox.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    connectBox.current?.focus({ preventScroll: true });
    setFocusConnect(false);
  }, [advanced, focusConnect]);
  const built = useMemo(() => serverByNeed(workshop.toolNeeds, workshop.servers), [workshop.toolNeeds, workshop.servers]);
  const linked = new Set([...built.values()].map((s) => s.id));
  const others = workshop.servers.filter((s) => !linked.has(s.id));
  const ready = workshop.toolNeeds.filter((n) => built.has(n.id)).length;
  const plugins = [...new Set((workshop.toBe?.nodes ?? []).filter((n) => n.kind === 'connector' && n.tool).map((n) => n.tool!))];
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-3 sm:p-5">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold">{t('tools.whatTitle')}</h2>
            <p className="mt-1 max-w-3xl text-[13.5px] leading-relaxed text-muted">{t('tools.whatHint')}</p>
          </div>
          {workshop.toolNeeds.length > 0 && (
            <div className="text-end">
              <p className="text-[22px] font-semibold tabular-nums leading-tight">{ready}<span className="text-muted">/{workshop.toolNeeds.length}</span></p>
              <p className="text-xs text-muted">{t('tools.readyCount')}</p>
            </div>
          )}
        </div>
      </Card>

      <section className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Card className="flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="font-semibold leading-snug">Microsoft 365</h3>
              <Badge tone="green"><Check className="size-3" aria-hidden />{t('tools.stateReady')}</Badge>
            </div>
            <p className="text-[13px] leading-snug text-muted">{t('tools.builtIn')}</p>
            {plugins.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="me-1 text-xs text-muted">{t('tools.plugins')}</span>
                {plugins.map((p) => <Badge key={p} tone="green">{p}</Badge>)}
              </div>
            )}
          </Card>
          {workshop.toolNeeds.map((n) => <SystemRow key={n.id} need={n} server={built.get(n.id)} onConnect={toConnect} />)}
          {others.map((s) => <SystemRow key={s.id} server={s} onConnect={toConnect} />)}
        </div>
        {workshop.toolNeeds.length === 0 && (
          <Card className="flex flex-wrap items-center gap-3 p-4 text-sm text-muted">
            <span className="flex-1">{workshop.analysedAt ? t('tools.noneNeeded') : t('tools.afterAnalyse')}</span>
            {!workshop.analysedAt && openTab && <Button size="sm" onClick={() => openTab('evidence')}>{t('tools.goEvidence')}</Button>}
          </Card>
        )}
      </section>

      <section className="space-y-4 border-t border-line pt-4">
        <button type="button" aria-expanded={advanced} aria-controls={advanced ? 'connections-advanced' : undefined} onClick={() => setAdvanced(!advanced)}
          className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg text-start outline-none focus-visible:ring-3 focus-visible:ring-brand/30">
          <ChevronDown className={cx('size-4 shrink-0 text-muted transition', advanced && 'rotate-180')} aria-hidden />
          <span className="font-semibold">{t('tools.advanced')}</span>
          <span className="text-[13px] text-muted">{t('tools.advancedHint')}</span>
        </button>
        {advanced && (
          <div id="connections-advanced" className="space-y-6">
            <section className="space-y-2">
              <h2 className={SECTION}>{t('tools.builtIn')}</h2>
              <div className="flex flex-wrap gap-1.5">
                {(builtins.length ? builtins : ['SearchM365', 'ReadFileContent', 'Word', 'Excel', 'PowerPoint', 'Email', 'Teams']).map((b) => <Badge key={b} tone="blue">{b}</Badge>)}
              </div>
            </section>

            {(workshop.toolNeeds.length > 0 || others.length > 0) && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className={SECTION}>{t('tools.systems')}</h2>
                  <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-muted">
                    <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-green-500" />{t('tools.legendRead')}</span>
                    <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-amber-500" />{t('tools.legendWrite')}</span>
                    <span className="flex items-center gap-1"><ClipboardCheck className="size-3 text-brand" aria-hidden />{t('tools.legendForm')}</span>
                    <span className="flex items-center gap-1"><AppWindow className="size-3 text-[#116475]" aria-hidden />{t('tools.legendApp')}</span>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {workshop.toolNeeds.map((n) => <SystemCard key={n.id} need={n} server={built.get(n.id)} onOpen={setOpen} />)}
                  {others.map((s) => <SystemCard key={s.id} server={s} onOpen={setOpen} />)}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <h2 className={SECTION}>{t('tools.connectTitle')}</h2>
              <p className="text-[13px] text-muted">{t('tools.connectHint')}</p>
              <div className="max-w-2xl space-y-2">
                <Textarea ref={connectBox} value={config} onChange={(e) => setConfig(e.target.value)} placeholder={t('tools.connectPlaceholder')} rows={config.trimStart().startsWith('{') || config.trimStart().startsWith('[') ? 6 : 1}
                  spellCheck={false} aria-label={t('tools.connectTitle')} className="font-mono text-[12.5px]" />
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1 text-xs text-muted">
                    {t('tools.authLabel')}
                    <Select value={auth} onChange={(v) => setAuth(v as ConnectorAuthType)} options={AUTH_TYPES.map((a) => ({ value: a, label: t(`tools.auth.${a}`) }))} className="max-w-full" />
                  </label>
                  {auth !== 'None' && (
                    <label className="flex min-w-[min(220px,100%)] flex-1 flex-col gap-1 text-xs text-muted">
                      {t('tools.referenceId')}
                      <Input value={referenceId} onChange={(e) => setReferenceId(e.target.value)} maxLength={128} placeholder={t('tools.referenceIdHint')} />
                    </label>
                  )}
                  <Button busy={connecting} disabled={!looksRight} onClick={connect}>{t('common.connect')}</Button>
                </div>
                {auth !== 'None' && <p className="text-xs text-muted">{t('tools.authHint')}</p>}
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer select-none hover:text-ink">{t('tools.discoveryHeader')}</summary>
                  <div className="mt-1.5 space-y-1">
                    <Input value={header} onChange={(e) => setHeader(e.target.value)} placeholder="Authorization: Bearer …" className="font-mono text-[12.5px]" autoComplete="off" aria-label={t('tools.discoveryHeader')} />
                    <p>{t('tools.discoveryHeaderHint')}</p>
                  </div>
                </details>
              </div>
            </section>
          </div>
        )}
      </section>
      {open && (open.kind === 'connected' ? <ConnectedDialog server={open} onClose={() => setOpen(null)} /> : <ServerDialog server={open} onClose={() => setOpen(null)} />)}
    </div>
  );
}
