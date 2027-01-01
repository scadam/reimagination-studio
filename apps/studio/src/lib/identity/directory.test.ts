import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-directory-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
delete process.env.STUDIO_ANALYTICS;
process.env.STUDIO_ADMINS = 'owner@contoso.com';
process.env.STUDIO_ALLOWED_TENANTS = TENANT;
process.env.STUDIO_MCP_CLIENT_ID = CLIENT;

import { isAdmin, track } from '../analytics';
import { createCustomerProcess, createWorkshop, keys } from '../data';
import { authenticate } from '../studio-mcp/auth';
import { isCurator } from '../studio-mcp/config';
import { CLIENT, mint, newKeys, serveJwks, TENANT } from '../studio-mcp/testing';
import { PRINCIPAL_HEADER } from './claims';
import { actingAs, directory, findPerson, WORKSPACE_COOKIE, workspaceUser } from './directory';
import { notePerson } from './people';
import { actorOf, partitionOf, userFromHeaders, type User } from './session';

const person = (key: string, email: string, name: string): User => ({ ownerKey: `tenant:${key}`, partition: partitionOf(`tenant:${key}`), name, email, upn: email, local: false });
const owner = person('owner', 'owner@contoso.com', 'Olive Owner');
const colleague = person('colleague', 'colleague@contoso.com', 'Colin Colleague');
const other = person('other', 'other@contoso.com', 'Oscar Other');
const cookie = (partition: string) => `theme=light; ${WORKSPACE_COOKIE}=${partition}; other=1`;
const buffer = () => (globalThis as unknown as { __studio_analytics: { buffer: { u: string; a: string; o?: string; e: string }[] } }).__studio_analytics.buffer;

afterAll(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('who is a service owner', () => {
  it('goes by the sign-in name, or an email their tenant has verified, in the browser and from Cowork', async () => {
    const signing = newKeys();
    serveJwks(signing);
    vi.stubEnv('STUDIO_DEPLOYMENT', 'azure');
    const inBrowser = (claims: Record<string, unknown>) => userFromHeaders(new Headers({
      [PRINCIPAL_HEADER]: Buffer.from(JSON.stringify({ claims: Object.entries(claims).map(([typ, val]) => ({ typ, val: String(val) })) })).toString('base64'),
    }));
    const fromCowork = async (claims: Record<string, unknown>) => (await authenticate(`Bearer ${mint(signing, claims)}`)).user;
    const someone = { tid: TENANT, oid: 'someone', preferred_username: 'someone@fabrikam.com', email: 'owner@contoso.com' };
    for (const enter of [inBrowser, fromCowork]) {
      expect(isAdmin(await enter({ ...someone, xms_edov: true }))).toBe(true);
      expect(isAdmin(await enter({ ...someone, email: 'someone@fabrikam.com', preferred_username: 'owner@contoso.com', xms_edov: false }))).toBe(true);
      // Any tenant can write this email on one of its accounts.
      const impostor = await enter({ ...someone, xms_edov: false });
      expect(isAdmin(impostor)).toBe(false);
      expect(impostor.email).toBe('someone@fabrikam.com');
    }
    vi.unstubAllEnvs();
  });
});

describe('the service owners\' directory and workspace switch', () => {
  it('knows everyone who visited, with their workshops for real organisations, and finds them by email, sign-in name or partition', async () => {
    for (const u of [owner, colleague, other]) await notePerson(u);
    const { process } = await createCustomerProcess(colleague, 'Heron Mutual', 'Claims triage');
    await createWorkshop(colleague, process.id, 'Discovery');
    const people = await directory(true);
    const entry = people.find((p) => p.partition === colleague.partition);
    expect(entry).toMatchObject({ name: 'Colin Colleague', email: 'colleague@contoso.com', workshops: 1, customers: 1 });
    expect(people.map((p) => p.name)).toEqual(['Colin Colleague', 'Olive Owner', 'Oscar Other']);
    expect((await findPerson('COLLEAGUE@contoso.com'))?.partition).toBe(colleague.partition);
    expect((await findPerson(colleague.partition))?.name).toBe('Colin Colleague');
    expect(await findPerson('nobody@contoso.com')).toBeUndefined();
  });

  it('opens a colleague\'s workspace for a service owner only, and only one the directory knows', async () => {
    const acting = await actingAs(owner, cookie(colleague.partition));
    expect(acting).toMatchObject({ partition: colleague.partition, name: 'Colin Colleague', actor: { partition: owner.partition } });
    // Anyone else's cookie means nothing; so does a workspace nobody has, or the owner's own.
    expect(await actingAs(other, cookie(colleague.partition))).toBe(other);
    expect(await actingAs(owner, cookie('f'.repeat(32)))).toBe(owner);
    expect(await actingAs(owner, cookie(owner.partition))).toBe(owner);
    expect(await actingAs(owner, `${WORKSPACE_COOKIE}=../../etc`)).toBe(owner);
    expect(await actingAs(owner, null)).toBe(owner);
  });

  it('keeps the owner\'s own connection, settings, roles and usage log while working in the colleague\'s workspace', async () => {
    const acting = workspaceUser(colleague, owner);
    expect(actorOf(acting)).toBe(owner);
    expect(keys.tree(acting)).toBe(`u/${colleague.partition}/tree.json`);
    expect(keys.workshop(acting, 'w_x')).toBe(`u/${colleague.partition}/w/w_x/workshop.json`);
    expect(keys.github(acting)).toBe(`u/${owner.partition}/github.json`);
    expect(keys.settings(acting)).toBe(`u/${owner.partition}/settings.json`);
    expect(isAdmin(acting)).toBe(true);
    expect(isAdmin(workspaceUser(owner, other))).toBe(false);
    expect(isCurator(acting)).toBe(isCurator(owner));
    track(acting, 'run.analyse', { w: 'w_x' });
    expect(buffer().at(-1)).toMatchObject({ u: owner.partition, e: 'owner@contoso.com', a: 'run.analyse', o: colleague.partition });
    track(colleague, 'run.analyse');
    expect(buffer().at(-1)).not.toHaveProperty('o');
  });
});
