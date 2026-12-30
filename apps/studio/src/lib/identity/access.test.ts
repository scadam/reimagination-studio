import { describe, expect, it } from 'vitest';
import { evaluateAccess, withSettings, type AccessPolicy } from './access';
import { parsePrincipal } from './claims';

const TENANT = '0a1b2c3d-1111-4222-8333-444455556666';
const HOME = '0a1b2c3d-7777-4888-8999-000011112222';
const ELSEWHERE = '11111111-1111-1111-1111-111111111111';

/** One organisation's own Studio, as the setup script leaves it: its people, never its guests. */
const single: AccessPolicy = {
  tenancy: { shape: 'single-tenant', home_tenant_id: '' }, allowed_tenants: [{ tenant_id: TENANT, name: 'Contoso' }], allowed_email_domains: [],
  require_verified_email: true, allow_guests: false, break_glass: [],
};
/** A Studio hosted in one tenant for the people of another. */
const hosted: AccessPolicy = {
  ...single, tenancy: { shape: 'multi-tenant', home_tenant_id: HOME }, allowed_email_domains: ['contoso.com'], allow_guests: true,
  break_glass: [{ tenant_id: TENANT, object_id: 'bg-1', who: 'Break glass', expires_at: '2026-12-31' }],
};
const employee = { tenantId: TENANT, objectId: 'oid-1', email: 'someone@contoso.com', emailVerified: true };

const encode = (claims: Array<{ typ: string; val: string }>) => Buffer.from(JSON.stringify({ claims })).toString('base64');

describe('admission', () => {
  it('admits the people of the one tenant, whatever their email, and never its guests', () => {
    expect(evaluateAccess({ tenantId: TENANT, objectId: 'oid-1' }, single)).toEqual({ allowed: true });
    expect(evaluateAccess({ ...employee, guest: true }, single)).toMatchObject({ allowed: false, reason: 'guest-not-allowed' });
    expect(evaluateAccess({ ...employee, guest: true }, { ...single, allow_guests: true })).toEqual({ allowed: true });
    expect(evaluateAccess({ ...employee, tenantId: ELSEWHERE }, single)).toMatchObject({ reason: 'tenant-not-allowed' });
  });

  it('admits a verified address of a listed domain where domains are listed', () => {
    expect(evaluateAccess(employee, hosted)).toEqual({ allowed: true });
    expect(evaluateAccess({ ...employee, email: 'Someone@Contoso.com' }, hosted)).toEqual({ allowed: true });
  });

  it('fails closed on anything missing or unexpected', () => {
    expect(evaluateAccess(null, hosted)).toMatchObject({ allowed: false, reason: 'no-identity' });
    expect(evaluateAccess({ ...employee, tenantId: undefined }, hosted)).toMatchObject({ reason: 'tenant-claim-missing' });
    expect(evaluateAccess({ ...employee, objectId: undefined }, hosted)).toMatchObject({ reason: 'subject-claim-missing' });
    expect(evaluateAccess({ ...employee, tenantId: HOME }, hosted)).toMatchObject({ reason: 'home-tenant-token' });
    expect(evaluateAccess({ ...employee, tenantId: ELSEWHERE }, hosted)).toMatchObject({ reason: 'tenant-not-allowed' });
    expect(evaluateAccess({ ...employee, email: undefined }, hosted)).toMatchObject({ reason: 'email-claim-missing' });
    expect(evaluateAccess({ ...employee, emailVerified: false }, hosted)).toMatchObject({ reason: 'email-not-verified' });
    expect(evaluateAccess({ ...employee, email: 'someone@fabrikam.com' }, hosted)).toMatchObject({ reason: 'domain-not-allowed' });
    expect(evaluateAccess(employee, { ...single, allowed_tenants: [] })).toMatchObject({ reason: 'tenant-not-allowed' });
  });

  it('honours a break-glass exception only until it expires', () => {
    const bg = { tenantId: TENANT, objectId: 'bg-1' };
    expect(evaluateAccess(bg, hosted, new Date('2026-12-31T12:00:00Z'))).toEqual({ allowed: true });
    expect(evaluateAccess(bg, hosted, new Date('2027-01-01T00:00:01Z'))).toMatchObject({ reason: 'break-glass-expired' });
  });

  it('takes the deployment\'s own tenants and domains in place of the file\'s, and leaves the file\'s where there are none', () => {
    const own = withSettings(hosted, { STUDIO_ALLOWED_TENANTS: ` ${ELSEWHERE.toUpperCase()} , ${HOME}`, STUDIO_ALLOWED_EMAIL_DOMAINS: 'Fabrikam.com' });
    expect(own.allowed_tenants.map((t) => t.tenant_id)).toEqual([ELSEWHERE, HOME]);
    expect(own.allowed_email_domains).toEqual(['fabrikam.com']);
    expect(withSettings(hosted, { STUDIO_ALLOWED_TENANTS: ' ' })).toEqual(hosted);
  });
});

describe('the Easy Auth principal header', () => {
  it('reads tenant, object id, email and verification from either claim spelling', () => {
    const claims = parsePrincipal(encode([
      { typ: 'http://schemas.microsoft.com/identity/claims/tenantid', val: TENANT },
      { typ: 'oid', val: 'oid-1' },
      { typ: 'email', val: 'someone@contoso.com' },
      { typ: 'xms_edov', val: 'true' },
      { typ: 'preferred_username', val: 'someone@contoso.com' },
    ]));
    expect(claims).toMatchObject({ tenantId: TENANT, objectId: 'oid-1', email: 'someone@contoso.com', emailVerified: true });
    expect(claims!.guest).toBeUndefined();
  });

  it('tells a guest by acct and, without it, by an identity provider other than the tenant', () => {
    const guest = (...more: Array<{ typ: string; val: string }>) => parsePrincipal(encode([{ typ: 'tid', val: TENANT }, { typ: 'oid', val: 'oid-1' }, ...more]))!.guest;
    expect(guest({ typ: 'acct', val: '1' })).toBe(true);
    expect(guest({ typ: 'acct', val: '0' }, { typ: 'idp', val: `https://sts.windows.net/${ELSEWHERE}/` })).toBeUndefined();
    expect(guest({ typ: 'idp', val: `https://sts.windows.net/${ELSEWHERE}/` })).toBe(true);
    expect(guest({ typ: 'http://schemas.microsoft.com/identity/claims/identityprovider', val: 'live.com' })).toBe(true);
    expect(guest({ typ: 'idp', val: `https://sts.windows.net/${TENANT.toUpperCase()}/` })).toBeUndefined();
  });

  it('rejects malformed, oversized or identity-less headers', () => {
    expect(parsePrincipal(null)).toBeNull();
    expect(parsePrincipal('not base64 json')).toBeNull();
    expect(parsePrincipal(encode([{ typ: 'email', val: 'someone@contoso.com' }]))).toBeNull();
    expect(parsePrincipal('x'.repeat(17 * 1024))).toBeNull();
  });
});
