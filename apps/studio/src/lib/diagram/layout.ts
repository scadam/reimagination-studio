import type { Diagram, DiagramEdge, DiagramNode, Lane, NodeKind, Workshop } from '../model';
import { iconFor, iconMarkup } from './icons';

/**
 * Process maps without swimlanes. Boxes sit on a grid of cells and connections run along the "streets" between
 * cells, so a line never passes through a box. The automatic layout keeps the main path on one row, puts the
 * inputs a step uses just above it and branches below it, and wraps long processes onto further rows so the whole
 * picture fits one screen or one slide.
 */

/** A box's width, in pixels. */
export const NODE_W = 200;
/** A box's height, in pixels. */
export const NODE_H = 76;
/** The street between two columns of boxes, where connections run, in pixels. */
export const GAP_X = 64;
/** The street between two rows of boxes, in pixels. */
export const GAP_Y = 50;
/** From one column of cells to the next, in pixels: the canvas snaps boxes to it. */
export const PITCH_X = NODE_W + GAP_X;
/** From one row of cells to the next, in pixels. */
export const PITCH_Y = NODE_H + GAP_Y;
const TRACK = 7;
const TARGET_ASPECT = 2.1;

/** A point on the picture, in pixels. */
export type Pt = { x: number; y: number };
/** A place on the grid of cells, counted from the top left. */
export type Cell = { col: number; row: number };
/** A box on its cell: its position in pixels, its caption, and the returns to earlier steps drawn as tags on it. */
export type PlacedNode = DiagramNode & Cell & { x: number; y: number; chip: string; returns?: { edge: string; to: string; toLabel: string; label?: string }[] };
/** drop: a line straight down from the bottom of a box into the top of the box below it (the information a step reads). */
export type Route = { id: string; from: string; to: string; points: Pt[]; back: boolean; drop?: boolean; label?: string; short?: string; labelAt?: Pt };
/** A skill drawn around its own steps and the tool calls it makes, one frame for each run of them in a row. */
export type Frame = { key: string; title: string; x: number; y: number; w: number; h: number };
/** A whole diagram laid out: its boxes, connections and skill frames, and the area they take up, a margin included. */
export type Placed = { nodes: PlacedNode[]; routes: Route[]; frames: Frame[]; minX: number; minY: number; width: number; height: number };

/** The room between a skill's frame and the boxes inside it, at the sides, in pixels. */
export const FRAME_PAD = 16;
/** The room above the top box in a skill's frame, where its title sits, in pixels. */
export const FRAME_TOP = 24;
/** The colours of a skill's frame: its fill, its dashed outline and its title. */
export const FRAME_STYLE = { fill: '#F1F8FC', stroke: '#2464B4', text: '#1356A0' };

/** Each kind of box's colours (accent, tint and text) and its caption in English. */
export const KIND_STYLE: Record<NodeKind, { accent: string; tint: string; text: string; label: string }> = {
  user: { accent: '#123D70', tint: '#DDEFFB', text: '#0F1725', label: 'Person' },
  skill: { accent: '#2464B4', tint: '#DDEFFB', text: '#0F1725', label: 'Skill' },
  workiq: { accent: '#1356A0', tint: '#FFFFFF', text: '#293E56', label: 'Work IQ' },
  connector: { accent: '#1356A0', tint: '#F1F8FC', text: '#293E56', label: 'Plugin (turn on)' },
  mcp: { accent: '#2464B4', tint: '#FFFFFF', text: '#293E56', label: 'MCP tool' },
  file: { accent: '#41556F', tint: '#FFFFFF', text: '#293E56', label: 'File' },
  decision: { accent: '#123D70', tint: '#C2E6FD', text: '#0F1725', label: 'Decision' },
  step: { accent: '#41556F', tint: '#F1F8FC', text: '#0F1725', label: 'Step' },
  system: { accent: '#293E56', tint: '#FFFFFF', text: '#0F1725', label: 'System' },
};

/** A cell as text ("col,row"), for sets and maps of cells. */
export const cellKey = (c: Cell) => `${c.col},${c.row}`;
const key = cellKey;
/** The cell nearest a position in pixels, never off the top or left of the grid. */
export const cellAt = (x: number, y: number): Cell => ({ col: Math.max(0, Math.round(x / PITCH_X)), row: Math.max(0, Math.round(y / PITCH_Y)) });

/** Lane names that only repeat the kind of box ("Users", "Fichiers", "ファイル"…), in any language. */
const GENERIC = /^(users?|people|persons?|work ?iq|microsoft 365|m365|files?|documents?|systems?|mcp( tools?)?|tools?|plugins?|connectors?|utilisateurs?|personnes?|fichiers?|systèmes?|outils?|connecteurs?|usuarios?|personas?|archivos?|documentos?|sistemas?|herramientas?|conectores?|ユーザー|利用者|人|ファイル|文書|システム|ツール|プラグイン|コネクタ|用户|人员|文件|文档|系统|工具|插件|连接器)$/i;

/** Text width in Latin-character units: East Asian characters are about twice as wide. */
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;
export function visualLength(s: string): number {
  let n = 0;
  for (const ch of s) n += WIDE.test(ch) ? 1.85 : 1;
  return n;
}
/** Shorten to a visual width with an ellipsis. */
export function clipTo(s: string, max: number): string {
  if (visualLength(s) <= max) return s;
  let out = '', n = 0;
  for (const ch of s) {
    const w = WIDE.test(ch) ? 1.85 : 1;
    if (n + w > max - 1) break;
    out += ch; n += w;
  }
  return `${out.trimEnd()}…`;
}

/** The small caption above a box: who does the step, or which skill it belongs to. */
export function chipFor(n: DiagramNode, lanes: Lane[], kindLabel?: (kind: NodeKind) => string): string {
  const lane = lanes.find((l) => l.id === n.lane)?.label.replace(/\s*\((e\.g\.|eg|for example)[^)]*\)/i, '').trim();
  if (lane && !GENERIC.test(lane)) return lane;
  if (n.skill && (n.kind === 'skill' || n.kind === 'decision')) return n.skill.replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  return kindLabel?.(n.kind) ?? KIND_STYLE[n.kind]?.label ?? 'Step';
}

/** The actual inputs to each person or decision, including return paths. A decision need not belong to a person. */
export function handoffs(diagram: Diagram) {
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  return diagram.nodes.filter((node) => node.kind === 'user' || node.kind === 'decision').map((node) => ({
    node,
    inputs: diagram.edges.flatMap((edge) => {
      const from = edge.to === node.id && edge.from !== node.id && nodes.get(edge.from);
      return from ? [{ from, edge }] : [];
    }),
  }));
}

/** Outline of a box in its own coordinates: people are pills, decisions lozenges, files dog-eared pages. */
export function shapePath(kind: NodeKind, w = NODE_W, h = NODE_H): string {
  const rounded = (r: number) => `M${r},0 H${w - r} A${r},${r} 0 0 1 ${w},${r} V${h - r} A${r},${r} 0 0 1 ${w - r},${h} H${r} A${r},${r} 0 0 1 0,${h - r} V${r} A${r},${r} 0 0 1 ${r},0 Z`;
  if (kind === 'user') return rounded(h / 2);
  if (kind === 'decision') return `M18,0 H${w - 18} L${w},${h / 2} L${w - 18},${h} H18 L0,${h / 2} Z`;
  if (kind === 'file') return `M10,0 H${w - 18} L${w},18 V${h - 10} A10,10 0 0 1 ${w - 10},${h} H10 A10,10 0 0 1 0,${h - 10} V10 A10,10 0 0 1 10,0 Z`;
  if (kind === 'mcp') return rounded(5);
  if (kind === 'workiq') return rounded(10);
  return rounded(14);
}
/** The turned-down corner drawn on a file's box, in the box's own coordinates. */
export const foldPath = (w = NODE_W) => `M${w - 18},0 V18 H${w}`;

// ---------------------------------------------------------------------------------------------------------------
// Automatic layout

/** Cells for every box: a layered layout of the flow, wrapped onto further rows to fit a page of the given shape. */
export function autoCells(d: Diagram, aspect = TARGET_ASPECT): Map<string, Cell> {
  const ids = d.nodes.map((n) => n.id);
  const index = new Map(ids.map((id, i) => [id, i]));
  const kind = new Map(d.nodes.map((n) => [n.id, n.kind]));
  const succ = new Map(ids.map((id) => [id, [] as string[]]));
  const pred = new Map(ids.map((id) => [id, [] as string[]]));
  for (const e of d.edges) {
    const a = index.get(e.from), b = index.get(e.to);
    // Connections that point back up the authored order are loops; they do not shape the layers.
    if (a === undefined || b === undefined || a >= b) continue;
    if (!succ.get(e.from)!.includes(e.to)) { succ.get(e.from)!.push(e.to); pred.get(e.to)!.push(e.from); }
  }
  const connected = (id: string) => pred.get(id)!.length > 0 || succ.get(id)!.length > 0;

  // The spine: the longest chain through the flow from its start, earliest authored on ties.
  const best = new Map<string, number>();
  for (let i = ids.length - 1; i >= 0; i--) best.set(ids[i], 1 + Math.max(0, ...succ.get(ids[i])!.map((s) => best.get(s)!)));
  const byBest = (a: string, b: string) => best.get(b)! - best.get(a)! || index.get(a)! - index.get(b)!;
  const pick = (xs: string[]) => [...xs].sort(byBest)[0] as string | undefined;
  const starts = ids.filter((id) => !pred.get(id)!.length && connected(id));
  const start = pick(starts.filter((id) => kind.get(id) !== 'file')) ?? pick(starts);
  const spine = new Set<string>();
  for (let cur = start; cur; cur = pick(succ.get(cur)!)) spine.add(cur);
  const reach = new Set<string>();
  for (const id of ids) if (id === start || pred.get(id)!.some((p) => reach.has(p))) reach.add(id);
  // Feeders (files, templates and the reads that only serve a later step) are not reached from the start.
  const feeder = (id: string) => !reach.has(id) && succ.get(id)!.length > 0;

  // Longest-path layers in authored order; steps on the flow ignore feeders so a long input chain cannot stretch it.
  const rank = new Map<string, number>();
  for (const id of ids) {
    const ps = pred.get(id)!.filter((p) => reach.has(p) || !reach.has(id));
    rank.set(id, ps.length ? Math.max(...ps.map((p) => rank.get(p)! + 1)) : 0);
  }
  // Feeders sit just before the first step that uses them rather than at the far left.
  for (let i = ids.length - 1; i >= 0; i--) {
    const id = ids[i];
    if (feeder(id)) rank.set(id, Math.max(0, Math.min(...succ.get(id)!.map((s) => rank.get(s)!)) - 1));
  }
  // Unconnected boxes stay beside the step authored before them.
  ids.forEach((id, i) => { if (!connected(id)) rank.set(id, i ? rank.get(ids[i - 1])! : 0); });
  const used = [...new Set(rank.values())].sort((a, b) => a - b);
  const dense = new Map(used.map((r, i) => [r, i]));
  for (const id of ids) rank.set(id, dense.get(rank.get(id)!)!);
  const layers = used.length;

  // Spine on the main row (slot 0), feeders above it (negative slots), everything else below it.
  const byRank: string[][] = Array.from({ length: layers }, () => []);
  for (const id of ids) byRank[rank.get(id)!].push(id);
  const slot = new Map<string, number>();
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : Infinity);
  for (const group of byRank) {
    const inputs = group.filter((id) => !spine.has(id) && feeder(id));
    const rest = group.filter((id) => !spine.has(id) && !feeder(id));
    group.filter((id) => spine.has(id)).forEach((id) => slot.set(id, 0));
    inputs.sort((a, b) => Number(!succ.get(a)!.some((s) => spine.has(s))) - Number(!succ.get(b)!.some((s) => spine.has(s))) || index.get(a)! - index.get(b)!)
      .forEach((id, i) => slot.set(id, -(i + 1)));
    rest.sort((a, b) => mean(pred.get(a)!.map((p) => Math.max(0, slot.get(p) ?? 0))) - mean(pred.get(b)!.map((p) => Math.max(0, slot.get(p) ?? 0))) || index.get(a)! - index.get(b)!)
      .forEach((id, i) => slot.set(id, i + 1));
  }
  const above = byRank.map((g) => Math.max(0, ...g.map((id) => -slot.get(id)!)));
  const below = byRank.map((g) => Math.max(0, ...g.map((id) => slot.get(id)!)));

  // Wrap the layers into bands, choosing the band count that makes the boxes largest on a wide page and cutting
  // where few connections cross (so a decision keeps its branches beside it when that can be helped).
  const crossAt = Array.from({ length: layers + 1 }, (_, cut) => d.edges.filter((e) => {
    const a = rank.get(e.from), b = rank.get(e.to);
    return a !== undefined && b !== undefined && (a < cut) !== (b < cut);
  }).length);
  const bandRows = (from: number, to: number) => Math.max(0, ...above.slice(from, to)) + 1 + Math.max(0, ...below.slice(from, to));
  /** Cheapest cuts for a band count and width limit: fewest crossings, then the most even widths. */
  const cutsFor = (bands: number, widest: number): number[] | undefined => {
    const even = layers / bands;
    const cost: number[][] = Array.from({ length: bands + 1 }, () => Array(layers + 1).fill(Infinity));
    const from: number[][] = Array.from({ length: bands + 1 }, () => Array(layers + 1).fill(-1));
    cost[0][0] = 0;
    for (let b = 1; b <= bands; b++) {
      for (let c = 1; c <= layers; c++) {
        for (let w = 1; w <= Math.min(widest, c); w++) {
          const prev = cost[b - 1][c - w];
          if (!Number.isFinite(prev)) continue;
          const v = prev + (c < layers ? crossAt[c] : 0) + 0.05 * (w - even) ** 2;
          if (v < cost[b][c]) { cost[b][c] = v; from[b][c] = c - w; }
        }
      }
    }
    if (!Number.isFinite(cost[bands][layers])) return undefined;
    const cuts = [layers];
    for (let b = bands, c = layers; b > 0; b--) { c = from[b][c]; cuts.unshift(c); }
    return cuts;
  };
  let choice: number[] = [0, layers];
  let bestScore = -Infinity;
  for (let bands = 1; bands <= Math.max(1, Math.ceil(layers / 2)); bands++) {
    for (const widest of [Math.ceil(layers / bands), Math.ceil(layers / bands) + 1]) {
      const cuts = cutsFor(bands, widest);
      if (!cuts) continue;
      const crossings = cuts.slice(1, -1).reduce((sum, c) => sum + crossAt[c], 0);
      const rows = cuts.slice(1).reduce((sum, c, i) => sum + bandRows(cuts[i], c), 0);
      const columns = Math.max(...cuts.slice(1).map((c, i) => c - cuts[i]));
      const width = columns * PITCH_X + GAP_X, height = rows * PITCH_Y + GAP_Y;
      const score = Math.min(aspect / width, 1 / height) * (1 - 0.01 * bands) * (1 - 0.02 * Math.max(0, crossings - (bands - 1)));
      if (score > bestScore) { bestScore = score; choice = cuts; }
    }
  }

  const cells = new Map<string, Cell>();
  let top = 0;
  for (let b = 0; b < choice.length - 1; b++) {
    const [from, to] = [choice[b], choice[b + 1]];
    const main = top + Math.max(0, ...above.slice(from, to));
    for (let r = from; r < to; r++) for (const id of byRank[r]) cells.set(id, { col: r - from, row: main + slot.get(id)! });
    top += bandRows(from, to);
  }
  return cells;
}

/** Which skills use each tool (MCP, Work IQ or plugin) and each skill's title, from the workshop's plan. */
export function skillInfo(w: Pick<Workshop, 'suggestions'>): SkillInfo {
  const uses: Record<string, string[]> = {};
  for (const s of w.suggestions) {
    for (const tool of new Set([...s.tools, ...s.builtins, ...s.steps.map((x) => x.tool ?? '')].filter(Boolean))) (uses[tool] ??= []).push(s.name);
  }
  return { uses, titles: Object.fromEntries(w.suggestions.map((s) => [s.name, s.title])) };
}

/** What a person sees when a tool runs: an MCP App (designed on a demo server, or suggested by the analysis) or a form (a setup form picks its listed arguments). */
export type ToolMark = { app?: { purpose: string; title?: string; suggested?: boolean }; form?: { picks: string[] } };
/** What each tool's box shows it opens, by tool name: the view designed on a demo server (else the MCP App suggested), and its form. */
export function toolMarks(w: Pick<Workshop, 'toolNeeds' | 'servers'>): Record<string, ToolMark> {
  const marks: Record<string, ToolMark> = {};
  for (const need of w.toolNeeds) for (const tool of need.tools) if (tool.app) marks[tool.name] = { app: { purpose: tool.app, suggested: true } };
  for (const server of w.servers) {
    for (const v of server.views ?? []) if (v.tool) marks[v.tool] = { ...marks[v.tool], app: { purpose: v.purpose, title: v.title } };
    for (const tool of server.tools ?? []) if (tool.asks) marks[tool.name] = { ...marks[tool.name], form: { picks: tool.picks ?? [] } };
  }
  return marks;
}

// ---------------------------------------------------------------------------------------------------------------
// Skills: each skill holds its own steps and the Work IQ, plugin and MCP calls it makes

const TOOL_KINDS = new Set<NodeKind>(['workiq', 'mcp', 'connector']);

/**
 * The skill each box belongs to. Skill steps belong by name or by their skill's lane, and so does a decision the skill
 * makes; a tool call belongs to the skill that sets it, else to the one skill that uses the tool, else to the nearest
 * skill around it that uses it. People, their decisions and files stand between skills.
 */
export function skillGroups(d: Diagram, info?: SkillInfo): { of: Map<string, string>; title: (key: string) => string } {
  const norm = (s: string) => s.trim().toLowerCase().replace(/[-_\s]+/g, ' ');
  const laneSkill = new Map<string, string>();
  for (const l of d.lanes) {
    if (l.kind !== 'skill') continue;
    const named = d.nodes.find((n) => n.lane === l.id && n.kind === 'skill' && n.skill)?.skill;
    const titled = info && Object.entries(info.titles).find(([name, title]) => norm(title) === norm(l.label) || norm(name) === norm(l.label))?.[0];
    laneSkill.set(l.id, named ?? titled ?? `lane:${l.id}`);
  }
  const of = new Map<string, string>();
  for (const n of d.nodes) {
    if (n.kind !== 'skill' && n.kind !== 'decision' && !TOOL_KINDS.has(n.kind)) continue;
    const key = n.skill || laneSkill.get(n.lane);
    if (key) of.set(n.id, key);
  }
  d.nodes.forEach((n, i) => {
    if (of.has(n.id) || !TOOL_KINDS.has(n.kind)) return;
    const users = n.tool ? info?.uses[n.tool] ?? [] : [];
    if (users.length === 1) { of.set(n.id, users[0]); return; }
    // The nearest box of a skill that uses the tool, a few steps either side (the one before wins a tie).
    for (let step = 1; step <= 3; step++) {
      for (const j of [i - step, i + step]) {
        const key = j >= 0 && j < d.nodes.length ? of.get(d.nodes[j].id) : undefined;
        if (key && (!users.length || users.includes(key))) { of.set(n.id, key); return; }
      }
    }
  });
  const lanes = new Map(d.lanes.map((l) => [l.id, l.label]));
  const title = (key: string) => info?.titles[key]
    ?? (key.startsWith('lane:') ? lanes.get(key.slice(5)) : undefined)
    ?? d.lanes.find((l) => laneSkill.get(l.id) === key)?.label
    ?? key.replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  return { of, title };
}

const SOURCE_KINDS = new Set<NodeKind>(['workiq', 'connector', 'mcp', 'file', 'system']);

/**
 * The information a step reads: a Work IQ, plugin, MCP, system or file box that nothing leads to and that leads into a step
 * (never the box the flow starts from), with the first box it leads into. Drawn above that box, so the steps stay side by side.
 */
export function sourcesOf(d: Diagram): Map<string, string> {
  const led = new Set(d.edges.map((e) => e.to));
  const ids = new Set(d.nodes.map((n) => n.id));
  const order = new Map(d.nodes.map((n, i) => [n.id, i]));
  const out = new Map<string, string>();
  for (const n of d.nodes.slice(1)) {
    if (!SOURCE_KINDS.has(n.kind) || led.has(n.id)) continue;
    const into = d.edges.filter((e) => e.from === n.id && e.to !== n.id && ids.has(e.to)).map((e) => e.to)
      .sort((a, b) => order.get(a)! - order.get(b)!);
    if (into.length) out.set(n.id, into[0]);
  }
  return out;
}

/**
 * The flow in runs: a skill's boxes that follow one another, or a single box between skills. The information a step reads is
 * left out (it is drawn above the step); any other input nothing leads to sits just before the run it feeds rather than
 * splitting a skill in two.
 */
function runsOf(d: Diagram, of: Map<string, string>, sources: Map<string, string>): string[][] {
  const incoming = new Map(d.nodes.map((n) => [n.id, 0]));
  const outgoing = new Map(d.nodes.map((n) => [n.id, [] as string[]]));
  for (const e of d.edges) {
    if (incoming.has(e.to)) incoming.set(e.to, incoming.get(e.to)! + 1);
    outgoing.get(e.from)?.push(e.to);
  }
  const first = d.nodes[0]?.id;
  const feeder = (id: string) => id !== first && !of.has(id) && incoming.get(id) === 0 && (outgoing.get(id)?.length ?? 0) > 0;
  const runs: string[][] = [];
  for (const n of d.nodes) {
    if (sources.has(n.id) || feeder(n.id)) continue;
    const key = of.get(n.id), last = runs[runs.length - 1];
    if (key && last && of.get(last[last.length - 1]) === key) last.push(n.id); else runs.push([n.id]);
  }
  for (const n of d.nodes) {
    if (sources.has(n.id) || !feeder(n.id)) continue;
    const fed = outgoing.get(n.id)!;
    const at = runs.findIndex((r) => r.some((id) => fed.includes(id)));
    runs.splice(at < 0 ? runs.length : at, 0, [n.id]);
  }
  return runs;
}

/**
 * The information each step reads, in rows above the row of steps: straight above the step where that cell is free, else just
 * left of it (its line then joins the line into the step), else just right; a further row above only when those are taken.
 * The rows are numbered again so that each row of steps has its own rows of information above it.
 */
function lift(flow: Map<string, Cell>, sources: Map<string, string>, flowRows: number, width: number): { cells: Map<string, Cell>; rows: number } {
  const above = Array.from({ length: flowRows }, () => [] as Set<number>[]);
  const spots = new Map<string, { row: number; k: number; col: number }>();
  for (const [id, target] of sources) {
    const t = flow.get(target);
    if (!t) continue;
    const layers = above[t.row];
    const near = [t.col, t.col - 1, t.col + 1].filter((c) => c >= 0 && c < width);
    let spot: { k: number; col: number } | undefined;
    for (let k = 0; !spot; k++) {
      const taken = (layers[k] ??= new Set());
      const col = near.find((c) => !taken.has(c));
      if (col !== undefined) spot = { k, col };
    }
    layers[spot.k].add(spot.col);
    spots.set(id, { row: t.row, ...spot });
  }
  const start: number[] = [];
  let rows = 0;
  for (let r = 0; r < flowRows; r++) { rows += above[r].length; start[r] = rows; rows++; }
  const cells = new Map<string, Cell>();
  for (const [id, c] of flow) cells.set(id, { col: c.col, row: start[c.row] });
  for (const [id, s] of spots) cells.set(id, { col: s.col, row: start[s.row] - 1 - s.k });
  return { cells, rows };
}

/**
 * Cells that keep each skill's boxes side by side: the runs flow left to right and wrap onto further rows, with the information
 * each step reads above it. A run that would fit on fewer rows by starting a new one does so; a run longer than a row carries on
 * into the next. The row length is the one that makes the boxes largest on a page of the given shape, with few skills split
 * across rows.
 */
export function groupedCells(d: Diagram, of: Map<string, string>, aspect = TARGET_ASPECT): Map<string, Cell> {
  const sources = sourcesOf(d);
  const runs = runsOf(d, of, sources);
  const total = d.nodes.length - sources.size;
  let best: { cells: Map<string, Cell>; score: number } | undefined;
  for (let width = Math.min(3, total); width <= Math.min(total, 10); width++) {
    const flow = new Map<string, Cell>();
    let row = 0, col = 0, splits = 0, waste = 0;
    for (const run of runs) {
      if (col > 0 && Math.ceil(run.length / width) < Math.ceil((col + run.length) / width)) { waste += width - col; row++; col = 0; }
      run.forEach((id, i) => {
        if (col >= width) { row++; col = 0; if (i > 0) splits++; }
        flow.set(id, { col, row });
        col++;
      });
    }
    const { cells, rows } = lift(flow, sources, row + 1, width);
    const w = width * PITCH_X + GAP_X, h = rows * PITCH_Y + GAP_Y;
    const score = Math.min(aspect / w, 1 / h) * 0.9 ** splits * 0.985 ** waste;
    if (!best || score > best.score) best = { cells, score };
  }
  return best?.cells ?? new Map();
}

/**
 * One frame for each run of a skill's boxes side by side in a row. The information its steps read, drawn above them, is inside
 * the frame where it sits over the run: the frame reaches up to hold it.
 */
function framesFor(nodes: PlacedNode[], of: Map<string, string>, title: (key: string) => string, lifted: Map<string, string> = new Map()): Frame[] {
  const rows = new Map<number, PlacedNode[]>();
  for (const n of nodes) if (!lifted.has(n.id)) rows.set(n.row, [...(rows.get(n.row) ?? []), n]);
  const frames: Frame[] = [];
  for (const list of rows.values()) {
    list.sort((a, b) => a.col - b.col);
    let run: PlacedNode[] = [];
    const flush = () => {
      if (!run.length) return;
      const a = run[0], z = run[run.length - 1];
      // Room below for return tags, which hang off the bottom edge of their box.
      const below = run.some((n) => n.returns?.length) ? TAG_H + 3 : 10;
      const ids = new Set(run.map((n) => n.id));
      const over = nodes.filter((n) => ids.has(lifted.get(n.id) ?? '') && n.col >= a.col && n.col <= z.col);
      const top = Math.min(a.y, ...over.map((n) => n.y)) - FRAME_TOP;
      frames.push({ key: of.get(a.id)!, title: title(of.get(a.id)!), x: a.x - FRAME_PAD, y: top, w: z.x - a.x + NODE_W + FRAME_PAD * 2, h: a.y + NODE_H + below - top });
      run = [];
    };
    for (const n of list) {
      const key = of.get(n.id), prev = run[run.length - 1];
      if (key && prev && of.get(prev.id) === key && n.col === prev.col + 1) run.push(n);
      else { flush(); if (key) run = [n]; }
    }
    flush();
  }
  return frames;
}

/** The free cell closest to the one wanted, counting steps across and down; never off the top or left of the grid. */
export function freeCellNear(target: Cell, taken: Set<string>): Cell {
  for (let radius = 0; radius < 400; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (const dc of radius - Math.abs(dr) === 0 ? [0] : [radius - Math.abs(dr), -(radius - Math.abs(dr))]) {
        const c = { col: target.col + dc, row: target.row + dr };
        if (c.col >= 0 && c.row >= 0 && !taken.has(key(c))) return c;
      }
    }
  }
  return { col: 0, row: 0 };
}

// ---------------------------------------------------------------------------------------------------------------
// Placement and routing

/** Which skills use each tool and each skill's title, so each skill is drawn around its own steps and tool calls. */
export type SkillInfo = { uses: Record<string, string[]>; titles: Record<string, string> };
/**
 * Words for the boxes and tags in the person's language (English when not given); the skills to draw; and the MCP
 * Apps and forms the tools open, with the words for their badges.
 */
export type DiagramText = {
  kind?: (kind: NodeKind) => string; returnsTo?: (label: string) => string; skills?: SkillInfo;
  marks?: Record<string, ToolMark>; markLabel?: { app: string; form: string };
};

/**
 * Every box on its cell and every connection routed. Arranged diagrams (grid) keep their cells; others are laid out
 * for a page of the given shape (width ÷ height), so a slide can fit a diagram to its frame. A process with skills is
 * laid out skill by skill, each in a frame around its own steps and tool calls.
 */
export function place(d: Diagram, text?: DiagramText, aspect?: number): Placed {
  const order = new Map(d.nodes.map((n, i) => [n.id, i]));
  const cells = new Map<string, Cell>();
  const groups = skillGroups(d, text?.skills);
  const sizes = new Map<string, number>();
  for (const key of groups.of.values()) sizes.set(key, (sizes.get(key) ?? 0) + 1);
  if (d.grid) {
    const taken = new Set<string>();
    for (const n of d.nodes) {
      if (typeof n.x !== 'number' || typeof n.y !== 'number') continue;
      const c = cellAt(n.x, n.y);
      if (taken.has(key(c))) continue;
      taken.add(key(c));
      cells.set(n.id, c);
    }
    const lowest = Math.max(-1, ...[...cells.values()].map((c) => c.row));
    for (const n of d.nodes) {
      if (cells.has(n.id)) continue;
      const before = d.edges.map((e) => (e.to === n.id ? cells.get(e.from) : undefined)).find(Boolean);
      const after = d.edges.map((e) => (e.from === n.id ? cells.get(e.to) : undefined)).find(Boolean);
      const target = before ? { col: before.col + 1, row: before.row } : after ? { col: Math.max(0, after.col - 1), row: after.row } : { col: 0, row: lowest + 1 };
      const c = freeCellNear(target, taken);
      taken.add(key(c));
      cells.set(n.id, c);
    }
  } else {
    // A process with skills keeps each skill's steps and tool calls together; any other uses the flow layout.
    const layout = [...sizes.values()].some((n) => n >= 2) ? groupedCells(d, groups.of, aspect) : autoCells(d, aspect);
    for (const [id, c] of layout) cells.set(id, c);
  }
  const nodes: PlacedNode[] = d.nodes.map((n) => {
    const c = cells.get(n.id) ?? { col: 0, row: 0 };
    // Inside its skill's frame a box is captioned by what it is, since the frame already names the skill.
    const kind: NodeKind = n.kind === 'skill' ? 'step' : n.kind;
    const chip = groups.of.has(n.id) ? (text?.kind?.(kind) ?? KIND_STYLE[kind]?.label ?? 'Step') : chipFor(n, d.lanes, text?.kind);
    return { ...n, ...c, x: c.col * PITCH_X, y: c.row * PITCH_Y, chip };
  });
  // A return to an earlier step becomes a small "returns to" tag on its source instead of a line across the picture. Only a
  // return to the box right beside it on the same row may be drawn, as a short arc where it is clear of every other line
  // (the router decides). An input nothing leads to (a file or a template listed after the step that reads it) never
  // returns anywhere, so its line is drawn.
  const at = new Map(nodes.map((n) => [n.id, n]));
  const led = new Set(d.edges.map((e) => e.to));
  const backs = new Set<string>();
  const drawn: DiagramEdge[] = [];
  for (const e of d.edges) {
    const s = at.get(e.from), t = at.get(e.to);
    if (!s || !t) continue;
    if ((order.get(e.from) ?? 0) <= (order.get(e.to) ?? 0) || !led.has(e.from)) { drawn.push(e); continue; }
    if (s.row === t.row && Math.abs(s.col - t.col) === 1) { backs.add(e.id); drawn.push(e); continue; }
    returnTag(s, e, t);
  }
  const routes = route(nodes, drawn, backs);
  // The frames once the router has settled the tags, which hang below their boxes inside the frame; then the lines move onto
  // their tracks, clear of the frames' edges, and take their labels. The information a step reads, drawn above it, sits in the
  // frame of the step's skill.
  const lifted = new Map([...sourcesOf(d)].filter(([id, to]) => {
    const s = at.get(id), t = at.get(to);
    return Boolean(s && t && s.row < t.row && Math.abs(s.col - t.col) <= 1);
  }));
  const frames = framesFor(nodes, groups.of, groups.title, lifted);
  nudge(routes, at, frames);
  for (const r of routes) r.points = simplify(r.points);
  placeLabels(routes, nodes, frames.map(frameTitle));
  const xs = [...nodes.flatMap((n) => [n.x, n.x + NODE_W]), ...routes.flatMap((r) => r.points.map((p) => p.x)), ...frames.flatMap((f) => [f.x, f.x + f.w])];
  const ys = [...nodes.flatMap((n) => [n.y, n.y + NODE_H + (n.returns ? TAG_H : 0)]), ...routes.flatMap((r) => r.points.map((p) => p.y)), ...frames.flatMap((f) => [f.y, f.y + f.h])];
  for (const r of routes) if (r.labelAt) { xs.push(r.labelAt.x - labelWidth(r.short!) / 2, r.labelAt.x + labelWidth(r.short!) / 2); ys.push(r.labelAt.y - 10, r.labelAt.y + 10); }
  const minX = Math.min(0, ...xs) - 12, minY = Math.min(0, ...ys) - 12;
  return { nodes, routes, frames, minX, minY, width: Math.max(...xs, NODE_W) + 12 - minX, height: Math.max(...ys, NODE_H) + 12 - minY };
}

/** The height of a "returns to" tag, in pixels. */
export const TAG_H = 17;
/** The height of a badge (form or MCP App) on a tool's box, in pixels. */
export const MARK_H = 15;

/** Badges in the top right corner of a tool's box: the form it shows and the MCP App it opens (outlined when only suggested). */
export function markPills(n: PlacedNode, words?: DiagramText): { kind: 'app' | 'form'; x: number; y: number; w: number; text: string; suggested?: boolean }[] {
  const m = n.tool ? words?.marks?.[n.tool] : undefined;
  if (!m) return [];
  const list = [
    ...(m.form ? [{ kind: 'form' as const, text: words?.markLabel?.form ?? 'Form' }] : []),
    ...(m.app ? [{ kind: 'app' as const, text: words?.markLabel?.app ?? 'App', ...(m.app.suggested ? { suggested: true } : {}) }] : []),
  ];
  let right = n.x + NODE_W - 7;
  return list.reverse().map((p) => {
    const w = Math.round(visualLength(p.text) * 5.8 + 12);
    right -= w;
    const pill = { ...p, x: right, y: n.y + 5, w };
    right -= 4;
    return pill;
  }).reverse();
}
/**
 * Return tags sit on the bottom edge of their box, right-aligned and side by side within its width: several share it, short ones
 * whole and the others shortened alike (each tag's title holds its words in full).
 */
export function returnTags(n: PlacedNode, words?: DiagramText): { x: number; y: number; w: number; text: string; title: string; edge: string }[] {
  const list = n.returns ?? [];
  const full = list.map((r) => `↩ ${clipTo(r.toLabel, 22)}`);
  const natural = full.map((text) => Math.min(NODE_W - 20, visualLength(text) * 5.7 + 16));
  const share = new Map<number, number>();
  let room = NODE_W - 20 - 4 * Math.max(0, list.length - 1);
  [...natural.keys()].sort((a, b) => natural[a] - natural[b]).forEach((i, k) => {
    share.set(i, Math.min(natural[i], room / (list.length - k)));
    room -= share.get(i)!;
  });
  let right = n.x + NODE_W - 10;
  return list.map((r, i) => {
    const fits = share.get(i)! >= natural[i] - 0.01;
    const text = fits ? full[i] : `↩ ${clipTo(r.toLabel, Math.max(2, Math.floor((share.get(i)! - 16) / 5.7) - 2))}`;
    const w = fits ? natural[i] : Math.min(share.get(i)!, visualLength(text) * 5.7 + 16);
    right -= w + 4;
    const title = words?.returnsTo ? words.returnsTo(r.toLabel) : `Returns to "${r.toLabel}"`;
    return { x: right + 4, y: n.y + NODE_H - 3, w, text, title: `${title}${r.label ? ` — ${r.label}` : ''}`, edge: r.edge };
  });
}

/** Pin every box to the cell it shows now, so one move leaves the rest of the picture exactly as it is. */
export function freeze(d: Diagram, text?: DiagramText): Diagram {
  const at = new Map(place(d, text).nodes.map((n) => [n.id, n]));
  return { ...d, grid: true, nodes: d.nodes.map((n) => ({ ...n, x: at.get(n.id)!.x, y: at.get(n.id)!.y })) };
}

/** Drop boxes onto cells: each moved box takes its cell and a box already there swaps into the vacated cell. */
export function moveTo(d: Diagram, moved: { id: string; x: number; y: number }[], text?: DiagramText): Diagram {
  const at = new Map(place(d, text).nodes.map((n) => [n.id, n]));
  const target = new Map(moved.filter((m) => at.has(m.id)).map((m) => [m.id, cellAt(m.x, m.y)]));
  const claimed = new Set([...target.values()].map(key));
  const vacated = [...target.keys()].map((id) => at.get(id)!).filter((n) => !claimed.has(key(n)));
  return { ...d, grid: true, nodes: d.nodes.map((n) => {
    const c = target.get(n.id);
    if (c) return { ...n, x: c.col * PITCH_X, y: c.row * PITCH_Y };
    const cur = at.get(n.id)!;
    if (!claimed.has(key(cur))) return { ...n, x: cur.x, y: cur.y };
    const v = vacated.shift();
    if (v) return { ...n, x: v.col * PITCH_X, y: v.row * PITCH_Y };
    const { x: _x, y: _y, ...rest } = n;
    return rest;
  }) };
}

const shortLabel = (s: string) => clipTo(s, 30);
const labelWidth = (s: string) => Math.min(200, visualLength(s) * 6.2 + 16);
const returnTag = (s: PlacedNode, e: DiagramEdge, t: PlacedNode) => {
  (s.returns ??= []).push({ edge: e.id, to: t.id, toLabel: t.label, ...(e.label ? { label: e.label } : {}) });
};
/** Whether two straight stretches (each across or down) touch or cross. */
const meets = (a: Pt, b: Pt, c: Pt, d: Pt) => Math.min(a.x, b.x) <= Math.max(c.x, d.x) && Math.min(c.x, d.x) <= Math.max(a.x, b.x)
  && Math.min(a.y, b.y) <= Math.max(c.y, d.y) && Math.min(c.y, d.y) <= Math.max(a.y, b.y);

function route(nodes: PlacedNode[], edges: DiagramEdge[], backs: Set<string>): Route[] {
  const at = new Map(nodes.map((n) => [n.id, n]));
  const taken = new Set(nodes.map((n) => key(n)));
  const lastRow = Math.max(0, ...nodes.map((n) => n.row));
  const vx = (col: number) => col * PITCH_X - GAP_X / 2;
  const hy = (row: number) => row * PITCH_Y - GAP_Y / 2;
  const mid = (n: PlacedNode) => n.y + NODE_H / 2;
  const load = new Map<number, [number, number, string][]>();
  const busy = (j: number, a: number, b: number, from: string) => {
    const spans = (load.get(j) ?? []).filter(([lo, hi]) => lo < Math.max(a, b) && hi > Math.min(a, b));
    // Other lines in the street cost; joining a line from the same source (a fork) is preferred.
    return spans.filter((s) => s[2] !== from).length * 46 - (spans.some((s) => s[2] === from) ? 30 : 0);
  };

  const list = edges
    .map((e) => ({ e, s: at.get(e.from), t: at.get(e.to) }))
    .filter((x): x is { e: DiagramEdge; s: PlacedNode; t: PlacedNode } => Boolean(x.s && x.t && x.s !== x.t))
    // Returns last, so each is drawn only where the lines of the flow leave it room.
    .sort((a, b) => Number(backs.has(a.e.id)) - Number(backs.has(b.e.id))
      || Math.abs(a.t.col - a.s.col) + Math.abs(a.t.row - a.s.row) - (Math.abs(b.t.col - b.s.col) + Math.abs(b.t.row - b.s.row)));

  const routes: Route[] = [];
  /** Whether a line is clear of every line drawn so far, other than those leaving its source or entering its target. */
  const clearOf = (points: Pt[], e: DiagramEdge) => routes.every((r) => r.from === e.from || r.to === e.to
    || r.points.slice(1).every((b, i) => points.slice(1).every((q, k) => !meets(r.points[i], b, points[k], q))));
  for (const { e, s, t } of list) {
    const back = backs.has(e.id);
    if (!back && t.col === s.col && t.row === s.row + 1) {
      // Straight down into the box below (the information a step reads, drawn above it); lines along the street keep off it.
      const x = s.x + NODE_W / 2;
      load.set(t.row, [...(load.get(t.row) ?? []), [x - 1, x + 1, e.from]]);
      routes.push({ id: e.id, from: e.from, to: e.to, points: [{ x, y: s.y + NODE_H }, { x, y: t.y }], back, drop: true, ...(e.label ? { label: e.label, short: shortLabel(e.label) } : {}) });
      continue;
    }
    const sx = s.x + NODE_W, sy = mid(s), tx = t.x, ty = mid(t);
    let points: Pt[];
    const clear = s.row === t.row && t.col > s.col
      && Array.from({ length: t.col - s.col - 1 }, (_, i) => key({ col: s.col + 1 + i, row: s.row })).every((k) => !taken.has(k));
    if (clear) {
      points = [{ x: sx, y: sy }, { x: tx, y: ty }];
    } else if (t.col === s.col + 1) {
      // Up or down the street between the two columns, with room for a step in the street beside the target's row for when the
      // line cannot keep one track from the source's row to the target's (see nudge); without a step the two middle points merge.
      const x = vx(t.col), y = hy(t.row > s.row ? t.row : t.row + 1);
      points = [{ x: sx, y: sy }, { x, y: sy }, { x, y }, { x, y }, { x, y: ty }, { x: tx, y: ty }];
    } else {
      const x1 = vx(s.col + 1), x2 = vx(t.col);
      const via = (j: number): Pt[] => [{ x: sx, y: sy }, { x: x1, y: sy }, { x: x1, y: hy(j) }, { x: x2, y: hy(j) }, { x: x2, y: ty }, { x: tx, y: ty }];
      // Shortest detour, spread across streets, loops preferring the street above and detours the one below.
      const cost = (j: number) => Math.abs(sy - hy(j)) + Math.abs(ty - hy(j)) + busy(j, x1, x2, e.from) + (j === 0 || j === lastRow + 1 ? 18 : 0)
        + (back ? (j <= s.row ? 0 : 6) : (j > s.row ? 0 : 6));
      // A return to the box beside it goes over or under the pair, and only where no other line crosses it or runs along it.
      const street = (back ? [s.row, s.row + 1] : Array.from({ length: lastRow + 2 }, (_, j) => j))
        .sort((a, b) => cost(a) - cost(b)).find((j) => !back || clearOf(via(j), e));
      if (street === undefined) { returnTag(s, e, t); continue; }
      load.set(street, [...(load.get(street) ?? []), [Math.min(x1, x2), Math.max(x1, x2), e.from]]);
      points = via(street);
    }
    routes.push({ id: e.id, from: e.from, to: e.to, points, back, ...(e.label ? { label: e.label, short: shortLabel(e.label) } : {}) });
  }
  return routes;
}

type Seg = { r: Route; i: number; lo: number; hi: number; out?: number; in?: number; partner?: Seg; after?: Seg[] };

/**
 * Every line that shares a street with others gets a track of its own, so a line runs along another only where both leave the
 * same box (a fork) or enter the same box (a join). Down the street between two columns, the lines leaving the box on its left
 * at a row run left of the lines entering the box on its right at that row, so the short stubs beside the boxes never overlap
 * either; a line between neighbouring columns that cannot keep one track for both takes a small step in the street beside its
 * target. Along a street between rows, the tracks keep to the gap between the skill frames and return tags reaching into it.
 */
function nudge(routes: Route[], at: Map<string, PlacedNode>, frames: Frame[]) {
  const add = (m: Map<number, Seg[]>, k: number, s: Seg) => m.set(k, [...(m.get(k) ?? []), s]);
  const bent = routes.filter((r) => r.points.length === 6);
  const vertical = new Map<number, Seg[]>();
  for (const r of bent) {
    const p = r.points;
    const a: Seg = { r, i: 1, lo: Math.min(p[1].y, p[2].y), hi: Math.max(p[1].y, p[2].y), out: at.get(r.from)!.row };
    const b: Seg = { r, i: 3, lo: Math.min(p[3].y, p[4].y), hi: Math.max(p[3].y, p[4].y), in: at.get(r.to)!.row };
    if (p[1].x === p[3].x) { a.partner = b; b.partner = a; }
    add(vertical, p[1].x, a);
    add(vertical, p[3].x, b);
  }
  const room = (GAP_X - 20) / 2;
  for (const [x, segs] of vertical) {
    for (const s of segs) if (s.in !== undefined) s.after = segs.filter((o) => o.out === s.in);
    // The edges of the frames beside the street, over the stretch its lines run.
    const from = Math.min(...segs.map((s) => s.lo)), to = Math.max(...segs.map((s) => s.hi));
    let left = x - GAP_X / 2, right = x + GAP_X / 2;
    const edges: number[] = [];
    for (const f of frames) {
      if (f.y >= to || f.y + f.h <= from) continue;
      if (Math.abs(f.x + f.w - x) < GAP_X / 2) { left = Math.max(left, f.x + f.w); edges.push(f.x + f.w); }
      if (Math.abs(f.x - x) < GAP_X / 2) { right = Math.min(right, f.x); edges.push(f.x); }
    }
    // The lines leaving boxes take their tracks first, so the lines entering boxes can always go right of them.
    const ordered = [...segs].sort((a, b) => Number(a.in !== undefined) - Number(b.in !== undefined) || a.lo - b.lo || a.hi - b.hi);
    spread(ordered, (n) => trackSpots(n, x - room, x + room, [left + 3, right - 3], edges),
      (s, v) => { for (const k of [s.i, s.i + 1]) s.r.points[k] = { ...s.r.points[k], x: v }; });
  }
  // Then along the streets between rows, where the lines down the streets now end.
  const horizontal = new Map<number, Seg[]>();
  for (const r of bent) {
    const p = r.points;
    if (Math.abs(p[2].x - p[3].x) < 0.5) continue;
    add(horizontal, p[2].y, { r, i: 2, lo: Math.min(p[2].x, p[3].x), hi: Math.max(p[2].x, p[3].x) });
  }
  for (const [y, segs] of horizontal) {
    const from = Math.min(...segs.map((s) => s.lo)), to = Math.max(...segs.map((s) => s.hi));
    // The street lies between the bottom of the boxes above (top - GAP_Y) and the top of the boxes below (top); the frames of
    // either row reach into it, and so do the return tags below the boxes above, which the lines pass beneath.
    const top = y + GAP_Y / 2;
    let upper = top - GAP_Y, lower = top, min = top - GAP_Y + 10;
    const edges: number[] = [];
    for (const f of frames) {
      if (f.x >= to || f.x + f.w <= from) continue;
      if (f.y + f.h > top - GAP_Y && f.y + f.h < top) { upper = Math.max(upper, f.y + f.h); edges.push(f.y + f.h); }
      if (f.y > top - GAP_Y && f.y < top) { lower = Math.min(lower, f.y); edges.push(f.y); }
    }
    for (const n of at.values()) {
      if (n.y + NODE_H !== top - GAP_Y) continue;
      for (const t of returnTags(n)) if (t.x < to && t.x + t.w > from) { upper = Math.max(upper, t.y + TAG_H); min = Math.max(min, t.y + TAG_H + 3); }
    }
    const ordered = [...segs].sort((a, b) => a.lo - b.lo || a.hi - b.hi);
    spread(ordered, (n) => trackSpots(n, min, top - 10, [upper + 3, lower - 3], edges),
      (s, v) => { for (const k of [s.i, s.i + 1]) s.r.points[k] = { ...s.r.points[k], y: v }; });
  }
}

/**
 * Where n tracks across a street go, from min to max: a track apart around the middle of the band between the frames where they
 * fit there; else as near that middle as they can be, clear of the frames' edges; else spread evenly across the street.
 */
function trackSpots(n: number, min: number, max: number, band: [number, number], edges: number[]): number[] {
  const lo = Math.max(min, band[0]), hi = Math.min(max, band[1]);
  const want = Math.min(max, Math.max(min, (lo + hi) / 2));
  if (n === 1 && lo <= hi) return [want];
  if (n > 1 && (hi - lo) / (n - 1) >= 4) {
    const step = Math.min(TRACK, (hi - lo) / (n - 1));
    return Array.from({ length: n }, (_, i) => want + (i - (n - 1) / 2) * step);
  }
  for (let step = TRACK; step >= 3; step--) {
    const anchor = want + (n % 2 ? 0 : step / 2);
    const spots: number[] = [];
    for (let v = anchor - Math.floor((anchor - min) / step) * step; v <= max + 1e-6; v += step) if (edges.every((e) => Math.abs(v - e) > 2.5)) spots.push(v);
    if (spots.length >= n) return spots.sort((a, b) => Math.abs(a - want) - Math.abs(b - want)).slice(0, n).sort((a, b) => a - b);
  }
  const step = n > 1 ? Math.min(TRACK, (max - min) / (n - 1)) : 0;
  const first = Math.min(max - (n - 1) * step, Math.max(min, want - ((n - 1) * step) / 2));
  return Array.from({ length: n }, (_, i) => first + i * step);
}

/**
 * Tracks across one street for its segments, taken in the order given. A segment shares a track only with segments well clear of
 * it, or with lines from its own source or into its own target (which then merge); it goes beyond every segment it must follow,
 * and keeps to its other half's track where it can. The tracks then take their places in order across the street.
 */
function spread(segs: Seg[], spots: (n: number) => number[], apply: (s: Seg, at: number) => void) {
  const on: Seg[][] = [];
  const track = new Map<Seg, number>();
  for (const s of segs) {
    const floor = Math.max(-1, ...(s.after ?? []).map((o) => track.get(o) ?? -1)) + 1;
    const fits = (t: number) => t >= floor && (on[t] ?? []).every((o) => o.r.from === s.r.from || o.r.to === s.r.to || o.hi + 12 < s.lo || s.hi + 12 < o.lo);
    const partner = s.partner ? track.get(s.partner) : undefined;
    let t = partner !== undefined && fits(partner) ? partner : on.findIndex((list, k) => Boolean(list?.some((o) => o.r.from === s.r.from || o.r.to === s.r.to)) && fits(k));
    if (t < 0) for (t = floor; !fits(t); t++);
    (on[t] ??= []).push(s);
    track.set(s, t);
  }
  const used = [...new Set(track.values())].sort((a, b) => a - b);
  const at = spots(used.length);
  for (const s of segs) apply(s, at[used.indexOf(track.get(s)!)]);
}

function simplify(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    const q = { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
    const last = out[out.length - 1];
    if (last && last.x === q.x && last.y === q.y) continue;
    const prev = out[out.length - 2];
    if (prev && last && ((prev.x === last.x && last.x === q.x) || (prev.y === last.y && last.y === q.y))) out[out.length - 1] = q;
    else out.push(q);
  }
  return out;
}

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** A skill's title: a pill at the top left of its frame, as long as the title (clipped to the frame). */
export function frameTitle(f: Frame): Box & { text: string } {
  const room = f.w - 2 * FRAME_PAD;
  const text = `\u2726 ${clipTo(f.title, Math.max(6, Math.floor((room - 22) / 6.4)))}`;
  return { x: f.x + 8, y: f.y + 3, w: Math.min(room, visualLength(text) * 6.4 + 18), h: 18, text };
}

/**
 * Labels sit on the first stretch after the source with room for them, clear of boxes, skill titles and other labels, and
 * within the area of the boxes where they can be, so a label does not widen the picture.
 * A branch out of a decision always shows (shortened to its first words if needed); other labels show only where they fit.
 */
function placeLabels(routes: Route[], nodes: PlacedNode[], keepClear: Box[]) {
  const boxes: Box[] = [...nodes.map((n) => ({ x: n.x - 4, y: n.y - 4, w: NODE_W + 8, h: NODE_H + 8 })), ...keepClear];
  for (const n of nodes) for (const t of returnTags(n)) boxes.push({ x: t.x - 2, y: t.y - 2, w: t.w + 4, h: TAG_H + 4 });
  const kind = new Map(nodes.map((n) => [n.id, n.kind]));
  const h = 18;
  const box = (c: Pt, w: number): Box => ({ x: c.x - w / 2, y: c.y - h / 2, w, h });
  const area = { x: Math.min(...nodes.map((n) => n.x)), y: Math.min(...nodes.map((n) => n.y)) - FRAME_TOP, r: Math.max(...nodes.map((n) => n.x)) + NODE_W, b: Math.max(...nodes.map((n) => n.y)) + NODE_H + TAG_H };
  const within = (o: Box) => o.x >= area.x && o.x + o.w <= area.r && o.y >= area.y && o.y + o.h <= area.b;
  const spotFor = (r: Route, text: string): Pt | undefined => {
    const w = labelWidth(text);
    const p = r.points;
    for (const inside of [true, false]) {
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1];
        const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
        if (len < (a.y === b.y ? w + 10 : h + 14)) continue;
        for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) {
          const c = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
          if (!boxes.some((o) => overlaps(o, box(c, w))) && (!inside || within(box(c, w)))) return c;
        }
      }
    }
    return undefined;
  };
  // Branches first so they win the best spots.
  const ordered = [...routes].sort((a, b) => Number(kind.get(b.from) === 'decision') - Number(kind.get(a.from) === 'decision'));
  for (const r of ordered) {
    if (!r.short) continue;
    let text = r.short;
    let spot = spotFor(r, text);
    if (!spot && kind.get(r.from) === 'decision') {
      const first = r.label!.split(/[:(,;–—：（，；、]| - /)[0].trim();
      const brief = /\s/.test(first) ? first.split(/\s+/).slice(0, 2).join(' ') : clipTo(first, 12);
      if (brief) { text = shortLabel(brief); spot = spotFor(r, text); }
    }
    if (!spot) { delete r.short; continue; }
    r.short = text;
    r.labelAt = spot;
    boxes.push(box(spot, labelWidth(text)));
  }
}

/** A polyline with softened corners. */
export function roundedPath(points: Pt[], radius = 9): string {
  if (points.length < 2) return '';
  const f = (n: number) => Math.round(n * 10) / 10;
  let d = `M${f(points[0].x)},${f(points[0].y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i - 1], c = points[i], n = points[i + 1];
    const r = Math.min(radius, (Math.abs(c.x - p.x) + Math.abs(c.y - p.y)) / 2, (Math.abs(n.x - c.x) + Math.abs(n.y - c.y)) / 2);
    const towards = (q: Pt) => {
      const len = Math.hypot(q.x - c.x, q.y - c.y) || 1;
      return { x: c.x + ((q.x - c.x) / len) * r, y: c.y + ((q.y - c.y) / len) * r };
    };
    const a = towards(p), b = towards(n);
    d += ` L${f(a.x)},${f(a.y)} Q${f(c.x)},${f(c.y)} ${f(b.x)},${f(b.y)}`;
  }
  const last = points[points.length - 1];
  return `${d} L${f(last.x)},${f(last.y)}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Standalone SVG (exports and the workshop pack)

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Word wrap to at most `lines` lines about `max` Latin characters wide, with an ellipsis when cut. Chinese and Japanese break between any two characters. */
export function wrap(text: string, max: number, lines: number): string[] {
  const tokens = text.trim().match(/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]|[^\s\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]+|\s+/g) ?? [];
  const out: string[] = [];
  let line = '';
  for (const token of tokens) {
    if (/^\s+$/.test(token)) { if (line) line += ' '; continue; }
    if (line.trim() && visualLength((line + token).trimEnd()) > max) { out.push(line.trimEnd()); line = token; } else line += token;
  }
  if (line.trim()) out.push(line.trimEnd());
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    // The last kept line always ends with an ellipsis, shortened as far as it needs to be to fit.
    kept[lines - 1] = `${clipTo(kept[lines - 1], max - 1).replace(/…$/, '').trimEnd()}…`;
    return kept;
  }
  return out.map((l) => clipTo(l, max));
}

/** Fonts for exported pictures, with Japanese, Korean and Chinese faces after the Latin ones. */
const SVG_FONTS = `Segoe UI, 'Yu Gothic UI', Meiryo, 'Malgun Gothic', 'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', 'Hiragino Sans', 'Apple SD Gothic Neo', 'Noto Sans CJK JP', Arial, sans-serif`;

/** A diagram as a standalone SVG picture, with its title when given: the canvas's download and the pictures in the workshop pack. */
export function diagramSvg(d: Diagram, title?: string, words?: DiagramText): string {
  const p = place(d, words);
  const pad = 20, top = title ? 46 : 0;
  const width = Math.ceil(p.width + pad * 2), height = Math.ceil(p.height + pad * 2 + top);
  const ox = pad - p.minX, oy = pad + top - p.minY;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${SVG_FONTS}">`);
  out.push(`<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#2464B4"/></marker><marker id="arrow-back" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#41556F"/></marker></defs>`);
  out.push(`<rect width="${width}" height="${height}" fill="#FFFFFF"/>`);
  if (title) out.push(`<text x="${pad}" y="${pad + 18}" font-size="20" font-weight="600" fill="#0F1725">${esc(title)}</text>`);
  out.push(`<g transform="translate(${ox},${oy})">`);
  for (const f of p.frames) {
    out.push(`<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="16" fill="${FRAME_STYLE.fill}" stroke="${FRAME_STYLE.stroke}" stroke-opacity="0.45" stroke-dasharray="5 4"/>`);
  }
  for (const r of p.routes) {
    out.push(`<path d="${roundedPath(r.points)}" fill="none" stroke="${r.back ? '#41556F' : '#2464B4'}" stroke-width="${r.back ? 1.4 : 1.6}"${r.back ? ' stroke-dasharray="6 5"' : ''} marker-end="url(#${r.back ? 'arrow-back' : 'arrow'})"/>`);
  }
  // Skill titles over the lines that pass behind them; a title shortened to its frame keeps the whole one as its tooltip.
  for (const f of p.frames) {
    const t = frameTitle(f);
    out.push(`<g><title>${esc(f.title)}</title><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="${t.h / 2}" fill="${FRAME_STYLE.fill}"/>`);
    out.push(`<text x="${t.x + 8}" y="${t.y + 13}" font-size="10.5" font-weight="700" fill="${FRAME_STYLE.text}">${esc(t.text)}</text></g>`);
  }
  for (const r of p.routes) {
    if (!r.labelAt || !r.short) continue;
    const w = labelWidth(r.short);
    out.push(`<g>${r.label && r.label !== r.short ? `<title>${esc(r.label)}</title>` : ''}<rect x="${r.labelAt.x - w / 2}" y="${r.labelAt.y - 9}" width="${w}" height="18" rx="9" fill="#FFFFFF" stroke="#D4E3ED"/>`);
    out.push(`<text x="${r.labelAt.x}" y="${r.labelAt.y + 4}" font-size="11" fill="#41556F" text-anchor="middle">${esc(r.short)}</text></g>`);
  }
  for (const n of p.nodes) {
    const s = KIND_STYLE[n.kind] ?? KIND_STYLE.step;
    // Each box's tooltip holds its words in full: its caption, label and tool, which the box may show shortened.
    out.push(`<g transform="translate(${n.x},${n.y})"><title>${esc([n.chip, n.detail || n.label, n.tool].filter(Boolean).join('\n'))}</title>`);
    out.push(`<path d="${shapePath(n.kind)}" fill="${s.tint}" stroke="${s.accent}" stroke-opacity="0.6" stroke-width="1.4"/>`);
    if (n.kind === 'file') out.push(`<path d="${foldPath()}" fill="none" stroke="${s.accent}" stroke-opacity="0.6" stroke-width="1.4"/>`);
    out.push(`<circle cx="28" cy="${NODE_H / 2}" r="15" fill="${s.accent}"/>`);
    out.push(`<g transform="translate(19,${NODE_H / 2 - 9}) scale(0.75)">${iconMarkup(iconFor(n), '#FFFFFF', 2.4)}</g>`);
    const lines = wrap(n.label, 22, 2);
    const rows = 1 + lines.length + (n.tool ? 1 : 0);
    let y = NODE_H / 2 - (rows * 15) / 2 + 11;
    const pills = markPills(n, words);
    const chipRoom = pills.length ? Math.max(4, Math.floor((pills[0].x - n.x - 58) / 7)) : 25;
    out.push(`<text x="52" y="${y}" font-size="9.5" font-weight="600" letter-spacing="0.6" fill="${s.accent}">${esc(wrap(n.chip.toUpperCase(), chipRoom, 1)[0] ?? '')}</text>`);
    for (const line of lines) { y += 15.5; out.push(`<text x="52" y="${y}" font-size="13" font-weight="500" fill="${s.text}">${esc(line)}</text>`); }
    if (n.tool) { y += 14.5; out.push(`<text x="52" y="${y}" font-size="10.5" fill="${s.accent}" font-family="Consolas, monospace">${esc(wrap(n.tool, 24, 1)[0] ?? '')}</text>`); }
    out.push('</g>');
    for (const m of pills) {
      const solid = m.kind === 'app' && !m.suggested;
      const stroke = m.kind === 'app' ? '#2464B4' : '#41556F', color = solid ? '#FFFFFF' : '#1356A0';
      out.push(`<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${MARK_H}" rx="${MARK_H / 2}" fill="${solid ? '#2464B4' : '#FFFFFF'}" stroke="${stroke}"${m.suggested ? ' stroke-dasharray="3 2"' : ''}/>`
        + `<text x="${m.x + m.w / 2}" y="${m.y + 11}" font-size="9.5" font-weight="700" fill="${color}" text-anchor="middle">${esc(m.text)}</text>`);
    }
    for (const t of returnTags(n, words)) {
      out.push(`<g><title>${esc(t.title)}</title><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${TAG_H}" rx="${TAG_H / 2}" fill="#FFFFFF" stroke="#41556F" stroke-dasharray="3 2"/>`
        + `<text x="${t.x + t.w / 2}" y="${t.y + 12}" font-size="10" fill="#41556F" text-anchor="middle">${esc(t.text)}</text></g>`);
    }
  }
  out.push('</g></svg>');
  return out.join('\n');
}
