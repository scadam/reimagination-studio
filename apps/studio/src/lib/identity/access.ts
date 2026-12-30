import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';
import { repoPath } from '../env';
import type { Claims } from './claims';

const Policy = z.object({
  tenancy: z.object({ shape: z.enum(['multi-tenant', 'single-tenant']), home_tenant_id: z.string().default('') }),
  allowed_tenants: z.array(z.object({ tenant_id: z.string(), name: z.string() })).default([]),
  allowed_email_domains: z.array(z.string()).default([]),
  require_verified_email: z.boolean(),
  allow_guests: z.boolean().default(true),
  break_glass: z.array(z.object({
    tenant_id: z.string(), object_id: z.string(), who: z.string(), expires_at: z.string(),
  })).default([]),
});
/**
 * Who is admitted (config/access.yaml): the tenancy, the allowed tenants and email domains (no domains: everyone those tenants sign in),
 * whether the email must be verified, whether a tenant's guests may use the Studio, and break-glass exceptions for named accounts, each
 * with an expiry date.
 */
export type AccessPolicy = z.infer<typeof Policy>;

const listed = (value?: string) => (value ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

/**
 * The policy with a deployment's own settings in place of the file's lists: STUDIO_ALLOWED_TENANTS (tenant IDs) and
 * STUDIO_ALLOWED_EMAIL_DOMAINS, each comma separated. A setting that is not there leaves the file's list as it is.
 */
export function withSettings(policy: AccessPolicy, env: Record<string, string | undefined> = process.env): AccessPolicy {
  const tenants = listed(env.STUDIO_ALLOWED_TENANTS), domains = listed(env.STUDIO_ALLOWED_EMAIL_DOMAINS);
  return {
    ...policy,
    ...(tenants.length ? { allowed_tenants: tenants.map((id) => ({ tenant_id: id, name: id })) } : {}),
    ...(domains.length ? { allowed_email_domains: domains } : {}),
  };
}

let cached: AccessPolicy | undefined;
/** The access policy, read from config/access.yaml and the settings and checked once, then kept; a file that fails the check throws, admitting no one. */
export function accessPolicy(): AccessPolicy {
  return (cached ??= withSettings(Policy.parse(parse(readFileSync(repoPath('config', 'access.yaml'), 'utf8')))));
}

/** The gate's answer: admitted, or refused with the reason (for example tenant-not-allowed or domain-not-allowed). */
export type AccessDecision = { allowed: true } | { allowed: false; reason: string };

/**
 * The gate. Tenant first (asserted by the issuing tenant, not the caller), then, where the policy lists domains, a domain-verified
 * email. The UPN is display text and is never parsed. Fails closed: a policy that lists no tenant admits no one.
 */
export function evaluateAccess(claims: Claims | null, policy: AccessPolicy, now = new Date()): AccessDecision {
  if (!claims) return { allowed: false, reason: 'no-identity' };
  const tenantId = claims.tenantId?.trim().toLowerCase();
  const objectId = claims.objectId?.trim().toLowerCase();
  if (!tenantId) return { allowed: false, reason: 'tenant-claim-missing' };
  if (!objectId) return { allowed: false, reason: 'subject-claim-missing' };
  const tenant = evaluateTenant(tenantId, policy);
  if (!tenant.allowed) return tenant;
  const exception = policy.break_glass.find((e) => e.object_id.toLowerCase() === objectId && e.tenant_id.toLowerCase() === tenantId);
  if (exception) {
    const end = Date.parse(`${exception.expires_at}T23:59:59Z`);
    return Number.isNaN(end) || end < now.getTime() ? { allowed: false, reason: 'break-glass-expired' } : { allowed: true };
  }
  if (!policy.allow_guests && claims.guest) return { allowed: false, reason: 'guest-not-allowed' };
  // Without a list of domains the tenant is the whole control: whoever it signs in is one of its own people.
  if (!policy.allowed_email_domains.length) return { allowed: true };
  const email = claims.email?.trim().toLowerCase();
  if (!email) return { allowed: false, reason: 'email-claim-missing' };
  if (policy.require_verified_email && claims.emailVerified !== true) return { allowed: false, reason: 'email-not-verified' };
  const domain = email.slice(email.lastIndexOf('@') + 1);
  if (!domain || !policy.allowed_email_domains.includes(domain)) return { allowed: false, reason: 'domain-not-allowed' };
  return { allowed: true };
}

/**
 * The tenant part of the gate, alone: never the hosting tenant, and only a tenant the policy allows. An Autopilot's own identity passes
 * this part only; it has no verified email, and its pairing with an admitted owner stands in for the rest.
 */
export function evaluateTenant(tenantId: string | undefined, policy: AccessPolicy): AccessDecision {
  const tid = tenantId?.trim().toLowerCase();
  if (!tid) return { allowed: false, reason: 'tenant-claim-missing' };
  if (policy.tenancy.shape === 'multi-tenant' && tid === policy.tenancy.home_tenant_id.toLowerCase()) {
    return { allowed: false, reason: 'home-tenant-token' };
  }
  if (!policy.allowed_tenants.some((t) => t.tenant_id.toLowerCase() === tid)) {
    return { allowed: false, reason: 'tenant-not-allowed' };
  }
  return { allowed: true };
}
