import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { AppView, Brand } from '../mcp/apps';
import { normalizeView } from '../mcp/apps';
import type { Dataset, DemoTool } from '../mcp/types';
import { DECK_NOTES, type Case, type DeckStory, type Diagram, type ServerRef, type SkillRef, type SkillSuggestion, type Summary, type ToolNeed, type Workshop } from '../model';
import { demoDetail } from './details';
import type { ServerDetail } from './slides';

// The Adventure Works sample (fictional data throughout) as the workshop the studio makes from it, for the deck's tests and previews.

type Sample = {
  name: string; notes: string; evidence: { name: string; file: string; note: string }[];
  summary?: Summary; asIs?: Diagram; toBe?: Diagram; case?: Case;
  suggestions: SkillSuggestion[]; toolNeeds: ToolNeed[];
  servers: { needId?: string; name: string; system: string; description: string; tools: DemoTool[]; data: Dataset; brand?: Brand; views?: AppView[] }[];
  skills: { name: string; title: string; target: SkillRef['target']; suggestionId?: string; summary?: string }[];
};

const AT = '2026-10-01T09:00:00.000Z';
const fixture = (file: string) => JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../../../../fixtures/adventure-works', file), 'utf8')) as Sample;

/** The click-and-collect recovery workshop, and the brand and views of its demo servers as the deck reads them. */
export function adventureWorks(): { workshop: Workshop; details: Map<string, ServerDetail> } {
  const s = fixture('recovery.json');
  const details = new Map<string, ServerDetail>();
  const servers: ServerRef[] = s.servers.map((sv, i) => {
    const id = `m_${i + 1}`;
    details.set(id, demoDetail(sv));
    return {
      id, kind: 'demo', name: sv.name, system: sv.system, url: `https://studio.example/mcp/${id}`, toolNames: sv.tools.map((t) => t.name),
      views: (sv.views ?? []).map((v) => { const n = normalizeView(v); return { title: n.title, purpose: n.purpose, tool: n.tools[0] ?? '', ...(n.skill ? { skill: n.skill } : {}), ...(n.moment ? { moment: n.moment } : {}) }; }),
      ...(sv.needId ? { needId: sv.needId } : {}), createdAt: AT,
    };
  });
  const workshop: Workshop = {
    id: 'w_adventure', customerId: 'c_adventure', processId: 'p_recovery', name: s.name, createdAt: AT, updatedAt: AT,
    context: { customer: 'Adventure Works', process: 'Click-and-collect order promise recovery' },
    notes: s.notes,
    evidence: s.evidence.map((e, i) => ({ id: `e_${i + 1}`, name: e.name, size: 1000, type: 'text/markdown', uploadedAt: AT, note: e.note, status: 'read', chars: 1000, images: 0 })),
    analysedAt: AT, summary: s.summary, asIs: s.asIs, toBe: s.toBe, case: s.case,
    suggestions: s.suggestions, toolNeeds: s.toolNeeds, servers,
    skills: s.skills.map((k, i) => ({ id: `k_${i + 1}`, name: k.name, title: k.title, target: k.target, version: 1, updatedAt: AT, ...(k.suggestionId ? { suggestionId: k.suggestionId } : {}) })),
    sample: true,
  };
  return { workshop, details };
}

/** A saved story for the deck, with a marker in each speaker note so a test can tell the notes are there. */
export function adventureStory(w: Workshop): DeckStory {
  return {
    title: 'Keep every click-and-collect promise',
    subtitle: 'Store teams and customers hear about a late order before it is late.',
    problem: 'The effort goes into finding the order, not keeping the promise',
    heard: [
      { headline: 'At-risk orders are found by hand', detail: 'Each morning the team compares stock lines with open orders in two systems.', quote: 'We find out when the customer rings us', source: 'workshop-notes.md' },
      { headline: 'Customers hear too late', detail: 'The message goes out after the promised time has passed.' },
      { headline: 'Rules live in people’s heads', detail: 'Who may substitute, refund or reschedule depends on who is on shift.' },
    ],
    outcome: 'Customers keep their pick-up slot or hear about it early.',
    todayTitle: 'How an at-risk order is found today',
    today: ['Two reports are compared by hand', 'Messages are written one by one', 'Nothing records why a promise slipped'],
    agentTitle: 'How the agent recovers an order promise',
    withAgent: ['The agent finds orders at risk', 'It drafts the message and the options', 'Store staff approve what is sent'],
    skills: w.suggestions.map((g) => ({ name: g.name, summary: `${g.title}: done for the store team.` })),
    demo: [
      { title: 'Find the orders at risk', say: 'Which click-and-collect orders are at risk of missing their slot today?', shows: 'The agent lists the orders and why each is at risk.', skill: w.suggestions[0]?.name },
      { title: 'Choose what to offer', shows: 'A view opens where staff pick the offer for each customer.' },
    ],
    next: [
      { title: 'Connect the real systems', detail: 'Replace the demo servers with the stock and order systems.' },
      { title: 'Pilot in three stores', detail: 'Run the skills on live orders for four weeks, with staff approving every message.' },
      { title: 'Measure the outcome', detail: 'Compare promise-kept rates with the same weeks last year.' },
    ],
    notes: Object.fromEntries(DECK_NOTES.map((k) => [k, `TALKTRACK-${k.toUpperCase()}: say the point for ${k}.`])),
    locale: 'en-GB', basis: 'test', createdAt: AT,
  };
}
