import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Diagram } from '../model';
import { cellAt, clipTo, diagramSvg, freeze, handoffs, moveTo, NODE_H, NODE_W, place, returnTags, skillGroups, sourcesOf, visualLength, wrap, type Frame, type Placed, type SkillInfo } from './layout';

const read = (file: string) => JSON.parse(readFileSync(join(__dirname, '__fixtures__', file), 'utf8').replace(/^\uFEFF/, '')) as Record<string, Diagram>;
const fixtures = {
  ...read('adventure-works.json'),
  // Modelled on a real bank's workshop: four skills for one process, 13 agent steps, 6 Work IQ calls each drawn as a call and a
  // return, and 7 decisions people make, laid out as a dense grid.
  ...read('dense-review.json'),
};

it('shows actual hand-offs, not adjacent steps or assumed human ownership of a decision', () => {
  const rows = handoffs({
    lanes: [{ id: 'a', kind: 'skill', label: 'Draft' }, { id: 'b', kind: 'user', label: 'Reviewer' }],
    nodes: [
      { id: 'start', kind: 'user', lane: 'b', label: 'Commission' },
      { id: 'test', kind: 'decision', lane: 'a', label: 'Complete?' },
      { id: 'review', kind: 'user', lane: 'b', label: 'Review' },
      { id: 'draft', kind: 'skill', lane: 'a', label: 'Draft' },
    ],
    edges: [
      { id: '1', from: 'draft', to: 'test' }, { id: '2', from: 'test', to: 'review', label: 'Yes' },
      { id: '3', from: 'review', to: 'test', label: 'Recheck' }, { id: '4', from: 'missing', to: 'review' },
    ],
  });
  expect(rows.map(({ node, inputs }) => [node.kind, inputs.map(({ from }) => from.id)])).toEqual([
    ['user', []], ['decision', ['draft', 'review']], ['user', ['test']],
  ]);
  expect(rows[2].inputs[0].edge.label).toBe('Yes');
});

/** Stretches where two lines run along one another (more than 2px, less than 1px apart), other than lines from one box or into one box. */
function sharedStretches(p: Placed): string[] {
  const segs = p.routes.flatMap((r) => r.points.slice(1).map((b, i) => ({ r, a: r.points[i], b })));
  const found: string[] = [];
  segs.forEach((s, i) => {
    for (const t of segs.slice(i + 1)) {
      if (s.r.from === t.r.from || s.r.to === t.r.to) continue;
      const across = s.a.y === s.b.y && t.a.y === t.b.y && Math.abs(s.a.y - t.a.y) < 1;
      const down = s.a.x === s.b.x && t.a.x === t.b.x && Math.abs(s.a.x - t.a.x) < 1;
      if (!across && !down) continue;
      const k = across ? 'x' : 'y';
      const shared = Math.min(Math.max(s.a[k], s.b[k]), Math.max(t.a[k], t.b[k])) - Math.max(Math.min(s.a[k], s.b[k]), Math.min(t.a[k], t.b[k]));
      if (shared > 2) found.push(`${s.r.id} runs along ${t.r.id} for ${Math.round(shared)}px`);
    }
  });
  return found;
}

function check(p: Placed) {
  const cells = new Set(p.nodes.map((n) => `${n.col},${n.row}`));
  expect(cells.size).toBe(p.nodes.length);
  for (const r of p.routes) {
    const pts = r.points;
    expect(pts.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      // Every stretch runs straight across or straight down.
      expect(a.x === b.x || a.y === b.y).toBe(true);
      // And never through a box.
      for (const n of p.nodes) {
        const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
        const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
        const inside = x2 > n.x + 1 && x1 < n.x + NODE_W - 1 && y2 > n.y + 1 && y1 < n.y + NODE_H - 1;
        expect(inside, `${r.id} crosses ${n.id}`).toBe(false);
      }
    }
    const s = p.nodes.find((n) => n.id === r.from)!, t = p.nodes.find((n) => n.id === r.to)!;
    if (r.drop) {
      // The information a step reads drops straight into the top of the step below it.
      expect([t.col, t.row]).toEqual([s.col, s.row + 1]);
      expect(pts).toEqual([{ x: s.x + NODE_W / 2, y: s.y + NODE_H }, { x: t.x + NODE_W / 2, y: t.y }]);
      continue;
    }
    expect(pts[0]).toEqual({ x: s.x + NODE_W, y: s.y + NODE_H / 2 });
    expect(pts[pts.length - 1]).toEqual({ x: t.x, y: t.y + NODE_H / 2 });
  }
  // No line runs along another, unless both leave the same box (a fork) or enter the same box (a join).
  expect(sharedStretches(p)).toEqual([]);
}

/** Every return to an earlier step is a tag on its source, unless it is drawn as a short arc to the box beside it on its row. */
function returnsAreTags(d: Diagram, p: Placed) {
  const order = new Map(d.nodes.map((n, i) => [n.id, i]));
  const at = new Map(p.nodes.map((n) => [n.id, n]));
  const led = new Set(d.edges.map((e) => e.to));
  for (const e of d.edges) {
    const s = at.get(e.from)!, t = at.get(e.to)!;
    const tagged = (s.returns ?? []).some((r) => r.edge === e.id);
    const drawn = p.routes.find((r) => r.id === e.id);
    expect(Number(tagged) + Number(Boolean(drawn)), `${e.id} once`).toBe(1);
    if (order.get(e.from)! < order.get(e.to)! || !led.has(e.from)) expect(tagged, `${e.id} goes forward`).toBe(false);
    else if (drawn) expect(drawn.back && s.row === t.row && Math.abs(s.col - t.col) === 1, `${e.id} returns beside its source`).toBe(true);
  }
}

/** The dense fixture with a few boxes dropped where a person might put them. */
function arranged(): Diagram {
  const d = freeze(fixtures['credit-review-toBe']);
  const at = new Map(place(d).nodes.map((n) => [n.id, n]));
  return moveTo(d, [['n8', 'n13'], ['n29', 'n1'], ['n20', 'n24'], ['n12', 'n26']].map(([a, b]) => ({ id: a, x: at.get(b)!.x, y: at.get(b)!.y })));
}

describe('lane-free layout', () => {
  for (const [name, d] of Object.entries(fixtures)) {
    it(`lays out ${name} on one wide page with clean routes`, () => {
      const p = place(d);
      check(p);
      const tags = p.nodes.reduce((sum, n) => sum + (n.returns?.length ?? 0), 0);
      expect(p.routes.length + tags).toBe(d.edges.length);
      const aspect = p.width / p.height;
      expect(aspect).toBeGreaterThan(1.2);
      expect(aspect).toBeLessThan(3.2);
      expect(p.width).toBeLessThan(2400);
      expect(diagramSvg(d, name)).toContain('<svg');
    });

    it(`turns the returns in ${name} into tags, laid out or arranged by a person`, () => {
      returnsAreTags(d, place(d));
      const frozen = freeze(d);
      const p = place(frozen);
      check(p);
      returnsAreTags(frozen, p);
    });
  }

  it('keeps the boxes of an arranged diagram where the person put them, with clean routes and returns as tags', () => {
    const d = arranged();
    const p = place(d);
    for (const n of p.nodes) {
      const own = d.nodes.find((m) => m.id === n.id)!;
      expect([n.x, n.y], n.id).toEqual([own.x, own.y]);
    }
    check(p);
    returnsAreTags(d, p);
  });

  it('draws a return to the box beside it as a short arc where it is clear, and any other return as a tag', () => {
    const d = {
      lanes: [{ id: 'l1', label: 'Finance', kind: 'role' }],
      nodes: [
        { id: 'a', lane: 'l1', kind: 'step', label: 'Collect figures' },
        { id: 'b', lane: 'l1', kind: 'step', label: 'Check figures' },
        { id: 'c', lane: 'l1', kind: 'decision', label: 'Figures tie out?' },
        { id: 'd', lane: 'l1', kind: 'step', label: 'Send the pack' },
        // A checklist listed after the step that reads it: an input, never a return.
        { id: 'f', lane: 'l1', kind: 'file', label: 'Review checklist' },
      ],
      edges: [
        { id: 'e1', from: 'a', to: 'b' }, { id: 'e2', from: 'b', to: 'c' },
        { id: 'e3', from: 'c', to: 'b', label: 'no: check again' }, { id: 'e4', from: 'c', to: 'd', label: 'yes' },
        { id: 'e5', from: 'd', to: 'a', label: 'next month' }, { id: 'e6', from: 'f', to: 'c' },
      ],
    } as unknown as Diagram;
    const p = place(d);
    check(p);
    returnsAreTags(d, p);
    const arc = p.routes.find((r) => r.id === 'e3')!;
    expect(arc.back).toBe(true);
    expect(p.nodes.find((n) => n.id === 'd')!.returns?.map((r) => r.to)).toEqual(['a']);
    expect(p.routes.find((r) => r.id === 'e6')?.back).toBe(false);
  });

  it('fits several return tags within the width of their box', () => {
    const d = {
      lanes: [{ id: 'l1', label: 'Finance', kind: 'role' }],
      nodes: ['Collect the monthly figures', 'Check the figures against the ledger', 'Draft the commentary', 'Approve the pack']
        .map((label, i) => ({ id: `n${i}`, lane: 'l1', kind: 'step', label })),
      edges: [['n0', 'n1'], ['n1', 'n2'], ['n2', 'n3'], ['n3', 'n0'], ['n3', 'n1']].map(([from, to], i) => ({ id: `e${i}`, from, to })),
    } as unknown as Diagram;
    const n = place(d).nodes.find((x) => x.id === 'n3')!;
    const tags = returnTags(n);
    expect(tags).toHaveLength(2);
    for (const t of tags) {
      expect(t.x).toBeGreaterThanOrEqual(n.x);
      expect(t.x + t.w).toBeLessThanOrEqual(n.x + NODE_W);
      expect(t.text.startsWith('↩ ')).toBe(true);
    }
    expect(tags[0].x).toBeGreaterThan(tags[1].x + tags[1].w);
  });

  it('keeps feeders beside the step that uses them and the main path on one row', () => {
    const p = place(fixtures['seasonal-asIs']);
    const at = new Map(p.nodes.map((n) => [n.label, n]));
    const library = at.get('Range Forum library')!, copy = at.get('Copy last brief and edit')!;
    expect(copy.col - library.col).toBe(1);
    expect(library.row).toBeLessThan(copy.row);
    const start = at.get('Send two-line commission')!;
    expect(copy.row).toBe(start.row);
  });

  it('swaps a box dropped onto another and keeps everything else where it was', () => {
    const d = freeze(fixtures['recovery-asIs']);
    const before = place(d);
    const a = before.nodes[1], b = before.nodes[2];
    const after = place(moveTo(d, [{ id: a.id, x: b.x + 20, y: b.y - 10 }]));
    const byId = new Map(after.nodes.map((n) => [n.id, n]));
    expect(cellAt(byId.get(a.id)!.x, byId.get(a.id)!.y)).toEqual({ col: b.col, row: b.row });
    expect(cellAt(byId.get(b.id)!.x, byId.get(b.id)!.y)).toEqual({ col: a.col, row: a.row });
    for (const n of before.nodes.slice(3)) expect([byId.get(n.id)!.col, byId.get(n.id)!.row]).toEqual([n.col, n.row]);
    check(after);
  });

  it('places new boxes in an arranged diagram on a free cell beside their neighbours', () => {
    const d = freeze(fixtures['recovery-asIs']);
    d.nodes.push({ id: 'new', lane: d.lanes[0].id, kind: 'step', label: 'Added later' });
    d.edges.push({ id: 'enew', from: d.nodes[0].id, to: 'new' });
    const p = place(d);
    check(p);
    const added = p.nodes.find((n) => n.id === 'new')!, from = p.nodes[0];
    expect(Math.abs(added.col - from.col) + Math.abs(added.row - from.row)).toBeLessThanOrEqual(3);
  });

  it('keeps where a step comes from when a person arranges or moves the boxes', () => {
    const d = fixtures['recovery-asIs'];
    const sourced = { ...d, nodes: d.nodes.map((n, i) => (i === 0 ? { ...n, source: 'Store call log.xlsx', quote: 'we ring three stores' } : n)) };
    const moved = moveTo(freeze(sourced), [{ id: sourced.nodes[0].id, x: 0, y: 0 }]);
    expect(moved.nodes[0]).toMatchObject({ source: 'Store call log.xlsx', quote: 'we ring three stores' });
    expect(place(moved).nodes.find((n) => n.id === sourced.nodes[0].id)).toMatchObject({ source: 'Store call log.xlsx', quote: 'we ring three stores' });
  });
});

describe('skills on the agent diagram', () => {
  type Box = { x: number; y: number; w: number; h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const inside = (n: { x: number; y: number }, f: Frame) => n.x >= f.x && n.x + NODE_W <= f.x + f.w && n.y >= f.y && n.y + NODE_H <= f.y + f.h;

  for (const name of ['recovery-toBe', 'seasonal-toBe']) {
    it(`draws each skill of ${name} around its own steps and tool calls`, () => {
      const d = fixtures[name];
      const p = place(d);
      check(p);
      const { of } = skillGroups(d);
      const sources = sourcesOf(d);
      const at = new Map(p.nodes.map((n) => [n.id, n]));
      expect(p.frames.length).toBeGreaterThan(1);
      for (const n of p.nodes) {
        const key = of.get(n.id);
        const step = sources.get(n.id);
        // The information a step reads, drawn above the step, sits only in the frame of the step's own skill.
        if (step && at.get(step)!.row > n.row) {
          for (const f of p.frames) if (overlap({ x: n.x, y: n.y, w: NODE_W, h: NODE_H }, f)) expect(f.key, `${n.id} over ${step}`).toBe(of.get(step));
          continue;
        }
        // A skill's box sits inside one of that skill's frames; a person, a file or a decision people make stays outside them all.
        if (key) expect(p.frames.some((f) => f.key === key && inside(n, f)), `${n.id} in ${key}`).toBe(true);
        else expect(p.frames.some((f) => overlap({ x: n.x, y: n.y, w: NODE_W, h: NODE_H }, f)), `${n.id} outside`).toBe(false);
      }
      for (const a of p.frames) for (const b of p.frames) if (a !== b) expect(overlap(a, b), `${a.title} / ${b.title}`).toBe(false);
      for (const f of p.frames) {
        expect(f.x).toBeGreaterThanOrEqual(p.minX);
        expect(f.y).toBeGreaterThanOrEqual(p.minY);
      }
      expect(diagramSvg(d, name)).toContain('\u2726');
    });
  }

  it('puts each tool call in the skill that makes it', () => {
    const d = {
      lanes: [{ id: 'u', label: 'User', kind: 'user' }, { id: 'a', label: 'Triage', kind: 'skill' }, { id: 'b', label: 'Weekly report', kind: 'skill' }, { id: 's', label: 'Systems', kind: 'system' }],
      nodes: [
        { id: 'n1', lane: 'u', kind: 'user', label: 'Ask for triage' },
        { id: 'n2', lane: 'a', kind: 'skill', label: 'Sort the queue', skill: 'triage' },
        { id: 'n3', lane: 's', kind: 'mcp', label: 'Read tickets', tool: 'list_tickets' },
        { id: 'n4', lane: 's', kind: 'mcp', label: 'Flag a ticket', tool: 'flag_ticket', skill: 'triage' },
        { id: 'n5', lane: 'u', kind: 'user', label: 'Check the flags' },
        { id: 'n6', lane: 'b', kind: 'skill', label: 'Write the report' },
        { id: 'n7', lane: 's', kind: 'mcp', label: 'Save the report', tool: 'save_report' },
        { id: 'n8', lane: 's', kind: 'workiq', label: 'Email the team', tool: 'SendEmail' },
      ],
      edges: ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'].slice(1).map((to, i) => ({ id: `e${i}`, from: `n${i + 1}`, to })),
    } as unknown as Diagram;
    const info: SkillInfo = { uses: { list_tickets: ['triage', 'report'], save_report: ['report'] }, titles: { triage: 'Triage tickets', report: 'Weekly report' } };
    const { of } = skillGroups(d, info);
    expect(of.get('n3')).toBe('triage');
    expect(of.get('n4')).toBe('triage');
    expect(of.get('n7')).toBe('report');
    expect(of.get('n8')).toBe('report');
    expect(of.has('n1') || of.has('n5')).toBe(false);

    const p = place(d, { skills: info });
    check(p);
    expect(p.frames.map((f) => f.title)).toEqual(['Triage tickets', 'Weekly report']);
    const at = new Map(p.nodes.map((n) => [n.id, n]));
    for (const [a, b] of [['n2', 'n3'], ['n3', 'n4'], ['n6', 'n7'], ['n7', 'n8']]) {
      expect([at.get(b)!.row, at.get(b)!.col]).toEqual([at.get(a)!.row, at.get(a)!.col + 1]);
    }
    // Inside a frame a box is captioned by what it is, since the frame names the skill.
    expect(at.get('n2')!.chip).toBe('Step');
    expect(at.get('n3')!.chip).toBe('MCP tool');
  });

  it('keeps the flow layout for a diagram without skills', () => {
    const p = place(fixtures['recovery-asIs']);
    expect(p.frames).toEqual([]);
  });

  it('draws a Cowork skill as its tasks side by side, each with what it reads straight above it', () => {
    const S = 'credit-review';
    const d = {
      lanes: [{ id: 'u', label: 'User', kind: 'user' }, { id: 'k', label: 'Credit review', kind: 'skill' }, { id: 'w', label: 'Work IQ', kind: 'workiq' },
        { id: 'p', label: 'Plugins', kind: 'connector' }, { id: 'f', label: 'Files', kind: 'file' }],
      nodes: [
        { id: 'n1', lane: 'u', kind: 'user', label: "Ask for this month's reviews" },
        { id: 'n2', lane: 'w', kind: 'workiq', label: 'Notes and emails', tool: 'SearchM365', skill: S },
        { id: 'n3', lane: 'k', kind: 'skill', label: 'Gathers the review pack', skill: S },
        { id: 'n4', lane: 'f', kind: 'file', label: "Last year's paper" },
        { id: 'n5', lane: 'k', kind: 'skill', label: 'Spreads the accounts', skill: S },
        { id: 'n6', lane: 'p', kind: 'connector', label: 'Customer record', tool: 'Dynamics 365 Sales', skill: S },
        { id: 'n7', lane: 'k', kind: 'skill', label: 'Tests the covenants', skill: S },
        { id: 'n8', lane: 'k', kind: 'skill', label: 'Drafts the credit paper', skill: S },
        { id: 'n9', lane: 'f', kind: 'file', label: 'Draft paper and workbook' },
        { id: 'n10', lane: 'u', kind: 'decision', label: 'Paper ready to sign?' },
        { id: 'n11', lane: 'u', kind: 'user', label: 'Signs off the paper' },
      ],
      edges: [['n1', 'n3'], ['n2', 'n3'], ['n3', 'n5'], ['n4', 'n5'], ['n5', 'n7'], ['n6', 'n7'], ['n7', 'n8'], ['n8', 'n9'], ['n9', 'n10'], ['n10', 'n11', 'yes'], ['n10', 'n5', 'no: figures wrong']]
        .map(([from, to, label], i) => ({ id: `e${i}`, from, to, ...(label ? { label } : {}) })),
    } as unknown as Diagram;
    expect([...sourcesOf(d)]).toEqual([['n2', 'n3'], ['n4', 'n5'], ['n6', 'n7']]);
    const p = place(d);
    check(p);
    returnsAreTags(d, p);
    const at = new Map(p.nodes.map((n) => [n.id, n]));
    // The four tasks in one row, in one frame that also holds what they read.
    expect(new Set(['n3', 'n5', 'n7', 'n8'].map((id) => at.get(id)!.row)).size).toBe(1);
    expect(p.frames.map((f) => f.key)).toEqual([S]);
    for (const [source, step] of [['n2', 'n3'], ['n4', 'n5'], ['n6', 'n7']]) {
      expect([at.get(source)!.col, at.get(source)!.row]).toEqual([at.get(step)!.col, at.get(step)!.row - 1]);
      expect(p.routes.find((r) => r.from === source)!.drop).toBe(true);
    }
    const f = p.frames[0];
    for (const id of ['n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8']) expect(at.get(id)!.y).toBeGreaterThanOrEqual(f.y);
  });
});

describe('text in any script', () => {
  it('measures Chinese and Japanese characters as about twice as wide', () => {
    expect(visualLength('abc')).toBe(3);
    expect(visualLength('请款')).toBeCloseTo(3.7);
    expect(clipTo('一二三四五六七八九十', 8)).toBe('一二三…');
    expect(clipTo('short', 8)).toBe('short');
  });

  it('wraps Japanese between characters and Latin text between words', () => {
    const lines = wrap('請求書の照合と承認を自動化します', 12, 3);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(visualLength(line)).toBeLessThanOrEqual(12);
    expect(lines.join('')).toBe('請求書の照合と承認を自動化します');
    expect(wrap('Match invoices to purchase orders', 16, 2)).toEqual(['Match invoices', 'to purchase…']);
  });

  it('always ends a cut line with an ellipsis, even when the kept line nearly fills the width', () => {
    const [english] = wrap('aaaa bbbb cccc dddd', 9, 1);
    expect(english.endsWith('…')).toBe(true);
    expect(visualLength(english)).toBeLessThanOrEqual(9);
    const [japanese] = wrap('経理部買掛金担当チームリーダー補佐', 25, 1);
    expect(japanese.endsWith('…')).toBe(true);
    expect(visualLength(japanese)).toBeLessThanOrEqual(25);
  });

  it('labels the kinds of boxes in the language it is given', () => {
    const d = { lanes: [{ id: 'l1', label: 'Finance' }], nodes: [{ id: 'a', lane: 'l1', kind: 'step', label: 'A' }, { id: 'b', lane: 'l1', kind: 'step', label: 'B' }], edges: [{ id: 'e', from: 'a', to: 'b' }] } as unknown as Diagram;
    const svg = diagramSvg(d, 'Aujourd’hui', { kind: () => 'Étape' });
    expect(svg).toContain('Aujourd’hui');
    expect(svg).toMatch(/Yu Gothic UI/);
  });
});
