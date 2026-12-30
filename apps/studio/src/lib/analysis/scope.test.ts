/** Tests for the staged analysis in demo mode (no model): today first, with where each step comes from, then the new way made from it. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCustomer, createProcess, createWorkshop, getWorkshop, now, updateWorkshop } from '../data';
import { partitionOf, type User } from '../identity/session';
import type { TaskCanvas } from '../model';
import { designStale, stagesDone } from '../stages';
import { analyseWorkshop } from './index';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-scope-'));
process.env.STUDIO_ANALYTICS = 'off';
process.env.STUDIO_DEMO = '1';
delete process.env.STUDIO_STORAGE_ACCOUNT;
for (const marker of ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST']) delete process.env[marker];

const CANVAS: TaskCanvas = {
  title: 'Enhanced due diligence pack for a new supplier', persona_role: 'Third-party risk analyst',
  steps: ['Receive the onboarding request', 'Pull the supplier record and screening results', 'Check the policy checklist', 'Draft the due diligence pack', 'Send for review by the third-party risk lead'],
  sources: ['supplier master record', 'sanctions screening result'], output: 'a due diligence pack reviewed by the third-party risk lead', frequency: 'weekly', runners: 40,
};

describe('today first, then the new way, in demo mode', () => {
  const dana: User = { ownerKey: 'tenant:dana', partition: partitionOf('tenant:dana'), name: 'Dana', email: 'dana@contoso.com', local: false };

  it('draws today with where each step comes from, then makes the new way from its problems without changing them', async () => {
    const c = await createCustomer(dana, 'Contoso Bank');
    const p = await createProcess(dana, c.id, 'Supplier onboarding');
    const { id } = await createWorkshop(dana, p.id, 'Working session');
    await updateWorkshop(dana, id, (x) => {
      x.canvases = [CANVAS];
      x.brief = { objective: '', agenda: [], expect: ['The supplier record and screening results are pulled by hand', 'Suppliers send their documents by fax'], updatedAt: now() };
    });

    await analyseWorkshop(dana, id, () => undefined, { scope: 'today' });
    const today = await getWorkshop(dana, id);
    expect([today.todayAt !== undefined, today.analysedAt, today.toBe, today.suggestions.length]).toEqual([true, undefined, undefined, 0]);
    expect(today.asIs!.nodes[0]).toMatchObject({ source: 'Task canvas "Enhanced due diligence pack for a new supplier"', quote: 'Receive the onboarding request' });
    expect(today.diagnosis!.problems.length).toBeGreaterThan(0);
    expect(today.diagnosis!.problems.every((x) => !x.change)).toBe(true);
    expect(today.verdicts!.map((v) => v.verdict)).toEqual(['yes', 'no']);
    expect(stagesDone(today)).toMatchObject({ today: false, design: false });

    await updateWorkshop(dana, id, (x) => { x.todayConfirmedAt = now(); });
    await analyseWorkshop(dana, id, () => undefined, { scope: 'design' });
    const made = await getWorkshop(dana, id);
    expect(made.diagnosis!.problems.map((x) => [x.id, x.title])).toEqual(today.diagnosis!.problems.map((x) => [x.id, x.title]));
    expect(made.diagnosis!.problems.every((x) => x.change)).toBe(true);
    expect([made.asIs, made.verdicts, made.todayAt]).toEqual([today.asIs, today.verdicts, today.todayAt]);
    expect(made.analysisDepth).toBe('full');
    expect(made.toBe!.nodes.length).toBeGreaterThan(2);
    expect(made.suggestions[0]!.why).toBeTruthy();
    expect(designStale(made)).toBe(false);
    expect(stagesDone(made)).toMatchObject({ today: true, design: true });
  });
});
