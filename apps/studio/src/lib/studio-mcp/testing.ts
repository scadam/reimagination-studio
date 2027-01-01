import { createHash, generateKeyPairSync, randomUUID, sign, type KeyObject } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { vi } from 'vitest';
import { libraryResponse } from '../scenario-library/testing';
import { resetKeyCache } from './auth';

/** Shared set-up for the connector's tests: an environment of its own, signing keys, tokens, and a caller that speaks to the route. */
export const CLIENT = '11111111-2222-3333-4444-555555555555';
/** The tenant the tests' Studio admits (prepareEnvironment): test tokens are for its people unless they say otherwise. */
export const TENANT = '0a1b2c3d-1111-4222-8333-444455556666';
/** A tenant the Studio does not admit. */
export const OTHER_TENANT = '00000000-0000-4000-8000-000000000001';
export const ORIGIN = 'https://studio.test';
export const JWKS_URL = 'https://login.microsoftonline.com/common/discovery/v2.0/keys';

const DEPLOYMENT_MARKERS = ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST', 'STUDIO_LOCAL', 'STUDIO_STORAGE_ACCOUNT', 'MCP_TEST_JWKS_FILE', 'MCP_TEST_CONFIG_FILE'];

/** Real storage in a folder of its own, demo mode (no model, no network), the Studio app's client ID, and who it admits. */
export function prepareEnvironment(extra: Record<string, string> = {}): string {
  for (const marker of DEPLOYMENT_MARKERS) delete process.env[marker];
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-mcp-'));
  Object.assign(process.env, { STUDIO_DATA_DIR: dir, STUDIO_PUBLIC_URL: ORIGIN, STUDIO_ANALYTICS: 'off', STUDIO_DEMO: '1', STUDIO_MCP_CLIENT_ID: CLIENT,
    STUDIO_ALLOWED_TENANTS: TENANT, STUDIO_ALLOWED_EMAIL_DOMAINS: 'contoso.com' }, extra);
  return dir;
}

/** A test signing key: the private key that signs tokens, its key ID, and the public key as a key set lists it. */
export type Keys = { privateKey: KeyObject; kid: string; jwk: Record<string, unknown> };
/** A new 2048-bit RSA signing key for test tokens, with a random key ID. */
export function newKeys(): Keys {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = `test-${randomUUID().slice(0, 8)}`;
  return { privateKey, kid, jwk: { ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' } };
}

/** An Entra-shaped v2 access token for a person of the admitted tenant, signed with `keys`; `over` changes or removes claims. */
export function mint(keys: Keys, over: Record<string, unknown> = {}, header: Record<string, unknown> = {}): string {
  const now = Math.floor(Date.now() / 1000);
  const tid = (over.tid as string) ?? TENANT;
  const oid = (over.oid as string) ?? 'user-oid-1';
  const claims: Record<string, unknown> = {
    aud: CLIENT, iss: `https://login.microsoftonline.com/${tid}/v2.0`, tid, oid, azp: CLIENT, ver: '2.0', scp: 'Studio.ReadWrite',
    preferred_username: `${oid}@contoso.com`, email: `${oid}@contoso.com`, xms_edov: true, name: `Test ${oid}`, iat: now, nbf: now - 10, exp: now + 3600, ...over,
  };
  for (const [k, v] of Object.entries(claims)) if (v === undefined) delete claims[k];
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = `${enc({ alg: 'RS256', typ: 'JWT', kid: keys.kid, ...header })}.${enc(claims)}`;
  return `${data}.${sign('RSA-SHA256', Buffer.from(data), keys.privateKey).toString('base64url')}`;
}

/**
 * Answers the signing-key request of the real validation path with the test key, and the scenario library's requests to GitHub from its
 * copy (lib/scenario-library/testing.ts), so that no test reaches GitHub; every other request goes on as it would.
 */
export function serveJwks(keys: Keys): void {
  const real = globalThis.fetch;
  resetKeyCache();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    return url.startsWith(JWKS_URL) ? Response.json({ keys: [keys.jwk] }) : libraryResponse(url) ?? real(input, init);
  });
}

let counter = 0;
/** The endpoint's answer to one message: the HTTP status, the headers and the body, parsed. */
export type RpcAnswer = { status: number; headers: Headers; body: any };

/** One JSON-RPC message to the endpoint, as a client would send it. */
export async function rpc(method: string, params: unknown, token: string | null, headers: Record<string, string> = {}): Promise<RpcAnswer> {
  const { POST } = await import('@/app/api/mcp/route');
  const res = await POST(new Request(`${ORIGIN}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'user-agent': 'copilot-cowork/1.0', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++counter, method, params }),
  }));
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

/** A tool's result as a client receives it: whether it is an error, its structured content and its content. */
export type ToolAnswer = { isError: boolean; structuredContent: any; content: any[] };

/** A tool call that must reach the tool: the answer is the tool's result, an error or not. Copilot Cowork's user agent unless headers say otherwise. */
export async function call(token: string, name: string, args: Record<string, unknown> = {}, headers: Record<string, string> = {}): Promise<ToolAnswer> {
  const r = await rpc('tools/call', { name, arguments: args }, token, headers);
  if (r.status !== 200 || !r.body?.result) throw new Error(`${name} answered HTTP ${r.status}: ${JSON.stringify(r.body)}`);
  return r.body.result as ToolAnswer;
}

/** A tool call that must succeed, and its structured answer. */
export async function ok(token: string, name: string, args: Record<string, unknown> = {}): Promise<any> {
  const r = await call(token, name, args);
  if (r.isError) throw new Error(`${name} failed: ${JSON.stringify(r.structuredContent)}`);
  return r.structuredContent;
}

/** Asks get_job about a job until it has ended (succeeded, failed or cancelled), and returns it; throws after `timeoutMs`. */
export async function waitJob(token: string, jobId: string, timeoutMs = 180_000): Promise<any> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const j = await ok(token, 'get_job', { job_id: jobId });
    if (j.status === 'succeeded' || j.status === 'failed' || j.status === 'cancelled') return j;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Job ${jobId} did not finish in ${timeoutMs} ms.`);
}

/** Starts a job tool and waits for it. */
export async function job(token: string, name: string, args: Record<string, unknown>): Promise<any> {
  const started = await ok(token, name, args);
  return waitJob(token, started.job_id);
}

/** Bytes or text in base64, as the tools take files. */
export const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64');

/** A minimal Word document holding `text`, to upload as evidence. */
export async function docx(text: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file('word/document.xml', `<w:document><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

/** The start of a compound file, which is what an encrypted Office document is: an Office upload that begins so is refused. */
export const CFB = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(64)]);

/** A person's token for the tests: the same oid always means the same person (and the same storage partition). */
export const personToken = (keys: Keys, oid: string, over: Record<string, unknown> = {}) => mint(keys, { oid, ...over });

/** A task canvas as the workshop kit writes it: roles, never names. */
export function canvas(title = 'Enhanced due diligence pack for a new supplier') {
  return {
    title, persona_role: 'Third-party risk analyst',
    steps: ['Receive the onboarding request', 'Pull the supplier record and screening results', 'Check the policy checklist', 'Draft the due diligence pack', 'Send for review by the third-party risk lead'],
    sources: ['supplier master record', 'sanctions screening result', 'due diligence checklist'], output: 'a due diligence pack reviewed by the third-party risk lead',
    frequency: 'weekly' as const, runners: 40, designers: 2,
    measure: { name: 'days to complete enhanced due diligence', unit: 'days', baseline: 10, target: 3, basis: 'Rounded figure from the workshop, to be confirmed' },
    budget_owner_role: 'Chief Procurement Officer',
    tests: { suits_cowork: 'met' as const, has_number: 'likely' as const, has_budget_owner: 'likely' as const, designed_by_few_run_by_many: 'met' as const },
  };
}

/** A solution brief that lists the skills the way the Cowork brief writer does, and an MCP specification, as one evidence batch. */
export async function evidenceBatch(skills = ['supplier-due-diligence-pack', 'screening-gap-checker']) {
  const spec = { name: 'supplier-records', description: 'Synthetic supplier master records and screening results', tools: [{ name: 'search_suppliers' }, { name: 'get_screening_result' }] };
  return [
    { file: b64(await docx(`The skills. ${skills.join(', ')}. Why this is a Cowork task: it gathers several sources and a person reviews the result.`)), file_name: 'Solution Brief.docx', kind: 'solution_brief', classification: 'general' },
    { file: b64(JSON.stringify(spec)), file_name: 'supplier-records.mcp.json', kind: 'mcp_specification', classification: 'non_business', description: 'Synthetic MCP server specification' },
  ];
}

const finished = (what: string, j: { status: string; error?: unknown }) => {
  if (j.status !== 'succeeded') throw new Error(`${what} did not succeed: ${JSON.stringify(j.error)}`);
};

/** What buildPack made for one account: its process and workshop, the deck, plugin and demo server, and the account's identifiers. */
export type Pack = {
  processId: string; workshopId: string; deck: any; plugin: any; server: any;
  /** The identifiers a file to share must never carry. */
  tpid: number; opportunity: string; hubId: string;
};

/** Everything a person does for one account: a process and workshop, evidence, analysis, skills, a demo server, a pre-read and a plugin for the organisation's tenant. `between` runs after the skills and servers exist and before the pre-read and plugin are made. */
export async function buildPack(token: string, o: { customer: string; tpid: number; opportunity: string; process?: string; skills?: string[]; between?: (workshopId: string) => Promise<void> }): Promise<Pack> {
  const hubId = `hub-${o.tpid}`;
  const proc = await ok(token, 'create_customer_process', {
    customer_name: o.customer, process_name: o.process ?? 'Supplier onboarding and enhanced due diligence', industry: 'Banking',
    account: { tpid: o.tpid, msx_opportunity_numbers: [o.opportunity], engagement_hub_id: hubId, segment: 'enterprise' },
  });
  const ws = await ok(token, 'create_workshop', { process_id: proc.process_id, title: 'Supplier due diligence: Cowork working session', stage: 'pre_workshop', task_canvases: [canvas()] });
  await ok(token, 'add_evidence', { workshop_id: ws.workshop_id, items: await evidenceBatch(o.skills) });
  finished('analysis', await job(token, 'analyse_workshop', { workshop_id: ws.workshop_id, depth: 'full' }));
  finished('forge', await job(token, 'forge_skills', { workshop_id: ws.workshop_id }));
  const built = await job(token, 'build_mcp_servers', { workshop_id: ws.workshop_id, hosting: 'demo', hosting_days: 30 });
  finished('server build', built);
  await o.between?.(ws.workshop_id);
  const deck = await job(token, 'create_presentation', { workshop_id: ws.workshop_id, style: 'customer_pre_read', variant: 'customer' });
  finished('deck', deck);
  const plugin = await job(token, 'export_cowork_plugin', { workshop_id: ws.workshop_id, audience: 'customer', include_task_finder: true, version: '1.0.0' });
  finished('plugin', plugin);
  return { processId: proc.process_id, workshopId: ws.workshop_id, deck: deck.result, plugin: plugin.result, server: built.result.built[0], tpid: o.tpid, opportunity: o.opportunity, hubId };
}

/** The Studio's own user record for a test person (the same oid as the token's), for reading what is stored in their space. */
export async function userOf(oid: string) {
  const { partitionOf } = await import('../identity/session');
  const ownerKey = `${TENANT}:${oid}`.toLowerCase();
  return { ownerKey, partition: partitionOf(ownerKey), name: oid, email: `${oid}@contoso.com`, local: false };
}

/** Changes the first forged skill of a person's workshop as it is stored (a person editing it in the Studio would do the same). */
export async function editFirstSkill(oid: string, workshopId: string, change: (files: { path: string; body: string }[]) => { path: string; body: string }[]): Promise<void> {
  const [{ getWorkshop, keys }, { getJson, putJson }] = await Promise.all([import('../data'), import('../store')]);
  const user = await userOf(oid);
  const ref = (await getWorkshop(user, workshopId)).skills[0];
  const key = keys.skillVersion(user, workshopId, ref.id, ref.version);
  const version = await getJson<{ files: { path: string; body: string }[] }>(key);
  if (!version) throw new Error('The skill version was not stored.');
  await putJson(key, { ...version, files: change(version.files) });
}

/**
 * An artifact's file as a client that cannot follow the download link receives it: inside the answer, or in parts that it joins, each
 * part a ZIP holding it (contract 2.10.0). Each part and the whole are checked against their sha256.
 */
export async function artifactFile(token: string, artifactId: string): Promise<Buffer> {
  const got = await call(token, 'get_artifact', { artifact_id: artifactId });
  if (got.isError) throw new Error(`get_artifact failed: ${JSON.stringify(got.structuredContent)}`);
  const { artifact, inline, parts } = got.structuredContent as { artifact: { sha256: string }; inline: boolean; parts?: { part: number; sha256: string }[] };
  const blobOf = (answer: ToolAnswer) => Buffer.from(answer.content.find((c) => c.type === 'resource').resource.blob, 'base64');
  const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
  const file = inline ? blobOf(got) : Buffer.concat(await Promise.all((parts ?? []).map(async (p) => {
    const piece = await unzipOne(blobOf(await call(token, 'get_artifact', { artifact_id: artifactId, part: p.part })));
    if (sha(piece) !== p.sha256) throw new Error(`Part ${p.part} does not match its sha256.`);
    return piece;
  })));
  if (sha(file) !== artifact.sha256) throw new Error('The file does not match its sha256.');
  return file;
}

/** The one file a part's ZIP holds. */
export async function unzipOne(zip: Buffer): Promise<Buffer> {
  const files = Object.values((await JSZip.loadAsync(zip)).files).filter((f) => !f.dir);
  if (files.length !== 1) throw new Error(`A part should be a ZIP holding one file, not ${files.length}.`);
  return files[0]!.async('nodebuffer');
}

/** The text of an artifact's file as a client would read it (an embedded resource), for scans. */
export async function artifactZip(token: string, artifactId: string): Promise<JSZip> {
  return JSZip.loadAsync(await artifactFile(token, artifactId));
}

/** All the text of a ZIP's text files, for scans. */
export async function zipTexts(zip: JSZip): Promise<string> {
  const parts: string[] = [];
  for (const [name, file] of Object.entries(zip.files)) if (!file.dir && /\.(md|json|txt|ya?ml|csv|xml|py)$/i.test(name)) parts.push(await file.async('string'));
  return parts.join('\n');
}
