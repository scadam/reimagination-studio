// Runs the conformance scenarios against a Reimagination Studio MCP endpoint and writes a report to reports/.
//
// Against a Studio you run for development, with the development keys in .dev/ (see README.md):
//   node conformance/run.ts --url http://localhost:3000/api/mcp --dev-tokens
// Against a Studio you deployed for testing, with tokens of your own (scripts/get-token.ts saves one):
//   node conformance/run.ts --url https://<your studio>/api/mcp --token-file .dev/studio-token.txt [--second-token-file ...] [--curator-token-file ...]
// Options: --read-only (no test records), --include-limits, --include-stop, --customer-name, --tpid, --opportunity, --industry,
//          --segment enterprise|smec, --hub-id, --max-poll-seconds (30), --job-timeout-seconds (900), --kit-version
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { McpClient } from './mcp-client.ts';
import { runConformance, type Options } from './scenarios.ts';
import { renderReport, saveReport } from './report.ts';
import { ensureDevKeys } from '../scripts/dev-keys.ts';
import { mintToken } from '../scripts/dev-token.ts';

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(`--${n}`);
const arg = (n: string, d?: string) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
const fileOrEnv = (fileArg: string, env: string) => { const f = arg(fileArg); return f ? readFileSync(f, 'utf8').trim() : process.env[env]; };
/** The tool contract the run checks the endpoint against (contract/tools.json). */
export const contract = JSON.parse(readFileSync(new URL('../contract/tools.json', import.meta.url), 'utf8'));

/** The test organisation the run works on: as given on the command line, else Contoso Bank (conformance), account number 99000001. */
export function defaultAccount() {
  return { customer_name: arg('customer-name', 'Contoso Bank (conformance)')!, tpid: Number(arg('tpid', '99000001')), msx_opportunity_number: arg('opportunity', '7-CONFTEST01'),
    engagement_hub_id: arg('hub-id', 'conformance-engagement-001'), industry: arg('industry', 'Banking')!, segment: (arg('segment', 'enterprise') as 'enterprise' | 'smec') };
}
/** Three smaller test organisations, for the scenario that personalises a library scenario for many accounts (S8). */
export const SMEC = [{ customer_name: 'Northwind Traders (conformance)', tpid: 99000011 }, { customer_name: 'Tailspin Toys (conformance)', tpid: 99000012 },
  { customer_name: 'Wide World Importers (conformance)', tpid: 99000013 }];

async function main() {
  const url = arg('url', process.env.RS_MCP_URL);
  let token = fileOrEnv('token-file', 'RS_MCP_TOKEN');
  let curatorToken = fileOrEnv('curator-token-file', 'RS_MCP_CURATOR_TOKEN');
  let secondToken = fileOrEnv('second-token-file', 'RS_MCP_SECOND_TOKEN');
  if (flag('dev-tokens')) {
    const k = ensureDevKeys();
    const t = (oid: string) => mintToken({ privateKeyPem: k.privateKeyPem, kid: k.kid, clientId: k.client_id, tenantId: k.tenant_id, oid });
    token = t(k.users.seller); curatorToken = t(k.users.curator); secondToken = t(k.users.other);
  }
  if (!url || !token) {
    console.error('Give --url, and --token-file or --dev-tokens (or RS_MCP_URL and RS_MCP_TOKEN).');
    process.exit(2);
  }
  const mk = (tok?: string) => (tok ? new McpClient(url!, tok) : undefined);
  const account = defaultAccount();
  const o: Options = { client: mk(token)!, curator: mk(curatorToken), secondUser: mk(secondToken), readOnly: flag('read-only'),
    includeLimits: flag('include-limits'), includeStop: flag('include-stop'), account, smecAccounts: SMEC,
    maxPollSeconds: Number(arg('max-poll-seconds', '30')), jobTimeoutSeconds: Number(arg('job-timeout-seconds', '900')),
    contract, kitVersion: arg('kit-version', 'workshop-kit@0.2.0')!, log: (s) => console.log(`- ${s}`) };
  console.log(`Running the conformance scenarios against ${url}`);
  const r = await runConformance(o);
  const md = renderReport(r, { endpoint: url, mode: o.readOnly ? 'read only' : 'full (creates test records)', account: `${account.customer_name}, account number ${account.tpid}`, contractTools: contract.tools.map((t: any) => t.name) });
  const saved = saveReport(md, r, new URL('../reports/', import.meta.url));
  console.log('');
  for (const x of r.results) console.log(`${x.id.padEnd(4)} ${x.status.toUpperCase().padEnd(5)} ${x.title}`);
  console.log(`\nReport: ${saved.md.pathname}`);
  process.exit(r.results.some((x) => x.status === 'fail') ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
