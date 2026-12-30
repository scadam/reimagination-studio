import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Brand } from '../mcp/apps';
import type { DemoServer } from '../mcp/types';
import { readDemoServer } from '../mcp/servers';
import type { ServerRef, Workshop } from '../model';
import { demoDetail, serverDetails } from './details';

// The store the servers are kept in is not part of this: what is read from it is.
vi.mock('../mcp/servers', () => ({ readDemoServer: vi.fn() }));
const read = vi.mocked(readDemoServer);

const brand: Brand = { name: 'Orbit', primary: '#123456', accent: '#654321', logoText: 'OR' };
const demo = (o: Partial<DemoServer> = {}): DemoServer => ({
  token: 'x'.repeat(43), partition: 'p', workshopId: 'w', name: 'Orbit OMS (demo)', system: 'Orbit', description: '', createdAt: '', expiresAt: '',
  tools: [], seed: {}, data: {}, calls: 0, ...o,
});
const ref = (id: string, o: Partial<ServerRef> = {}): ServerRef => ({ id, kind: 'demo', name: id, url: '', token: `token-${id}`, toolNames: [], createdAt: '', ...o });
const workshopOf = (servers: ServerRef[]) => ({ servers } as Workshop);

describe('the demo servers as the deck shows them', () => {
  beforeEach(() => read.mockReset());

  it('gives a server its brand, or the plain one its name makes, and the blocks of each view', () => {
    const views = [
      { id: 'pick', title: 'Pick orders', purpose: 'collect', skill: 'recover', moment: 'Step 1', tools: ['search_orders'], kind: 'table', blocks: [{ kind: 'picker' }, { kind: 'form', inputs: [] }] },
      { id: 'old', title: 'Old table', tools: ['get_order'], kind: 'table', rows: 'orders', columns: [] },
    ] as unknown as DemoServer['views'];
    const detail = demoDetail(demo({ brand, views }));
    expect(detail.brand).toEqual(brand);
    expect(detail.views?.[0]).toEqual({ id: 'pick', purpose: 'collect', title: 'Pick orders', subtitle: undefined, moment: 'Step 1', skill: 'recover', tools: ['search_orders'], blocks: ['picker', 'form'] });
    // A view saved before blocks existed is read as blocks, with a purpose.
    expect(detail.views?.[1]).toMatchObject({ id: 'old', purpose: 'present', blocks: ['table'] });
    expect(demoDetail(demo()).brand).toMatchObject({ name: 'Orbit OMS', logoText: 'OO' });
    expect(demoDetail(demo()).views).toEqual([]);
  });

  it('reads every demo server of the workshop, by the server’s id, in the order the workshop lists them', async () => {
    read.mockImplementation(async (token) => {
      // The slow one is first; the order does not follow who answers first.
      if (token === 'token-a') await new Promise((r) => setTimeout(r, 20));
      return demo({ name: `Server ${token}`, brand: { ...brand, name: `Brand ${token}` } });
    });
    const details = await serverDetails(workshopOf([ref('a'), ref('b'), ref('c')]));
    expect([...details.keys()]).toEqual(['a', 'b', 'c']);
    expect(details.get('b')?.brand?.name).toBe('Brand token-b');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('leaves out connected servers, servers with no token, servers that are gone and servers that cannot be read', async () => {
    read.mockImplementation(async (token) => {
      if (token === 'token-gone') return null;
      if (token === 'token-broken') throw new Error('storage unavailable');
      return demo({ brand });
    });
    const details = await serverDetails(workshopOf([
      ref('ok'), ref('connected', { kind: 'connected' }), ref('open', { token: undefined }), ref('gone'), ref('broken'),
    ].map((r) => (r.id === 'gone' ? { ...r, token: 'token-gone' } : r.id === 'broken' ? { ...r, token: 'token-broken' } : r))));
    expect([...details.keys()]).toEqual(['ok']);
    expect(read).not.toHaveBeenCalledWith(undefined);
  });

  it('is empty for a workshop with no demo servers', async () => {
    expect((await serverDetails(workshopOf([]))).size).toBe(0);
    expect(read).not.toHaveBeenCalled();
  });
});
