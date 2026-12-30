import { describe, expect, it } from 'vitest';
import { checkWebUrl } from './analysis/web';
import { open, seal } from './crypto';
import { keys } from './data';
import { partitionOf, type User } from './identity/session';
import { discoverServer, readDemoServer } from './mcp/servers';
import { bodyText, privateAddress } from './net';
import { assertKey } from './store';

const user = (ownerKey: string): User => ({ ownerKey, partition: partitionOf(ownerKey), name: 'Test', email: 'test@contoso.com', local: false });

describe('data isolation', () => {
  it('derives a per-person partition that carries no identifier', () => {
    const a = user('0a1b2c3d-1111-4222-8333-444455556666:oid-a');
    const b = user('0a1b2c3d-1111-4222-8333-444455556666:oid-b');
    expect(a.partition).toMatch(/^[0-9a-f]{32}$/);
    expect(a.partition).not.toBe(b.partition);
    expect(partitionOf(a.ownerKey)).toBe(a.partition);
    expect(keys.workshop(a, 'w_abcdef')).toBe(`u/${a.partition}/w/w_abcdef/workshop.json`);
    expect(keys.tree(a)).not.toContain('oid-a');
  });

  it('refuses storage keys that could escape their folder', () => {
    for (const bad of ['', '../x', 'u/../other', 'u//x', 'u/./x', 'u/x\\y', 'a'.repeat(901), 'u/x?y']) expect(() => assertKey(bad)).toThrow();
    expect(assertKey('u/0123/w/w_abc/workshop.json')).toBe('u/0123/w/w_abc/workshop.json');
  });
});

describe('secrets at rest', () => {
  it('seals with AES-256-GCM: random nonce, and any tampering fails', () => {
    const one = seal('gho_example'), two = seal('gho_example');
    expect(one).not.toBe(two);
    expect(open(one)).toBe('gho_example');
    const [v, iv, tag, body] = one.split('.');
    const flipped = body.slice(0, -2) + (body.endsWith('A') ? 'B' : 'A') + body.slice(-1);
    expect(() => open([v, iv, tag, flipped].join('.'))).toThrow();
    expect(() => open('v2.x.y.z')).toThrow();
  });
});

describe('demo MCP capability URLs', () => {
  it('only looks up well-formed 256-bit tokens', async () => {
    expect(await readDemoServer('short')).toBeNull();
    expect(await readDemoServer('../../u/someone/tree')).toBeNull();
  });

  it('connects only to public https MCP servers', async () => {
    await expect(discoverServer('http://example.com/mcp')).rejects.toThrow(/https/);
    await expect(discoverServer('https://localhost/mcp')).rejects.toThrow(/cannot be reached/);
    await expect(discoverServer('https://127.0.0.1/mcp')).rejects.toThrow(/cannot be reached/);
    await expect(discoverServer('not a url')).rejects.toThrow(/valid/);
  });
});

describe('what callers send', () => {
  it('is read no further than the limit, whatever length it declares', async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({ pull(c) { sent++; c.enqueue(new Uint8Array(1000)); } });
    expect(await bodyText(new Request('https://studio.test/', { method: 'POST', body: endless, duplex: 'half' } as RequestInit), 5000)).toBeNull();
    expect(sent).toBeLessThan(10);
    expect(await bodyText(new Request('https://studio.test/', { method: 'POST', body: '{"name":"Zoë"}' }), 5000)).toBe('{"name":"Zoë"}');
    expect(await bodyText(new Request('https://studio.test/', { method: 'POST' }), 5000)).toBe('');
  });
});

describe('outcome research reads only public pages', () => {
  it('accepts public https addresses and refuses everything else before any lookup', () => {
    expect(checkWebUrl('https://www.example.com/annual-report.pdf').hostname).toBe('www.example.com');
    for (const bad of ['http://example.com/', 'ftp://example.com/', 'not a url', 'https://localhost/', 'https://intranet/', 'https://printer.local/', 'https://wiki.corp/',
      'https://user:secret@example.com/', 'https://example.com:8443/', 'https://127.0.0.1/', 'https://2130706433/', 'https://20.50.60.70/', 'https://[::1]/', 'https://[2606:4700::1]/', `https://example.com/${'a'.repeat(600)}`]) {
      expect(() => checkWebUrl(bad), bad).toThrow();
    }
  });

  it('treats loopback, private, link-local, mapped and reserved addresses as private', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '198.18.0.1', '224.0.0.1',
      '168.63.129.16', '192.0.0.8', '192.0.2.1', '203.0.113.9', '255.255.255.255', 'not an address',
      '::', '::1', 'fe80::1', 'fe80::1%eth0', 'fc00::1', 'fd12:3456::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:7f00:1', '::7f00:1', '64:ff9b::7f00:1',
      '2002:7f00:1::', '2001::1', '2001:0:7f00:1::1', '2001:db8::1', '3fff::1']) {
      expect(privateAddress(ip), ip).toBe(true);
    }
    for (const ip of ['93.184.216.34', '8.8.8.8', '172.32.0.1', '168.63.129.17', '2606:2800:220:1:248:1893:25c8:1946', '2001:4860:4860::8888', '2a01:111::1']) {
      expect(privateAddress(ip), ip).toBe(false);
    }
  });
});
