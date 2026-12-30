/**
 * What Copilot Cowork does with an MCP App, as Microsoft's plugin author guide describes it
 * (https://learn.microsoft.com/copilot/cowork/mcp-apps-support), so that the service owners' endpoint tester can show an app the way
 * Cowork would and say where one would fall foul of it. Pure functions, for the browser and the tests.
 */
export const COWORK = {
  /** The inline frame: a width between 200 and 720 pixels, a height of up to 640; larger surfaces belong in fullscreen. */
  inlineMaxHeight: 640,
  inlineWidths: [360, 480, 600, 680, 720],
  /** A tool result larger than this, serialized, reaches the app without its data. */
  resultBytes: 64 * 1024,
  /** Calls from an app, per conversation and minute. */
  appCallsPerMinute: 60,
  /** How long Cowork waits for a tool call (docs/connector.md). */
  callSeconds: 30,
  /** How long an app has to finish its handshake before Cowork shows an error in its place. */
  handshakeMs: 10_000,
  /** At most this many origins in each policy directive. */
  originsPerDirective: 16,
  appMime: 'text/html;profile=mcp-app',
} as const;

/** The origins an app's resource declares in _meta.ui.csp, from which Cowork builds the app's content security policy. */
export type UiCsp = { connectDomains?: unknown; resourceDomains?: unknown; frameDomains?: unknown; baseUriDomains?: unknown };
/** An app resource's _meta.ui: the origins it declares, the browser features it asks for, whether it prefers a border, its domain. */
export type UiMeta = { csp?: UiCsp; permissions?: unknown; prefersBorder?: unknown; domain?: unknown };
/** As much of a tool as the rules read: its name, and its _meta (the app it opens and who may call it). */
export type ToolLike = { name: string; _meta?: Record<string, unknown> };
/** A finding: a message key and its values. */
export type Finding = { key: string; params?: Record<string, string | number> };

const ORIGIN = /^(https|wss):\/\/(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i;
const PERMISSIONS: Record<string, string> = { camera: 'camera', microphone: 'microphone', geolocation: 'geolocation', clipboardWrite: 'clipboard-write' };

const uiOf = (tool: ToolLike) => (tool._meta?.ui && typeof tool._meta.ui === 'object' ? tool._meta.ui as Record<string, unknown> : undefined);

/** The app a tool opens: Cowork reads `_meta.ui.resourceUri` only; the older `ui/resourceUri` key alone opens nothing there. */
export function appUriOf(tool: ToolLike): { uri?: string; legacyOnly: boolean } {
  const uri = uiOf(tool)?.resourceUri;
  if (typeof uri === 'string' && uri) return { uri, legacyOnly: false };
  const legacy = tool._meta?.['ui/resourceUri'];
  return typeof legacy === 'string' && legacy ? { uri: legacy, legacyOnly: true } : { legacyOnly: false };
}

/** Who may call a tool: with no `visibility`, both the model and apps; a declaration with no known value hides it from the model. */
export function visibilityOf(tool: ToolLike): { model: boolean; app: boolean; declared: boolean } {
  const v = uiOf(tool)?.visibility;
  if (!Array.isArray(v)) return { model: true, app: true, declared: false };
  return { model: v.includes('model'), app: v.includes('app'), declared: true };
}

function origins(value: unknown): { kept: string[]; dropped: string[] } {
  const list = Array.isArray(value) ? value.map(String) : [];
  const valid = list.filter((d) => ORIGIN.test(d));
  const kept = valid.slice(0, COWORK.originsPerDirective);
  return { kept, dropped: list.filter((d) => !kept.includes(d)) };
}

/**
 * The content security policy Cowork builds for an app from its resource's `_meta.ui.csp`: nothing from the network unless declared;
 * `connectDomains` anchors the policy (without it, `resourceDomains` and `frameDomains` do nothing); only https and wss origins, at
 * most 16 to a directive; `baseUriDomains` is never applied. Cowork also removes any origin the plugin's validDomains does not list.
 */
export function coworkPolicy(ui: UiMeta | undefined): { policy: string; dropped: string[]; ignored: string[] } {
  const csp = ui?.csp && typeof ui.csp === 'object' ? ui.csp : {};
  const anchored = Array.isArray(csp.connectDomains);
  const connect = origins(csp.connectDomains);
  const resource = origins(csp.resourceDomains);
  const frame = origins(csp.frameDomains);
  const res = anchored ? resource.kept : [];
  const frames = anchored ? frame.kept : [];
  const list = (xs: string[], fallback = "'none'") => (xs.length ? xs.join(' ') : fallback);
  const extra = (xs: string[]) => (xs.length ? ` ${xs.join(' ')}` : '');
  const policy = [
    "default-src 'none'",
    `script-src 'self' 'unsafe-inline'${extra(res)}`,
    `style-src 'self' 'unsafe-inline'${extra(res)}`,
    `img-src 'self' data:${extra(res)}`,
    `media-src 'self' data:${extra(res)}`,
    `font-src ${list(res)}`,
    `connect-src ${list(connect.kept)}`,
    `frame-src ${list(frames)}`,
  ].join('; ');
  const ignored = anchored ? [] : [...resource.kept, ...frame.kept];
  const baseUri = Array.isArray(csp.baseUriDomains) ? csp.baseUriDomains.map(String) : [];
  const unique = (xs: string[]) => [...new Set(xs)];
  return { policy, dropped: unique([...connect.dropped, ...resource.dropped, ...frame.dropped]), ignored: unique([...ignored, ...baseUri]) };
}

/** The `allow` attribute Cowork gives the frame: an object of the four features it offers; an array grants nothing. */
export function coworkAllow(permissions: unknown): { allow: string; ignored: string[]; array: boolean } {
  if (Array.isArray(permissions)) return { allow: '', ignored: permissions.map(String), array: true };
  if (!permissions || typeof permissions !== 'object') return { allow: '', ignored: [], array: false };
  const keys = Object.keys(permissions);
  return { allow: keys.filter((k) => k in PERMISSIONS).map((k) => PERMISSIONS[k]).join('; '), ignored: keys.filter((k) => !(k in PERMISSIONS)), array: false };
}

/** Where a tool and the app it opens would not work in Cowork as they do here, before anything runs. */
export function appFindings(tool: ToolLike | undefined, resource: { uri: string; mimeType?: string; text?: unknown; blob?: unknown; ui?: UiMeta } | undefined): Finding[] {
  const out: Finding[] = [];
  if (tool) {
    const { legacyOnly } = appUriOf(tool);
    if (legacyOnly) out.push({ key: 'admin.ep.check.legacyUri' });
    const v = visibilityOf(tool);
    if (v.declared && !v.model && !v.app) out.push({ key: 'admin.ep.check.visibilityEmpty' });
  }
  if (!resource) return out;
  if (!resource.uri.startsWith('ui://')) out.push({ key: 'admin.ep.check.scheme' });
  if (resource.uri.length > 1024) out.push({ key: 'admin.ep.check.uriLong' });
  if (resource.mimeType && resource.mimeType.replace(/\s/g, '').toLowerCase() !== COWORK.appMime) out.push({ key: 'admin.ep.check.mime', params: { mime: resource.mimeType } });
  if (typeof resource.text !== 'string' && resource.blob !== undefined) out.push({ key: 'admin.ep.check.blob' });
  const { dropped, ignored } = coworkPolicy(resource.ui);
  if (dropped.length) out.push({ key: 'admin.ep.check.dropped', params: { list: dropped.join(', ') } });
  if (ignored.length) out.push({ key: 'admin.ep.check.ignored', params: { list: ignored.join(', ') } });
  const allow = coworkAllow(resource.ui?.permissions);
  if (allow.array) out.push({ key: 'admin.ep.check.permissionsArray' });
  else if (allow.ignored.length) out.push({ key: 'admin.ep.check.permissions', params: { list: allow.ignored.join(', ') } });
  return out;
}

/** The size of a value as JSON, in bytes, as Cowork counts a result. */
export const jsonBytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value ?? null)).length;

/** A result as Cowork hands it to an app: its data is left out when it is an error or larger than 64 KiB. */
export function deliveredResult<R extends { isError?: boolean; content?: unknown[] }>(result: R): { result: R | { content: []; isError?: boolean }; withheld: 'error' | 'size' | null; bytes: number } {
  const bytes = jsonBytes(result);
  if (result.isError) return { result: { content: [], isError: true }, withheld: 'error', bytes };
  if (bytes > COWORK.resultBytes) return { result: { content: [] }, withheld: 'size', bytes };
  return { result, withheld: null, bytes };
}

/** Requests an app may make that Cowork refuses (it forwards only resources/read, tools/call and ui/message, besides its own). */
export const REFUSED = new Set(['ui/update-model-context', 'resources/list', 'resources/templates/list', 'tools/list', 'prompts/list', 'prompts/get',
  'sampling/createMessage', 'elicitation/create', 'initialize', 'ui/download-file']);
