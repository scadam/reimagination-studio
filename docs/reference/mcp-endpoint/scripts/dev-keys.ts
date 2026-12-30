// Creates local development keys for the conformance run. They let a Studio you run for development accept tokens signed on this
// machine (MCP_TEST_JWKS_FILE and MCP_TEST_CONFIG_FILE), so that the connector runs without Entra. A deployed Studio refuses to start with them.
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Where the development keys and their settings are kept: .dev/ in this package, which git ignores. */
export const DEV_DIR = new URL('../.dev/', import.meta.url);
/** The made-up registration the test tokens use: client and tenant ids, the key's id, and the ids of three test users. */
export type DevConfig = { client_id: string; tenant_id: string; kid: string; users: { seller: string; curator: string; other: string } };
/** The development settings with the private key that signs test tokens and the public key set a server checks them against. */
export type DevKeys = DevConfig & { privateKeyPem: string; jwks: { keys: unknown[] } };

/** The development keys, made on first use: an RSA key pair, its public key set and a made-up registration, written to .dev/. */
export function ensureDevKeys(): DevKeys {
  mkdirSync(DEV_DIR, { recursive: true });
  const cfgUrl = new URL('dev.json', DEV_DIR), keyUrl = new URL('dev-key.pem', DEV_DIR), jwksUrl = new URL('jwks.json', DEV_DIR);
  if (!existsSync(cfgUrl) || !existsSync(keyUrl) || !existsSync(jwksUrl)) {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const kid = 'dev-' + randomUUID().slice(0, 8);
    const jwk = { ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' };
    writeFileSync(keyUrl, privateKey.export({ format: 'pem', type: 'pkcs8' }));
    writeFileSync(jwksUrl, JSON.stringify({ keys: [jwk] }, null, 2));
    const cfg: DevConfig = { client_id: randomUUID(), tenant_id: '00000000-0000-4000-8000-00000000de00', kid,
      users: { seller: 'dev-seller-1', curator: 'dev-curator', other: 'dev-seller-2' } };
    writeFileSync(cfgUrl, JSON.stringify(cfg, null, 2));
  }
  const cfg = JSON.parse(readFileSync(cfgUrl, 'utf8')) as DevConfig;
  return { ...cfg, privateKeyPem: readFileSync(keyUrl, 'utf8'), jwks: JSON.parse(readFileSync(jwksUrl, 'utf8')) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const k = ensureDevKeys();
  console.log(`Development keys are in .dev/ (client ${k.client_id}, tenant ${k.tenant_id}). They are for local testing only.`);
}
