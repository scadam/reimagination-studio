import type { LaneKind, NodeKind } from '../model';
import { type Facts, reviewerOf } from './facts';
import { isWrite, nounOf, outName, type Plan, type SystemPlan, verbOf } from './plan';
import { clean, fit, upperFirst } from './text';

type LaneOut = { id: string; label: string; kind: LaneKind };
type NodeOut = { id: string; lane: string; kind: NodeKind; label: string; detail?: string; skill?: string; tool?: string };
type EdgeOut = { from: string; to: string; label?: string };
/** A diagram as a scripted run saves it: lanes, boxes and arrows that refer to each other by id. */
export type DiagramOut = { lanes: LaneOut[]; nodes: NodeOut[]; edges: EdgeOut[] };

const REVIEW = /review|approv|sign.?off|check/i;

/** A box label: a short verb phrase, never cut mid-word. */
const short = (text: string, max = 31) => fit(clean(text).replace(/[.]+$/, ''), max);

/** Both pictures are built from lanes, nodes and edges that refer to each other by id. */
function builder() {
  const lanes: LaneOut[] = [];
  const nodes: NodeOut[] = [];
  const edges: EdgeOut[] = [];
  return {
    lanes, nodes, edges,
    lane(id: string, label: string, kind: LaneKind): string {
      if (!lanes.some((l) => l.id === id)) lanes.push({ id, label, kind });
      return id;
    },
    node(lane: string, kind: NodeKind, label: string, extra: Pick<NodeOut, 'detail' | 'skill' | 'tool'> = {}): string {
      const id = `n${nodes.length + 1}`;
      nodes.push({ id, lane, kind, label, ...(extra.detail ? { detail: extra.detail } : {}), ...(extra.skill ? { skill: extra.skill } : {}), ...(extra.tool ? { tool: extra.tool } : {}) });
      return id;
    },
    edge(from: string, to: string, label?: string) { edges.push({ from, to, ...(label ? { label } : {}) }); },
  };
}

/** Today's process: the canvas steps in order (the first three canvases with at least two), else the usual receive, gather, draft, review and submit. */
export function asIsDiagram(f: Facts): DiagramOut {
  const b = builder();
  const canvases = f.canvases.filter((c) => (c.steps ?? []).map(clean).filter(Boolean).length >= 2).slice(0, 3);
  const reviewerLane = (name: string) => b.lane(`v-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`, upperFirst(name), 'role');
  if (!canvases.length) {
    const doer = b.lane('doer', upperFirst(f.persona), 'role');
    const checker = reviewerLane(f.reviewer === 'reviewer' ? 'Reviewer' : f.reviewer);
    const receive = b.node(doer, 'step', `Receive the ${f.item}`);
    const gather = b.node(doer, 'step', 'Gather the information');
    const check = b.node(doer, 'step', 'Check it against the sources');
    const draft = b.node(doer, 'step', `Draft the ${short(f.output, 20)}`);
    const review = b.node(checker, 'step', 'Review the draft');
    const changes = b.node(checker, 'decision', 'Changes needed?');
    const submit = b.node(doer, 'step', `Submit the ${short(f.item, 20)}`);
    b.edge(receive, gather); b.edge(gather, check); b.edge(check, draft); b.edge(draft, review); b.edge(review, changes);
    b.edge(changes, draft, 'yes: returned'); b.edge(changes, submit, 'no');
    return { lanes: b.lanes, nodes: b.nodes, edges: b.edges };
  }
  const cap = Math.floor((16 - 2 * canvases.length) / canvases.length);
  canvases.forEach((c, i) => {
    const doer = b.lane(`r${i + 1}`, upperFirst(clean(c.persona_role)), 'role');
    const steps = (c.steps ?? []).map(clean).filter(Boolean).slice(0, cap);
    const ids: string[] = [];
    let drafting: string | undefined;
    for (const text of steps) {
      const id = b.node(doer, /\?$/.test(text) ? 'decision' : 'step', short(text), { detail: text });
      if (ids.length) b.edge(ids[ids.length - 1]!, id);
      if (!drafting && /draft|write|prepare|assemble|compile|build/i.test(text)) drafting = id;
      ids.push(id);
    }
    if (!ids.length) return;
    if (REVIEW.test(`${c.output ?? ''} ${steps.join(' ')}`)) {
      const reviewer = reviewerOf(c);
      const lane = reviewerLane(reviewer === 'reviewer' ? 'Reviewer' : reviewer);
      const changes = b.node(lane, 'decision', 'Changes needed?');
      const approve = b.node(lane, 'step', `Approve the ${short(f.item, 20)}`);
      b.edge(ids[ids.length - 1]!, changes); b.edge(changes, approve, 'no');
      b.edge(changes, drafting ?? ids[Math.floor(ids.length / 2)]!, 'yes: returned');
    }
  });
  return { lanes: b.lanes, nodes: b.nodes, edges: b.edges };
}

/**
 * The process with the agent: the user, one lane for each skill with the steps it does, Work IQ for Microsoft 365, the systems
 * the tools reach, and the files that come out. Every skill name and tool name is one the analysis also saves.
 */
export function toBeDiagram(plans: Plan[], systems: SystemPlan[]): DiagramOut {
  const b = builder();
  const user = b.lane('user', 'User', 'user');
  const skillLanes = plans.map((p, i) => b.lane(`s${i + 1}`, p.title, 'skill'));
  const workiq = b.lane('workiq', 'Work IQ', 'workiq');
  const known = new Set(systems.flatMap((s) => s.tools.map((t) => t.name)));
  const used = plans.some((p) => p.steps.some((s) => s.uses === 'mcp' && s.tool && known.has(s.tool)));
  const systemLane = used ? b.lane('systems', 'Systems', 'system') : '';
  const files = b.lane('files', 'Files', 'file');
  let loops = 0;
  plans.forEach((p, i) => {
    const lane = skillLanes[i]!;
    const out = outName(p);
    const ask = b.node(user, 'user', short(`Ask for the ${out}`, 48));
    const scope = b.node(lane, 'skill', 'Confirm scope and sources', { skill: p.name });
    b.edge(ask, scope);
    const file = (draft: string) => {
      const doc = b.node(files, 'file', short(`${upperFirst(out)} (Word)`, 40));
      const review = b.node(user, 'user', 'Review and decide');
      b.edge(draft, doc); b.edge(doc, review);
      return { review, doc };
    };
    if (i >= 3) {
      const draft = b.node(lane, 'skill', short(`Draft the ${out}`, 40), { skill: p.name });
      b.edge(scope, draft);
      file(draft);
      return;
    }
    const find = b.node(workiq, 'workiq', 'Find and read the sources', { skill: p.name, tool: p.steps.find((s) => s.uses === 'workiq')?.tool ?? 'SearchM365' });
    b.edge(scope, find);
    let last = find;
    const reads = [...new Set(p.steps.filter((s) => s.uses === 'mcp' && s.tool && known.has(s.tool) && !isWrite(s.tool)).map((s) => s.tool!))].slice(0, 2);
    for (const tool of reads) {
      const call = b.node(systemLane, 'mcp', short(`${upperFirst(verbOf(tool))} ${nounOf(tool)}`.trim(), 40), { skill: p.name, tool });
      b.edge(last, call);
      last = call;
    }
    const check = b.node(lane, 'skill', 'Check sources and flag gaps', { skill: p.name });
    const draft = b.node(lane, 'skill', short(`Draft the ${out}`, 40), { skill: p.name });
    b.edge(last, check); b.edge(check, draft);
    const { review } = file(draft);
    const write = p.steps.find((s) => s.uses === 'mcp' && s.tool && known.has(s.tool) && isWrite(s.tool));
    if (write?.tool && systemLane) {
      const record = b.node(systemLane, 'mcp', 'Record the outcome', { skill: p.name, tool: write.tool });
      b.edge(review, record, 'confirmed');
    }
    // A loop back only where people genuinely return work, and at most three.
    if (loops < 3) { b.edge(review, draft, 'changes needed'); loops++; }
  });
  return { lanes: b.lanes, nodes: b.nodes, edges: b.edges };
}
