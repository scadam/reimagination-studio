/** Tests for lib/destination: where each download goes, and that only an organisation's copy ever goes to the organisation. */
import { describe, expect, it } from 'vitest';
import { destination, type Output } from './destination';
import type { WorkshopFile } from './model';

const KINDS: WorkshopFile['kind'][] = ['presentation', 'cowork_plugin', 'mcp_package', 'studio_package', 'report', 'video', 'demo_documents', 'cowork_skill'];
const places = (outputs: Extract<Output, string>[]) => outputs.map((o) => destination(o));
const customerCopies = (kinds: WorkshopFile['kind'][]) => kinds.map((kind) => destination({ kind, audience: 'customer' }));

describe('destination', () => {
  it('tells what the user keeps from what goes into a tenant', () => {
    expect(places(['deck', 'account-briefing', 'studio-plugin', 'workshop-export'])).toEqual(['you', 'you', 'you', 'you']);
    expect(places(['plugin', 'sample-data'])).toEqual(['demo', 'demo']);
    expect(places(['film', 'launchpad', 'app-package'])).toEqual(['customer', 'customer-tenant', 'customer-tenant']);
  });

  it('puts a copy to share that Cowork made under To share, or under the tenant when it goes into one', () => {
    expect(customerCopies(['presentation', 'report', 'video'])).toEqual(['customer', 'customer', 'customer']);
    expect(new Set(customerCopies(['cowork_plugin', 'cowork_skill', 'mcp_package', 'studio_package', 'demo_documents']))).toEqual(new Set(['customer-tenant']));
  });

  it('keeps internal files, and files without an audience, away from what is to share', () => {
    for (const kind of KINDS) {
      for (const audience of ['internal', undefined] as const) expect(['you', 'demo'], `${kind} (${audience})`).toContain(destination({ kind, audience }));
    }
    expect(destination({ kind: 'mcp_package', audience: 'internal' })).toBe('demo');
    expect(destination({ kind: 'cowork_plugin' })).toBe('demo');
    expect(destination({ kind: 'presentation', audience: 'internal' })).toBe('you');
  });
});
