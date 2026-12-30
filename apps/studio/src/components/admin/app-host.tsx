'use client';

import type { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { AlertTriangle, Download, ExternalLink, MessageSquare, Minimize2, Power, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { appFindings, COWORK, coworkAllow, coworkPolicy, deliveredResult, jsonBytes, REFUSED, visibilityOf, type UiMeta } from '@/lib/admin/cowork-rules';
import type { Key, Vars } from '@/lib/i18n/translate';
import { saveBlob } from '../api';
import { useT } from '../i18n';
import { Badge, Button, cx, Select } from '../ui';
import { JsonView } from './json-view';
import { Segmented } from './parts';

type BridgeModule = typeof import('@modelcontextprotocol/ext-apps/app-bridge');
let bridgeModule: Promise<BridgeModule> | undefined;
/** The official MCP Apps host bridge, which checks every message as Cowork does; loaded only when an app is shown. */
const loadBridge = () => (bridgeModule ??= import('@modelcontextprotocol/ext-apps/app-bridge'));

type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any>; result?: unknown; error?: { code?: number; message?: string } };
type Transport = { start(): Promise<void>; send(m: unknown, o?: unknown): Promise<void>; close(): Promise<void>; onmessage?: (m: unknown, extra?: unknown) => void; onerror?: (e: Error) => void; onclose?: () => void };
/** A tool call's result as an endpoint returns it: its content, structured content, error flag and _meta. */
export type ToolResult = { content: unknown[]; structuredContent?: Record<string, unknown>; isError?: boolean; _meta?: Record<string, unknown> };
/** A tool as an endpoint lists it; the host reads its name, and from its _meta the app it opens and who may call it. */
export type HostedTool = { name: string; _meta?: Record<string, unknown> } & Record<string, unknown>;
/** An app's page as read from its endpoint: its address, HTML, MIME type, any blob sent instead of text, and the resource's _meta.ui. */
export type AppDoc = { uri: string; html: string; mimeType?: string; blob?: unknown; ui?: UiMeta };

type Tone = 'plain' | 'chat' | 'warn' | 'error' | 'link' | 'download';
type Entry = { n: number; at: number; from: 'app' | 'host' | 'tester'; tone: Tone; title: string; data?: unknown; repeat?: number; group?: string };

const HOST = { name: 'Reimagination Studio endpoint tester', version: '1.0.0' };
const CSP_REPORT = 'studio-tester/csp-violation';
/** Tells the tester what Cowork's policy blocked in the app: the frame cannot be read from outside, so it reports from inside. */
const REPORTER = `<script>document.addEventListener('securitypolicyviolation',function(e){try{parent.postMessage({jsonrpc:'2.0',method:'${CSP_REPORT}',params:{directive:e.effectiveDirective||e.violatedDirective||'',blocked:e.blockedURI||''}},'*')}catch(_){}});</script>`;
const PANEL = { width: 560, height: 860 };
const LOCALES = ['en-GB', 'en-US', 'en-AU', 'fr-FR', 'fr-CA', 'de-DE', 'es-ES', 'it-IT', 'nl-NL', 'ja-JP', 'ko-KR', 'zh-CN', 'he-IL', 'ar-AE'];
const MAX_ENTRIES = 400;
const kb = (bytes: number) => (bytes >= 1048576
  ? `${(bytes / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`
  : `${(bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: bytes < 10240 ? 1 : 0 })} KB`);

/** The app's page with Cowork's policy for it in force, as Cowork builds it from the resource's declared domains. */
function prepared(doc: AppDoc, rules: boolean): string {
  if (!rules) return doc.html;
  const head = `<meta http-equiv="Content-Security-Policy" content="${coworkPolicy(doc.ui).policy}">${REPORTER}`;
  const at = /<head(\s[^>]*)?>/i.exec(doc.html);
  if (at) return doc.html.slice(0, at.index + at[0].length) + head + doc.html.slice(at.index + at[0].length);
  const html = /<html(\s[^>]*)?>/i.exec(doc.html);
  if (html) return `${doc.html.slice(0, html.index + html[0].length)}<head>${head}</head>${doc.html.slice(html.index + html[0].length)}`;
  return head + doc.html;
}

/**
 * An MCP App shown as Cowork shows it, for the endpoint tester: in a sandboxed frame inline in the chat (200 to 720 pixels wide, up to
 * 640 high) or in the side panel, with the tool's arguments and result, the app's own calls proxied to its endpoint, and every message
 * between the app and the host in a log. With Cowork's rules on, the frame gets Cowork's content security policy and permissions, and
 * the host refuses what Cowork refuses: results over 64 KiB, calls to tools hidden from apps, links that are not https, picture in picture.
 */
export function AppHost({ doc, tool, tools, args, result, call, read, reload }: {
  doc: AppDoc; tool: HostedTool; tools: HostedTool[]; args: Record<string, unknown>; result: ToolResult | null;
  call: (name: string, args: Record<string, unknown>) => Promise<ToolResult>; read: (uri: string) => Promise<Record<string, unknown>>;
  /** Reads the app from its endpoint again (a new doc shows it afresh); without it, the same page is loaded again. */
  reload?: () => Promise<void>;
}) {
  const { t, locale: uiLocale } = useT();
  const [mode, setMode] = useState<'inline' | 'fullscreen'>('inline');
  const [width, setWidth] = useState(680);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [locale, setLocale] = useState<string>(() => (LOCALES.includes(uiLocale) ? uiLocale : 'en-GB'));
  const [rules, setRules] = useState(true);
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<'starting' | 'ready' | 'late' | 'closed'>('starting');
  const [height, setHeight] = useState<number | null>(null);
  const [reported, setReported] = useState<{ w?: number; h?: number }>({});
  const [entries, setEntries] = useState<Entry[]>([]);
  const [warnings, setWarnings] = useState<Record<string, string>>({});
  const [app, setApp] = useState<{ name?: string; version?: string; ms: number } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const bridgeRef = useRef<AppBridge | null>(null);
  const ready = useRef(false);
  const tallSeen = useRef(false);
  const started = useRef(0);
  const counter = useRef(0);
  const state = useRef({ mode, width, theme, locale });
  state.current = { mode, width, theme, locale };
  const props = useRef({ args, tool, tools, call, read });
  props.current = { args, tool, tools, call, read };

  const context = () => {
    const s = state.current;
    return {
      theme: s.theme, locale: s.locale, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, platform: 'web' as const,
      displayMode: s.mode, availableDisplayModes: ['inline', 'fullscreen'],
      containerDimensions: s.mode === 'inline' ? { width: s.width, maxHeight: COWORK.inlineMaxHeight } : { width: PANEL.width, height: PANEL.height },
      deviceCapabilities: { hover: true, touch: false },
      toolInfo: { tool: props.current.tool },
    };
  };

  const add = (e: Omit<Entry, 'n' | 'at'>) => {
    const at = Date.now() - started.current;
    const n = ++counter.current;
    setEntries((list) => {
      const last = list[list.length - 1];
      if (e.group && last?.group === e.group) return [...list.slice(0, -1), { ...last, title: e.title, data: e.data, at, repeat: (last.repeat ?? 1) + 1 }];
      const next = [...list, { ...e, n, at }];
      return next.length > MAX_ENTRIES ? next.slice(-MAX_ENTRIES) : next;
    });
  };
  const warn = (key: Key, vars?: Vars, id: string = key) => {
    const text = t(key, vars);
    setWarnings((w) => ({ ...w, [id]: text }));
    add({ from: 'tester', tone: 'warn', title: text });
  };

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let gone = false;
    let bridge: AppBridge | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const calls: number[] = [];
    const asked = new Map<string, string>();
    const blocked = new Map<string, number>();
    started.current = Date.now();
    counter.current = 0;
    ready.current = false;
    tallSeen.current = false;
    setEntries([]); setWarnings({}); setHeight(null); setReported({}); setPhase('starting'); setApp(null);

    const describe = (m: Message, from: 'app' | 'host'): Omit<Entry, 'n' | 'at'> => {
      if (m.method) {
        if (m.id !== undefined && m.id !== null) asked.set(`${from}:${m.id}`, m.method);
        const p = m.params ?? {};
        switch (m.method) {
          case 'ui/message': {
            const text = (Array.isArray(p.content) ? p.content : []).map((c: { text?: string }) => c?.text).filter(Boolean).join('\n');
            return { from, tone: 'chat', title: text || t('admin.ep.log.message'), data: m };
          }
          case 'ui/open-link': return { from, tone: 'link', title: String(p.url ?? ''), data: m };
          case 'ui/download-file': return { from, tone: 'download', title: m.method, data: m };
          case 'ui/notifications/size-changed': return { from, tone: 'plain', title: `${m.method} · ${p.width ?? '–'} × ${p.height ?? '–'}`, data: m, group: 'size' };
          case 'tools/call': return { from, tone: 'plain', title: `tools/call · ${p.name}`, data: m };
          case 'resources/read': return { from, tone: 'plain', title: `resources/read · ${p.uri}`, data: m };
          case 'ui/initialize': return { from, tone: 'plain', title: `ui/initialize · ${p.appInfo?.name ?? ''} ${p.appInfo?.version ?? ''}`.trim(), data: m };
          case 'ui/request-display-mode': return { from, tone: 'plain', title: `ui/request-display-mode · ${p.mode}`, data: m };
          case 'ui/notifications/host-context-changed': return { from, tone: 'plain', title: `${m.method} · ${Object.keys(p).join(', ')}`, data: m };
          default: return { from, tone: 'plain', title: m.method, data: m };
        }
      }
      const asker = from === 'app' ? 'host' : 'app';
      const method = asked.get(`${asker}:${m.id}`) ?? '';
      asked.delete(`${asker}:${m.id}`);
      if (m.error) return { from, tone: 'error', title: t('admin.ep.log.failed', { method, message: m.error.message ?? '' }), data: m };
      return { from, tone: 'plain', title: `${t('admin.ep.log.answer', { method })} · ${kb(jsonBytes(m.result))}`, data: m };
    };

    // Every message both ways goes through the log; the policy's reports are the tester's own and stop here.
    const watch = (inner: Transport): Transport => {
      const outer: Transport = {
        start: () => inner.start(),
        close: () => inner.close(),
        send: async (m, o) => { add(describe(m as Message, 'host')); await inner.send(m, o); },
      };
      inner.onmessage = (raw, extra) => {
        const m = raw as Message;
        if (m.method === CSP_REPORT) {
          // One warning for each origin and directive, with how many requests it blocked; the log keeps each address.
          const directive = String(m.params?.directive ?? ''), url = String(m.params?.blocked ?? '');
          let origin = url;
          try { const o = new URL(url).origin; if (o !== 'null') origin = o; } catch { /* inline, eval or data */ }
          const id = `csp:${directive}:${origin}`;
          const count = (blocked.get(id) ?? 0) + 1;
          blocked.set(id, count);
          setWarnings((w) => ({ ...w, [id]: t('admin.ep.warn.csp', { count, blocked: origin, directive }) }));
          add({ from: 'tester', tone: 'warn', title: t('admin.ep.warn.csp', { count: 1, blocked: url, directive }), group: 'csp' });
          return;
        }
        add(describe(m, 'app'));
        if (rules && m.method && m.id !== undefined && REFUSED.has(m.method)) warn('admin.ep.warn.refused', { method: m.method }, `refused:${m.method}`);
        if (rules && m.method === 'notifications/message') add({ from: 'tester', tone: 'plain', title: t('admin.ep.log.notPassed') });
        outer.onmessage?.(raw, extra);
      };
      inner.onerror = (e) => { add({ from: 'tester', tone: 'error', title: t('admin.ep.log.badMessage', { message: e.message }) }); outer.onerror?.(e); };
      inner.onclose = () => outer.onclose?.();
      return outer;
    };

    void (async () => {
      const mod = await loadBridge();
      if (gone || !el.contentWindow) return;
      const win = el.contentWindow;
      const caps = rules
        ? { serverTools: {}, serverResources: {}, openLinks: {} }
        : { serverTools: {}, serverResources: {}, openLinks: {}, downloadFile: {}, logging: {} };
      const b = new mod.AppBridge(null, HOST, caps, { hostContext: context() as never });
      bridge = b;
      bridgeRef.current = b;
      let shownAt = 0;
      b.oninitialized = () => {
        if (gone) return;
        clearTimeout(timer);
        ready.current = true;
        setPhase('ready');
        const v = b.getAppVersion();
        setApp({ name: v?.name, version: v?.version, ms: Date.now() - shownAt });
        void b.sendToolInput({ arguments: props.current.args });
        if (!result) { void b.sendToolCancelled({ reason: 'The tester showed the app without calling its tool.' }); return; }
        const d = rules ? deliveredResult(result) : { result, withheld: null, bytes: jsonBytes(result) };
        if (d.withheld === 'size') warn('admin.ep.warn.big', { size: kb(d.bytes) });
        if (d.withheld === 'error') warn('admin.ep.warn.errorResult');
        void b.sendToolResult(d.result as never);
      };
      b.oncalltool = async (params) => {
        const now = Date.now();
        calls.push(now);
        while (calls.length && now - calls[0] > 60_000) calls.shift();
        if (rules && calls.length > COWORK.appCallsPerMinute) warn('admin.ep.warn.rate');
        const def = props.current.tools.find((x) => x.name === params.name);
        if (rules && def && !visibilityOf(def).app) {
          warn('admin.ep.warn.hidden', { tool: params.name }, `hidden:${params.name}`);
          throw new Error(`Cowork refuses a call from an app to ${params.name}: its _meta.ui.visibility leaves out "app".`);
        }
        return (await props.current.call(params.name, (params.arguments ?? {}) as Record<string, unknown>)) as never;
      };
      b.onreadresource = async (params) => (await props.current.read(params.uri)) as never;
      b.onmessage = async () => ({});
      b.onopenlink = async (params) => {
        if (rules && !/^https:\/\//i.test(params.url)) { warn('admin.ep.warn.link', { url: params.url }, `link:${params.url}`); return { isError: true }; }
        return {};
      };
      b.onrequestdisplaymode = async (params) => {
        if (params.mode === 'inline' || params.mode === 'fullscreen') { setMode(params.mode); return { mode: params.mode }; }
        if (rules) warn('admin.ep.warn.pip', { mode: params.mode });
        return { mode: state.current.mode };
      };
      b.onsizechange = (params) => {
        // A view the owner has put aside (another tab) reports nothing useful: its frame is not shown.
        if (!params.height || params.height <= 0) return;
        setReported({ w: params.width, h: params.height });
        setHeight(Math.ceil(params.height));
      };
      b.onrequestteardown = () => { add({ from: 'tester', tone: 'plain', title: t('admin.ep.log.asksClose') }); void closeApp(); };
      if (!rules) {
        b.ondownloadfile = async () => ({});
        b.onloggingmessage = () => undefined;
      }
      await b.connect(watch(new mod.PostMessageTransport(win, win) as unknown as Transport) as never);
      if (gone) { void b.close(); return; }
      shownAt = Date.now();
      // A page of its own each time, so that loading the same app again starts it afresh.
      el.srcdoc = `${prepared(doc, rules)}\n<!-- ${shownAt} -->`;
      timer = setTimeout(() => { if (!gone && !ready.current && bridgeRef.current === b) { setPhase('late'); warn('admin.ep.warn.late'); } }, COWORK.handshakeMs);
    })().catch((e) => add({ from: 'tester', tone: 'error', title: (e as Error).message }));

    return () => {
      gone = true;
      clearTimeout(timer);
      bridgeRef.current = null;
      void bridge?.close().catch(() => undefined);
    };
  }, [doc, result, rules, run]); // eslint-disable-line react-hooks/exhaustive-deps

  // The host's own changes (the side panel, the width, the theme, the language) reach the app as Cowork sends them.
  useEffect(() => {
    if (ready.current) bridgeRef.current?.setHostContext(context() as never);
  }, [mode, width, theme, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  const inline = mode === 'inline';
  const tall = inline && rules && height !== null && height > COWORK.inlineMaxHeight;
  useEffect(() => {
    if (tall && !tallSeen.current) { tallSeen.current = true; add({ from: 'tester', tone: 'warn', title: t('admin.ep.warn.tall', { height: height ?? 0 }) }); }
  }, [tall]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Asks the app to finish (ui/resource-teardown), as Cowork does before it removes one, then removes it: the frame is emptied, so
   * nothing it was playing goes on.
   */
  async function closeApp() {
    const b = bridgeRef.current;
    if (!b) return;
    try {
      await Promise.race([b.teardownResource({}), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 3000))]);
    } catch {
      add({ from: 'tester', tone: 'warn', title: t('admin.ep.log.noTeardown') });
    }
    bridgeRef.current = null;
    ready.current = false;
    void b.close().catch(() => undefined);
    if (frame.current) frame.current.srcdoc = '';
    setPhase('closed');
  }
  const again = () => { if (reload) void reload(); else setRun((r) => r + 1); };

  const frameW = inline ? width : PANEL.width;
  const frameH = inline ? Math.max(80, Math.min(height ?? 360, rules ? COWORK.inlineMaxHeight : 4000)) : PANEL.height;
  const findings = rules ? appFindings(tool, { uri: doc.uri, mimeType: doc.mimeType, text: doc.html, blob: doc.blob, ui: doc.ui }) : [];
  const policy = coworkPolicy(doc.ui).policy;
  const allow = coworkAllow(doc.ui?.permissions).allow;
  const bordered = doc.ui?.prefersBorder !== false;
  const shown = [...findings.map((f) => t(f.key as Key, f.params)), ...(tall ? [t('admin.ep.warn.tall', { height: height ?? 0 })] : []), ...Object.values(warnings)];

  const saveLog = () => saveBlob(new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' }), `${tool.name}-app-log.json`);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={mode} onChange={setMode} label={t('admin.ep.app.where')}
          options={[{ value: 'inline', label: t('admin.ep.app.inline') }, { value: 'fullscreen', label: t('admin.ep.app.fullscreen') }]} />
        {inline && (
          <Select value={String(width)} onChange={(v) => setWidth(Number(v))} className="h-8"
            options={COWORK.inlineWidths.map((w) => ({ value: String(w), label: t('admin.ep.app.width', { n: w }) }))} />
        )}
        <Segmented value={theme} onChange={setTheme} label={t('admin.ep.app.theme')}
          options={[{ value: 'light', label: t('admin.ep.app.light') }, { value: 'dark', label: t('admin.ep.app.dark') }]} />
        <Select value={locale} onChange={setLocale} className="h-8" options={LOCALES.map((l) => ({ value: l, label: l }))} />
        <label className="inline-flex items-center gap-1.5 text-sm text-ink" title={t('admin.ep.app.rulesHint')}>
          <input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} className="size-4 accent-brand" />
          {t('admin.ep.app.rules')}
        </label>
        <Button size="sm" icon={<RotateCcw className="size-3.5" />} onClick={again}>{t('admin.ep.app.reload')}</Button>
        {phase === 'ready' && <Button size="sm" variant="ghost" icon={<Power className="size-3.5" />} onClick={() => void closeApp()}>{t('admin.ep.app.close')}</Button>}
      </div>

      {shown.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-amber-200 bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#7A4B00]">
          {shown.map((w, i) => <li key={i} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /><span className="min-w-0 break-words">{w}</span></li>)}
        </ul>
      )}

      <div className="flex flex-wrap items-start gap-4">
        <div className={cx('shrink-0 rounded-2xl p-3', theme === 'dark' ? 'bg-[#1B1A19]' : 'bg-wash')}>
          {!inline && (
            <div className={cx('mb-2 flex items-center justify-between gap-3 text-xs', theme === 'dark' ? 'text-white/70' : 'text-muted')} style={{ width: frameW }}>
              <span>{t('admin.ep.app.fullscreen')}</span>
              <button type="button" onClick={() => setMode('inline')} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-black/10">
                <Minimize2 className="size-3.5" />{t('admin.ep.app.toChat')}
              </button>
            </div>
          )}
          <div className={cx('overflow-hidden rounded-xl', bordered && 'ring-1 ring-black/10', phase === 'closed' && 'hidden')} style={{ width: frameW }}>
            <iframe ref={frame} title={t('admin.ep.app.frame')} sandbox="allow-scripts allow-forms allow-modals" allow={allow || undefined}
              style={{ width: frameW, height: frameH, display: 'block' }} className="border-0 bg-transparent" />
          </div>
          {phase === 'closed' && (
            <div className="flex flex-col items-center gap-2 py-10 text-sm text-muted" style={{ width: frameW }}>
              {t('admin.ep.app.closed')}
              <Button size="sm" onClick={again}>{t('admin.ep.app.again')}</Button>
            </div>
          )}
          <p className={cx('mt-1.5 text-[11px]', theme === 'dark' ? 'text-white/60' : 'text-muted')} style={{ width: frameW }}>
            {t('admin.ep.app.frameSize', { w: frameW, h: frameH })}
            {reported.h !== undefined && <> · {t('admin.ep.app.contentSize', { w: reported.w ?? '–', h: reported.h })}</>}
            {app && <> · {app.name} {app.version} · {t('admin.ep.app.handshake', { ms: app.ms })}</>}
            {phase === 'starting' && <> · {t('admin.ep.app.starting')}</>}
          </p>
        </div>

        <div className="min-w-[300px] flex-1">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h4 className="eyebrow">{t('admin.ep.log.title')}</h4>
            <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={saveLog} disabled={!entries.length}>{t('admin.ep.log.save')}</Button>
          </div>
          <ol className="scroll-thin max-h-[720px] space-y-0.5 overflow-auto rounded-xl border border-line bg-white p-1.5 text-[12px]">
            {entries.length >= MAX_ENTRIES && <li className="px-2 py-1 text-muted">{t('admin.ep.log.capped', { count: MAX_ENTRIES })}</li>}
            {entries.map((e) => <LogRow key={e.n} entry={e} />)}
            {!entries.length && <li className="px-2 py-1 text-muted">{t('admin.ep.log.empty')}</li>}
          </ol>
          <details className="mt-2 text-[12px] text-muted">
            <summary className="cursor-pointer">{t('admin.ep.app.policy')}</summary>
            <p className="mt-1 break-words font-mono">{policy}</p>
            {allow && <p className="mt-1 break-words font-mono">allow=&quot;{allow}&quot;</p>}
          </details>
        </div>
      </div>
    </div>
  );
}

function LogRow({ entry: e }: { entry: Entry }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const who = e.from === 'app' ? <Badge tone="purple">{t('admin.ep.log.app')}</Badge>
    : e.from === 'host' ? <Badge tone="gray">{t('admin.ep.log.host')}</Badge> : <Badge tone="amber">{t('admin.ep.log.tester')}</Badge>;
  return (
    <li className={cx('rounded-lg px-1.5 py-1', e.tone === 'warn' && 'bg-[#FFF8EC]', e.tone === 'error' && 'bg-[#FDECEC]', e.tone === 'chat' && 'bg-brand-soft/70')}>
      <div className="flex items-start gap-2">
        <span className="w-12 shrink-0 pt-px text-end tabular-nums text-muted">{(e.at / 1000).toFixed(2)}s</span>
        <span className="shrink-0">{who}</span>
        <button type="button" disabled={e.data === undefined} onClick={() => setOpen(!open)} aria-expanded={open}
          className="min-w-0 flex-1 whitespace-pre-wrap break-words text-start font-mono enabled:hover:text-brand-dark">
          {e.tone === 'chat' && <MessageSquare className="me-1 inline size-3.5 align-[-2px]" />}
          {e.tone === 'chat' && <span className="font-sans font-medium">{t('admin.ep.log.toChat')} </span>}
          {e.title}{e.repeat ? ` ×${e.repeat}` : ''}
        </button>
      </div>
      {e.tone === 'link' && /^https?:\/\//i.test(e.title) && (
        <a href={e.title} target="_blank" rel="noopener noreferrer" className="ms-14 mt-0.5 inline-flex items-center gap-1 text-brand-dark hover:underline">
          <ExternalLink className="size-3" />{t('admin.ep.log.openLink')}
        </a>
      )}
      {e.tone === 'download' && <Downloads data={e.data as Message} />}
      {open && e.data !== undefined && <JsonView value={e.data} open={3} className="ms-14 mt-1" />}
    </li>
  );
}

/** The files an app asked the host to download (ui/download-file), each saved on request. */
function Downloads({ data }: { data: Message }) {
  const { t } = useT();
  const contents = (Array.isArray(data?.params?.contents) ? data.params!.contents : []) as { type?: string; uri?: string; name?: string; resource?: { uri?: string; text?: string; blob?: string; mimeType?: string } }[];
  const nameOf = (uri = '') => decodeURIComponent(uri.split('/').pop() || 'download');
  return (
    <div className="ms-14 mt-0.5 flex flex-wrap gap-1.5">
      {contents.map((c, i) => {
        if (c.type === 'resource' && c.resource) {
          const r = c.resource;
          const save = () => {
            const body = typeof r.text === 'string' ? r.text : Uint8Array.from(atob(r.blob ?? ''), (ch) => ch.charCodeAt(0));
            saveBlob(new Blob([body], { type: r.mimeType || 'application/octet-stream' }), nameOf(r.uri));
          };
          return <Button key={i} size="sm" icon={<Download className="size-3.5" />} onClick={save}>{t('admin.ep.log.saveFile', { name: nameOf(r.uri) })}</Button>;
        }
        if (c.uri && /^https?:\/\//i.test(c.uri)) {
          return <a key={i} href={c.uri} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-dark hover:underline"><ExternalLink className="size-3" />{c.name || nameOf(c.uri)}</a>;
        }
        return null;
      })}
    </div>
  );
}
