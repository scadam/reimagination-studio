/**
 * Checks the Cowork connector's tool contract without starting the Studio: `npm run check:mcp`.
 * The copy the endpoint serves must be the one docs/reference/mcp-endpoint was generated with, valid for Cowork, and compatible with
 * 1.1.0. Run it after copying a new contract in; `npm test` applies the same rules.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { checkContract, type ContractFile } from '../src/lib/studio-mcp/contract-check';

const root = path.resolve(import.meta.dirname, '..', '..', '..');
const ours = (file: string) => path.join(root, 'apps', 'studio', 'src', 'lib', 'studio-mcp', 'contract', file);
const reference = (file: string) => path.join(root, 'docs', 'reference', 'mcp-endpoint', 'contract', file);
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as ContractFile;

const current = read(ours('tools.json'));
const problems = checkContract(current, read(ours('tools.v1.json')));
for (const file of ['tools.json', 'tools.v1.json']) {
  if (!readFileSync(ours(file)).equals(readFileSync(reference(file)))) problems.push(`${file} differs from docs/reference/mcp-endpoint/contract/${file}: copy it again.`);
}

if (problems.length) {
  console.error(`The MCP contract has ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`MCP contract ${current.contract_version}: ${current.tools.length} tools, valid for Cowork, compatible with 1.1.0, and equal to the reference copy.`);
