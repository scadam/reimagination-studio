// Gets a delegated access token for the Studio's API with the device code flow, and saves it for the conformance run.
// Use it against a development registration of the Studio that allows public client flows (Authentication blade:
// "Allow public client flows" = Yes). The token's azp is then the Studio's own client ID, as the endpoint expects.
// Usage: node scripts/get-token.ts --client-id <id> [--tenant <tenant id or organizations>] [--scope api://<id>/Studio.ReadWrite] [--out .dev/studio-token.txt]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const arg = (n: string, d?: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const clientId = arg('client-id');
if (!clientId) { console.error('Give --client-id <the Studio app registration client ID>.'); process.exit(2); }
const tenant = arg('tenant', 'organizations');
const scope = arg('scope', `api://${clientId}/Studio.ReadWrite`) + ' offline_access';
const out = arg('out', '.dev/studio-token.txt')!;
const auth = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0`;

const dc = await (await fetch(`${auth}/devicecode`, { method: 'POST', body: new URLSearchParams({ client_id: clientId, scope }) })).json() as any;
if (!dc.device_code) { console.error('The device code request failed:', dc.error_description ?? dc); process.exit(1); }
console.log(dc.message);
const until = Date.now() + (dc.expires_in ?? 900) * 1000;
let wait = (dc.interval ?? 5) * 1000;
while (Date.now() < until) {
  await new Promise((r) => setTimeout(r, wait));
  const t = await (await fetch(`${auth}/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: clientId, device_code: dc.device_code }) })).json() as any;
  if (t.access_token) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, t.access_token, { mode: 0o600 });
    console.log(`Saved the access token to ${out}. It expires in about ${Math.round((t.expires_in ?? 3600) / 60)} minutes. Do not commit it.`);
    process.exit(0);
  }
  if (t.error === 'slow_down') wait += 5000;
  else if (t.error !== 'authorization_pending') { console.error('Sign-in failed:', t.error_description ?? t.error); process.exit(1); }
}
console.error('The sign-in code expired. Run the command again.');
process.exit(1);
