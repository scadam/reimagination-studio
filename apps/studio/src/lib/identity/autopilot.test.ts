import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAdmin } from '../analytics';
import { keys as storeKeys } from '../data';
import { AgentNotPaired, authenticate } from '../studio-mcp/auth';
import { isCurator } from '../studio-mcp/config';
import { TENANT, mint, newKeys, prepareEnvironment, serveJwks } from '../studio-mcp/testing';
import { agentMayCall, pairingOf, pairingStatus, redeemPairing, revokePairing, startPairing } from './autopilot';
import { partitionOf, runsAs, type User } from './session';

// The Autopilot's sign-in name is listed as a service owner and a curator: a typed name must never give it a role.
prepareEnvironment({ STUDIO_ADMINS: 'autopilot-olive@contoso.com', STUDIO_CURATORS: 'autopilot-olive@contoso.com' });
const keys = newKeys();
const AGENT_APP = 'aaaaaaaa-0000-4000-8000-000000000001';

const person = (oid: string): User => {
  const ownerKey = `${TENANT}:${oid}`;
  return { ownerKey, partition: partitionOf(ownerKey), name: 'Olive Owner', email: `${oid}@contoso.com`, upn: `${oid}@contoso.com`, local: false };
};
/** An Autopilot's token as its own user account gets it (Entra Agent ID): the agent identity acts, the agent's user account is the subject. */
const agentToken = (oid: string, over: Record<string, unknown> = {}) => mint(keys, {
  oid, azp: AGENT_APP, idtyp: 'user', xms_act_fct: '11', xms_sub_fct: '13', xms_par_app_azp: 'bbbbbbbb-0000-4000-8000-000000000002',
  name: 'Olive’s Autopilot', preferred_username: 'autopilot-olive@contoso.com', email: undefined, xms_edov: undefined, ...over,
});
const bearer = (token: string) => `Bearer ${token}`;
const lobby = (token: string) => authenticate(bearer(token), undefined, { pairing: true });
async function pair(owner: User, token: string) {
  return redeemPairing(await lobby(token), (await startPairing(owner)).code);
}

beforeAll(() => serveJwks(keys));
beforeEach(() => { process.env.STUDIO_AUTOPILOT = 'on'; });
afterEach(() => { vi.useRealTimers(); delete process.env.STUDIO_MCP_CLAIMS_LOG; });
afterAll(() => vi.unstubAllGlobals());

describe('pairing an Autopilot with its owner', () => {
  it('takes a code once, and only until it expires', async () => {
    const owner = person('owner-1');
    const agent = await lobby(agentToken('agent-1'));
    expect(agent.user).toMatchObject({ agent: { kind: 'user', appId: AGENT_APP }, email: '' });
    vi.useFakeTimers({ toFake: ['Date'] });
    const stale = await startPairing(owner);
    expect(stale.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    vi.setSystemTime(Date.now() + 11 * 60_000);
    await expect(redeemPairing(agent, stale.code)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    vi.useRealTimers();

    const { code } = await startPairing(owner);
    await expect(redeemPairing(agent, 'not a code')).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(redeemPairing(agent, code.toLowerCase().replace('-', ' '))).resolves.toEqual({ paired: true, owner: 'Olive Owner' });
    await expect(redeemPairing(agent, code)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(redeemPairing(agent, stale.code)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('binds the Autopilot\'s own tenant and object ID to its owner\'s workspace, and nobody else\'s', async () => {
    const owner = person('owner-2');
    await pair(owner, agentToken('agent-2'));
    expect(await pairingOf(`${TENANT}:agent-2`)).toMatchObject({
      owner: { partition: owner.partition, name: 'Olive Owner' }, agent: { key: `${TENANT}:agent-2`, appId: AGENT_APP, kind: 'user' },
    });
    expect(await pairingStatus(owner)).toMatchObject({ enabled: true, paired: { name: 'Olive’s Autopilot', upn: 'autopilot-olive@contoso.com' } });
    // Another agent with the same name and sign-in name is not paired; a second owner's code cannot take a paired Autopilot.
    await expect(authenticate(bearer(agentToken('agent-impostor')))).rejects.toBeInstanceOf(AgentNotPaired);
    await expect(redeemPairing(await lobby(agentToken('agent-2')), (await startPairing(person('owner-3'))).code)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(startPairing(owner)).rejects.toThrow('Your Autopilot is already paired. Unpair it first.');
  });

  it('refuses an Autopilot that is not paired, saying how to pair, and an agent acting for a person', async () => {
    const refused = await authenticate(bearer(agentToken('agent-4'))).catch((error) => error);
    expect(refused).toBeInstanceOf(AgentNotPaired);
    expect(refused).toMatchObject({ status: 403 });
    expect(refused.message).toMatch(/Pair my Autopilot/);
    // The agent identity itself (app-only) needs the Studio's permission as an application role, then a pairing like any Autopilot.
    const app = { idtyp: 'app', xms_sub_fct: '11', scp: undefined, preferred_username: undefined };
    await expect(authenticate(bearer(agentToken('agent-app', { ...app, roles: ['Studio.ReadWrite'] })))).rejects.toBeInstanceOf(AgentNotPaired);
    await expect(authenticate(bearer(agentToken('agent-app', app)))).rejects.toMatchObject({ status: 403, message: 'The token lacks the Studio.ReadWrite permission.' });
    await expect(authenticate(bearer(agentToken('person-1', { xms_sub_fct: undefined })))).rejects.toMatchObject({ status: 403 });
    // An agent's user account is never admitted as a person, even through the Studio's own client.
    await expect(authenticate(bearer(mint(keys, { oid: 'agent-x', xms_sub_fct: '13' })))).rejects.toMatchObject({ status: 403 });
  });

  it('runs a paired Autopilot in its owner\'s workspace as itself, on its owner\'s GitHub Copilot, with no role of its own', async () => {
    const owner = person('owner-5');
    const token = agentToken('agent-5');
    await pair(owner, token);
    const p = await authenticate(bearer(token));
    expect(p.user).toMatchObject({
      partition: owner.partition, name: 'Olive Owner', email: owner.email,
      actor: { partition: partitionOf(`${TENANT}:agent-5`), name: 'Olive’s Autopilot', email: '', agent: { owner: owner.partition } },
    });
    expect(runsAs(p.user).partition).toBe(owner.partition);
    expect(storeKeys.github(p.user)).toBe(`u/${owner.partition}/github.json`);
    expect(storeKeys.settings(p.user)).toBe(`u/${owner.partition}/settings.json`);
    expect(isAdmin(p.user)).toBe(false);
    expect(isCurator(p.user)).toBe(false);
    // In any other workspace it has no connection of its own to borrow.
    expect(runsAs({ ...person('someone-else'), actor: p.user.actor }).partition).toBe(p.user.actor!.partition);
    // The owner still signs in as themselves; once they unpair, the Autopilot's next call is refused.
    const own = (await authenticate(bearer(mint(keys, { oid: 'owner-5' })))).user;
    expect(own.partition).toBe(owner.partition);
    expect(own.actor).toBeUndefined();
    await revokePairing(owner);
    await expect(authenticate(bearer(token))).rejects.toBeInstanceOf(AgentNotPaired);
    expect(await pairingStatus(owner)).toEqual({ enabled: true, paired: null });
  });

  it('lets an Autopilot read and work in the workspace, but not delete, publish, stop servers or write pipeline and CRM records', () => {
    for (const tool of ['get_workshop', 'analyse_workshop', 'create_presentation', 'produce_demo', 'pair_autopilot']) expect(agentMayCall(tool)).toBe(true);
    for (const tool of ['publish_scenario', 'record_outcome', 'set_demo_hosting', 'deliver_artifacts', 'save_studio_setup', 'get_usage_report',
      'inspect_workshops', 'delete_workshop', 'approve_pipeline_proposal', 'record_pipeline_result', '']) expect(agentMayCall(tool)).toBe(false);
  });

  it('switched off, refuses agents as before and pairs nothing', async () => {
    const owner = person('owner-6');
    const token = agentToken('agent-6');
    await pair(owner, token);
    const agent = await lobby(token);
    delete process.env.STUDIO_AUTOPILOT;
    await expect(authenticate(bearer(token))).rejects.toMatchObject({ status: 401, message: 'The calling client is not accepted.' });
    await expect(lobby(token)).rejects.toMatchObject({ status: 401 });
    expect(await pairingStatus(owner)).toEqual({ enabled: false, paired: null });
    await expect(startPairing(owner)).rejects.toThrow('Autopilot is switched off in this Studio.');
    await expect(redeemPairing(agent, 'ABCD-EFGH')).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });
  });

  it('logs claim names and what says which flow issued a token, never names or the token, when asked to', async () => {
    process.env.STUDIO_MCP_CLAIMS_LOG = 'on';
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const token = agentToken('agent-7');
    await authenticate(bearer(token)).catch(() => undefined);
    const line = info.mock.calls.map((call) => call.join(' ')).find((l) => l.includes('token claims')) ?? '';
    info.mockRestore();
    expect(line).toContain('"xms_act_fct":"11"');
    expect(line).toContain('"azp":"aaaaaaaa-0000-4000-8000-000000000001"');
    expect(line).toContain('"preferred_username"');
    expect(line).not.toContain('autopilot-olive@contoso.com');
    expect(line).not.toContain('Olive');
    expect(line).not.toContain(token.split('.')[1]);
  });
});
