/** Tests for lib/links: skills and servers stay linked across a re-analysis, never to another job or system; unwired servers are found. */
import { describe, expect, it } from 'vitest';
import { carryNeedIds, carrySuggestionIds, forgedBySuggestion, serverByNeed, unwiredServers, wireInInstruction } from './links';
import type { ServerRef, SkillRef, SkillSuggestion, ToolNeed } from './model';

const suggestion = (id: string, name: string, title: string) => ({ id, name, title, job: '', routing: 'cowork', triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [] }) as unknown as SkillSuggestion;
const skill = (id: string, name: string, title: string, suggestionId?: string, updatedAt = '2026-10-01T00:00:00Z') =>
  ({ id, name, title, target: 'cowork', version: 1, updatedAt, ...(suggestionId ? { suggestionId } : {}) }) as SkillRef;

describe('links between suggestions and forged skills', () => {
  const suggestions = [
    suggestion('s_new1', 'draft-paper', 'Draft a board paper'),
    suggestion('s_new2', 'review-paper', 'Review a paper against the standard'),
    suggestion('s_new3', 'commission-and-route', 'Commission and route'),
  ];

  it('keeps exact links and finds stale ones by name or title', () => {
    const skills = [
      skill('k1', 'draft-paper', 'Paper drafting (Argus)', 's_old1'),
      skill('k2', 'review-paper', 'Paper Review (Argus coaching review)', 's_old2'),
      skill('k3', 'commission-and-route', 'Commission and Route', 's_new3'),
    ];
    const map = forgedBySuggestion(suggestions, skills);
    expect(map.get('s_new1')?.id).toBe('k1');
    expect(map.get('s_new2')?.id).toBe('k2');
    expect(map.get('s_new3')?.id).toBe('k3');
  });

  it('matches by title when names differ, and never links different jobs', () => {
    const map = forgedBySuggestion(suggestions, [skill('k1', 'paper-drafting', 'Paper drafting'), skill('k9', 'triage-inbox', 'Triage the inbox')]);
    expect(map.get('s_new1')?.id).toBe('k1');
    expect(map.get('s_new2')).toBeUndefined();
    expect([...map.values()].some((k) => k.id === 'k9')).toBe(false);
  });

  it('keeps jobs on the same thing apart', () => {
    const pairs: [string, string, string, string][] = [
      ['review-board-paper', 'Review a board paper', 'draft-board-paper', 'Draft a board paper'],
      ['approve-expense-claim', 'Approve an expense claim', 'submit-expense-claim', 'Submit an expense claim'],
      ['pay-supplier-invoice', 'Pay a supplier invoice', 'triage-supplier-invoice', 'Triage a supplier invoice'],
    ];
    for (const [sn, st, kn, kt] of pairs) {
      expect(forgedBySuggestion([suggestion('s', sn, st)], [skill('k', kn, kt, 's_gone')]).size).toBe(0);
      expect(carrySuggestionIds([suggestion('s_next', sn, st)], [suggestion('s_prev', kn, kt)])[0].id).toBe('s_next');
    }
  });

  it('prefers the latest skill when a suggestion was forged twice', () => {
    const map = forgedBySuggestion(suggestions, [
      skill('k1', 'draft-paper', 'Draft', 's_new1', '2026-10-01T00:00:00Z'),
      skill('k2', 'draft-paper', 'Draft', 's_new1', '2026-10-02T00:00:00Z'),
    ]);
    expect(map.get('s_new1')?.id).toBe('k2');
  });

  it('carries suggestion ids across a re-analysis', () => {
    const previous = [suggestion('s_a', 'draft-paper', 'Draft a board paper'), suggestion('s_b', 'review-paper', 'Review a paper')];
    const next = carrySuggestionIds([suggestion('s_x', 'draft-paper', 'Draft the paper'), suggestion('s_y', 'publish-pack', 'Publish the pack')], previous);
    expect(next.map((s) => s.id)).toEqual(['s_a', 's_y']);
  });
});

describe('links between systems and built servers', () => {
  const need = (id: string, system: string, tools: string[]) => ({ id, system, why: '', tools: tools.map((name) => ({ name, description: '', readOnly: true })) }) as ToolNeed;
  const server = (id: string, system: string, toolNames: string[], needId?: string) =>
    ({ id, kind: 'demo', name: `${system} (demo)`, system, url: '', toolNames, createdAt: '', ...(needId ? { needId } : {}) }) as ServerRef;

  it('re-links servers built for an earlier analysis', () => {
    const needs = [need('t_new', 'Diligent Boards', ['get_board_pack', 'submit_paper']), need('t_other', 'Workday', ['get_worker'])];
    const map = serverByNeed(needs, [server('m1', 'Diligent Boards board portal', ['get_board_pack', 'submit_paper', 'list_meetings'], 't_old')]);
    expect(map.get('t_new')?.id).toBe('m1');
    expect(map.get('t_other')).toBeUndefined();
  });

  it('never links different systems that share a tool name or a product family', () => {
    expect(serverByNeed([need('t1', 'Jira Service Management', ['create_ticket', 'add_comment'])], [server('m1', 'ServiceNow', ['create_ticket', 'get_ticket', 'list_tickets'], 't_old')]).size).toBe(0);
    expect(serverByNeed([need('t1', 'Microsoft Dynamics 365 Finance', ['get_invoice', 'post_journal'])], [server('m1', 'Microsoft Dynamics 365 Sales', ['get_opportunity', 'update_opportunity'], 't_old')]).size).toBe(0);
  });

  it('carries need ids across a re-analysis', () => {
    const next = carryNeedIds([need('t_x', 'Diligent Boards', ['submit_paper'])], [need('t_a', 'Diligent Boards (board portal)', ['get_board_pack'])]);
    expect(next[0].id).toBe('t_a');
  });
});

describe('wiring servers into forged skills', () => {
  const s = { ...suggestion('s1', 'recover-orders', 'Recover orders'), tools: ['search_orders', 'get_erp_invoice'] } as SkillSuggestion;
  const k = skill('k1', 'recover-orders', 'Recover orders', 's1');
  const orbit = { id: 'm1', kind: 'demo', name: 'Orbit (demo)', system: 'Orbit', url: '', createdAt: '', toolNames: ['search_orders', 'review_batch'], views: [{ title: 'Approve the batch', purpose: 'review', tool: 'review_batch', skill: 'recover-orders', moment: 'Step 4' }] } as ServerRef;
  const erp = { id: 'm2', kind: 'demo', name: 'ERP (demo)', system: 'Dynamics 365 ERP', url: '', createdAt: '', needId: 't2', toolNames: ['get_erp_invoice'] } as ServerRef;
  const w = { suggestions: [s], skills: [k], toolNeeds: [{ id: 't2', system: 'Dynamics 365 ERP', why: '', tools: [{ name: 'get_erp_invoice', description: '', readOnly: true }] }], servers: [orbit, erp] };

  it('finds servers built after forging and views the skill never opens', () => {
    const list = unwiredServers(w, k, 'Call `search_orders` to find the orders, then read the AP export.');
    expect(list.map((u) => [u.server.id, u.unused, u.views.map((v) => v.tool)]).sort()).toEqual([['m1', false, ['review_batch']], ['m2', true, []]]);
    const text = wireInInstruction(list);
    expect(text).toContain('ERP (demo) now provides `get_erp_invoice`');
    expect(text).toContain('"Approve the batch" (review, Step 4) opened by `review_batch`');
  });

  it('is quiet once the skill calls the tools and opens its views', () => {
    expect(unwiredServers(w, k, 'search_orders then review_batch, and get_erp_invoice')).toEqual([]);
    expect(unwiredServers(w, skill('k9', 'other', 'Other'), '')).toEqual([]);
  });
});
