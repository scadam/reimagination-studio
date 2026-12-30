// Writes the conformance report: one table by skill, the detail of every check, tool coverage and timings.
import { mkdirSync, writeFileSync } from 'node:fs';
import type { ScenarioResult } from './scenarios.ts';
import type { CallRecord } from './mcp-client.ts';

const ICON: Record<string, string> = { pass: 'Pass', fail: 'FAIL', warn: 'Pass with warnings', skip: 'Skipped' };

/** The report in Markdown: the overall result, a table by scenario, every check, the contract tools not called, and the timings. */
export function renderReport(r: { results: ScenarioResult[]; calls: CallRecord[]; status?: any }, meta: { endpoint: string; mode: string; account: string; contractTools: string[] }) {
  const lines: string[] = [];
  const counts = (s: string) => r.results.filter((x) => x.status === s).length;
  const overall = counts('fail') ? 'Not ready: at least one check failed' : counts('warn') ? 'Ready, with warnings to review' : 'Ready';
  lines.push('# Reimagination Studio connector: conformance run', '');
  lines.push(`Run: ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC  `);
  lines.push(`Endpoint: ${meta.endpoint}  `);
  lines.push(`Studio: server ${r.status?.server_version ?? 'unknown'}, contract ${r.status?.contract_version ?? 'unknown'}  `);
  lines.push(`Mode: ${meta.mode}. Test account: ${meta.account}.  `);
  lines.push(`Result: **${overall}** (${counts('pass')} passed, ${counts('warn')} passed with warnings, ${counts('fail')} failed, ${counts('skip')} skipped).`, '');
  lines.push('| Scenario | Skill | What it proves | Result | Time |', '|---|---|---|---|---|');
  for (const x of r.results) lines.push(`| ${x.id} | ${x.skills.join(', ')} | ${x.title} | ${ICON[x.status]} | ${(x.ms / 1000).toFixed(1)} s |`);
  lines.push('', '## Checks', '');
  for (const x of r.results) {
    lines.push(`### ${x.id}. ${x.title}`, '');
    for (const c of x.checks) lines.push(`- ${c.status === 'pass' ? '[pass]' : c.status === 'fail' ? '[FAIL]' : c.status === 'warn' ? '[warn]' : '[skip]'} ${c.name}${c.detail ? `: ${c.detail}` : ''}`);
    lines.push('');
  }
  const used = new Set(r.calls.map((c) => c.tool));
  const unused = meta.contractTools.filter((t) => !used.has(t));
  lines.push('## Tool coverage', '', `${meta.contractTools.length - unused.length} of ${meta.contractTools.length} contract tools were called.${unused.length ? ' Not called: ' + unused.join(', ') + '.' : ''}`, '');
  const ms = r.calls.map((c) => c.ms).sort((a, b) => a - b);
  const p95 = ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))] : 0;
  const slow = r.calls.filter((c) => c.ms > 10_000);
  lines.push('## Timings', '', `${r.calls.length} tool calls. Slowest ${ms.length ? ms[ms.length - 1] : 0} ms, 95th percentile ${p95} ms. Cowork allows 30 seconds a call and the contract asks for 10.`);
  if (slow.length) lines.push('', 'Calls over 10 seconds: ' + slow.map((c) => `${c.tool} (${c.ms} ms)`).join(', ') + '.');
  lines.push('');
  return lines.join('\n');
}

/** Writes the report and the raw results into the given folder, as Markdown and JSON files named by the time of the run. */
export function saveReport(markdown: string, data: unknown, dir: URL) {
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const md = new URL(`conformance-${stamp}.md`, dir), js = new URL(`conformance-${stamp}.json`, dir);
  writeFileSync(md, markdown);
  writeFileSync(js, JSON.stringify(data, null, 2));
  return { md, js };
}
