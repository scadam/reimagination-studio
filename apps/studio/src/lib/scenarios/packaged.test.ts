import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { scenarioById } from './catalog';
import { packagedAll, packagedArtifact, packagedArtifactId, packagedBytes, packagedForScenario, packagedReference, similarPackaged } from './packaged';

describe('the packaged Cowork skills in the scenario library', () => {
  it('has one for each Cowork scenario, with its four tasks, its prompt, what it gives back and its files as imported', () => {
    const all = packagedAll();
    expect(all).toHaveLength(59);
    expect(new Set(all.map((p) => p.scenario_id)).size).toBe(59);
    for (const p of all) {
      expect(scenarioById(p.scenario_id), p.skill).toBeDefined();
      expect(p.tasks, p.skill).toHaveLength(4);
      expect(p.prompt.length, p.skill).toBeGreaterThan(10);
      expect(p.outputs.length, p.skill).toBeGreaterThan(0);
      expect(p.asks.length, p.skill).toBeGreaterThan(0);
      for (const key of ['skill', 'samples', 'test_output', 'demo'] as const) {
        const bytes = packagedBytes(p.skill, key);
        expect(bytes, `${p.skill} ${key}`).not.toBeNull();
        expect(createHash('sha256').update(bytes!).digest('hex'), `${p.skill} ${key}`).toBe(p.files[key]!.sha256);
      }
      expect(packagedReference(p.skill), p.skill).toContain('## SKILL.md');
    }
  });

  it('serves each file as a library artifact, and nothing else under that name', () => {
    const skill = packagedArtifact(packagedArtifactId('prepare-monthly-pnl-variance', 'skill'))!;
    expect(skill.info).toMatchObject({ kind: 'cowork_skill', file_name: 'prepare-monthly-pnl-variance.zip', mime_type: 'application/zip', bytes: skill.bytes.length });
    expect(skill.bytes.subarray(0, 2).toString('latin1')).toBe('PK');
    expect(packagedArtifact('pk_prepare-monthly-pnl-variance__samples')!.info).toMatchObject({ kind: 'demo_documents', file_name: 'prepare-monthly-pnl-variance - sample files.zip' });
    expect(packagedArtifact('pk_prepare-monthly-pnl-variance__demo')!.info.mime_type).toBe('text/html');
    for (const id of ['pk_prepare-monthly-pnl-variance__other', 'pk_..__skill', 'pk_no-such-skill__skill', 'a_123', 'pk_prepare-monthly-pnl-variance__skill/../x']) {
      expect(packagedArtifact(id), id).toBeNull();
    }
  });

  it('has no packaged skill for a scenario it does not know', () => {
    expect(packagedForScenario('no-such-scenario')).toBeUndefined();
  });

  it('finds the packaged skill a job comes close to, and none for work no packaged skill does', () => {
    expect(similarPackaged('Prepare the monthly P&L variance pack and explain this month against budget')?.skill.skill).toBe('prepare-monthly-pnl-variance');
    expect(similarPackaged('Draft the credit memo and underwriting package for the credit committee')?.skill.skill).toBe('prepare-credit-memo');
    expect(similarPackaged('Summarise my unread email')).toBeUndefined();
    expect(similarPackaged('Prepare the weekly store availability review for the regional director')).toBeUndefined();
  });
});
