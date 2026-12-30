'use client';

import { useEffect, useRef, useState } from 'react';
import { type ToolResult, withOpenAi } from '@/lib/mcp/apps-sdk';
import { api } from './api';
import { useT } from './i18n';
import { cx } from './ui';

type CallResult = ToolResult;
type Flavour = 'mcp-apps' | 'apps-sdk';
type Doc = { html: string; flavour: Flavour };

/**
 * A minimal MCP Apps host (SEP-1865) for previewing a server's views inside the studio: it renders the view's HTML in a sandboxed iframe,
 * answers ui/initialize, sends the tool input and result, proxies tools/call to the server and resizes to the view's content. This is the
 * same protocol Copilot and other hosts speak. A demo server's view is named by `viewId`; a connected server's own app by `app` (its ui://
 * address), which may also be an Apps SDK widget, given window.openai instead. `run: false` shows the app without calling its tool (one
 * that changes the system, or one still missing its arguments): an MCP App hears that the call was cancelled, an Apps SDK widget gets no
 * output. `onResult` hears what the tool returned. A demo server's view is shown as Cowork shows it: `mode` inline (640 pixels wide, as
 * tall as it reports up to Cowork's 640, so a view that is too tall scrolls here too) or full screen, in the `theme` given; the view's own
 * full-screen button asks `onMode` to switch.
 */
export function ViewPreview({ workshopId, serverId, viewId, app, tool, args, run = true, mode = 'inline', theme = 'light', onMode, onMessage, onResult, onApp }: {
  workshopId: string; serverId: string; viewId?: string; app?: string; tool: string; args: Record<string, unknown>; run?: boolean;
  mode?: 'inline' | 'fullscreen'; theme?: 'light' | 'dark'; onMode?: (mode: 'inline' | 'fullscreen') => void;
  onMessage: (text: string) => void; onResult?: (result: CallResult | null) => void; onApp?: (info: { flavour: Flavour; domains: string[] }) => void;
}) {
  const { t, locale } = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
  // A connected server's app starts small and takes its content's height plus the frame's border (1px above and below), no more: a page
  // whose body is at least as tall as its frame (min-height: 100%) would otherwise grow with every report. A demo server's view takes
  // its content's height up to what Cowork gives an inline view.
  const [height, setHeight] = useState(app ? 360 : 520);
  const fit = (h: number) => setHeight(app ? Math.min(3200, Math.max(120, Math.ceil(h) + 2)) : Math.min(INLINE_MAX, Math.max(120, Math.ceil(h) + 2)));
  const [error, setError] = useState('');
  const argsKey = JSON.stringify(args);
  const look = useRef({ mode, theme, onMode });
  look.current = { mode, theme, onMode };

  const call = async (name: string, a: Record<string, unknown>): Promise<CallResult> => {
    const r = await api<{ ok: boolean; result: unknown; raw?: CallResult }>(`/api/workshops/${workshopId}/servers`, { method: 'POST', json: { action: 'try', serverId, tool: name, args: a } });
    return r.raw ?? { isError: !r.ok, content: [{ type: 'text', text: typeof r.result === 'string' ? r.result : JSON.stringify(r.result) }] };
  };
  const callFor = async (name: string, a: Record<string, unknown>): Promise<CallResult> => {
    try { return await call(name, a); } catch (e) { return { isError: true, content: [{ type: 'text', text: (e as Error).message }] }; }
  };

  useEffect(() => {
    let live = true;
    setDoc(null); setError('');
    const load = async (): Promise<Doc> => {
      if (!app) {
        const r = await fetch(`/api/workshops/${workshopId}/servers/${serverId}?view=${encodeURIComponent(viewId ?? '')}`, { cache: 'no-store' });
        if (!r.ok) throw new Error(t('preview.loadFailed'));
        return { html: await r.text(), flavour: 'mcp-apps' };
      }
      const { app: d } = await api<{ app: { html: string; flavour: Flavour; domains: string[] } }>(`/api/workshops/${workshopId}/servers/${serverId}?app=${encodeURIComponent(app)}`);
      if (live) onApp?.({ flavour: d.flavour, domains: d.domains });
      if (d.flavour !== 'apps-sdk') return { html: d.html, flavour: 'mcp-apps' };
      // An Apps SDK widget reads its output as it starts, so the tool is called first.
      const result = run ? await callFor(tool, args) : null;
      if (live) onResult?.(result);
      return { html: withOpenAi(d.html, { args, result, locale }), flavour: 'apps-sdk' };
    };
    load().then((d) => { if (live) setDoc(d); }).catch((e) => live && setError((e as Error).message || t('preview.loadFailed')));
    return () => { live = false; };
  }, [workshopId, serverId, viewId, app, app ? tool : '', app ? argsKey : '', app ? run : true]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!doc) return;
    const target = () => frame.current?.contentWindow;
    const post = (m: object) => target()?.postMessage(m, '*');
    let result: Promise<CallResult> | null = null;
    // Like Cowork: a view that has not finished the handshake within 10 seconds is replaced by an error. An Apps SDK widget has none.
    let started = doc.flavour === 'apps-sdk';
    const deadline = started ? undefined : setTimeout(() => { if (!started) setError(t('preview.noHandshake')); }, 10_000);
    const sdk = async (m: { type?: string; id?: number; name?: string; args?: Record<string, unknown>; text?: string; height?: number }) => {
      if (m.type === 'height' && typeof m.height === 'number') fit(m.height);
      else if (m.type === 'message') onMessage(m.text || t('preview.messageSent'));
      else if (m.type === 'call') {
        try { post({ source: 'studio-host', id: m.id, result: await call(String(m.name ?? ''), m.args ?? {}) }); }
        catch (e) { post({ source: 'studio-host', id: m.id, error: (e as Error).message }); }
      }
    };
    const listener = async (e: MessageEvent) => {
      if (e.source !== target()) return;
      if ((e.data as { source?: string } | null)?.source === 'studio-openai') { if (doc.flavour === 'apps-sdk') await sdk(e.data); return; }
      const m = e.data as { jsonrpc?: string; id?: number; method?: string; params?: Record<string, unknown> };
      if (!m || m.jsonrpc !== '2.0' || !m.method) return;
      const reply = (r: unknown) => post({ jsonrpc: '2.0', id: m.id, result: r });
      const fail = (message: string, code = -32000) => post({ jsonrpc: '2.0', id: m.id, error: { code, message } });
      const object = (v: unknown) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
      try {
        switch (m.method) {
          case 'ui/initialize':
            // The same checks as the official MCP Apps host bridge, which refuses a malformed handshake.
            if (!object(m.params?.appInfo) || !object(m.params?.appCapabilities) || typeof m.params?.protocolVersion !== 'string') {
              fail('Invalid params for ui/initialize: appInfo, appCapabilities and protocolVersion are required', -32602);
              break;
            }
            if (run) result = (app ? callFor : call)(tool, args);
            reply({
              protocolVersion: '2026-01-26',
              hostInfo: { name: 'Reimagination Studio preview', version: '2.1.0' },
              hostCapabilities: { serverTools: {}, openLinks: {}, logging: {} },
              hostContext: {
                theme: app ? 'light' : look.current.theme, locale, displayMode: app ? 'inline' : look.current.mode, availableDisplayModes: ['inline', 'fullscreen'],
                toolInfo: { tool: { name: tool } }, containerDimensions: dimensions(app ? 'inline' : look.current.mode),
              },
            });
            break;
          case 'ui/notifications/initialized': {
            started = true;
            clearTimeout(deadline);
            post({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: args } });
            if (!run) { onResult?.(null); post({ jsonrpc: '2.0', method: 'ui/notifications/tool-cancelled', params: { reason: 'Not called in the Studio preview.' } }); break; }
            const r = await (result ?? (app ? callFor : call)(tool, args));
            onResult?.(r);
            post({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: r });
            break;
          }
          case 'tools/call':
            reply(await call(String(m.params?.name ?? ''), (m.params?.arguments ?? {}) as Record<string, unknown>));
            break;
          case 'ui/message': {
            const content = m.params?.content;
            if (!Array.isArray(content)) { fail('Invalid params for ui/message: content must be a list of content blocks', -32602); break; }
            onMessage((content as { text?: string }[]).map((c) => c?.text).filter(Boolean).join('\n') || t('preview.messageSent'));
            reply({});
            break;
          }
          case 'ui/notifications/size-changed':
            if (typeof m.params?.height === 'number') fit(Number(m.params.height));
            break;
          case 'ui/open-link':
          case 'ping':
            if (m.id !== undefined) reply({});
            break;
          case 'ui/request-display-mode': {
            const next = m.params?.mode === 'fullscreen' ? 'fullscreen' : 'inline';
            // A demo server's view switches the preview, as Cowork switches the frame; another app only hears the answer.
            if (!app) look.current.onMode?.(next);
            if (m.id !== undefined) reply({ mode: next });
            break;
          }
          default:
            // Includes ui/update-model-context, which Cowork refuses too.
            if (m.id !== undefined) fail(t('preview.notSupported', { method: String(m.method) }), -32601);
        }
      } catch (error) {
        if (m.id !== undefined) fail((error as Error).message);
      }
    };
    window.addEventListener('message', listener);
    return () => { clearTimeout(deadline); window.removeEventListener('message', listener); };
  }, [doc, tool, argsKey, run]); // eslint-disable-line react-hooks/exhaustive-deps

  // A change of mode or theme reaches a running view as Cowork sends it: host-context-changed.
  useEffect(() => {
    if (!doc || app) return;
    frame.current?.contentWindow?.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { theme, displayMode: mode, containerDimensions: dimensions(mode) } }, '*');
  }, [mode, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <p className="p-6 text-sm text-red-700">{error}</p>;
  if (!doc) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;
  const full = !app && mode === 'fullscreen';
  return (
    <iframe ref={frame} title="MCP App view" srcDoc={doc.html} sandbox="allow-scripts allow-forms allow-modals"
      style={app ? { height } : full ? { height: FULL_HEIGHT } : { height, maxWidth: INLINE_WIDTH }}
      className={cx('w-full rounded-2xl border border-line shadow-[0_10px_30px_-18px_rgba(18,61,112,0.35)]', theme === 'dark' && !app ? 'bg-[#1f2024]' : 'bg-white')} />
  );
}

/** Cowork's inline frame for a view: 640 pixels wide here (the width views are designed for), at most 640 high. */
const INLINE_WIDTH = 640;
const INLINE_MAX = 640;
/** The full-screen preview's height. */
const FULL_HEIGHT = 720;
const dimensions = (mode: 'inline' | 'fullscreen') => (mode === 'inline' ? { maxWidth: 720, maxHeight: INLINE_MAX } : { height: FULL_HEIGHT });
