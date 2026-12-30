import { createHash } from 'node:crypto';
import { getWorkshop, newId, readTree } from '../data';
import type { User } from '../identity/session';
import type { PackData } from '../pack/types';
import { getJson, putJson, rewriteJson, store } from '../store';
import { CODES, ToolError } from './errors';
import { libraryReady, scenarioById, updateStats } from './library';
import type { OutcomeInput } from './types';

/*
 * What happened after the Studio's work was used. An outcome is kept in the person's space; when it concerns a workshop made from a library
 * scenario, or the scenario itself, it also moves the scenario's statistics (uses, accounts reached, plugin downloads, accounts using Cowork
 * afterwards), and every outcome adds to a count by workshop kit version, so that the kit's improvement can be seen. Figures and roles only.
 */
const KIT_COUNTS = 'library/kit-outcomes.json';

/**
 * Keeps one outcome in the person's space and counts it by kit version. For a workshop made from a library scenario, or for a scenario
 * itself, it also moves that scenario's statistics; a scenario the library does not hold is refused.
 */
export async function recordOutcome(user: User, input: OutcomeInput): Promise<{ outcome_id: string; recorded_at: string; scenario_stats?: Record<string, number> }> {
  let scenarioId: string | undefined;
  let account: string;
  if (input.workshop_id) {
    const w = await getWorkshop(user, input.workshop_id);
    const process = (await readTree(user)).processes.find((p) => p.id === w.processId);
    account = String(process?.account?.tpid ?? w.context.customer.toLowerCase());
    scenarioId = w.scenario?.id;
  } else {
    // The library may still be preparing after a start: answer NOT_READY in time rather than wait for the whole build.
    await libraryReady();
    if (!(await scenarioById(input.scenario_id!))) throw new ToolError(CODES.NOT_FOUND, `Scenario ${input.scenario_id} was not found.`, 'Find scenarios with find_scenarios.');
    account = `scenario-${createHash('sha256').update(`${input.scenario_id}:${input.date}:${input.event}`).digest('hex').slice(0, 8)}`;
    scenarioId = input.scenario_id;
  }
  const outcome_id = newId('out_');
  const recorded_at = new Date().toISOString();
  await putJson(`u/${user.partition}/mcp/outcomes/${outcome_id}.json`, { outcome_id, recorded_at, ...input, ...(scenarioId ? { scenario_id: scenarioId } : {}) });
  if (input.kit_version) {
    const kit = input.kit_version;
    await rewriteJson<Record<string, Record<string, number>>, void>(KIT_COUNTS, () => ({}), (all) => {
      const counts = (all[kit] ??= {});
      counts[input.event] = (counts[input.event] ?? 0) + 1;
    }).catch((error) => console.warn('[outcomes] kit counts not saved:', (error as Error).message));
  }
  let scenario_stats: Record<string, number> | undefined;
  if (scenarioId) {
    const cowork = input.event === 'pilot_live' || (input.event === 'usage_reported' && (input.metrics?.cowork_users ?? 0) > 0);
    scenario_stats = await updateStats(scenarioId, (s) => {
      s.outcomes += 1;
      if (input.event === 'plugin_downloaded') s.plugin_downloads += 1;
      if (cowork && !s.with_use.includes(account)) s.with_use.push(account);
    });
  }
  return { outcome_id, recorded_at, ...(scenario_stats ? { scenario_stats } : {}) };
}

/** The most recent usage a person recorded for a workshop (record_outcome usage_reported), for its readout; undefined when there is none. */
export async function latestUsage(user: User, workshopId: string): Promise<PackData['reported']> {
  const keys = (await store().list(`u/${user.partition}/mcp/outcomes/`)).slice(0, 400);
  let best: NonNullable<PackData['reported']> | undefined;
  for (const key of keys) {
    const o = await getJson<OutcomeInput & { workshop_id?: string }>(key).catch(() => null);
    if (!o || o.workshop_id !== workshopId || o.event !== 'usage_reported' || !o.metrics) continue;
    if (best && best.date >= o.date) continue;
    const m = o.metrics;
    best = {
      date: o.date,
      ...(m.cowork_users !== undefined ? { cowork_users: m.cowork_users } : {}), ...(m.tasks_per_month !== undefined ? { tasks_per_month: m.tasks_per_month } : {}),
      ...(m.returning_users !== undefined ? { returning_users: m.returning_users } : {}), ...(m.licensed_copilot_users !== undefined ? { licensed_copilot_users: m.licensed_copilot_users } : {}),
    };
  }
  return best;
}
