import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tool } from '@github/copilot-sdk';
import { readTree } from '../data';
import { partitionOf, type User } from '../identity/session';
import { seedSample } from '../sample';
import { findCash } from './cash';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-cash-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.test';
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

// The model is a stand-in: it records how it was set up and calls the one tool that applies changes.
const runs: { web?: boolean; tools: string[]; system: string }[] = [];
vi.mock('../copilot/run', async (original) => ({
  ...(await original<typeof import('../copilot/run')>()),
  runAgent: async (run: { web?: boolean; tools?: Tool[]; system: string }) => {
    runs.push({ web: run.web, tools: run.tools!.map((t) => t.name), system: run.system });
    await run.tools!.find((t) => t.name === 'apply_changes')!.handler!({ note: 'Added one.', outcomes: [{ name: 'Another outcome', kind: 'kpi', link: 'Do it sooner by watching the deadline' }] }, {} as never);
    return { text: '', turns: 1, model: 'test-model', searches: [], searchUnavailable: false };
  },
}));
vi.mock('./adjust', async (original) => ({ ...(await original<typeof import('./adjust')>()), caseModel: async () => 'test-model' }));

const ann: User = { ownerKey: 'ann', partition: partitionOf('ann'), name: 'Ann', email: 'ann@contoso.com', local: false };
const say = () => undefined;
async function sampleWorkshop(): Promise<string> {
  await seedSample(ann);
  const tree = await readTree(ann);
  return tree.workshops.find((w) => /order recovery/i.test(w.name))!.id;
}

describe('finding the cash', () => {
  beforeEach(() => { runs.length = 0; });

  it('searches the web and reads public pages unless told not to', async () => {
    const id = await sampleWorkshop();
    await findCash(ann, id, say);
    expect(runs).toHaveLength(1);
    expect(runs[0].web).toBe(true);
    expect(runs[0].tools).toEqual(['read_web_page', 'apply_changes']);
    expect(runs[0].system).not.toContain('This run has no web access');
  });

  it('has no web access at all for an analysis run without web research, and says so', async () => {
    const id = await sampleWorkshop();
    await findCash(ann, id, say, { web: false });
    expect(runs).toHaveLength(1);
    expect(runs[0].web).toBe(false);
    expect(runs[0].tools).toEqual(['apply_changes']);
    expect(runs[0].system).toContain('This run has no web access');
    expect(runs[0].system).toContain('is an assumption, with its reasoning');
  });
});
