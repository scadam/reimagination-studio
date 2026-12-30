import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { repoPath } from '../env';
import { mcpConfig } from './config';
import { mint, newKeys, prepareEnvironment, serveJwks } from './testing';

/*
 * The reference conformance run (docs/reference/mcp-endpoint/conformance, fifteen scenarios) against the Studio's own route handlers, over
 * real HTTP: a server in this process hands every request to the same handlers Next.js would (the connector, the metadata, the artifact
 * links, the scenarios' media and the demo servers), and the harness runs in a process of its own, as a client does.
 * The model runs are the scripted demo runs, made to last long enough for the job limit to be met (STUDIO_DEMO_DELAY_MS).
 */
prepareEnvironment({ STUDIO_CURATORS: 'conf-curator@contoso.com', STUDIO_DEMO_DELAY_MS: '1500' });
const keys = newKeys();
const reference = repoPath('docs', 'reference', 'mcp-endpoint');

type Handler = (request: Request, context?: never) => Response | Promise<Response>;

async function dispatch(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  const verb = request.method;
  if (pathname === '/api/mcp') {
    const route = await import('@/app/api/mcp/route');
    return ((verb === 'POST' ? route.POST : verb === 'GET' ? route.GET : route.DELETE) as Handler)(request);
  }
  if (pathname.startsWith('/.well-known/oauth-protected-resource')) return (await import('@/app/.well-known/oauth-protected-resource/[[...path]]/route')).GET(request);
  const artifact = pathname.match(/^\/api\/artifacts\/([^/]+)$/);
  if (artifact) return (await import('@/app/api/artifacts/[id]/route')).GET(request, { params: Promise.resolve({ id: artifact[1] }) });
  const media = pathname.match(/^\/api\/scenarios\/media\/([^/]+)\/([^/]+)$/);
  if (media) return (await import('@/app/api/scenarios/media/[kind]/[name]/route')).GET(request, { params: Promise.resolve({ kind: media[1], name: media[2] }) });
  const library = pathname.match(/^\/api\/scenarios\/library\/([^/]+)\/([^/]+)$/);
  if (library) return (await import('@/app/api/scenarios/library/[skill]/[file]/route')).GET(request, { params: Promise.resolve({ skill: library[1], file: library[2] }) });
  const demo = pathname.match(/^\/mcp\/([^/]+)$/);
  if (demo) {
    const route = await import('@/app/mcp/[token]/route');
    return verb === 'POST' ? route.POST(request, { params: Promise.resolve({ token: demo[1] }) }) : verb === 'GET' ? route.GET() : route.DELETE();
  }
  return new Response('Not found.', { status: 404 });
}

const server = http.createServer(async (req, res) => {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: req.method === 'GET' || body.length === 0 ? undefined : body });
    const response = await dispatch(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    res.writeHead(500).end(String((error as Error).stack ?? error));
  }
});

let origin = '';
const scratch = mkdtempSync(path.join(tmpdir(), 'studio-conformance-'));

beforeAll(async () => {
  serveJwks(keys);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  // Links, demo server addresses and the metadata all point at this server.
  process.env.STUDIO_PUBLIC_URL = origin;
  mcpConfig();
  await (await import('./library')).ensureLibrary();
}, 600_000);

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(scratch, { recursive: true, force: true });
  vi.unstubAllGlobals();
});

const run = (args: string[]) => new Promise<{ code: number | null; out: string }>((resolve, reject) => {
  const child = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(reference, 'conformance', 'run.ts'), ...args], { cwd: reference });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('error', reject);
  child.on('close', (code) => resolve({ code, out }));
});

describe('the reference conformance run, over HTTP', () => {
  it('passes every scenario, calls every tool the Studio offers, and answers every call within ten seconds', { timeout: 900_000 }, async () => {
    const token = (name: string, oid: string) => { const file = path.join(scratch, name); writeFileSync(file, mint(keys, { oid })); return file; };
    const started = Date.now();
    const { code, out } = await run([
      '--url', `${origin}/api/mcp`, '--token-file', token('seller.txt', 'conf-seller'), '--curator-token-file', token('curator.txt', 'conf-curator'), '--second-token-file', token('other.txt', 'conf-other'),
      '--include-limits', '--include-stop', '--max-poll-seconds', '5', '--job-timeout-seconds', '300',
    ]);

    const reports = path.join(reference, 'reports');
    const saved = readdirSync(reports).filter((f) => f.endsWith('.json')).map((f) => path.join(reports, f)).filter((f) => statSync(f).mtimeMs >= started - 1000).sort();
    expect(saved.length, out).toBeGreaterThan(0);
    const report = JSON.parse(readFileSync(saved[saved.length - 1], 'utf8')) as {
      results: { id: string; status: string; checks: { name: string; status: string; detail?: string }[] }[]; calls: { tool: string; ms: number }[];
    };
    const problems = report.results.flatMap((r) => r.checks.filter((c) => c.status === 'fail').map((c) => `${r.id}: ${c.name} ${c.detail ?? ''}`));
    expect(problems, out).toEqual([]);
    expect(code, out).toBe(0);
    expect(report.results.map((r) => r.id)).toEqual(['S0', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10', 'S11', 'S12', 'S13', 'S14']);
    expect(report.results.filter((r) => r.status === 'pass' || r.status === 'warn')).toHaveLength(15);
    // The only warning a new Studio may give: the library has no Banking scenario until a curator publishes one.
    expect(report.results.flatMap((r) => r.checks.filter((c) => c.status === 'warn').map((c) => c.name))).toEqual(['library has a scenario for the industry']);

    const { offeredTools } = await import('./server');
    const used = new Set(report.calls.map((c) => c.tool));
    expect(offeredTools(mcpConfig()).map((t) => t.name).filter((n) => !used.has(n))).toEqual([]);
    expect(report.calls.filter((c) => c.ms > 10_000)).toEqual([]);
  });
});
