/** Tests for lib/destination: where each download goes, and that only a customer's copy ever goes to the customer. */
import { describe, expect, it } from 'vitest';
import { destination, type Output } from './destination';
import type { WorkshopFile } from './model';

const KINDS: WorkshopFile['kind'][] = ['presentation', 'cowork_plugin', 'mcp_package', 'studio_package', 'report', 'video', 'demo_documents', 'cowork_skill'];
const places = (outputs: Extract<Output, string>[]) => outputs.map((o) => destination(o));
const customerCopies = (kinds: WorkshopFile['kind'][]) => kinds.map((kind) => destination({ kind, audience: 'customer' }));

describe('destination', () => {
  it('tells what the seller keeps from what goes into a tenant', () => {
    expect(places(['deck', 'account-briefing', 'studio-plugin', 'workshop-export'])).toEqual(['you', 'you', 'you', 'you']);
    expect(places(['plugin', 'sample-data'])).toEqual(['demo', 'demo']);
    expect(places(['film', 'launchpad', 'app-package'])).toEqual(['customer', 'customer-tenant', 'customer-tenant']);
  });

  it('sends a customer copy Cowork made to the customer, or to their tenant when it goes into one', () => {
    expect(customerCopies(['presentation', 'report', 'video'])).toEqual(['customer', 'customer', 'customer']);
    expect(new Set(customerCopies(['cowork_plugin', 'cowork_skill', 'mcp_package', 'studio_package', 'demo_documents']))).toEqual(new Set(['customer-tenant']));
  });

  it('keeps internal files, and files without an audience, away from the customer', () => {
    for (const kind of KINDS) {
      for (const audience of ['internal', undefined] as const) expect(['you', 'demo'], `${kind} (${audience})`).toContain(destination({ kind, audience }));
    }
    expect(destination({ kind: 'mcp_package', audience: 'internal' })).toBe('demo');
    expect(destination({ kind: 'cowork_plugin' })).toBe('demo');
    expect(destination({ kind: 'presentation', audience: 'internal' })).toBe('you');
  });
});
