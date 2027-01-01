/** Tests for lib/mcp/view-design: whatever the organisation's colours, brand text and buttons stay readable in light and dark. */
import { describe, expect, it } from 'vitest';
import { contrast, DEFAULT_VIEW_COLOURS, DESIGN_CSS, designVars } from './view-design';

const vars = (css: string, scope: 'light' | 'dark') => {
  const block = scope === 'light' ? /:root\{([^}]*)\}/.exec(css)![1]! : /:root\.dark\{([^}]*)\}/.exec(css)![1]!;
  return Object.fromEntries(block.split(';').map((d) => d.trim().split(':')).filter((p) => p.length === 2)) as Record<string, string>;
};

describe('the brand colours of a designed view', () => {
  it.each([[DEFAULT_VIEW_COLOURS.primary, DEFAULT_VIEW_COLOURS.accent], ['#1F4E79', '#F2A900'], ['#FFD400', '#FFE680'], ['#C8102E', '#1A1A1A'], ['#0B1A2A', '#0B1A2A'], ['#A7C7E7', '#F4C2C2']])(
    'keep brand text and buttons readable for %s and %s', (primary, accent) => {
      const css = designVars({ primary, accent });
      for (const scope of ['light', 'dark'] as const) {
        const { '--bg': page, '--surface': panel } = vars(DESIGN_CSS, scope);
        const v = { ...vars(css, 'light'), ...(scope === 'dark' ? vars(css, 'dark') : {}) };
        for (const bg of [page, panel, v['--brand-bg']!]) expect(contrast(v['--brand-ink']!, bg)).toBeGreaterThanOrEqual(4.5);
        for (const bg of [primary, v['--header-end']!]) expect(contrast(v['--on-brand']!, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--brand-btn']!, v['--on-brand-btn']!)).toBeGreaterThanOrEqual(4.5);
        for (const bg of [page, panel]) expect(contrast(v['--chart-1']!, bg)).toBeGreaterThanOrEqual(3);
      }
    });
});
