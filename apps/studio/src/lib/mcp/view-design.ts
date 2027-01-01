/**
 * The design system of a demo server's designed views: a compact stylesheet for the chat (Cowork shows a view inline in a frame up to
 * 720 by 640 pixels), the organisation's colours worked out for light and dark so that text stays readable, and the reference a model reads
 * before it writes a view. The components are classes the model composes in its HTML (a headline answer, KPI tiles, pills, exception
 * callouts, compact tables, timelines, record cards, buttons); the SDK (view-sdk.ts) draws the charts and the "+N more" rows.
 */
import type { Brand } from './apps';

/* ---------- colour ---------- */

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** A colour moved towards another by a share (0 keeps a, 1 gives b). */
export const mix = (a: string, b: string, share: number) => {
  const x = rgb(a), y = rgb(b);
  return toHex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * share) as Rgb);
};
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** The WCAG contrast ratio of two colours (1 to 21). */
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi! + 0.05) / (lo! + 0.05);
};
/** The colour, darkened on a light background or lightened on a dark one, until it reaches the contrast asked for. */
export function readable(color: string, background: string, min: number): string {
  // Lightness moves in HSL, so the hue and saturation stay the brand's (mixing with white or black would grey it).
  const [h, s, l] = hsl(color);
  const darker = luminance(background) > 0.4;
  for (let step = 0; step <= 40; step++) {
    const c = fromHsl(h, s, Math.max(0, Math.min(1, darker ? l - step * 0.025 : l + step * 0.025)));
    if (contrast(c, background) >= min) return c;
  }
  return darker ? '#000000' : '#ffffff';
}
const hsl = (hex: string): [number, number, number] => {
  const [r, g, b] = rgb(hex).map((v) => v / 255) as Rgb;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
};
const fromHsl = (h: number, s: number, l: number): string => {
  if (s === 0) return toHex([l * 255, l * 255, l * 255]);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const channel = (t: number) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    return 255 * (u < 1 / 6 ? p + (q - p) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p);
  };
  return toHex([channel(h + 1 / 3), channel(h), channel(h - 1 / 3)]);
};
const safe = (c: string | undefined, fallback: string) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback);
const distance = (a: string, b: string) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

export const DEFAULT_VIEW_COLOURS = { primary: '#2464B4', accent: '#1356A0' };
const LIGHT = { bg: '#ffffff', surface: '#F1F8FC' };
const DARK = { bg: '#161E29', surface: '#1E2B3B' };

/**
 * The brand's colours as the design system's variables, for light and dark: the raw colours for the logo and the top rule, a text colour
 * that reads on the page and its panels (4.6:1), a tint for highlighted rows, a fill for primary buttons that carries white text (4.5:1)
 * and chart colours that stand out from the page (3:1).
 */
export function designVars(brand: Pick<Brand, 'primary' | 'accent'>): string {
  const primary = safe(brand.primary, DEFAULT_VIEW_COLOURS.primary.toLowerCase());
  const accent = safe(brand.accent, primary);
  const studio = primary === DEFAULT_VIEW_COLOURS.primary.toLowerCase() && accent === DEFAULT_VIEW_COLOURS.accent.toLowerCase();
  // A light brand (yellow, sky blue) keeps its own colour on buttons, with dark text; a deeper one carries white text.
  const light = contrast(primary, '#101828') >= 4.5 && contrast(primary, '#ffffff') < 4.5;
  const btn = light ? primary : readable(primary, '#ffffff', 4.6);
  const onBtn = light ? '#101828' : '#ffffff';
  const onBrand = contrast(primary, '#ffffff') >= 4.5 ? '#ffffff' : contrast(primary, '#101828') >= 4.5 ? '#101828' : '#000000';
  const headerEnd = readable(mix(primary, accent, 0.25), onBrand, 4.5);
  const theme = (t: typeof LIGHT, dark: boolean) => {
    const base = readable(primary, t.surface, 4.6);
    const tint = studio ? (dark ? '#253F5D' : '#DDEFFB') : mix(t.bg, dark ? base : primary, dark ? 0.16 : 0.08);
    // The brand ink sits on the page, its panels and its own tint (avatars, pills, highlighted rows): readable on all of them.
    const ink = readable(studio && !dark ? accent : base, tint, 4.6);
    const chart1 = readable(primary, t.surface, 3);
    let chart2 = readable(accent, t.surface, 3);
    if (distance(chart1, chart2) < 60) chart2 = dark ? '#3fc1c3' : '#0f8b8d';
    // A dark brand would vanish as a button on the dark page: there the button takes a bright version of the brand, with dark text.
    const darkBtn = dark && contrast(btn, t.bg) < 3;
    const bright = readable(primary, t.bg, 5.5);
    return [
      `--brand-ink:${ink}`, `--brand-bg:${tint}`,
      `--brand-btn:${darkBtn ? bright : btn}`, `--on-brand-btn:${darkBtn ? '#101828' : onBtn}`,
      `--chart-1:${chart1}`, `--chart-2:${chart2}`,
    ].join(';');
  };
  return `:root{--brand:${primary};--accent:${accent};--on-brand:${onBrand};--header-end:${headerEnd};${theme(LIGHT, false)}}:root.dark{${theme(DARK, true)}}`;
}

/* ---------- the stylesheet ---------- */

/** The stylesheet every designed view ships with: tokens for light and dark, the SDK's chrome and every component. */
export const DESIGN_CSS = `
:root{--font:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue","Noto Sans",Arial,sans-serif;--display:"Segoe UI Variable Display","Segoe UI",system-ui,-apple-system,"Helvetica Neue","Noto Sans",Arial,sans-serif;--mono:"Cascadia Mono",Consolas,"SF Mono",Menlo,monospace;
--bg:${LIGHT.bg};--surface:${LIGHT.surface};--surface-2:#DDEFFB;--hover:#E7F4FA;--ink:#0F1725;--body:#293E56;--ink-2:#41556F;--ink-3:#74869a;--line:#D4E3ED;--line-soft:#e7eff4;--line-strong:#8299ae;
--good:#0F703B;--good-bg:#e7f4ec;--warn:#874500;--warn-bg:#fff4df;--bad:#b42318;--bad-bg:#fdeceb;--info:#1356A0;--info-bg:#DDEFFB;
--chart-3:#B46B0F;--chart-4:#596C82;--chart-5:#AC4261;--chart-6:#39783A;--r:10px;--r-sm:7px;color-scheme:light}
:root.dark{--bg:${DARK.bg};--surface:${DARK.surface};--surface-2:#253F5D;--hover:#24364a;--ink:#F4F8FD;--body:#D6E2F0;--ink-2:#B2C4D8;--ink-3:#8495aa;--line:#354960;--line-soft:#28394c;--line-strong:#758fa9;
--good:#87dea9;--good-bg:#17382e;--warn:#ffd48a;--warn-bg:#40321d;--bad:#ffa39b;--bad-bg:#46232b;--info:#a5d1ff;--info-bg:#253f5d;
--chart-3:#f0b450;--chart-4:#a9bbce;--chart-5:#ed90a6;--chart-6:#83cf80;color-scheme:dark}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
html,body{margin:0;padding:0;background:var(--bg);color:var(--body)}
body{font:13px/1.45 var(--font);-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
html:lang(ja) body{--font:"Segoe UI Variable Text","Segoe UI","Yu Gothic UI",Meiryo,"Hiragino Sans","Noto Sans CJK JP",system-ui,sans-serif}
html:lang(ko) body{--font:"Segoe UI Variable Text","Segoe UI","Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",system-ui,sans-serif;word-break:keep-all}
html:lang(zh) body{--font:"Segoe UI Variable Text","Segoe UI","Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif}
html:lang(he) body{--font:"Segoe UI","Noto Sans Hebrew",Arial,system-ui,sans-serif}
html:lang(ar) body{--font:"Segoe UI",Tahoma,"Noto Sans Arabic","Geeza Pro",system-ui,sans-serif}html:lang(ar) body *{letter-spacing:0!important}
h1,h2,h3,h4,p,ul,ol,dl,figure{margin:0}ul,ol{padding:0;list-style:none}
button,input,select,textarea{font:inherit;color:inherit;min-width:0;max-width:100%}
:focus-visible{outline:2px solid var(--brand-ink);outline-offset:1px}
.ic{flex:none;vertical-align:-2px}

/* the SDK's chrome: a slim strip, the view, a footer in full screen, the confirmation sheet and notices */
.app{position:relative;display:flex;flex-direction:column;min-width:0}
.app:before{content:"";display:block;height:2px;background:var(--brand)}
.strip{display:flex;align-items:center;gap:8px;min-height:34px;padding:4px 10px;border-bottom:1px solid var(--line);color:var(--ink)}
.strip .logo{flex:none;width:22px;height:22px;border-radius:5px;display:grid;place-items:center;overflow:hidden;font:700 10px/1 var(--display);color:var(--on-brand);background:var(--brand)}
.strip.hdr-solid,.strip.hdr-gradient{background:var(--brand);color:var(--on-brand)}
.strip.hdr-gradient{background:linear-gradient(110deg,var(--brand) 40%,var(--header-end))}
.strip:not(.hdr-light) .logo:not(.img){border:1px solid currentColor}
.strip:not(.hdr-light) :is(.sub,.demo,.fsb){color:inherit;border-color:currentColor}
.strip .logo.img{background:#fff;box-shadow:inset 0 0 0 1px var(--line)}.strip .logo img{max-width:100%;max-height:100%;object-fit:contain}
.strip .st{flex:1;min-width:0;display:flex;align-items:baseline;gap:8px}
.strip .ttl{flex:0 1 auto;min-width:0;font:600 13px/1.3 var(--display);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.strip .sub{flex:1 1 0;min-width:0;font-size:12px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.strip .demo{flex:none;padding:0 5px;border:1px solid var(--line);border-radius:4px;font-size:10.5px;line-height:16px;font-weight:600;color:var(--ink-2)}
.fsb{all:unset;flex:none;width:26px;height:26px;border-radius:6px;display:grid;place-items:center;color:var(--ink-2);cursor:pointer}
.fsb:hover{background:var(--hover);color:var(--ink)}.fsb:focus-visible{outline:2px solid var(--brand-ink)}.fsb[hidden]{display:none}
#sdk-pill{min-width:0;max-width:40%}#sdk-pill:empty{display:none}
.strip:not(.hdr-light) .fsb:hover{background:var(--bg);color:var(--ink)}
.strip:not(.hdr-light) .fsb:focus-visible{outline-color:currentColor}
@media(max-width:480px){.strip{gap:6px;padding-inline:8px}.strip .sub{display:none}.strip .st{gap:0}.strip #sdk-pill .pill{white-space:normal;line-height:1.3;padding-block:2px}}
.view{display:flex;flex-direction:column;gap:10px;min-width:0;padding:10px 12px 12px}
html.full .app{max-width:1180px;margin:0 auto}
html.full .view{gap:14px;padding:16px 20px 20px}
.foot{padding:8px 12px;border-top:1px solid var(--line);font-size:11px;color:var(--ink-2)}
html:not(.full) .only-full{display:none!important}html.full .only-inline{display:none!important}
.skel{display:flex;flex-direction:column;gap:9px;padding:2px 0 6px}
.skel i{display:block;height:12px;border-radius:6px;background:linear-gradient(90deg,var(--surface),var(--surface-2),var(--surface));background-size:200% 100%}
.skel i:nth-child(1){width:58%;height:18px}.skel i:nth-child(2){width:92%;height:46px}.skel i:nth-child(3){width:76%}
@media (prefers-reduced-motion:no-preference){.skel i{animation:sk 1.2s linear infinite}html.fresh .view>*{animation:in .28s cubic-bezier(.2,.7,.2,1) both}}
@keyframes sk{from{background-position:200% 0}to{background-position:-200% 0}}@keyframes in{from{opacity:0;transform:translateY(4px)}}
.sdk-sheet{position:fixed;inset:0;z-index:40;display:flex;align-items:flex-end;justify-content:center;padding:10px;background:rgba(14,16,20,.32)}
.sdk-card{width:min(100%,460px);max-height:100%;overflow-y:auto;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--bg);box-shadow:0 14px 36px rgba(0,0,0,.24)}
.sdk-q{font-weight:600;color:var(--ink);line-height:1.4}.sdk-btns{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:10px}
.sdk-toast{position:fixed;top:40px;inset-inline-end:10px;z-index:50;max-width:min(80%,420px);padding:6px 10px;border-radius:6px;background:var(--ink);color:var(--bg);font-size:12px;font-weight:600;box-shadow:0 8px 20px rgba(0,0,0,.2);transition:opacity .3s}
.sdk-toast.bad{background:var(--bad);color:var(--bg)}.sdk-toast.out{opacity:0}
.sdk-err{display:flex;gap:8px;padding:10px 12px;border-radius:var(--r);background:var(--bad-bg);color:var(--ink);border:1px solid color-mix(in srgb,var(--bad) 30%,transparent)}
.sdk-err .ic{color:var(--bad);margin-top:2px}

/* text */
.answer{font:600 16px/1.32 var(--display);letter-spacing:-.005em;text-wrap:balance;color:var(--ink)}
html.full .answer{font-size:18px}
.answer .em{color:var(--brand-ink)}.answer .good,.t-good{color:var(--good)}.answer .warn,.t-warn{color:var(--warn)}.answer .bad,.t-bad{color:var(--bad)}.t-brand{color:var(--brand-ink)}.t-info{color:var(--info)}
.lede{margin-top:2px;font-size:12.5px;color:var(--ink-2)}
.sec{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:650;color:var(--ink)}
.sec .n{margin-inline-start:auto;font-weight:500;letter-spacing:0;text-transform:none}
.muted{color:var(--ink-2)}.small{font-size:12px}.tiny{font-size:11px}.strong{font-weight:600}.num{font-variant-numeric:tabular-nums;white-space:nowrap}.mono{font-family:var(--mono);font-size:12px}
.clip{display:inline-block;max-width:100%;min-width:0;vertical-align:bottom;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* layout */
.row{display:flex;align-items:center;gap:8px;min-width:0}.row.top{align-items:flex-start}.row.wrap{flex-wrap:wrap}.row.between{justify-content:space-between}
.grow{flex:1 1 auto;min-width:0}.stack{display:flex;flex-direction:column;gap:8px;min-width:0}.stack.tight{gap:4px}
.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}.split.l{grid-template-columns:minmax(0,3fr) minmax(0,2fr)}.split.r{grid-template-columns:minmax(0,2fr) minmax(0,3fr)}
.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
@media (max-width:520px){.split,.split.l,.split.r,.grid3{grid-template-columns:minmax(0,1fr)}}
.card{min-width:0;padding:10px 12px;border:1px solid var(--line);border-radius:var(--r);background:var(--bg)}
.card.soft{border-color:transparent;background:var(--surface)}.card.hl{border-color:color-mix(in srgb,var(--brand-ink) 45%,var(--line))}
.divider{height:1px;background:var(--line)}

/* KPI tiles */
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,112px),1fr));gap:8px}
.kpi{position:relative;min-width:0;padding:7px 10px 8px;border:1px solid transparent;border-radius:var(--r);background:var(--surface)}
.kpi .k-l{display:flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpi .k-v{margin-top:1px;font:650 20px/1.2 var(--display);color:var(--ink);letter-spacing:-.01em;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpi .k-s{font-size:11.5px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpi .k-sp{position:absolute;inset-inline-end:8px;top:8px}
.kpi.brand{background:var(--brand-bg)}.kpi.brand .k-v{color:var(--brand-ink)}
.kpi.good{background:var(--good-bg)}.kpi.good .k-v{color:var(--good)}
.kpi.warn{background:var(--warn-bg)}.kpi.warn .k-v{color:var(--warn)}
.kpi.bad{background:var(--bad-bg);border-color:color-mix(in srgb,var(--bad) 30%,transparent)}.kpi.bad .k-v{color:var(--bad)}

/* pills and tags */
.pill{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:0 8px;border-radius:999px;background:var(--surface-2);color:var(--ink-2);font-size:11.5px;font-weight:600;line-height:19px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
.pill.good{background:var(--good-bg);color:var(--good)}.pill.warn{background:var(--warn-bg);color:var(--warn)}.pill.bad{background:var(--bad-bg);color:var(--bad)}.pill.info{background:var(--info-bg);color:var(--info)}.pill.brand{background:var(--brand-bg);color:var(--brand-ink)}
.pill.dot:before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.tag{display:inline-flex;align-items:center;padding:0 6px;border:1px solid var(--line);border-radius:4px;font-size:11.5px;line-height:18px;color:var(--ink-2);white-space:nowrap}

/* exception callouts: the one thing the person must not miss */
.alert{display:flex;align-items:flex-start;flex-wrap:wrap;gap:8px;min-width:0;padding:8px 10px;border:1px solid var(--line);border-inline-start:3px solid var(--ink-2);border-radius:var(--r);background:var(--surface)}
.alert .a-i{flex:none;margin-top:1px;color:var(--ink-2)}.alert .a-b{flex:1 1 140px;min-width:0}.alert .a-t{font-weight:650}.alert .a-d{margin-top:1px;font-size:12.5px}.alert .a-x{max-width:100%;align-self:center;margin-inline-start:auto}
.alert.bad{background:var(--bad-bg);border-color:color-mix(in srgb,var(--bad) 32%,transparent);border-inline-start-color:var(--bad)}.alert.bad .a-i,.alert.bad .a-t{color:var(--bad)}
.alert.warn{background:var(--warn-bg);border-color:color-mix(in srgb,var(--warn) 32%,transparent);border-inline-start-color:var(--warn)}.alert.warn .a-i,.alert.warn .a-t{color:var(--warn)}
.alert.good{background:var(--good-bg);border-color:color-mix(in srgb,var(--good) 30%,transparent);border-inline-start-color:var(--good)}.alert.good .a-i,.alert.good .a-t{color:var(--good)}
.alert.info{background:var(--info-bg);border-color:color-mix(in srgb,var(--info) 30%,transparent);border-inline-start-color:var(--info)}.alert.info .a-i,.alert.info .a-t{color:var(--info)}
.alert.brand{background:var(--brand-bg);border-color:color-mix(in srgb,var(--brand-ink) 30%,transparent);border-inline-start-color:var(--brand-ink)}.alert.brand .a-i,.alert.brand .a-t{color:var(--brand-ink)}

/* compact tables and lists */
.tbl-wrap{min-width:0;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.tbl{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12.5px}
.tbl th{padding:5px 8px;border-bottom:1px solid var(--line);background:var(--surface);font-size:11px;font-weight:600;color:var(--ink-2);text-align:start;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tbl td{padding:5px 8px;border-bottom:1px solid var(--line-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
.tbl tbody tr:last-child td{border-bottom:0}.tbl .num{text-align:end;font-variant-numeric:tabular-nums}.tbl td.wrap{white-space:normal}
.tbl tr.hl td{background:var(--brand-bg)}.tbl tr.hl td:first-child{box-shadow:inset var(--edge,3px) 0 var(--brand-ink)}
.tbl tr.hl.bad td{background:var(--bad-bg)}.tbl tr.hl.bad td:first-child{box-shadow:inset var(--edge,3px) 0 var(--bad)}
.tbl tr.hl.warn td{background:var(--warn-bg)}.tbl tr.hl.warn td:first-child{box-shadow:inset var(--edge,3px) 0 var(--warn)}
.tbl tr.hl.good td{background:var(--good-bg)}.tbl tr.hl.good td:first-child{box-shadow:inset var(--edge,3px) 0 var(--good)}
.tbl tr[data-act]{cursor:pointer}.tbl tbody tr[data-act]:hover td{background:var(--hover)}
.tbl tr.more td{padding:4px 8px;text-align:center;font-size:12px;font-weight:600;color:var(--brand-ink);cursor:pointer}.tbl tr.more:hover td{background:var(--hover)}
.list{display:flex;flex-direction:column;min-width:0;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.li{display:flex;align-items:center;gap:10px;min-width:0;padding:7px 10px;border-bottom:1px solid var(--line-soft)}.li:last-child{border-bottom:0}
.li>*{min-width:0}.li .li-t{font-weight:600}.li .li-s{font-size:12px;color:var(--ink-2)}
[dir=rtl]{--edge:-3px}
.li.bad{background:var(--bad-bg);box-shadow:inset var(--edge,3px) 0 var(--bad)}.li.warn{background:var(--warn-bg);box-shadow:inset var(--edge,3px) 0 var(--warn)}.li.good{background:var(--good-bg);box-shadow:inset var(--edge,3px) 0 var(--good)}.li.hl{background:var(--brand-bg);box-shadow:inset var(--edge,3px) 0 var(--brand-ink)}
.li[data-act]{cursor:pointer}.li[data-act]:hover{background:var(--hover)}
.more-btn{all:unset;display:block;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600;color:var(--brand-ink);text-align:center;cursor:pointer}.more-btn:hover{background:var(--hover)}
.empty{padding:14px;border:1px dashed var(--line-strong);border-radius:var(--r);color:var(--ink-2);text-align:center;font-size:12.5px}

/* charts the SDK draws */
.bars{display:flex;flex-direction:column;gap:5px;min-width:0}
.b-row{display:grid;grid-template-columns:minmax(56px,34%) minmax(0,1fr) auto;align-items:center;gap:8px;font-size:12px}
.b-l{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.b-v{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.b-t{height:8px;border-radius:4px;background:var(--surface-2);overflow:hidden}.b-t i{display:block;height:100%;border-radius:4px;background:var(--chart-1)}
.b-t i.c2{background:var(--chart-2)}.b-t i.good{background:var(--good)}.b-t i.warn{background:var(--warn)}.b-t i.bad{background:var(--bad)}.b-t i.muted{background:var(--ink-3)}
.meter{height:6px;min-width:40px;border-radius:3px;background:var(--surface-2);overflow:hidden}.meter i{display:block;height:100%;border-radius:3px;background:var(--chart-1)}
.meter.good i{background:var(--good)}.meter.warn i{background:var(--warn)}.meter.bad i{background:var(--bad)}
.spark{display:block;overflow:visible}.spark .sp-l{fill:none;stroke:var(--chart-1);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}.spark .sp-a{fill:color-mix(in srgb,var(--chart-1) 16%,transparent);stroke:none}.spark .sp-d{fill:var(--chart-1)}
.spark.good .sp-l{stroke:var(--good)}.spark.good .sp-a{fill:color-mix(in srgb,var(--good) 16%,transparent)}.spark.good .sp-d{fill:var(--good)}
.spark.warn .sp-l{stroke:var(--warn)}.spark.warn .sp-a{fill:color-mix(in srgb,var(--warn) 16%,transparent)}.spark.warn .sp-d{fill:var(--warn)}
.spark.bad .sp-l{stroke:var(--bad)}.spark.bad .sp-a{fill:color-mix(in srgb,var(--bad) 16%,transparent)}.spark.bad .sp-d{fill:var(--bad)}
.donut{display:flex;align-items:center;gap:12px;min-width:0}.dn{flex:none;display:block}.dn circle{fill:none}.dn .dn-t{stroke:var(--surface-2)}
.dn-c{font:650 14px var(--display);fill:var(--ink)}
.c1{--c:var(--chart-1)}.c2{--c:var(--chart-2)}.c3{--c:var(--chart-3)}.c4{--c:var(--chart-4)}.c5{--c:var(--chart-5)}.c6{--c:var(--chart-6)}.good{--c:var(--good)}.warn{--c:var(--warn)}.bad{--c:var(--bad)}.muted{--c:var(--ink-3)}
.dn .dn-s{stroke:var(--c,var(--chart-1))}
.legend{display:flex;flex-direction:column;gap:3px;min-width:0;font-size:12px}.legend span{display:flex;align-items:center;gap:6px;min-width:0;white-space:nowrap}.legend i{flex:none;width:8px;height:8px;border-radius:2px;background:var(--c,var(--chart-1))}.legend b{margin-inline-start:auto;padding-inline-start:8px;font-variant-numeric:tabular-nums}

/* progress through stages, timelines, checklists */
.steps{display:flex;gap:4px;min-width:0}
.step{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.step .s-bar{height:4px;border-radius:2px;background:var(--surface-2)}.step.done .s-bar{background:var(--good)}.step.now .s-bar{background:var(--brand-ink)}.step.warn .s-bar{background:var(--warn)}.step.bad .s-bar{background:var(--bad)}
.step .s-l{font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.step.todo .s-l{color:var(--ink-2);font-weight:500}.step .s-s{font-size:11px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tl{position:relative;display:flex;flex-direction:column;min-width:0}
.tl:before{content:"";position:absolute;inset-inline-start:calc(var(--tl-w,56px) + 11.5px);top:10px;bottom:10px;width:1px;background:var(--line)}
.tl-i{position:relative;display:grid;grid-template-columns:var(--tl-w,56px) 16px minmax(0,1fr);gap:0 4px;align-items:start;padding:3px 0}
.tl-w{padding-top:1px;font-size:11.5px;color:var(--ink-2);text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tl-d{justify-self:center;width:9px;height:9px;margin-top:5px;border-radius:50%;border:2px solid var(--ink-3);background:var(--bg)}
.tl-i.good .tl-d{border-color:var(--good);background:var(--good)}.tl-i.warn .tl-d{border-color:var(--warn)}.tl-i.bad .tl-d{border-color:var(--bad);background:var(--bad)}.tl-i.now .tl-d{border-color:var(--brand-ink);box-shadow:0 0 0 3px var(--brand-bg)}
.tl-t{font-size:12.5px;font-weight:600}.tl-s{font-size:12px;color:var(--ink-2)}
.checks{display:flex;flex-direction:column;gap:4px}.ck{display:flex;align-items:flex-start;gap:7px;font-size:12.5px}.ck .ic{margin-top:2px}.ck.good .ic{color:var(--good)}.ck.bad .ic{color:var(--bad)}.ck.warn .ic{color:var(--warn)}.ck.todo .ic{color:var(--ink-3)}

/* records */
.rec{min-width:0;padding:10px 12px;border:1px solid var(--line);border-radius:var(--r)}
.rec-h{display:flex;align-items:center;gap:8px;min-width:0}.rec-t{font:600 14px/1.3 var(--display)}.rec-s{font-size:12px;color:var(--ink-2)}
.kv{display:grid;grid-template-columns:fit-content(42%) minmax(0,1fr);gap:3px 12px;font-size:12.5px}.kv dt{color:var(--ink-2)}.kv dd{margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis}
.kv.two{grid-template-columns:repeat(2,fit-content(20%) minmax(0,1fr))}
@media (max-width:520px){.kv.two{grid-template-columns:fit-content(42%) minmax(0,1fr)}}
.av{flex:none;width:22px;height:22px;border-radius:50%;display:inline-grid;place-items:center;background:var(--brand-bg);color:var(--brand-ink);font-size:10px;font-weight:700}

/* actions and inputs */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:28px;padding:4px 12px;border:1px solid var(--line-strong);border-radius:var(--r-sm);background:var(--bg);color:var(--ink);font:600 12.5px/1.3 var(--font);white-space:normal;overflow-wrap:anywhere;cursor:pointer;text-decoration:none}
.btn:hover{background:var(--hover)}.btn:focus-visible{outline:2px solid var(--brand-ink);outline-offset:2px}
.btn.primary{border-color:var(--brand-btn);background:var(--brand-btn);color:var(--on-brand-btn)}.btn.primary:hover{box-shadow:inset 0 0 0 1px currentColor}
.btn.ghost{border-color:transparent;background:transparent;color:var(--brand-ink)}.btn.ghost:hover{background:var(--brand-bg)}
.btn.danger{border-color:color-mix(in srgb,var(--bad) 45%,var(--line));color:var(--bad)}
.btn.sm{min-height:24px;padding:3px 8px;border-radius:5px;font-size:12px}
.btn[disabled]{opacity:.5;cursor:default;pointer-events:none}html[aria-busy=true] .btn{opacity:.6;pointer-events:none}
.actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}.actions .hint{margin-inline-end:auto;font-size:12px;color:var(--ink-2)}
html.full .view>.actions:last-child{position:sticky;bottom:0;z-index:5;margin:0 -20px -20px;padding:10px 20px;border-top:1px solid var(--line);background:var(--bg);box-shadow:0 -8px 18px -14px rgba(0,0,0,.35)}
.in{height:28px;min-width:0;padding:0 8px;border:1px solid var(--line-strong);border-radius:var(--r-sm);background:var(--bg);color:var(--ink)}
textarea.in{height:auto;padding:6px 8px;resize:vertical}.in:focus{outline:2px solid color-mix(in srgb,var(--brand-ink) 50%,transparent);outline-offset:0;border-color:var(--brand-ink)}
.field{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--ink-2)}
input[type=checkbox],input[type=radio]{flex:none;width:15px;height:15px;margin:0;accent-color:var(--brand-btn)}
.chk{display:flex;align-items:center;gap:8px;cursor:pointer}
.opt{display:flex;align-items:center;gap:10px;min-width:0;padding:7px 10px;border:1px solid var(--line);border-radius:var(--r);cursor:pointer}.opt:hover{background:var(--hover)}.opt.on{border-color:var(--brand-ink);background:var(--brand-bg)}

/* full screen may scroll: thin bars */
html.full{scrollbar-width:thin;scrollbar-color:var(--line-strong) transparent}
`;

/* ---------- the reference a model reads ---------- */

/** The design system as the model that writes a view reads it: the rules of the chat frame and each component with its markup. */
export const DESIGN_GUIDE = `# Design system (the stylesheet is already loaded; compose these classes)
The SDK draws the chrome: a 2 px brand rule, a slim strip (logo, title, subtitle, a pill, "Demo", full-screen button) and, in
full screen, a footer. You draw everything inside it. 13 px Segoe UI, dense but airy: the view's body already has 12 px padding
and 10 px gaps between your top-level elements (14 px in full screen). Light and dark are automatic: use only these variables
for colour: --ink, --ink-2 (secondary text), --line, --surface, --surface-2, --brand-ink (brand text and accents), --brand-bg
(brand tint), --good/--warn/--bad/--info and their -bg tints, --chart-1 … --chart-6. Never hard-code a colour or use --ink-3 for
text. Never set a font-size below 11px.

Text: <div class="answer">The answer in one line, with <span class="em">brand emphasis</span> or <span class="bad">the problem</span></div>
  <div class="lede">One supporting line.</div> · <div class="sec">Section label <span class="n">6</span></div>
  .muted .small .tiny .strong .num (tabular) .mono .clip (one line, ellipsis) .t-good .t-warn .t-bad .t-brand
Layout: .row (flex, gap 8) with .top .wrap .between · .grow · .stack (column, gap 8; .tight 4) · .split (two columns; .l 3:2,
  .r 2:3; one column under 520 px) · .grid3 · .card (bordered panel; .soft filled; .hl brand border) · .divider
  · .only-full / .only-inline (show in one mode)
KPI tiles: <div class="kpis"> + app.ui.kpi({label, value, sub, tone, icon, spark}) — 3 or 4 tiles in one row (each 112 px or
  more). tone: brand|good|warn|bad (bad tiles are tinted red with a red figure).
Pills: app.ui.pill(text, tone?) (tone from the words when left out: overdue/blocked → bad, pending/review → warn, done/paid →
  good) · <span class="pill bad dot">…</span> · <span class="tag">neutral tag</span>
Exception callout (the planted issue, the blocker, the record that needs a person): app.ui.alert({tone:'bad', title, body,
  action}) — a tinted box with a coloured left edge; title says what is wrong with the figures, body says why it matters or
  what to do. One or two per view, never more.
Tables: app.ui.table(rows, cols, {limit, highlight, key, act}) — fixed layout, one line per cell with ellipsis, numbers right
  aligned, rows highlighted by tone, a "+N more" row that opens full screen. cols: [{label, value: 'field' | (row) => value,
  num: true, w: '18%', format: (value, row) => text | app.html}]. Keep 3–5 columns inline.
Lists: <div class="list"><div class="li bad">…</div></div> rows with .li-t (title) and .li-s (detail); tones bad|warn|good|hl.
Charts (SVG, theme-aware): app.ui.bars(rows, {label, value, format, tone, limit}) horizontal bars · app.ui.spark(numbers,
  {tone, w, h}) · app.ui.donut([{label, value, tone}], {center, format}) with legend · app.ui.meter(value, max, {tone}).
Stages and time: app.ui.steps([{label, sub, state: done|now|todo|warn|bad}]) · app.ui.timeline([{when, title, sub, tone:
  good|warn|bad|now}], {limit}) · <div class="checks"><div class="ck good">{icon check} text</div></div>
Records: <div class="rec"><div class="rec-h">app.ui.avatar(name) <div class="grow"><div class="rec-t">…</div><div class="rec-s">…</div>
  </div> pill</div><dl class="kv two"><dt>Label</dt><dd>value</dd>…</dl></div>
Buttons: <button class="btn primary" data-main>…</button> · .btn · .btn.ghost · .btn.danger · .btn.sm, in
  <div class="actions"><span class="hint">What happens next</span> buttons</div>. Icons: app.ui.icon(name).
  One primary decision: a verb, what changes and the count. Keep the scope, exceptions and consequence visible inline.
  Distinguish selected, held, completed and failed rows in words, not just colour. Update the strip when the decision changes.
Inputs: <label class="chk"><input type="checkbox" data-pick="ID" checked> text</label> · <select class="in"> · <input class="in">
  · <label class="field">Label <input class="in"></label> · .opt (a selectable row; .on when chosen).
Empty: <div class="empty">Nothing to approve</div>.
Heights inline, to plan the 440 px before you write: strip 36 · body padding 22 · each gap between your top-level elements
10 · answer 22 a line · lede 18 · KPI row 62 · alert 52 (70 with a two-line body) · table header 26 + 29 a row + 26 for
"+N more" · list row 34 (48 with a second line) · bar row 17 · steps 36 · actions row 28 · section label 16. Example: answer
+ lede + KPIs + alert + a table of 3 rows with "+N more" + actions = 36+22+22+18+10+62+10+52+10+139+10+28 = 419 px.
Your own CSS (optional) may add classes; keep it small, use the variables, never position:fixed, never a fixed height on the
page or 100vh, no external fonts or images.`;
