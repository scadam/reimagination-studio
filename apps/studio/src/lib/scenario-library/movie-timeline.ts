/**
 * The timeline of a promoted skill's movie (the window.__TL the player's engine draws every frame from), worked out as the scenario
 * library's movies work theirs out: the same beats in the same order with the same timings, from how long the words are, how many
 * steps Cowork shows, how tall the cards are once laid out, and where each file's content sits. Pure and deterministic.
 */

/** One block of the conversation: when it appears, when its step is done (its tick) and when it folds away. */
export type TLBlock = { id: string; at: number; ok?: number; until?: number; icon?: string; vis?: [number, number][] };
/** One file view: its kind, the times it opens and closes, its name and icon, and where it scrolls to. */
export type TLView = {
  k: 'xl' | 'doc' | 'html' | 'ppt'; i: number; a: number; b: number; xh: number; name: string; icon: string;
  scroll: { t: number; y?: number; h?: number; d?: number }[];
  slides?: { t: number; s: number }[]; thH?: number; railH?: number; total?: number;
};
/** The timeline the engine reads. */
export type Timeline = Record<string, unknown> & { dur: number; endA: number; blocks: TLBlock[]; views: TLView[] };

/** What the timeline is worked out from. */
export type TimelineInput = {
  prompt: string;
  /** The title card's heading and subtitle, which set how long the card stays. */
  titleChars: number;
  /** The action lines of each of the four steps. */
  acts: number[];
  /** The lengths of the messages after the first and third steps (with the first's bullets), in characters. */
  m2Chars: number; m4Chars: number; mcChars: number;
  /** The natural heights of the welcome and result cards in the conversation, in pixels. */
  wcHeight: number; rcHeight: number;
  /** How many files the run saved, and the views the movie opens, in order. */
  files: number;
  views: ({ k: 'xl'; name: string; left: number; width: number; scroll: [number, number] } | { k: 'doc'; name: string; pages: number } | { k: 'html'; name: string; headings: number } | { k: 'ppt'; name: string; slides: number[]; total: number; thH: number; railH: number })[];
  /** Two source previews shown while Cowork reads, at most. */
  pops: number;
  captions: { title: string; text: string }[];
  status: string[];
};

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const ICON: Record<string, string> = { xl: 'f-excel', doc: 'f-word', html: 'f-html', ppt: 'f-ppt' };
/** How fast the conversation scrolls through a card that does not fit, in pixels a second, and the shortest and longest scroll. */
const WC_SCROLL = { rate: 200, min: 3.0, max: 3.8, base: 2.5 };
const RC_SCROLL = { rate: 180, min: 5.5, max: 7.5, base: 4.0 };
/** The paces the file views may be slowed to, so the movie runs at least as long as the library's. */
const PACES = [1, 1.0716, 1.1715, 1.286, 1.4];
const MIN_LENGTH = 96.25;
/** The conversation's visible height while the composer sits under it. */
const VIEW_H = 534;

/** The movie's timeline, from the lengths and measurements of its parts. */
export function buildTimeline(x: TimelineInput): Timeline {
  const titleB = r3(Math.max(5.2, 2.7 + x.titleChars / 60));
  const focus = r3(titleB + 1.4), typeA = r3(focus + 0.3), cps = 20;
  const task = r3(typeA + x.prompt.length / cps + 1.6);
  const skillA = r3(task + 1.6), wsOpen = r3(skillA + 0.5);
  const wcAt = r3(task + 4.0);
  const wcDist = Math.max(0, x.wcHeight + 80 - VIEW_H);
  const wcD = r3(Math.min(WC_SCROLL.max, Math.max(WC_SCROLL.min, WC_SCROLL.base + wcDist / WC_SCROLL.rate)));
  const qA = r3(wcAt + 2.3 + wcD + 1.1);
  const qHover = r3(qA + 2), qSel = r3(qA + 2.55), qSubmit = r3(qA + 3.85), qB = r3(qA + 4.1);

  // The four steps: each step's lines tick off in turn; summaries and messages after the first and third.
  const gapOf = (n: number) => Math.min(1, Math.max(0.62, 4.2 / Math.max(1, n)));
  const okOf = (g: number) => Math.min(0.75, 0.8 * g);
  const read = (chars: number) => Math.min(2.2, Math.max(1.35, 1.0 + 0.0022 * chars));
  const blocks: TLBlock[] = [
    { id: 'div1', at: r3(task + 0.2) }, { id: 'u1', at: r3(task + 0.3) },
    { id: 'a0a', at: r3(task + 1.0), until: r3(task + 3.4) }, { id: 'a0b', at: skillA, until: r3(task + 3.4), icon: 'skill' },
    { id: 'a0c', at: r3(task + 2.4), until: r3(task + 3.15) }, { id: 's0', at: r3(task + 3.4) }, { id: 'm1', at: r3(task + 3.5) }, { id: 'wc', at: wcAt },
    { id: 'u2', at: r3(qB + 0.1) },
  ];
  const stepActs = (k: number, start: number) => {
    const n = x.acts[k], g = gapOf(n), ok = okOf(g);
    const list: TLBlock[] = [];
    for (let i = 0; i < n; i++) list.push({ id: `a${k + 1}${String.fromCharCode(97 + i)}`, at: r3(start + 0.1 + i * g), ok: r3(start + 0.1 + i * g + ok) });
    return list;
  };
  const S1 = r3(qB + 0.9);
  const a1 = stepActs(0, S1);
  const s1 = r3(a1[a1.length - 1].ok! + 0.5), m2 = r3(s1 + 0.1);
  const E1 = r3(m2 + read(x.m2Chars));
  const S2 = r3(E1 + 0.2);
  const a2 = stepActs(1, S2);
  const E2 = r3(a2[a2.length - 1].ok! + 0.6);
  const S3 = r3(E2 + 0.2);
  const a3 = stepActs(2, S3);
  const s2 = r3(a3[a3.length - 1].ok! + 0.5), m4 = r3(s2 + 0.1);
  const E3 = r3(m4 + read(x.m4Chars));
  const S4 = r3(E3 + 0.2);
  const a4 = stepActs(3, S4);
  const s3 = r3(a4[a4.length - 1].ok! + 0.5);
  const E4 = r3(s3 + 0.1);
  for (const b of a1) b.until = s1;
  for (const b of [...a2, ...a3]) b.until = s2;
  for (const b of a4) b.until = s3;
  const rcAt = r3(s3 + 0.3);
  const rcDist = Math.max(0, x.rcHeight + 80 - VIEW_H);
  const rcD = r3(Math.min(RC_SCROLL.max, Math.max(RC_SCROLL.min, RC_SCROLL.base + rcDist / RC_SCROLL.rate)));
  const mcAt = r3(rcAt + 2.2 + rcD + 0.8);
  const fcAt = r3(mcAt + Math.min(4, Math.max(2.68, 0.6 + 0.005 * x.mcChars)));
  blocks.push(...a1, { id: 's1', at: s1 }, { id: 'm2', at: m2 }, ...a2, ...a3, { id: 's2', at: s2 }, { id: 'm4', at: m4 }, ...a4, { id: 's3', at: s3 },
    { id: 'rc', at: rcAt }, { id: 'mc', at: mcAt }, { id: 'fc', at: fcAt }, { id: 'acts', at: r3(fcAt + 0.3) },
    { id: 'stat', at: r3(task + 0.6), vis: [[r3(task + 0.6), r3(qA - 0.2)], [r3(qB + 0.3), r3(E4 - 0.2)]] });
  const outA = r3(S4 + 2.08);
  const outFiles = Array.from({ length: x.files }, (_, i) => r3(outA + 0.1 + i * 0.4));

  // The file views, at the slowest pace the library uses that makes the movie long enough.
  const plan = (pace: number) => {
    const views: TLView[] = [];
    const fcHover: [number, number][] = [];
    let a = r3(fcAt + 1.95);
    fcHover.push([r3(fcAt + 1.3), a]);
    x.views.forEach((v, i) => {
      if (i > 0) { const prev = views[i - 1].b; fcHover.push([r3(prev + 0.55), r3(prev + 1.2)]); a = r3(prev + 1.2); }
      const base = { i, a, name: v.name, icon: ICON[v.k] };
      if (v.k === 'xl') {
        const b = r3(a + 7.035 * pace);
        views.push({ k: 'xl', ...base, scroll: [{ t: r3(a - 0.05), y: 0 }, { t: r3(a + 2.695 * pace), y: v.scroll[0], d: 1.6 }, { t: r3(a + 5.215 * pace), y: v.scroll[1], d: 1.5 }], b, xh: r3(b - 0.5) });
      } else if (v.k === 'doc') {
        const stops = Math.max(0, Math.min(v.pages, 3) - 1);
        const scroll: TLView['scroll'] = [{ t: r3(a - 0.05), y: 0 }];
        for (let k = 1; k <= stops; k++) scroll.push({ t: r3(a + (2.03 + (k - 1) * 1.715) * pace), y: Math.round(k * 923.1 - 6), d: 1.3 });
        const b = r3(a + (stops ? 2.03 + (stops - 1) * 1.715 + 1.68 : 3.5) * pace);
        views.push({ k: 'doc', ...base, scroll, b, xh: r3(b - 0.5) });
      } else if (v.k === 'ppt') {
        // The first slide shows for 2.41 s, each next one for 1.61 s, and the last for 2.31 s before the deck closes.
        const off = (k: number) => (k === 0 ? 0 : 2.41 + (k - 1) * 1.61);
        const slides = v.slides.map((s, k) => ({ t: r3(a + off(k) * pace), s }));
        const b = r3(a + (off(Math.max(0, v.slides.length - 1)) + 2.31) * pace);
        views.push({ k: 'ppt', ...base, scroll: [], slides, total: v.total, thH: v.thH, railH: v.railH, b, xh: r3(b - 0.5) });
      } else {
        const hs = [0, 1, 3, 5].map((h) => Math.min(h, Math.max(0, v.headings - 1))).filter((h, k, arr) => arr.indexOf(h) === k);
        const scroll: TLView['scroll'] = [{ t: r3(a - 0.05), y: 0 }, ...hs.map((h, k) => ({ t: r3(a + (1.785 + k * 1.82) * pace), h, d: 1.4 }))];
        views.push({ k: 'html', ...base, scroll, b: r3(a + 9.205 * pace), xh: r3(a + 9.205 * pace - 0.5) });
      }
    });
    const last = views[views.length - 1];
    const endA = r3((last ? last.b : a) - 0.9);
    return { views, fcHover, endA, dur: r3(endA + 7.2) };
  };
  let views = plan(1);
  for (const pace of PACES) { views = plan(pace); if (views.dur >= MIN_LENGTH) break; }
  const { endA, dur } = views;
  const V = views.views;
  const va = V[0]?.a ?? fcAt + 2;
  const htmlView = V.find((v) => v.k === 'html');
  if (htmlView) delete (htmlView as Partial<TLView>).xh;
  for (const v of V) if (v.k === 'ppt') delete (v as Partial<TLView>).scroll;

  // The camera: on the composer while the request is typed, on each card, the workspace's steps and each file.
  const xl = x.views.find((v) => v.k === 'xl') as Extract<TimelineInput['views'][number], { k: 'xl' }> | undefined;
  const cam: Record<string, number>[] = [
    { t: 0, z: 1, x: 640, y: 360 }, { t: r3(titleB + 0.3), d: 1.2, z: 1.34, x: 664, y: 352 }, { t: r3(task - 0.4), d: 0.9, z: 1, x: 640, y: 360 },
    { t: r3(wcAt - 0.1), d: 1.1, z: 1.34, x: 516, y: 390 }, { t: r3(qA - 0.1), d: 1, z: 1.28, x: 516, y: 470 }, { t: r3(qB + 0.3), d: 1, z: 1, x: 640, y: 360 },
    { t: r3(s1 + 0.2), d: 0.9, z: 1.3, x: 516, y: 385 }, { t: r3(Math.max(S2 + 1.0, m2 + 3.2)), d: 0.9, z: 1, x: 640, y: 360 },
    { t: r3(s2 + 0.2), d: 0.9, z: 1.3, x: 516, y: 385 }, { t: r3(S4 - 0.1), d: 1, z: 1.4, x: 830, y: 257 }, { t: r3(S4 + 0.98), d: 0.9, z: 1, x: 640, y: 360 },
    { t: r3(E4 - 0.1), d: 1.1, z: 1.34, x: 516, y: 390 }, { t: r3(mcAt - 0.3), d: 1.1, z: 1.18, x: 560, y: 415 }, { t: r3(fcAt + 1.9), d: 0.9, z: 1, x: 640, y: 360 },
  ];
  V.forEach((v, i) => {
    if (v.k === 'xl' && xl) {
      const z1 = r3(Math.min(1.6, 1280 / (xl.width + 48))), z2 = r3(Math.min(1.5, 1280 / (xl.width + 176)));
      const cx = Math.round(xl.left + xl.width / 2);
      cam.push({ t: r3(v.a + 0.95), d: 1.2, z: z1, x: cx, y: 250 }, { t: r3(v.scroll[1].t - 0.2), d: 1.4, z: z2, x: cx + 30, y: 330 }, { t: r3(v.b - 0.8), d: 0.8, z: 1, x: 640, y: 360 });
    } else if (v.k === 'doc') {
      cam.push({ t: r3(v.a + 0.05), d: 1, z: 1.3, x: 664, y: 300 }, { t: r3(v.b - 0.8), d: 0.8, z: 1, x: 640, y: 360 });
    } else if (v.k === 'ppt') {
      cam.push({ t: r3(v.a + 0.05), d: 1, z: 1, x: 640, y: 360 }, { t: r3(v.b - 0.8), d: 0.8, z: 1, x: 640, y: 360 });
    } else if (i === V.length - 1) {
      cam.push({ t: r3(v.a + 0.25), d: 1, z: 1.08, x: 640, y: 360 }, { t: r3(endA - 0.5), d: 0.6, z: 1, x: 640, y: 360 });
    } else cam.push({ t: r3(v.a + 0.25), d: 1, z: 1.08, x: 640, y: 360 }, { t: r3(v.b - 0.8), d: 0.8, z: 1, x: 640, y: 360 });
  });
  cam.sort((p, q) => p.t - q.t);

  // The cursor: typing, sending, choosing the sample files, then opening and closing each file.
  const cur: Record<string, unknown>[] = [
    { t: r3(titleB + 0.1), x: 860, y: 600 }, { t: r3(titleB + 0.4), x: 860, y: 600 }, { t: r3(focus - 0.1), x: 470, y: 322 }, { t: r3(task - 1.3), x: 470, y: 322 },
    { t: r3(task - 0.7), el: '#hsend', at: r3(task - 1.0) }, { t: task, el: '#hsend', at: r3(task - 1.0) },
    { t: r3(qA + 1), x: 600, y: 330 }, { t: r3(qA + 2.3), el: '#q1 .ot', ax: 0.3, at: r3(qA + 2.1) }, { t: r3(qA + 3), el: '#q1 .ot', ax: 0.3, at: r3(qA + 2.1) },
    { t: r3(qA + 3.7), el: '#qbtn', at: r3(qA + 3.1) }, { t: r3(qB + 0.4), el: '#qbtn', at: r3(qA + 3.1) },
    { t: r3(fcAt + 0.5), x: 720, y: 470 }, { t: r3(fcAt + 1.5), el: '#fc0', ax: 0.35, at: r3(fcAt + 0.8) }, { t: r3(va + 0.45), el: '#fc0', ax: 0.35, at: r3(fcAt + 0.8) },
  ];
  const curVis: [number, number][] = [[r3(titleB + 0.1), r3(task - 0.05)], [r3(qA + 0.9), r3(qB + 0.5)], [r3(fcAt + 0.4), r3(va + 0.35)]];
  const clicks = [focus, r3(task - 0.6), qSel, qSubmit, r3(fcAt + 1.8)];
  V.forEach((v, i) => {
    const next = V[i + 1];
    if (!next) return;
    cur.push({ t: r3(v.b - 1.4), x: 1150, y: 160 }, { t: r3(v.b - 0.6), el: '#vx', at: r3(v.a + 1.0) }, { t: v.b, el: '#vx', at: r3(v.a + 1.0) },
      { t: r3(v.b + 0.75), el: `#fc${i + 1}`, ax: i + 1 === V.length - 1 ? 0.3 : 0.35, at: r3(fcAt + 0.8) }, { t: r3(next.a + 0.45), el: `#fc${i + 1}`, ax: i + 1 === V.length - 1 ? 0.3 : 0.35, at: r3(fcAt + 0.8) });
    curVis.push([r3(v.b - 1.5), r3(next.a + 0.35)]);
    clicks.push(r3(v.b - 0.15), r3(v.b + 1.05));
  });

  // The conversation's scroll: to the welcome card and through it, back to the bottom, then the same for the result card.
  const scr = [
    { t: 0, m: 'bottom' }, { t: wcAt, m: 'top', id: 'wc', off: 80, d: 0.8 }, { t: r3(wcAt + 2.3), m: 'end', id: 'wc', off: 0, d: wcD }, { t: qA, m: 'bottom', d: 0.6 },
    { t: rcAt, m: 'top', id: 'rc', off: 80, d: 0.8 }, { t: r3(rcAt + 2.2), m: 'end', id: 'rc', off: 0, d: rcD }, { t: r3(mcAt - 0.1), m: 'bottom', d: 1 },
  ];
  const cap = (n: number, a: number, b: number, pos?: string) => ({ a: r3(a), b: r3(b), n, title: x.captions[n - 1]?.title ?? '', text: x.captions[n - 1]?.text ?? '', ...(pos ? { pos } : {}) });
  const caps = [
    cap(1, titleB + 0.5, task - 0.4), cap(2, wcAt - 0.1, qA - 0.4), cap(3, qA + 0.2, qB + 0.2, 'top'),
    cap(4, S1 - 0.1, E1), cap(5, S2 - 0.1, E2), cap(6, S3 - 0.1, E3), cap(7, S4 - 0.1, E4), cap(8, rcAt + 0.3, mcAt - 0.6),
    ...V.slice(0, 3).map((v, i) => (i === 0 ? cap(9, fcAt + 1.1, v.b - 0.7) : i === V.length - 1 ? cap(9 + i, v.a + 0.25, endA - 0.5) : cap(9 + i, v.a + 0.15, v.b - 0.7))),
  ];
  const pops = [{ a: r3(S2 + 1.24), b: r3(S2 + 4.332) }, { a: r3(S3 + 1.1), b: r3(Math.min(S3 + 4.2, s2 + 1.372)) }].slice(0, x.pops);
  const status = [[0, x.status[0]], [r3(qB + 0.1), x.status[1]], [r3(S1 + 3.35), x.status[2]], [r3(s1 + 1.4), x.status[3]], [r3(S2 + 4.13), x.status[4]], [r3(s2 + 1.1), x.status[5]], [r3(outA + 2.45), x.status[6]]];
  return {
    titleB, task, focus, typeA, cps, prompt: x.prompt, skillA, wsOpen, qA, qB, qHover, qSel, qSubmit, qIdx: 0,
    steps: [[S1, E1], [S2, E2], [S3, E3], [S4, E4]], outA, outFiles, pops, lapse: [r3(qB + 0.7), r3(E4 + 0.1)], workEnd: mcAt,
    fcHover: views.fcHover, ofHover: x.views.map(() => null).concat(Array(Math.max(0, x.files - x.views.length)).fill(null)), views: V, endA, dur, blocks, cam, cur, curVis, clicks, scr, caps, status,
    ui: { working: 'Working on it. What’s next?', idle: 'Message Cowork', skip: 'Skip', submit: 'Submit', intro: 'Introduction', end: 'Try it yourself' },
  };
}

/** A length in seconds as the library writes it (m:ss). */
export const movieClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
