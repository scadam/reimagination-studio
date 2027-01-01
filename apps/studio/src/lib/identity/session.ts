import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { isDeployed, isLocal } from '../env';
import { accessPolicy, evaluateAccess } from './access';
import { addressOf, parsePrincipal, PRINCIPAL_HEADER } from './claims';
import type { Person } from './people';

/**
 * Who a request works as: the signed-in person, or a colleague's workspace with the service owner who opened it as the actor, or an
 * owner's workspace with their paired Autopilot as the actor.
 */
export type User = {
  /** `${tenantId}:${objectId}` from the verified sign-in. */
  ownerKey: string;
  /** Storage partition: a hash, so no identifier appears in blob names. */
  partition: string;
  name: string;
  /** The email their tenant has verified, else the sign-in name (addressOf). */
  email: string;
  /** The sign-in name (UPN), for display and the service-owner check only. */
  upn?: string;
  local: boolean;
  /**
   * Set when a service owner works in this person's workspace: the signed-in service owner. The workspace (organisations,
   * workshops, evidence, artifacts) is this person's; the GitHub Copilot connection that runs the models, the settings,
   * the roles and the usage log follow the actor. A paired Autopilot is an actor too, but runs on its owner's connection
   * and settings (runsAs).
   */
  actor?: User;
  /**
   * Set on an Autopilot, an agent signed in with its own Entra identity. It is never a person: it has no email, sign-in name
   * or role of its own, so no list of names can make it a service owner or a curator.
   */
  agent?: AgentIdentity;
};

/** What the Studio knows of an Autopilot: how its token was issued, its agent identity's application ID, its sign-in name (for display) and, once paired, its owner's partition. */
export type AgentIdentity = { kind: 'user' | 'app'; appId: string; upn?: string; owner?: string };

/** The signed-in person behind a request: the service owner when they work in someone else's workspace. */
export const actorOf = (user: User): User => user.actor ?? user;

/**
 * Whose GitHub Copilot connection and settings run a request's models: the actor's. A paired Autopilot in its owner's workspace runs on
 * its owner's, as the owner agreed when pairing it; anywhere else it has none.
 */
export function runsAs(user: User): User {
  const me = actorOf(user);
  return me.agent?.owner && me.agent.owner === user.partition ? { ...user, actor: undefined } : me;
}

/**
 * Someone's workspace as another works in it: the person's partition, with the one at work as the actor (a service owner in a
 * colleague's workspace, or a paired Autopilot in its owner's).
 */
export function workspaceUser(person: Pick<Person, 'partition' | 'name' | 'email' | 'upn'>, actor: User): User {
  const me = actorOf(actor);
  return {
    ownerKey: `partition:${person.partition}`, partition: person.partition, name: person.name || person.email || 'Unnamed workspace', email: person.email,
    ...(person.upn ? { upn: person.upn } : {}), local: me.local, actor: me,
  };
}

/** A refused request: 401 when there is no sign-in, 403 when the sign-in is not admitted, with the reason. */
export class AccessError extends Error {
  constructor(readonly status: 401 | 403, readonly reason: string) {
    super(status === 401 ? 'Sign-in required.' : 'Access refused.');
  }
}

/** The storage partition of an owner key: 32 hex characters of a SHA-256 hash, so no identifier appears in blob names. */
export const partitionOf = (ownerKey: string) => createHash('sha256').update(`studio-v2:${ownerKey}`).digest('hex').slice(0, 32);

const LOCAL_USER: User = {
  ownerKey: 'local:developer', partition: partitionOf('local:developer'), name: 'Local developer', email: 'developer@localhost', local: true,
};

/**
 * The person behind a request, from the principal header the front door verified, if the access policy admits them; locally, the local
 * developer. Throws AccessError: 401 when not deployed behind the front door or with no identity, 403 when not admitted.
 */
export function userFromHeaders(h: { get(name: string): string | null }): User {
  if (isLocal()) return LOCAL_USER;
  if (!isDeployed()) throw new AccessError(401, 'no-front-door');
  const claims = parsePrincipal(h.get(PRINCIPAL_HEADER));
  const decision = evaluateAccess(claims, accessPolicy());
  if (!decision.allowed) throw new AccessError(claims ? 403 : 401, decision.reason);
  const ownerKey = `${claims!.tenantId!.toLowerCase()}:${claims!.objectId!.toLowerCase()}`;
  return {
    ownerKey,
    partition: partitionOf(ownerKey),
    name: claims!.name ?? claims!.preferredUsername ?? claims!.email ?? 'Signed in',
    email: addressOf(claims!),
    upn: claims!.preferredUsername?.toLowerCase(),
    local: false,
  };
}

/** The signed-in, admitted user for this request, or an AccessError. */
export async function requireUser(): Promise<User> {
  return userFromHeaders(await headers());
}
