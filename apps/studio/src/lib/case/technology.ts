import type { T } from '../i18n/translate';
import { routingNow, type Workshop } from '../model';

/** A system named with what it does ("Stockline (inventory system of record)") is just Stockline on a chip. */
const shortName = (system: string) => system.split(/\s+[–—-]\s+/)[0].replace(/\s*[(:].*$/, '').trim() || system.trim();

const ROUTING = { cowork: 'skills.routing.cowork', autopilot: 'skills.routing.autopilot', cmr: 'skills.routing.cmr', app: 'skills.routing.app' } as const;

/** The chips to show, and how many more there are than fit. */
export type Technology = { chips: string[]; more: number };

/**
 * The technology the solution rests on, as short chips: where its plans run (Cowork, an Autopilot, an app on Copilot Managed Runtime,
 * and Word, Excel or PowerPoint for an Office app skill), Work IQ, the ready-made plugins to turn on, and the systems that need MCP tools.
 * Everything is read from what the analysis already saved; nothing is added.
 */
export function technologyOf(w: Pick<Workshop, 'suggestions' | 'toolNeeds' | 'toBe'>, t: T, max = 6): Technology {
  const all: string[] = [];
  const add = (label?: string) => { const s = label?.trim(); if (s && !all.includes(s)) all.push(s); };
  const skills = w.suggestions;
  for (const routing of ['cowork', 'autopilot', 'cmr', 'app'] as const) {
    if (skills.some((s) => routingNow(s.routing) === routing)) add(t(ROUTING[routing]));
  }
  const workiq = skills.some((s) => s.builtins.length > 0 || s.steps.some((x) => x.uses === 'workiq')) || Boolean(w.toBe?.nodes.some((n) => n.kind === 'workiq'));
  if (workiq) add(t('diagram.kind.workiq'));
  for (const n of w.toBe?.nodes ?? []) if (n.kind === 'connector') add(n.tool);
  for (const need of w.toolNeeds) add(t('case.tech.mcp', { system: shortName(need.system) }));
  return { chips: all.slice(0, max), more: Math.max(0, all.length - max) };
}
