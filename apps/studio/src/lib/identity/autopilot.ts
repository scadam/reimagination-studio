import { createHash, randomInt } from 'node:crypto';
import { getJson, putJson, rewriteJson, store } from '../store';
import { CODES, ToolError } from '../studio-mcp/errors';
import type { Principal } from '../studio-mcp/types';
import { PARTITION } from './people';
import { actorOf, partitionOf, type User } from './session';

/**
 * Autopilot: a person's always-on agent, with an Entra identity of its own, pairs with its owner's workspace. The owner starts
 * pairing in Settings and gets a one-time code; the Autopilot redeems it with its own signed token. From then on its calls work in the
 * owner's workspace, with the Autopilot as the actor. Only a redeemed code makes that link: never a name, a sign-in name or the org chart.
 */
export const autopilotEnabled = () => process.env.STUDIO_AUTOPILOT?.trim().toLowerCase() === 'on';

/** How long a pairing code works, in minutes. */
export const CODE_MINUTES = 10;

/** Eight characters from 31 that cannot be mistaken for each other (no 0, O, 1, I or L): about 40 bits, for one use in ten minutes. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = new RegExp(`^[${ALPHABET}]{8}$`);
const AGENTS = 'autopilot/agents/';
const ownerKey = (partition: string) => `u/${partition}/autopilot.json`;
const agentKey = (partition: string) => `${AGENTS}${partition}.json`;
const codeKey = (hash: string) => `autopilot/codes/${hash}.json`;
const hashOf = (code: string) => createHash('sha256').update(`studio-autopilot:${code}`).digest('hex');

/** The Autopilot paired with a person, as the person's record keeps it: its `tid:oid`, partition, application ID and name, and when the owner agreed. */
export type PairedAgent = { key: string; partition: string; appId: string; kind: 'user' | 'app'; name: string; upn?: string; consentedAt: string; pairedAt: string };
/** The owner as their workspace is shown to their Autopilot. */
type Owner = { name: string; email: string; upn?: string };
/** A person's record (u/<partition>/autopilot.json): who they are, the code waiting to be redeemed (its hash only) and their Autopilot. */
type OwnerRecord = { owner?: Owner; code?: { hash: string; startedAt: string; expiresAt: string }; agent?: PairedAgent };
/** The lookup by agent (autopilot/agents/<agent partition>.json) and by code (autopilot/codes/<hash>.json): whose it is. */
type Pointer = { owner?: string };

const OFF = 'Autopilot is switched off in this Studio.';

/**
 * Starts pairing for the signed-in person (their own, also while a service owner works in a colleague's workspace): a new one-time
 * code, valid for ten minutes, replaces any code not used yet. Asking for it is the person's agreement that their Autopilot works in
 * their workspace on their GitHub Copilot connection. Refused while an Autopilot is paired: unpair it first.
 */
export async function startPairing(user: User): Promise<{ code: string; expiresAt: string; minutes: number }> {
  // Imported when needed: lib/http imports the directory, which imports this module.
  const { BadRequest } = await import('../http');
  if (!autopilotEnabled()) throw new BadRequest(OFF);
  const me = actorOf(user);
  if (me.agent) throw new BadRequest('Access refused.');
  const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  const hash = hashOf(code);
  const startedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + CODE_MINUTES * 60_000).toISOString();
  const previous = await rewriteJson<OwnerRecord, string | undefined>(ownerKey(me.partition), () => ({}), (record) => {
    if (record.agent) throw new BadRequest('Your Autopilot is already paired. Unpair it first.');
    const old = record.code?.hash;
    record.owner = { name: me.name, email: me.email, ...(me.upn ? { upn: me.upn } : {}) };
    record.code = { hash, startedAt, expiresAt };
    return old;
  });
  if (previous) await store().delete(codeKey(previous)).catch(() => undefined);
  await putJson(codeKey(hash), { owner: me.partition } satisfies Pointer);
  return { code: `${code.slice(0, 4)}-${code.slice(4)}`, expiresAt, minutes: CODE_MINUTES };
}

/**
 * For the pair_autopilot tool: an Autopilot signed in with its own token (authenticate with `pairing`) redeems its owner's code, which
 * binds the Autopilot's tenant and object ID to the owner's workspace. The code works once, until it expires. Fails closed with a
 * ToolError: switched off, not an agent, a code that is not valid, used or expired, or an Autopilot already paired with someone else.
 */
export async function redeemPairing(principal: Principal, code: string): Promise<{ paired: true; owner: string }> {
  if (!autopilotEnabled()) throw new ToolError(CODES.FEATURE_DISABLED, OFF, 'Ask the Studio\'s service owners to switch Autopilot on.');
  const me = actorOf(principal.user);
  const agent = me.agent;
  if (!agent) throw new ToolError(CODES.FORBIDDEN, 'Only an Autopilot pairs with a code.', 'People use the Studio as themselves: there is nothing to pair.');
  const invalid = () => new ToolError(CODES.VALIDATION_FAILED, 'That code is not valid, was used already or has expired.', 'Ask your owner for a new code: Settings, Pair my Autopilot.');
  const typed = String(code ?? '').toUpperCase().replace(/[\s-]/g, '');
  if (!CODE.test(typed)) throw invalid();
  const hash = hashOf(typed);
  const index = await getJson<Pointer>(codeKey(hash));
  if (!index?.owner || !PARTITION.test(index.owner)) throw invalid();
  const owner = index.owner;
  const taken = () => new ToolError(CODES.CONFLICT, 'This Autopilot is already paired with another person.', 'That person unpairs it in the Studio\'s Settings first.');
  const current = await getJson<Pointer>(agentKey(me.partition));
  if (current?.owner && current.owner !== owner) throw taken();
  const pairedAt = new Date().toISOString();
  // The owner's record decides, read and written in one step: of two redemptions of one code, only the first finds it.
  const who = await rewriteJson<OwnerRecord, Owner | undefined>(ownerKey(owner), () => { throw invalid(); }, (record) => {
    if (!record.code || record.code.hash !== hash || Date.parse(record.code.expiresAt) <= Date.now()) throw invalid();
    if (record.agent && record.agent.key !== me.ownerKey) throw taken();
    record.agent = {
      key: me.ownerKey, partition: me.partition, appId: agent.appId, kind: agent.kind, name: me.name,
      ...(agent.upn ? { upn: agent.upn } : {}), consentedAt: record.code.startedAt, pairedAt,
    };
    delete record.code;
    return record.owner;
  });
  await store().delete(codeKey(hash)).catch(() => undefined);
  await putJson(agentKey(me.partition), { owner } satisfies Pointer);
  return { paired: true, owner: who?.name || who?.email || '' };
}

/**
 * An Autopilot's pairing by its `tid:oid`, for authenticate(): its owner (partition, name, email) and what the owner's record keeps of
 * it, or null. The lookup by agent and the owner's own record must agree, so a half-done pairing or unpairing refuses rather than admits.
 */
export async function pairingOf(agent: string): Promise<{ owner: Owner & { partition: string }; agent: PairedAgent } | null> {
  const key = agent.toLowerCase();
  const pointer = await getJson<Pointer>(agentKey(partitionOf(key)));
  if (!pointer?.owner || !PARTITION.test(pointer.owner)) return null;
  const record = await getJson<OwnerRecord>(ownerKey(pointer.owner));
  if (!record?.owner || record.agent?.key !== key) return null;
  return { owner: { ...record.owner, partition: pointer.owner }, agent: record.agent };
}

/** Whether Autopilot is on, and the signed-in person's paired Autopilot (its name, sign-in name and when it was paired), for Settings. */
export async function pairingStatus(user: User): Promise<{ enabled: boolean; paired: { name: string; upn?: string; pairedAt: string } | null }> {
  if (!autopilotEnabled()) return { enabled: false, paired: null };
  const agent = (await getJson<OwnerRecord>(ownerKey(actorOf(user).partition)))?.agent;
  return { enabled: true, paired: agent ? { name: agent.name, ...(agent.upn ? { upn: agent.upn } : {}), pairedAt: agent.pairedAt } : null };
}

/** Unpairs the signed-in person's Autopilot, and drops any code not used yet. Its next call is refused. */
export async function revokePairing(user: User): Promise<void> {
  const me = actorOf(user);
  const before = await rewriteJson<OwnerRecord, OwnerRecord>(ownerKey(me.partition), () => ({}), (record) => {
    const was = { ...record };
    delete record.agent;
    delete record.code;
    return was;
  });
  if (before.code) await store().delete(codeKey(before.code.hash)).catch(() => undefined);
  if (before.agent && (await getJson<Pointer>(agentKey(before.agent.partition)))?.owner === me.partition) await store().delete(agentKey(before.agent.partition));
}

/** The partitions of the paired Autopilots, which are not people: the service owners' directory leaves them out. */
export async function agentPartitions(): Promise<Set<string>> {
  return new Set((await store().list(AGENTS)).filter((k) => k.endsWith('.json')).map((k) => k.slice(AGENTS.length, -'.json'.length)));
}

/**
 * The tools an Autopilot may call itself: reading, and working in its owner's workspace. Everything else is refused: deleting or
 * stopping anything, publishing to the scenario library or its statistics, the service owners' tools, the owner's own settings, writing
 * outside the Studio, and pipeline or CRM writes, which need the owner. A tool added later is refused until it is listed here.
 */
const AGENT_TOOLS = new Set([
  'pair_autopilot', 'get_studio_status', 'get_studio_setup', 'show_studio_start', 'get_job', 'list_jobs',
  'find_customer_processes', 'create_customer_process', 'create_workshop', 'get_workshop', 'move_workshop', 'add_evidence', 'analyse_workshop',
  'forge_skills', 'import_skills', 'build_mcp_servers', 'get_demo_hosting', 'create_presentation', 'set_presentation_image',
  'export_cowork_plugin', 'list_artifacts', 'get_artifact', 'find_artifacts', 'review_case', 'adjust_case', 'produce_demo', 'get_demo_design',
  'find_scenarios', 'personalise_scenario', 'browse_cowork_scenarios', 'list_cowork_scenarios', 'get_cowork_scenario', 'get_cowork_media',
  'prepare_cowork_demo', 'set_engagement', 'set_account_position', 'get_question_bank', 'next_questions', 'plan_pilot', 'get_journey', 'record_review',
  'set_goal', 'export_app_package', 'get_pipeline_proposal',
]);

/** Whether an Autopilot may call a tool itself (see AGENT_TOOLS): for the MCP layer to check on every call an agent makes. */
export const agentMayCall = (toolName: string): boolean => AGENT_TOOLS.has(toolName);

/** What the MCP layer answers an Autopilot that calls a tool it may not. */
export const AGENT_REFUSED = 'An Autopilot cannot do this on its own. Ask your owner to do it in Reimagination Studio.';
