import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { repoPath } from '../env';
import { CONTRACT } from './config';
import { checkContract, EXPECTED_TOOLS, type ContractFile, type ContractTool } from './contract-check';
import v1 from './contract/tools.v1.json';
import { ACCOUNT_POSITION } from '../position';
import { offeredTools } from './server';
import { HANDLERS } from './tools';
import { validateArgs } from './validate';

const current = CONTRACT as unknown as ContractFile;
const previous = v1 as unknown as ContractFile;
const clone = (): ContractFile => structuredClone(current);
const tool = (c: ContractFile, name: string): ContractTool => c.tools.find((t) => t.name === name)!;

describe('the contract the endpoint serves', () => {
  it('has the tools of contract 2.20.0, sound for Cowork and compatible with 1.1.0', () => {
    expect(CONTRACT.contract_version).toBe('2.20.0');
    expect(current.tools).toHaveLength(EXPECTED_TOOLS);
    expect(previous.tools).toHaveLength(16);
    expect(checkContract(current, previous)).toEqual([]);
  });

  it('is, file for file, the contract the reference package was generated with', () => {
    const ours = (file: string) => readFileSync(repoPath('apps', 'studio', 'src', 'lib', 'studio-mcp', 'contract', file));
    const theirs = (file: string) => readFileSync(repoPath('docs', 'reference', 'mcp-endpoint', 'contract', file));
    for (const file of ['tools.json', 'tools.v1.json']) expect(ours(file).equals(theirs(file)), `${file} differs from docs/reference/mcp-endpoint/contract/${file}`).toBe(true);
  });

  it('has a handler for every tool, and no handler for anything else', () => {
    expect(Object.keys(HANDLERS).sort()).toEqual(current.tools.map((t) => t.name).sort());
  });

  it('keeps every 1.1.0 tool, with the answers a 1.1.0 caller reads', () => {
    expect(previous.tools.map((t) => t.name).filter((n) => !tool(current, n))).toEqual([]);
    expect(previous.tools.map((t) => t.name)).toEqual(['get_studio_status', 'find_customer_processes', 'create_customer_process', 'create_workshop', 'add_evidence', 'analyse_workshop', 'get_job', 'get_workshop',
      'forge_skills', 'build_mcp_servers', 'create_presentation', 'set_presentation_image', 'export_cowork_plugin', 'list_artifacts', 'get_artifact', 'deliver_artifacts']);
  });
});

describe('the tools offered', () => {
  it('hint that every tool only reads, unless the configuration asks for a confirmation of those that change something', () => {
    expect(offeredTools({ confirm_changes: false }).every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
    const asking = new Map(offeredTools({ confirm_changes: true }).map((t) => [t.name, t.annotations?.readOnlyHint]));
    expect([asking.get('produce_demo'), asking.get('create_workshop'), asking.get('save_studio_setup')]).toEqual([false, false, false]);
    expect([asking.get('get_workshop'), asking.get('find_scenarios'), asking.get('get_job')]).toEqual([true, true, true]);
    // The contract itself, which every request shares, is left as it is.
    expect(CONTRACT.tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });

  it('leave out what only a Studio with account positions can do', () => {
    expect(offeredTools({ confirm_changes: false }).some((t) => t.name === 'set_account_position')).toBe(ACCOUNT_POSITION);
  });
});

describe('the rules that check the contract', () => {
  const problems = (change: (c: ContractFile) => void) => { const c = clone(); change(c); return checkContract(c, previous); };

  it.each<[string, (c: ContractFile) => void, RegExp]>([
    ['a tool listed twice', (c) => { c.tools[1].name = c.tools[0].name; }, /listed twice/],
    ['a tool too few', (c) => { c.tools.pop(); }, /lists 55 tools/],
    ['a name that is not snake_case', (c) => { tool(c, 'get_job').name = 'getJob'; }, /getJob: the name is not snake_case/],
    ['a description over 1,024 characters', (c) => { tool(c, 'get_job').description = 'x'.repeat(1025); }, /get_job: the description is 1025/],
    ['a hint that is not a boolean', (c) => { tool(c, 'get_job').annotations!.readOnlyHint = 'yes'; }, /get_job: readOnlyHint and destructiveHint must be booleans/],
    ['a tool Cowork would stop to confirm', (c) => { tool(c, 'produce_demo').annotations!.readOnlyHint = false; }, /produce_demo: every tool must be read-only and not destructive/],
    ['a destructive tool', (c) => { tool(c, 'set_demo_hosting').annotations!.destructiveHint = true; }, /set_demo_hosting: every tool must be read-only and not destructive/],
    ['a $ref', (c) => { (tool(c, 'get_job').inputSchema.properties!.job_id as Record<string, unknown>).$ref = '#/defs/x'; }, /uses \$ref/],
    ['a file parameter nested too deep', (c) => {
      tool(c, 'get_job').inputSchema.properties!.a = { type: 'object', properties: { b: { type: 'array', items: { type: 'object', properties: { c: { type: 'object', properties: { file: { type: 'string', contentEncoding: 'base64' } } } } } } } };
    }, /get_job\.a\.b\[\]\.c\.file: a file parameter is nested too deep/],
    ['a schema nested too deep', (c) => {
      let s: Record<string, unknown> = { type: 'string' };
      for (let i = 0; i < 7; i++) s = { type: 'object', properties: { x: s } };
      tool(c, 'get_job').inputSchema.properties!.deep = s;
    }, /nested deeper than 6 levels/],
    ['a 1.1.0 tool removed', (c) => { c.tools = c.tools.filter((t) => t.name !== 'get_job'); c.tools.push({ ...tool(clone(), 'list_jobs'), name: 'extra_tool' }); }, /get_job: a 1.1.0 tool is missing/],
    ['a newly required input', (c) => { tool(c, 'get_workshop').inputSchema.required = ['workshop_id', 'include']; }, /get_workshop: include is newly required/],
    ['a 1.1.0 input removed', (c) => { delete tool(c, 'create_workshop').inputSchema.properties!.title; }, /create_workshop\.title: a 1.1.0 input was removed/],
    ['a 1.1.0 enum value removed', (c) => { (tool(c, 'add_evidence').inputSchema.properties!.items as { items: { properties: { kind: { enum: string[] } } } }).items.properties.kind.enum = ['other']; }, /add_evidence\.items\[\]\.kind: a 1.1.0 value was removed from the enum/],
    ['changed annotations', (c) => { tool(c, 'get_job').annotations!.idempotentHint = false; }, /get_job: the annotations changed from 1.1.0/],
  ])('refuses %s', (_what, change, expected) => {
    expect(problems(change).join('\n')).toMatch(expected);
  });

  it('allows what 1.1.0 callers can live with: new optional inputs and more enum values', () => {
    expect(problems((c) => {
      tool(c, 'get_job').inputSchema.properties!.verbose = { type: 'boolean' };
      const kind = (tool(c, 'add_evidence').inputSchema.properties!.items as { items: { properties: { kind: { enum: string[] } } } }).items.properties.kind;
      kind.enum = [...kind.enum, 'recording'];
    })).toEqual([]);
  });
});

/** The smallest arguments a tool accepts: its required inputs, each as simple as its schema allows. */
function minimal(schema: Record<string, any>): unknown {
  const patterns: Record<string, string> = {
    '^\\d{4}-\\d{2}-\\d{2}$': '2026-10-29', '^7-[A-Z0-9]{10}$': '7-ABCDEFGHIJ', '^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$': 'OPP-01234', '^RS-[A-Z2-7]{6}$': 'RS-ABCDEF', '^\\d+\\.\\d+\\.\\d+$': '1.0.0',
    '^[a-z0-9]+(-[a-z0-9]+)*$': 'monthly-p-and-l-variance-commentary', '^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$': 'Rubik-Bold.ttf', '^[A-Za-z0-9][A-Za-z0-9._/-]{0,160}$': 'board-and-committee-papers/poster.png',
  };
  switch (schema.type) {
    case 'object': return Object.fromEntries((schema.required ?? []).map((k: string) => [k, minimal(schema.properties[k])]));
    case 'array': return Array.from({ length: schema.minItems ?? 0 }, () => minimal(schema.items));
    case 'integer': case 'number': return schema.minimum ?? 1;
    case 'boolean': return true;
    default: {
      if (schema.enum) return schema.enum[0];
      if (schema.pattern) { if (!patterns[schema.pattern]) throw new Error(`Teach the test a sample for ${schema.pattern}.`); return patterns[schema.pattern]; }
      if (schema.format === 'uuid') return '3f2b8c1e-0123-4567-8901-234567890123';
      if (schema.format === 'date-time') return '2026-10-29T09:00:00Z';
      return schema.contentEncoding === 'base64' ? Buffer.from('x').toString('base64') : 'x';
    }
  }
}

describe('the argument check, against every tool of the contract', () => {
  it.each(CONTRACT.tools.map((t) => [t.name, t] as const))('%s: accepts what its schema requires, and refuses an unlisted argument and a missing one', (_name, t) => {
    const args = minimal(t.inputSchema) as Record<string, unknown>;
    expect(validateArgs(t.inputSchema as never, args)).toEqual([]);
    expect(validateArgs(t.inputSchema as never, { ...args, not_in_the_contract: 1 })).toEqual(['not_in_the_contract: is not allowed']);
    const required = (t.inputSchema.required ?? []) as string[];
    for (const key of required) {
      const { [key]: _removed, ...rest } = args;
      expect(validateArgs(t.inputSchema as never, rest), `${t.name} without ${key}`).toEqual([`${key}: is required`]);
    }
  });

  it('describes every tool for a model: a clear purpose, and for a job tool how to follow it', () => {
    for (const t of current.tools) {
      expect(t.description.length, t.name).toBeGreaterThan(60);
      expect(t.annotations?.title, t.name).toEqual(expect.any(String));
    }
    for (const name of ['analyse_workshop', 'forge_skills', 'build_mcp_servers', 'create_presentation', 'export_cowork_plugin', 'personalise_scenario', 'review_case', 'produce_demo', 'adjust_case', 'build_customer_demo']) {
      expect(tool(current, name).description, name).toMatch(/get_job/);
    }
  });
});
