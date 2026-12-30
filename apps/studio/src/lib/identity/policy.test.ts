import { expect, it } from 'vitest';
import { accessPolicy, evaluateAccess } from './access';

it('ships a policy that admits nobody until a deployment names its tenant', () => {
  delete process.env.STUDIO_ALLOWED_TENANTS;
  const shipped = accessPolicy();
  expect(shipped).toMatchObject({ tenancy: { shape: 'single-tenant' }, allowed_tenants: [], allowed_email_domains: [], allow_guests: false, break_glass: [] });
  expect(evaluateAccess({ tenantId: '0a1b2c3d-1111-4222-8333-444455556666', objectId: 'oid-1' }, shipped)).toEqual({ allowed: false, reason: 'tenant-not-allowed' });
});
