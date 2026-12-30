import { lookup, type LookupAddress } from 'node:dns';
import type { IncomingHttpHeaders } from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

/*
 * Calls to addresses that people and models give the Studio (a web page to read, an MCP server to connect), and the reading of what
 * callers send it. Only public addresses are called, so nobody can use the Studio to reach the network it runs in.
 */

const closed = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
  // Azure's own services to what runs in it, at an address that looks public.
  ['168.63.129.16', 32],
] as const) closed.addSubnet(net, bits, 'ipv4');

/** True for any address that is not on the public internet: loopback, private, link-local, shared, test, reserved, and IPv6 that carries an IPv4 address. */
export function privateAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return privateAddress(mapped);
  if (isIP(ip) === 4) return closed.check(ip, 'ipv4');
  if (isIP(ip) !== 6) return true;
  // Public IPv6 is 2000::/3, less the parts set aside for protocols and tunnels (2001::/23, 2002::/16) and for examples (2001:db8::/32, 3fff::/20).
  const [first, second] = ip.split(':', 2).map((group) => parseInt(group || '0', 16));
  return !(first >= 0x2000 && first <= 0x3fff) || first === 0x2002 || (first === 0x2001 && (second < 0x200 || second === 0xdb8)) || (first === 0x3fff && second < 0x1000);
}

/** An address the Studio will not call: not public, or not found. */
export class Unreachable extends Error {
  constructor() { super('That address cannot be reached from the studio.'); }
}

/** DNS lookup that refuses private addresses as the connection is made, so a name cannot be re-pointed after a check. */
const guarded = ((hostname: string, options: { all?: boolean }, callback: (error: Error | null, address: string | LookupAddress[], family?: number) => void) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    const list = (addresses ?? []) as LookupAddress[];
    if (error || !list.length || list.some((a) => privateAddress(a.address))) return callback(new Unreachable(), '', 4);
    if (options?.all) callback(null, list);
    else callback(null, list[0].address, list[0].family);
  });
}) as unknown as typeof lookup;

/** What an address answered. A redirect is handed back like any other answer. */
export type PublicAnswer = { status: number; headers: IncomingHttpHeaders; body: Buffer };

/** One https call to a public address: no redirect is followed, and the answer is dropped past `maxBytes` or `ms`. */
export function callPublic(url: URL, o: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; maxBytes: number; ms: number }): Promise<PublicAnswer> {
  return new Promise((resolve, reject) => {
    // An address written as numbers is connected to without a lookup, so it is checked here.
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (url.protocol !== 'https:' || (isIP(host) && privateAddress(host))) return reject(new Unreachable());
    const request = https.request(url, { method: o.method ?? 'GET', lookup: guarded, headers: { 'accept-encoding': 'identity', ...o.headers } }, (response) => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > o.maxBytes) request.destroy(new Error('The answer is too large.'));
        else chunks.push(chunk);
      });
      response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks) }));
      response.on('error', reject);
    });
    const deadline = setTimeout(() => request.destroy(new Error('It took too long to answer.')), o.ms);
    request.on('error', reject);
    request.on('close', () => clearTimeout(deadline));
    request.end(o.body);
  });
}

/** A request's or response's body as text, read only as far as `maxBytes`: null when there is more, whatever length it declares. */
export async function bodyText(message: Request | Response, maxBytes: number): Promise<string | null> {
  if (Number(message.headers.get('content-length') ?? 0) > maxBytes) return null;
  const reader = message.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > maxBytes) { await reader.cancel().catch(() => undefined); return null; }
    chunks.push(part.value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
