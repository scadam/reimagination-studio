/**
 * The MCP App view runtime: the stylesheet and the script every view ships with. Views are declarative (blocks
 * designed by the model and validated against real tool results); this one script renders them, speaks the MCP Apps
 * bridge (postMessage JSON-RPC, with the OpenAI Apps SDK as a fallback) and runs commits, pickers and actions.
 * The script is plain ES2017 inside String.raw: no template literals or "${" anywhere in it.
 */

/** The stylesheet every view ships with: light and dark themes, brand colours as variables, each language's fonts, every block's look. */
export const VIEW_CSS = `
:root{--bg:#fff;--panel:#F1F8FC;--soft:var(--brand-bg);--ink:#0F1725;--body:#293E56;--muted:#41556F;--line:#D4E3ED;--control:#8299ae;--good:#0f703b;--warn:#874500;--warn-bg:#fff4df;--bad:#b42318;--head:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;color-scheme:light}
:root.dark{--bg:#161E29;--panel:#1E2B3B;--ink:#F4F8FD;--body:#D6E2F0;--muted:#B2C4D8;--line:#354960;--control:#758fa9;--good:#87dea9;--warn:#ffd48a;--warn-bg:#40321d;--bad:#ffa39b;color-scheme:dark}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--body);font:13.5px/1.42 "Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
button:focus-visible{outline:2px solid var(--brand-ink);outline-offset:2px}
html:lang(ja) body{font-family:"Segoe UI Variable Text","Segoe UI","Yu Gothic UI",Meiryo,"Hiragino Sans","Noto Sans CJK JP",system-ui,sans-serif}
html:lang(ko) body{font-family:"Segoe UI Variable Text","Segoe UI","Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",system-ui,sans-serif;word-break:keep-all;overflow-wrap:break-word}
html:lang(zh) body{font-family:"Segoe UI Variable Text","Segoe UI","Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif}
html:lang(he) body{font-family:"Segoe UI","Noto Sans Hebrew",Arial,system-ui,sans-serif}
html:lang(ar) body{font-family:"Segoe UI",Tahoma,"Noto Sans Arabic","Geeza Pro",system-ui,sans-serif}html:lang(ar) body *{letter-spacing:0!important}
.app{display:flex;flex-direction:column;min-height:100%}
.bar{display:flex;align-items:center;gap:10px;padding:10px 14px;color:var(--on-brand)}
.hdr-gradient{background:linear-gradient(110deg,var(--brand) 40%,var(--header-end))}
.hdr-solid{background:var(--brand);box-shadow:inset 0 -2px 0 var(--accent)}
.hdr-light{background:var(--bg);color:var(--ink);border-top:2px solid var(--brand);border-bottom:1px solid var(--line)}
.logo{width:32px;height:32px;border-radius:8px;display:grid;place-items:center;flex:none;overflow:hidden;font:650 12px/1 var(--head);background:var(--brand);color:var(--on-brand);box-shadow:inset 0 0 0 1px currentColor}
.hdr-light .logo{box-shadow:none}
.logo.img{background:#fff;padding:3px;box-shadow:0 0 0 1px var(--line)}.logo img{max-width:100%;max-height:100%;object-fit:contain}
.bar h1{font:650 16px/1.25 var(--head);margin:0}
.bar p{margin:2px 0 0;font-size:12px}.hdr-light p{color:var(--muted)}
.grow{flex:1;min-width:0}
.pill{max-width:35%;font-size:11.5px;font-weight:600;line-height:1.3;padding:4px 9px;border-radius:8px;background:var(--panel);color:var(--muted)}
.pill.collect{background:var(--soft);color:var(--brand-ink)}.pill.review{background:var(--warn-bg);color:var(--warn)}
.fs{all:unset;cursor:pointer;flex:none;width:28px;height:28px;border-radius:8px;display:grid;place-items:center;font-size:16px}.fs:hover{background:var(--panel);color:var(--ink)}.fs:focus-visible{outline:2px solid currentColor}
.fs[hidden]{display:none}
main{padding:12px 14px;min-width:0}
.blocks{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}.blocks>*{min-width:0}
.w-full{grid-column:span 6}.w-half{grid-column:span 3}.w-third{grid-column:span 2}.w-two-thirds{grid-column:span 4}
@media (max-width:560px){.blocks>*{grid-column:span 6}}
@media (prefers-reduced-motion:no-preference){.rise{animation:rise .5s cubic-bezier(.2,.7,.2,1) both}.bfill,.kpi .share i{animation:grow .9s cubic-bezier(.2,.7,.2,1) both}.col i{animation:lift .8s cubic-bezier(.2,.7,.2,1) both}}
@keyframes rise{from{opacity:0;transform:translateY(10px)}}@keyframes grow{from{transform:scaleX(0)}}@keyframes lift{from{transform:scaleY(0)}}
.bfill,.kpi .share i{transform-origin:left}[dir=rtl] .bfill,[dir=rtl] .kpi .share i{transform-origin:right}.col i{transform-origin:bottom}
.card{background:var(--bg);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.card>h2{display:flex;align-items:center;gap:8px;margin:0;padding:9px 14px;border-bottom:1px solid var(--line);font:650 13.5px/1.3 var(--head);color:var(--ink)}
.card>h2 .n{margin-inline-start:auto;text-transform:none;letter-spacing:0;font-weight:500;color:var(--muted)}
.scroll{max-height:320px;overflow:auto}.full .scroll{max-height:none}
.muted{color:var(--muted)}
.hero{border-radius:12px;padding:12px 14px;background:var(--panel);border-inline-start:3px solid var(--brand-ink)}
.hero-top{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap}.hero-top .grow{flex-basis:140px}
.hero-t{font:650 19px/1.25 var(--head);color:var(--ink)}.hero-s{margin-top:4px;color:var(--muted)}
.stats{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.stat{flex:1 1 112px;min-width:0;padding:8px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--line)}
.stat .l{font-size:11.5px;color:var(--muted)}.stat .v{font:700 17px/1.3 var(--head);font-variant-numeric:tabular-nums}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,124px),1fr));gap:8px}
.kpi{--tone:var(--brand-ink);background:var(--panel);border-radius:10px;padding:9px 12px;min-width:0}
.kpi.good{--tone:var(--good)}.kpi.warn{--tone:var(--warn)}.kpi.bad{--tone:var(--bad)}.kpi.muted{--tone:var(--muted)}
.kpi:is(.good,.warn,.bad,.brand){background:color-mix(in srgb,var(--tone) 9%,var(--bg))}
.kpi .l{font-size:12px;font-weight:600;color:var(--muted)}
.kpi .v{font:650 22px/1.2 var(--head);margin-top:3px;font-variant-numeric:tabular-nums;color:var(--ink)}
.kpi:is(.good,.warn,.bad,.brand) .v{color:var(--tone)}
.kpi .share{margin-top:9px;height:5px;border-radius:4px;background:color-mix(in srgb,var(--tone) 12%,var(--panel));overflow:hidden}.kpi .share i{display:block;height:100%;border-radius:4px;background:var(--tone)}
.kpi .sub{margin-top:5px;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.bars{padding:12px 14px;display:flex;flex-direction:column;gap:8px}
.brow{display:grid;grid-template-columns:minmax(80px,32%) 1fr auto;gap:10px;align-items:center;font-size:12.5px}
.bl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.btrack{height:9px;border-radius:4px;background:var(--panel);overflow:hidden}.bfill{height:100%;border-radius:4px;background:var(--chart-1)}
.bval{text-align:end;font-variant-numeric:tabular-nums;color:var(--muted);min-width:44px}
.cols{display:flex;align-items:flex-end;gap:8px;height:150px;padding:14px 14px 6px}
.col{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px}
.col i{display:block;width:100%;max-width:36px;border-radius:4px 4px 0 0;background:var(--chart-1)}
.col .cv{font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}.col .cl{font-size:11px;color:var(--muted);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.donut{display:flex;gap:18px;align-items:center;padding:12px 16px}
.donut svg{flex:none}.dt{font:700 17px var(--head);fill:var(--ink)}.ds{font-size:10px;fill:var(--muted)}
.legend{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1}
.lg{display:flex;align-items:center;gap:8px;font-size:12.5px}.lg i{width:10px;height:10px;border-radius:3px;flex:none}
.lk{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lv{color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.line{padding:10px 12px 4px}.line svg{width:100%;height:auto;display:block}.ax{font-size:10px;fill:var(--muted)}
.tools{display:flex;gap:8px;align-items:center;padding:9px 14px;border-bottom:1px solid var(--line)}
input,select,textarea{font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--control);border-radius:8px;padding:6px 9px;width:100%;min-width:0}
input[type=checkbox]{width:16px;height:16px;margin:2px 0 0;accent-color:var(--brand-btn);cursor:pointer}
input:focus,select:focus,textarea:focus{outline:2px solid var(--brand-ink);outline-offset:1px}
.tools input,.pk-tools input{max-width:240px}
table{width:100%;border-collapse:collapse;font-size:12.5px}
th{position:sticky;top:0;z-index:1;background:var(--panel);text-align:start;font-weight:600;font-size:11.5px;color:var(--muted);padding:7px 12px;border-bottom:1px solid var(--line)}
th button{border:0;background:none;padding:0;color:inherit;font:inherit;cursor:pointer;text-align:inherit;overflow-wrap:anywhere}
th[aria-sort]:not([aria-sort=none]) button,th button:hover{color:var(--brand-ink)}
td{padding:7px 12px;border-bottom:1px solid var(--line);vertical-align:top}
tr:hover td{background:color-mix(in srgb,var(--brand) 4%,transparent)}
tr.grp td{background:var(--panel);font-weight:650;font-size:11.5px;letter-spacing:.02em}
.num{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}
td.acts{white-space:nowrap;text-align:end}
.chip{display:inline-block;max-width:100%;font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:8px;background:var(--panel);color:var(--muted);vertical-align:1px}
.chip.good{background:color-mix(in srgb,var(--good) 14%,transparent);color:var(--good)}
.chip.warn{background:color-mix(in srgb,var(--warn) 15%,transparent);color:var(--warn)}
.chip.bad{background:color-mix(in srgb,var(--bad) 13%,transparent);color:var(--bad)}
.due{font-weight:600;font-size:12px;white-space:nowrap}.due.bad{color:var(--bad)}.due.warn{color:var(--warn)}
.prog{display:inline-block;width:min(60px,90%);height:6px;border-radius:4px;background:var(--panel);overflow:hidden;vertical-align:middle;margin-inline-end:6px}.prog span{display:block;height:100%;background:var(--chart-1)}.pv{font-size:12px;color:var(--muted)}
.btn{font:inherit;font-size:13px;font-weight:600;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--brand-ink);padding:6px 12px;cursor:pointer;max-width:100%;white-space:normal;overflow-wrap:anywhere;transition:border-color .12s,color .12s,filter .12s}
.btn:hover{border-color:var(--brand-ink)}.btn.primary{background:var(--brand-btn);border-color:var(--brand-btn);color:var(--on-brand-btn)}.btn.primary:not(:disabled):hover{box-shadow:inset 0 0 0 1px currentColor}
.btn.sm{padding:3px 9px;font-size:12px}.btn:disabled{opacity:.5;cursor:default;filter:none}
.lnk{all:unset;cursor:pointer;font-size:12px;font-weight:600;color:var(--brand-ink);text-transform:none;letter-spacing:0}.lnk:hover{text-decoration:underline}
.cf{font-size:12.5px;font-weight:600;margin-inline-end:auto;color:var(--warn)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,190px),1fr));gap:10px;padding:12px}
.c{border:1px solid var(--line);border-radius:12px;padding:11px 12px;display:flex;flex-direction:column;gap:6px;background:var(--bg)}
.c-top{display:flex;gap:8px;align-items:flex-start}.c-t{font-weight:650}.c-s{font-size:12px;color:var(--muted)}
.kv{display:grid;grid-template-columns:fit-content(42%) minmax(0,1fr);gap:3px 10px;margin:2px 0 0;font-size:12px}.kv dt{color:var(--muted)}.kv dd{margin:0;text-align:end;font-variant-numeric:tabular-nums}
.c-a{margin-top:auto;padding-top:4px;display:flex;flex-wrap:wrap;gap:6px}
.board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,158px),1fr));gap:10px;padding:12px;overflow:auto;max-height:400px;align-items:start}.full .board{max-height:none}
.lane{background:var(--panel);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:7px;min-height:90px;border-top:3px solid var(--lane,var(--line))}
.lane-h{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:650;padding:2px 4px 4px}.lane-h .n{margin-inline-start:auto;color:var(--muted);font-weight:500}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--brand);flex:none}.dot.good{background:var(--good)}.dot.warn{background:var(--warn)}.dot.bad{background:var(--bad)}
.bc{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:8px 10px;box-shadow:0 1px 2px rgba(16,24,40,.04)}
.bc-t{font-weight:600;font-size:12.5px}.bc-s{font-size:11.5px;color:var(--muted);margin-top:1px}
.mf{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:5px;font-size:11.5px;color:var(--muted)}
.lane-e{color:var(--muted);text-align:center;font-size:12px;padding:8px}
.tl{padding:6px 14px 12px}
.tl-day{font:650 11px/1 var(--head);text-transform:uppercase;letter-spacing:.1em;color:var(--muted);margin:12px 0 6px}
.ev{display:grid;grid-template-columns:44px 12px 1fr;gap:8px;align-items:start;padding:4px 0;position:relative}
.ev-time{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums;text-align:end;padding-top:1px}
.ev-dot{width:10px;height:10px;border-radius:50%;background:var(--brand);margin-top:4px;box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 18%,transparent)}
.ev-dot.good{background:var(--good);box-shadow:0 0 0 3px color-mix(in srgb,var(--good) 18%,transparent)}.ev-dot.warn{background:var(--warn);box-shadow:0 0 0 3px color-mix(in srgb,var(--warn) 18%,transparent)}.ev-dot.bad{background:var(--bad);box-shadow:0 0 0 3px color-mix(in srgb,var(--bad) 18%,transparent)}.ev-dot.muted{background:var(--line);box-shadow:none}
.ev.past .ev-t{color:var(--muted)}.ev-t{font-weight:600;font-size:12.5px}.ev-s{font-size:12px;color:var(--muted)}
.now{display:flex;align-items:center;gap:8px;margin:8px 0;color:var(--bad);font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.now:after{content:"";flex:1;height:1px;background:var(--bad);opacity:.5}
.ck-sum{display:flex;flex-wrap:wrap;gap:6px;padding:9px 14px;border-bottom:1px solid var(--line)}
.ck{display:flex;gap:10px;align-items:flex-start;padding:9px 14px;border-bottom:1px solid var(--line)}
.ck-i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:700;flex:none;background:var(--panel);color:var(--muted)}
.ck.good .ck-i{background:color-mix(in srgb,var(--good) 15%,transparent);color:var(--good)}.ck.warn .ck-i{background:color-mix(in srgb,var(--warn) 16%,transparent);color:var(--warn)}.ck.bad .ck-i{background:color-mix(in srgb,var(--bad) 14%,transparent);color:var(--bad)}
.ck-l{font-weight:600;font-size:12.5px}.ck-d{font-size:12px;color:var(--muted);margin-top:1px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:2px 18px;padding:10px 14px}
.f{padding:5px 0}.f .l{font-size:11.5px;color:var(--muted)}.f .v{font-weight:500;overflow-wrap:anywhere}
.rv-sum,.pk-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:9px 14px;border-bottom:1px solid var(--line);background:var(--soft);font-size:12.5px}
.rv-sum .all{display:flex;gap:6px;align-items:center;font-weight:600;cursor:pointer}.sum{display:inline-flex;flex-wrap:wrap;gap:4px 10px;align-items:center}.sep{color:var(--muted)}
.rv,.pk{display:grid;grid-template-columns:16px minmax(0,1fr) fit-content(36%);gap:8px 10px;padding:10px 14px;border-bottom:1px solid var(--line);align-items:start}
.pk{grid-template-columns:16px minmax(0,1fr)}.pk.on{background:var(--panel)}
.rv.off{background:var(--panel);color:var(--muted)}.rv .t,.pk-t{font-weight:600}.pk-s{font-size:12px;color:var(--muted)}
.rv.flag{border-inline-start:3px solid var(--bad)}.rv .st{min-width:0}.rv .st:empty{display:none}
.rv-sum .sum b{color:var(--brand-ink);font-variant-numeric:tabular-nums}
.meta{display:flex;flex-wrap:wrap;gap:3px 14px;font-size:12px;color:var(--muted);margin-top:3px}.meta b{color:var(--ink);font-weight:550}
.eds{display:flex;flex-wrap:wrap;gap:8px;margin-top:7px}.eds label{display:flex;flex-direction:column;gap:3px;font-size:11.5px;color:var(--muted);min-width:0;flex:1 1 130px;max-width:220px}
.eds input,.eds select{padding:4px 8px;font-size:12.5px}
.as{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:7px;font-size:12px;color:var(--muted)}.as select{flex:1 1 140px;max-width:420px;padding:4px 8px;font-size:12.5px;color:var(--ink)}
.facet{all:unset;cursor:pointer;font-size:11.5px;padding:3px 9px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--muted)}
.facet:hover{border-color:var(--brand-ink);color:var(--brand-ink)}.facet.on{background:var(--brand-btn);border-color:var(--brand-btn);color:var(--on-brand-btn)}
.fg{display:inline-flex;flex-wrap:wrap;gap:4px}
.pk-grp{display:flex;justify-content:space-between;align-items:center;padding:6px 14px;font:650 11px/1.2 var(--head);text-transform:uppercase;letter-spacing:.08em;color:var(--muted);background:var(--panel);position:sticky;top:0;z-index:1}
.foot{position:sticky;bottom:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end;padding:10px 14px;background:var(--panel);border-top:1px solid var(--line)}
.foot .muted{margin-inline-end:auto;font-size:12.5px}
form{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px;padding:14px}
label.fl{display:flex;flex-direction:column;gap:5px;font-size:12.5px;font-weight:600}label.fl small{font-weight:400;color:var(--muted)}
.req{color:var(--bad)}.wide{grid-column:1/-1}
.act-bar{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;align-items:center}
.note-b{display:flex;gap:10px;align-items:flex-start;padding:11px 14px;border-radius:12px;font-size:13px;background:var(--soft);border:1px solid color-mix(in srgb,var(--brand) 20%,var(--line))}
.note-b>i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:700;font-size:12px;flex:none;background:var(--brand-btn);color:var(--on-brand-btn)}
.note-b.good{--tone:var(--good)}.note-b.warn{--tone:var(--warn)}.note-b.bad{--tone:var(--bad)}
.note-b:is(.good,.warn,.bad){background:color-mix(in srgb,var(--tone) 8%,var(--bg));border-inline-start:3px solid var(--tone)}
.note-b:is(.good,.warn,.bad)>i{background:var(--tone);color:var(--bg)}
.ok,.err{padding:10px 14px;border-radius:10px;margin-bottom:12px;font-size:13px}
.ok{border-inline-start:4px solid var(--good);background:color-mix(in srgb,var(--good) 8%,transparent)}
.err{border-inline-start:4px solid var(--bad);background:color-mix(in srgb,var(--bad) 8%,transparent)}
.empty{padding:22px;text-align:center;color:var(--muted)}
.ch{display:flex;flex-direction:column;gap:12px}
.ch-head{display:flex;gap:12px;align-items:center;padding:14px 16px;border-radius:14px;background:var(--soft);border:1px solid color-mix(in srgb,var(--brand) 22%,var(--line))}
.ch-head>i{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;flex:none;font-style:normal;font-weight:700;background:var(--brand-btn);color:var(--on-brand-btn)}
.ch-t{font:650 15px/1.3 var(--head)}.ch-s{font-size:12px;color:var(--muted);margin-top:1px}
.ch-f{font:650 11px/1.2 var(--head);text-transform:uppercase;letter-spacing:.1em;color:var(--muted);margin:2px 2px 0}
.ch-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));gap:8px}
.ch-o{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:2px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--bg);transition:border-color .12s,box-shadow .12s,transform .12s}
.ch-o:hover,.ch-o:focus-visible{border-color:var(--brand);box-shadow:0 10px 22px -16px color-mix(in srgb,var(--brand) 75%,transparent);transform:translateY(-1px)}
.ch-o b{font-weight:650}.ch-o span{font-size:12px;color:var(--muted)}
.ch-sel{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px}
.loading{padding:44px;display:flex;gap:6px;justify-content:center}
.loading .dot{animation:p .9s infinite alternate}.loading .dot:nth-child(2){animation-delay:.3s}.loading .dot:nth-child(3){animation-delay:.6s}
.spin{display:inline-block;width:12px;height:12px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--brand);animation:r .8s linear infinite;vertical-align:-2px}
@keyframes p{to{opacity:.2}}@keyframes r{to{transform:rotate(360deg)}}
.busy button{pointer-events:none}
footer{margin-top:auto;padding:8px 18px;font-size:11px;color:var(--muted);border-top:1px solid var(--line)}
.acts .act-bar{min-width:84px;gap:5px}
.acts .cf{display:block;flex-basis:100%;white-space:normal;text-align:start}
.table-scroll{container-type:inline-size}
@container (max-width:480px){
table.dense,table.dense :is(tbody,thead,tr){display:block}
table.dense thead{position:sticky;top:0;z-index:1;background:var(--panel);border-bottom:1px solid var(--line)}
table.dense thead tr{display:flex;flex-wrap:wrap}
table.dense th{position:static;border:0;white-space:normal}
table.dense th:empty{display:none}
table.dense td{display:flex;gap:8px;padding:3px 10px;border:0;text-align:start;white-space:normal}
table.dense td[data-label]::before{content:attr(data-label);flex:0 0 36%;color:var(--muted);font-size:11.5px}
table.dense td.acts{justify-content:flex-end}
table.dense tbody tr{padding:6px 0;border-bottom:1px solid var(--line)}
}
@media(max-width:520px){
.bar,main{padding:10px}.bar{gap:8px}.bar h1{font-size:15px}
html:not(.full) .scroll{max-height:240px}
.rv,.pk{padding-inline:10px}.rv .st{grid-column:2/-1}.foot,.rv-sum,.pk-tools{padding:8px 10px}
.donut{flex-wrap:wrap;justify-content:center}.donut .legend{flex-basis:125px}
.brow{grid-template-columns:minmax(0,32%) minmax(0,1fr) fit-content(35%);gap:6px}
.cols{gap:4px}.col .cv{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ck .chip,.c-top .chip{max-width:42%}td,th{padding:6px 8px}
}
@media(prefers-reduced-motion:reduce){.loading .dot,.spin{animation:none}}
`;

/** The script every view ships with: it draws the blocks, talks to the host over the MCP Apps bridge and runs commits and actions. */
export const VIEW_RUNTIME = String.raw`
(function () {
'use strict';
var V = window.__VIEW__, TOOLS = window.__TOOLS__ || {}, B = window.__BRAND__ || {};
/* the server's language: its messages and the locale for numbers and dates */
var I18N = window.__I18N__ || {}, LOC = I18N.locale || 'en-GB', MSG = I18N.m || {};
function L(k, vars) { var s = String(MSG[k] != null ? MSG[k] : k); return vars ? s.replace(/\{(\w+)\}/g, function (_, n) { return vars[n] == null ? '' : String(vars[n]); }) : s; }
var root = document.getElementById('main'), fsBtn = document.getElementById('fs');
var input = {}, result = null, currentTool = (V.tools && V.tools[0]) || null, flash = null, mode = 'inline', inlineLimit = 620;
var S = {}, ROWS = {}, OBJ = {}, DEPS = {}, CONFIRM = null;
var nextId = 1, pending = {}, handlers = {};
var oa = window.openai;
/* true once an MCP Apps host (Cowork, Claude, the studio preview) has answered ui/initialize */
var mcp = false;

/* ---------- host bridge (MCP Apps, SEP-1865 2026-01-26; window.openai only when no MCP Apps host answers) ---------- */
function send(m) { try { window.parent.postMessage(m, '*'); } catch (e) {} }
window.addEventListener('message', function (e) {
  var m = e.data; if (!m || m.jsonrpc !== '2.0' || e.source === window) return;
  if (m.id != null && !m.method) {
    var p = pending[m.id]; if (!p) return; delete pending[m.id];
    if (m.error) p.no(new Error(m.error.message || L('requestFailed'))); else p.yes(m.result);
    return;
  }
  if (m.method && m.id != null) {
    /* requests from the host: answer every one, so a host never waits on the view */
    if (m.method === 'ui/resource-teardown' || m.method === 'ping') send({ jsonrpc: '2.0', id: m.id, result: {} });
    else send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found: ' + m.method } });
    return;
  }
  if (m.method && handlers[m.method]) handlers[m.method](m.params || {});
});
function request(method, params, wait) {
  var id = nextId++;
  send({ jsonrpc: '2.0', id: id, method: method, params: params });
  return new Promise(function (yes, no) { pending[id] = { yes: yes, no: no }; setTimeout(function () { if (pending[id]) { delete pending[id]; no(new Error(L('noAnswer'))); } }, wait || 60000); });
}
function notify(method, params) { send({ jsonrpc: '2.0', method: method, params: params }); }
function useOpenAi() { return !mcp && oa; }
function callTool(name, args) { if (useOpenAi() && oa.callTool) return Promise.resolve(oa.callTool(name, args)); return request('tools/call', { name: name, arguments: args }); }
function followUp(text) {
  if (!text) return;
  if (useOpenAi() && oa.sendFollowUpMessage) { oa.sendFollowUpMessage({ prompt: text }); return; }
  /* content is a list of content blocks (McpUiMessageRequest); hosts refuse a single object */
  request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }).catch(function () {});
}
handlers['ui/notifications/tool-input'] = function (p) { input = p.arguments || {}; draw(); };
handlers['ui/notifications/tool-result'] = function (p) {
  /* a host that leaves the data out of a large result: fetch it rather than draw an empty view */
  if (!p || (!p.structuredContent && !(p.content && p.content.length) && !p.isError)) { fetchResult(); return; }
  result = p; S = {}; CONFIRM = null; draw();
};
handlers['ui/notifications/tool-cancelled'] = function () { result = { isError: true, content: [{ type: 'text', text: L('cancelled') }] }; draw(); };
handlers['ui/notifications/host-context-changed'] = function (p) { hostContext(p); };
function hostContext(hc) {
  if (!hc) return;
  if (hc.containerDimensions && hc.containerDimensions.maxHeight > 0) inlineLimit = Math.min(620, hc.containerDimensions.maxHeight);
  if (hc.theme) theme(hc.theme);
  if (hc.displayMode) setMode(hc.displayMode);
  if (fsBtn && (hc.availableDisplayModes || []).indexOf('fullscreen') >= 0) fsBtn.hidden = false;
  if (hc.toolInfo && hc.toolInfo.tool && hc.toolInfo.tool.name) currentTool = hc.toolInfo.tool.name;
}
function theme(t) { document.documentElement.classList.toggle('dark', t === 'dark'); }
function setMode(m) {
  mode = m; document.documentElement.classList.toggle('full', m === 'fullscreen');
  if (fsBtn) { fsBtn.textContent = m === 'fullscreen' ? '\u2715' : '\u2922'; fsBtn.title = m === 'fullscreen' ? L('backToChat') : L('fullScreen'); fsBtn.setAttribute('aria-label', fsBtn.title); }
}
if (fsBtn) fsBtn.onclick = function () {
  var next = mode === 'fullscreen' ? 'inline' : 'fullscreen';
  if (useOpenAi() && oa.requestDisplayMode) { Promise.resolve(oa.requestDisplayMode({ mode: next })).then(function (r) { setMode((r && r.mode) || next); }); return; }
  request('ui/request-display-mode', { mode: next }).then(function (r) { setMode((r && r.mode) || next); }).catch(function () {});
};

/* ---------- data ---------- */
function data() {
  if (!result) return null;
  if (result.structuredContent) return result.structuredContent;
  var t = result.content && result.content[0] && result.content[0].text;
  try { return JSON.parse(t); } catch (e) { return t ? { message: t } : null; }
}
function text(r) { var t = r && r.content && r.content[0] && r.content[0].text; return t || (r && r.message) || L('toolProblem'); }
function structured(r) { if (!r) return null; if (r.structuredContent) return r.structuredContent; try { return JSON.parse(text(r)); } catch (e) { return null; } }
function get(o, path) { if (path == null || path === '') return o; var parts = String(path).split('.'); for (var i = 0; i < parts.length; i++) { if (o == null) return undefined; o = o[parts[i]]; } return o; }
function ctx() { var d = data(); var c = d && typeof d === 'object' && !Array.isArray(d) ? Object.assign({}, d) : { items: Array.isArray(d) ? d : [] }; c.input = input || {}; return c; }
function listAt(c, path) { var v = get(c, path || 'items'); if (Array.isArray(v)) return v; if ((!path || path === 'items') && Array.isArray(c.groups)) return c.groups; return []; }
function objAt(c, path) { var v = path ? get(c, path) : (c.item && typeof c.item === 'object' ? c.item : c); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function val(row, key, extra) {
  if (key.indexOf('input.') === 0) return get(input, key.slice(6));
  var head = key.split('.')[0];
  if (extra && extra[head] !== undefined) return get(extra, key);
  var v = get(row, key);
  return v === undefined ? get(input, key) : v;
}
function fill(tpl, row, extra) { return String(tpl == null ? '' : tpl).replace(/\{([\w.]+)\}/g, function (_, k) { var v = val(row || {}, k, extra); return v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); }); }
function mapArgs(map, row, extra) {
  var out = {};
  for (var k in map || {}) { var t = String(map[k]); var m = /^\{([\w.]+)\}$/.exec(t); var raw = m ? val(row || {}, m[1], extra) : fill(t, row, extra); if (raw !== '' && raw != null) out[k] = raw; }
  return out;
}
function cmp(a, b) {
  var na = Number(a), nb = Number(b);
  if (a !== '' && b !== '' && a != null && b != null && isFinite(na) && isFinite(nb)) return na - nb;
  var da = Date.parse(a), db = Date.parse(b);
  if (!isNaN(da) && !isNaN(db) && /\d{4}-\d{2}/.test(String(a))) return da - db;
  return String(a == null ? '' : a).localeCompare(String(b == null ? '' : b));
}

/* ---------- formatting ---------- */
function h(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
var cur = B.currency || 'GBP';
function num(n, d) { return new Intl.NumberFormat(LOC, { maximumFractionDigits: d == null ? 1 : d }).format(n); }
function money(n) { try { return new Intl.NumberFormat(LOC, { style: 'currency', currency: cur, maximumFractionDigits: Math.abs(n) >= 1000 || n % 1 === 0 ? 0 : 2 }).format(n); } catch (e) { return num(n, 2); } }
function rel(d) { var ms = d.getTime() - Date.now(), a = Math.abs(ms), m = Math.round(a / 60000), hr = Math.round(a / 3600000), dy = Math.round(a / 86400000); var t = m < 60 ? L('min', { n: m }) : hr < 36 ? L('hours', { n: hr }) : L('days', { n: dy }); return ms < 0 ? L('late', { t: t }) : L('in', { t: t }); }
function plain(v, f) {
  if (v == null || v === '') return '\u2014';
  var n = Number(v);
  if (f === 'money' && isFinite(n)) return money(n);
  if ((f === 'number' || f === 'progress') && isFinite(n)) return num(n);
  if (f === 'percent' && isFinite(n)) return num(n) + '%';
  if (f === 'date' || f === 'datetime' || f === 'due') { var d = new Date(v); if (!isNaN(d)) return f === 'datetime' || f === 'due' ? d.toLocaleString(LOC, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric' }); }
  if (f === 'bool') return v === true || v === 'true' ? L('yes') : L('no');
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function fmt(v, f) {
  if (v == null || v === '') return '<span class="muted">\u2014</span>';
  if (f === 'status') return chip(v);
  if (f === 'due') { var d = new Date(v); if (isNaN(d)) return h(v); var ms = d.getTime() - Date.now(); return '<span class="due ' + (ms < 0 ? 'bad' : ms < 86400000 ? 'warn' : '') + '" title="' + h(d.toLocaleString(LOC)) + '">' + h(rel(d)) + '</span>'; }
  if (f === 'progress') { var p = Number(v); if (!isFinite(p)) return h(v); if (p > 0 && p <= 1) p = p * 100; p = Math.max(0, Math.min(100, p)); return '<span class="prog"><span style="width:' + p + '%"></span></span><span class="pv">' + Math.round(p) + '%</span>'; }
  return h(plain(v, f));
}
/* status words in French, Spanish, Japanese and Chinese: Latin words must be whole words (CJK has no spaces) */
var TONE_BAD = /(^|[^a-z\u00e0-\u00ff])(en retard|retard|en [ée]chec|[ée]checs?|[ée]chou[ée]e?s?|annul[ée]e?s?|bloqu[ée]e?s?|expir[ée]e?s?|refus[ée]e?s?|rejet[ée]e?s?|manquante?s?|erreurs?|critiques?|impay[ée]e?s?|introuvables?|indisponibles?|[àa] risque|atrasad[oa]s?|vencid[oa]s?|fallid[oa]s?|cancelad[oa]s?|bloquead[oa]s?|caducad[oa]s?|rechazad[oa]s?|faltantes?|cr[íi]tic[oa]s?|impagad[oa]s?|no disponibles?|en riesgo)(?![a-z\u00e0-\u00ff])|遅延|期限切れ|失敗|キャンセル|却下|エラー|未払|欠品|延迟|逾期|失败|已取消|拒绝|错误|缺失|未付/;
var TONE_WARN = /(^|[^a-z\u00e0-\u00ff])(en attente|attente|en cours|brouillons?|[àa] v[ée]rifier|en revue|en r[ée]vision|planifi[ée]e?s?|programm[ée]e?s?|provisoires?|pendientes?|en curso|borrador(?:es)?|en revisi[óo]n|programad[oa]s?|en espera|provisional(?:es)?)(?![a-z\u00e0-\u00ff])|保留|確認中|下書き|予定|進行中|審査中|未完了|未承認|未確定|未定|待ち|待处理|审核中|草稿|进行中|计划中|待定|未确认/;
var TONE_GOOD = /(^|[^a-z\u00e0-\u00ff])(termin[ée]e?s?|approuv[ée]e?s?|actifs?|actives?|valid[ée]e?s?|confirm[ée]e?s?|r[ée]solue?s?|pay[ée]e?s?|livr[ée]e?s?|pr[êe]te?s?|sign[ée]e?s?|accept[ée]e?s?|disponibles?|cl[ôo]tur[ée]e?s?|compl[ée]t[ée]e?s?|r[ée]ussie?s?|completad[oa]s?|aprobad[oa]s?|activ[oa]s?|confirmad[oa]s?|resuelt[oa]s?|pagad[oa]s?|entregad[oa]s?|firmad[oa]s?|aceptad[oa]s?|cerrad[oa]s?)(?![a-z\u00e0-\u00ff])|完了|承認済|有効|確定|解決済|支払済|配達済|準備完了|署名済|已完成|已批准|有效|已确认|已解决|已支付|已交付|就绪|已签署|已接受|已关闭/;
function toneOf(v) {
  var s = String(v == null ? '' : v).toLowerCase().replace(/[_-]+/g, ' ');
  if (/\b(at risk|risk|late|overdue|fail|failed|cancel|cancelled|canceled|blocked|breach|breached|expired|red|declined|rejected|gap|missing|taken|suspended|error|no stock|critical|unpaid|not found|false)\b/.test(s) || TONE_BAD.test(s)) return 'bad';
  if (/\b(wait|waiting|pending|queued|review|in review|hold|on hold|draft|amber|partly|partial|query|open|new|scheduled|in progress|warning|warn|medium|due soon|tentative|proposed)\b/.test(s) || TONE_WARN.test(s)) return 'warn';
  if (/\b(recovered|complete|completed|done|approved|active|ok|pass|passed|kept|booked|confirmed|resolved|won|paid|on track|green|met|ready|submitted|signed|accepted|available|in stock|true|yes|reserved|delivered|closed)\b/.test(s) || TONE_GOOD.test(s)) return 'good';
  return '';
}
function chip(v) { return v == null || v === '' ? '' : '<span class="chip ' + toneOf(v) + '">' + h(/^[a-z0-9]+(_[a-z0-9]+)+$/.test(String(v)) ? String(v).replace(/_/g, ' ') : v) + '</span>'; }
function tpl(t, row, f) { var m = /^\{([\w.]+)\}$/.exec(String(t || '')); return m ? fmt(val(row, m[1]), f) : h(fill(t, row)); }
function md(s) { return h(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); }

/* ---------- aggregation ---------- */
function whereOk(r, w) { return !w || !w.field || String(r[w.field]).toLowerCase() === String(w.equals).toLowerCase(); }
function measure(rows, metric, field) {
  if (!metric || metric === 'count') return rows.length;
  var xs = rows.map(function (r) { return Number(get(r, field)); }).filter(function (x) { return isFinite(x); });
  if (!xs.length) return null;
  var sum = xs.reduce(function (a, b) { return a + b; }, 0);
  if (metric === 'sum') return sum;
  if (metric === 'avg') return sum / xs.length;
  return metric === 'min' ? Math.min.apply(null, xs) : Math.max.apply(null, xs);
}
function groupsOf(rows, by, metric, field, dates) {
  var m = {}, order = [];
  rows.forEach(function (r) { var k = get(r, by); k = k == null || k === '' ? L('blank') : String(k); if (dates) k = k.slice(0, 10); if (!m[k]) { m[k] = []; order.push(k); } m[k].push(r); });
  return order.map(function (k) { return { k: k, v: measure(m[k], metric, field) || 0, n: m[k].length }; });
}
var PAL = ['var(--chart-1)', 'var(--chart-2)', '#B46B0F', '#596C82', '#AC4261', '#39783A', '#5484B1', '#745442'];
function colour(label, j) { var t = toneOf(label); return t === 'good' ? 'var(--good)' : t === 'bad' ? 'var(--bad)' : t === 'warn' ? 'var(--warn)' : PAL[j % PAL.length]; }
function shortDate(k) { var d = new Date(k); return isNaN(d) ? k : d.toLocaleDateString(LOC, { day: 'numeric', month: 'short' }); }

/* ---------- blocks ---------- */
var K = {}, BODY = {};
function head(b, count) { return b.title ? '<h2><span>' + h(b.title) + '</span>' + (count != null ? '<span class="n">' + count + '</span>' : '') + '</h2>' : ''; }
function actionsHtml(list, i, j) {
  if (CONFIRM && CONFIRM.i === i && CONFIRM.j === j) { var key = CONFIRM.i + ':' + CONFIRM.j + ':' + CONFIRM.k; return '<span class="cf">' + h(CONFIRM.text) + '</span><button class="btn sm primary" data-yes="' + key + '">' + h(L('yes')) + '</button><button class="btn sm" data-no="' + key + '">' + h(L('no')) + '</button>'; }
  return (list || []).map(function (a, k) { return '<button class="btn sm' + (a.primary ? ' primary' : '') + '" data-act="' + i + ':' + j + ':' + k + '">' + h(a.label) + '</button>'; }).join('');
}
function kv(fields, r) { return fields && fields.length ? '<dl class="kv">' + fields.map(function (f) { return '<dt>' + h(f.label) + '</dt><dd>' + fmt(get(r, f.field), f.format) + '</dd>'; }).join('') + '</dl>' : ''; }
function meta(cols, r) { return cols && cols.length ? '<div class="meta">' + cols.map(function (cl) { return '<span>' + h(cl.label) + ' <b>' + fmt(get(r, cl.field), cl.format) + '</b></span>'; }).join('') + '</div>' : ''; }
function groupKey(r, by) { var g = get(r, by); return g == null || g === '' ? L('blank') : String(g); }

K.hero = function (b, i, c) {
  var o = OBJ[i] = objAt(c, b.path);
  var stats = (b.stats || []).map(function (s) { var m = /^\{([\w.]+)\}$/.exec(String(s.value || '')), raw = m ? val(o, m[1]) : null; return '<div class="stat"><div class="l">' + h(s.label) + '</div><div class="v"' + (m ? counter(raw, s.format) : '') + '>' + tpl(s.value, o, s.format) + '</div></div>'; }).join('');
  return '<div class="hero"><div class="hero-top"><div class="grow"><div class="hero-t">' + h(fill(b.title || '', o)) + '</div>' + (b.subtitle ? '<div class="hero-s">' + h(fill(b.subtitle, o)) + '</div>' : '') + '</div>' + (b.status ? chip(get(o, b.status)) : '') + '</div>' + (stats ? '<div class="stats">' + stats + '</div>' : '') + '</div>';
};
/* numbers that count up when a view first shows its result */
function counter(v, f) { var n = typeof v === 'number' ? v : v != null && v !== '' && isFinite(Number(v)) ? Number(v) : NaN; return isFinite(n) && /^(number|money|percent)$/.test(f || '') ? ' data-n="' + n + '" data-f="' + f + '"' : ''; }
K.kpis = function (b, i, c) {
  var rows = listAt(c, b.path);
  return '<div class="kpis">' + (b.items || []).map(function (k) {
    var sel = rows.filter(function (r) { return whereOk(r, k.where); }), f = k.format || 'number', v = measure(sel, k.metric, k.field);
    /* a count of some of the records also shows its share of all of them */
    var part = k.where && (!k.metric || k.metric === 'count') && rows.length ? sel.length / rows.length : null;
    return '<div class="kpi ' + h(k.tone || '') + '"><div class="l">' + h(k.label) + '</div><div class="v"' + counter(v, f) + '>' + fmt(v, f) + '</div>' +
      (part != null ? '<div class="share"><i style="width:' + Math.max(2, Math.round(part * 100)) + '%"></i></div><div class="sub">' + h(L('shareOf', { pct: Math.round(part * 100), total: num(rows.length, 0) })) + '</div>' : '') + '</div>';
  }).join('') + '</div>';
};
K.chart = function (b, i, c) {
  var rows = listAt(c, b.path), type = b.type || 'bar';
  var dates = type === 'line' || rows.slice(0, 20).every(function (r) { return /^\d{4}-\d{2}-\d{2}/.test(String(get(r, b.groupBy) || '')); }) && rows.length > 0;
  var g = groupsOf(rows, b.groupBy, b.metric, b.field, dates);
  if (dates) g.sort(function (a, z) { return a.k < z.k ? -1 : 1; }); else g.sort(function (a, z) { return z.v - a.v; });
  var body;
  if (!g.length) body = '<div class="empty">' + h(L('noData')) + '</div>';
  else if (type === 'donut') body = donut(g.slice(0, 8), b, i);
  else if (type === 'line') body = line(g, b, i);
  else if (type === 'columns') body = columns(dates ? g.slice(-12) : g.slice(0, 12), b, dates);
  else body = bars(g.slice(0, 10), b);
  return '<div class="card">' + head(b) + body + '</div>';
};
function bars(g, b) {
  var max = Math.max.apply(null, g.map(function (x) { return x.v; }).concat([1]));
  return '<div class="bars">' + g.map(function (x) { var t = toneOf(x.k); return '<div class="brow"><span class="bl" title="' + h(x.k) + '">' + h(x.k) + '</span><div class="btrack"><div class="bfill" style="width:' + Math.max(2, x.v / max * 100) + '%' + (t ? ';background:var(--' + t + ')' : '') + '"></div></div><span class="bval">' + h(plain(x.v, b.format || 'number')) + '</span></div>'; }).join('') + '</div>';
}
function columns(g, b, dates) {
  var max = Math.max.apply(null, g.map(function (x) { return x.v; }).concat([1]));
  return '<div class="cols">' + g.map(function (x) { var t = toneOf(x.k); return '<div class="col" title="' + h(x.k) + ': ' + h(plain(x.v, b.format || 'number')) + '"><span class="cv">' + h(plain(x.v, b.format || 'number')) + '</span><i style="height:' + Math.max(3, x.v / max * 100) + '%' + (t ? ';background:var(--' + t + ')' : '') + '"></i><span class="cl">' + h(dates ? shortDate(x.k) : x.k) + '</span></div>'; }).join('') + '</div>';
}
function donut(g, b, i) {
  var total = g.reduce(function (s, x) { return s + x.v; }, 0) || 1, off = 0, r = 50, C = 2 * Math.PI * r;
  var segs = g.map(function (x, j) { var len = x.v / total * C; var s = '<circle r="' + r + '" cx="66" cy="66" fill="none" style="stroke:' + colour(x.k, j) + '" stroke-width="18" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 66 66)"><title>' + h(x.k) + '</title></circle>'; off += len; return s; }).join('');
  return '<div class="donut"><svg viewBox="0 0 132 132" width="128" height="128"><circle r="' + r + '" cx="66" cy="66" fill="none" style="stroke:var(--panel)" stroke-width="18"/>' + segs + '<text x="66" y="66" text-anchor="middle" class="dt">' + h(plain(total, b.format || 'number')) + '</text><text x="66" y="82" text-anchor="middle" class="ds">' + h(L('total')) + '</text></svg><div class="legend">' +
    g.map(function (x, j) { return '<div class="lg"><i style="background:' + colour(x.k, j) + '"></i><span class="lk" title="' + h(x.k) + '">' + h(x.k) + '</span><span class="lv">' + h(plain(x.v, b.format || 'number')) + ' \u00b7 ' + Math.round(x.v / total * 100) + '%</span></div>'; }).join('') + '</div></div>';
}
function line(g, b, i) {
  var W = 640, H = 170, L = 8, R = 8, T = 22, Bm = 22, n = g.length, max = Math.max.apply(null, g.map(function (x) { return x.v; }).concat([1]));
  var pts = g.map(function (x, j) { return [L + (n === 1 ? (W - L - R) / 2 : j * (W - L - R) / (n - 1)), T + (1 - x.v / max) * (H - T - Bm)]; });
  var d = pts.map(function (p, j) { return (j ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
  var area = d + ' L' + pts[n - 1][0].toFixed(1) + ' ' + (H - Bm) + ' L' + pts[0][0].toFixed(1) + ' ' + (H - Bm) + ' Z';
  var ticks = [0, Math.floor((n - 1) / 2), n - 1].filter(function (v, j, a) { return a.indexOf(v) === j; });
  return '<div class="line"><svg viewBox="0 0 ' + W + ' ' + H + '"><defs><linearGradient id="lg' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.32"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs>' +
    '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - Bm) + '" y2="' + (H - Bm) + '" style="stroke:var(--line)"/><path d="' + area + '" style="fill:url(#lg' + i + ')"/><path d="' + d + '" fill="none" style="stroke:var(--brand)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
    pts.map(function (p, j) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.5" style="fill:var(--bg);stroke:var(--brand)" stroke-width="2"><title>' + h(shortDate(g[j].k)) + ': ' + h(plain(g[j].v, b.format || 'number')) + '</title></circle>'; }).join('') +
    ticks.map(function (j) { return '<text x="' + pts[j][0].toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (j === 0 ? 'start' : j === n - 1 ? 'end' : 'middle') + '" class="ax">' + h(shortDate(g[j].k)) + '</text>'; }).join('') +
    '<text x="' + L + '" y="12" class="ax">' + h(plain(max, b.format || 'number')) + '</text></svg></div>';
}
K.table = function (b, i, c) {
  var rows = ROWS[i] = listAt(c, b.path);
  S[i] = S[i] || { q: '', sort: -1, dir: 1 };
  var count = (!b.path || b.path === 'items') && c.total > rows.length ? h(L('of', { n: rows.length, total: c.total })) : rows.length;
  return '<div class="card">' + head(b, count) + (rows.length > 8 ? '<div class="tools"><input data-q="' + i + '" aria-label="' + h(L('filter')) + '" placeholder="' + h(L('filter')) + '" value="' + h(S[i].q) + '"/></div>' : '') + '<div class="scroll table-scroll" id="bd' + i + '">' + BODY.table(b, i) + '</div></div>';
};
function cols(b, rows) { return b.columns && b.columns.length ? b.columns : Object.keys(rows[0] || {}).slice(0, 6).map(function (f) { return { field: f, label: f.replace(/_/g, ' ') }; }); }
function numeric(f) { return /^(money|number|percent)$/.test(f || ''); }
BODY.table = function (b, i) {
  var st = S[i], rows = ROWS[i], cl = cols(b, rows), q = st.q.toLowerCase(), acts = b.actions && b.actions.length;
  var vis = rows.map(function (r, j) { return { r: r, j: j }; }).filter(function (x) { return !q || JSON.stringify(x.r).toLowerCase().indexOf(q) >= 0; });
  if (st.sort >= 0) { var f = cl[st.sort].field; vis.sort(function (a, z) { return cmp(get(a.r, f), get(z.r, f)) * st.dir; }); }
  if (b.groupBy) vis.sort(function (a, z) { return cmp(groupKey(a.r, b.groupBy), groupKey(z.r, b.groupBy)); });
  var html = '<table' + (cl.length >= 4 || acts && cl.length > 1 ? ' class="dense"' : '') + '><thead><tr>' + cl.map(function (x, k) {
    return '<th aria-sort="' + (st.sort !== k ? 'none' : st.dir > 0 ? 'ascending' : 'descending') + '" class="' + (numeric(x.format) ? 'num' : '') + '"><button data-sort="' + i + ':' + k + '">' + h(x.label) + (st.sort === k ? (st.dir > 0 ? ' \u25b4' : ' \u25be') : '') + '</button></th>';
  }).join('') + (acts ? '<th></th>' : '') + '</tr></thead><tbody>';
  var last = null, span = cl.length + (acts ? 1 : 0);
  vis.forEach(function (x) {
    if (b.groupBy) { var g = groupKey(x.r, b.groupBy); if (g !== last) { last = g; html += '<tr class="grp"><td colspan="' + span + '">' + h(g) + ' <span class="muted">\u00b7 ' + vis.filter(function (y) { return groupKey(y.r, b.groupBy) === g; }).length + '</span></td></tr>'; } }
    html += '<tr>' + cl.map(function (x2) { return '<td data-label="' + h(x2.label) + '" class="' + (numeric(x2.format) ? 'num' : '') + '">' + fmt(get(x.r, x2.field), x2.format || (x2.field === b.statusField ? 'status' : 'text')) + '</td>'; }).join('') + (acts ? '<td class="acts"><div class="act-bar">' + actionsHtml(b.actions, i, x.j) + '</div></td>' : '') + '</tr>';
  });
  return html + '</tbody></table>' + (vis.length ? '' : '<div class="empty">' + h(rows.length ? L('nothingMatches') : L('noRecords')) + '</div>');
};
K.cards = function (b, i, c) {
  ROWS[i] = listAt(c, b.path);
  return '<div class="card">' + head(b, ROWS[i].length) + '<div id="bd' + i + '">' + BODY.cards(b, i) + '</div></div>';
};
BODY.cards = function (b, i) {
  var rows = ROWS[i];
  if (!rows.length) return '<div class="empty">' + h(L('none')) + '</div>';
  return '<div class="cards">' + rows.slice(0, 60).map(function (r, j) {
    return '<div class="c"><div class="c-top"><div class="grow"><div class="c-t">' + h(get(r, b.titleField)) + '</div>' + (b.subtitleField ? '<div class="c-s">' + h(get(r, b.subtitleField)) + '</div>' : '') + '</div>' + (b.statusField ? chip(get(r, b.statusField)) : '') + '</div>' + kv(b.fields, r) + (b.actions && b.actions.length ? '<div class="c-a">' + actionsHtml(b.actions, i, j) + '</div>' : '') + '</div>';
  }).join('') + '</div>';
};
K.board = function (b, i, c) {
  var rows = listAt(c, b.path), lanes = (b.lanes || []).slice();
  rows.forEach(function (r) { var k = groupKey(r, b.laneField); if (lanes.map(function (l) { return String(l).toLowerCase(); }).indexOf(k.toLowerCase()) < 0) lanes.push(k); });
  return '<div class="card">' + head(b, rows.length) + '<div class="board">' + lanes.map(function (ln, li) {
    var items = rows.filter(function (r) { return groupKey(r, b.laneField).toLowerCase() === String(ln).toLowerCase(); });
    var t = toneOf(ln);
    return '<div class="lane" style="--lane:' + (t ? 'var(--' + t + ')' : PAL[li % PAL.length]) + '"><div class="lane-h"><i class="dot ' + t + '"' + (t ? '' : ' style="background:' + PAL[li % PAL.length] + '"') + '></i>' + h(ln) + '<span class="n">' + items.length + '</span></div>' +
      items.slice(0, 40).map(function (r) { return '<div class="bc"><div class="bc-t">' + h(get(r, b.titleField)) + '</div>' + (b.subtitleField ? '<div class="bc-s">' + h(get(r, b.subtitleField)) + '</div>' : '') + (b.fields && b.fields.length ? '<div class="mf">' + b.fields.slice(0, 3).map(function (f) { return '<span title="' + h(f.label) + '">' + fmt(get(r, f.field), f.format) + '</span>'; }).join('') + '</div>' : '') + '</div>'; }).join('') +
      (items.length ? '' : '<div class="lane-e">\u2014</div>') + '</div>';
  }).join('') + '</div></div>';
};
K.timeline = function (b, i, c) {
  var rows = listAt(c, b.path).filter(function (r) { return !isNaN(new Date(get(r, b.dateField))); }).slice().sort(function (a, z) { return new Date(get(a, b.dateField)) - new Date(get(z, b.dateField)); }).slice(0, 80);
  var now = Date.now(), day = null, marked = false, html = '', anyPast = rows.length && new Date(get(rows[0], b.dateField)).getTime() <= now;
  rows.forEach(function (r) {
    var raw = get(r, b.dateField), d = new Date(raw), past = d.getTime() < now;
    if (!marked && anyPast && !past) { html += '<div class="now">' + h(L('now')) + '</div>'; marked = true; }
    if (d.toDateString() !== day) { day = d.toDateString(); html += '<div class="tl-day">' + h(d.toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short' })) + '</div>'; }
    var t = b.statusField ? toneOf(get(r, b.statusField)) : past ? 'muted' : '';
    html += '<div class="ev' + (past ? ' past' : '') + '"><span class="ev-time">' + h(/T\d{2}:\d{2}|\s\d{1,2}:\d{2}/.test(String(raw)) ? d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : '') + '</span><i class="ev-dot ' + t + '"></i><div><div class="ev-t">' + h(get(r, b.titleField)) + (b.statusField ? ' ' + chip(get(r, b.statusField)) : '') + '</div>' + (b.subtitleField ? '<div class="ev-s">' + h(get(r, b.subtitleField)) + '</div>' : '') + '</div></div>';
  });
  if (!marked && anyPast && rows.length) html += '<div class="now">' + h(L('now')) + '</div>';
  return '<div class="card">' + head(b, rows.length) + '<div class="tl scroll">' + (html || '<div class="empty">' + h(L('nothingScheduled')) + '</div>') + '</div></div>';
};
K.checklist = function (b, i, c) {
  var rows = listAt(c, b.path), n = { good: 0, warn: 0, bad: 0 };
  var items = rows.map(function (r) {
    var t = toneOf(get(r, b.statusField)); if (n[t] != null) n[t]++;
    return '<div class="ck ' + t + '"><i class="ck-i">' + (t === 'good' ? '\u2713' : t === 'bad' ? '\u2715' : t === 'warn' ? '!' : '\u2022') + '</i><div class="grow"><div class="ck-l">' + h(get(r, b.labelField)) + '</div>' + (b.detailField && get(r, b.detailField) ? '<div class="ck-d">' + h(get(r, b.detailField)) + '</div>' : '') + '</div>' + chip(get(r, b.statusField)) + '</div>';
  }).join('');
  return '<div class="card">' + head(b) + '<div class="ck-sum">' + (n.good ? '<span class="chip good">' + h(L('passed', { n: n.good })) + '</span>' : '') + (n.warn ? '<span class="chip warn">' + h(L('toCheck', { n: n.warn })) + '</span>' : '') + (n.bad ? '<span class="chip bad">' + h(L('failed', { n: n.bad })) + '</span>' : '') + '</div><div class="scroll">' + (items || '<div class="empty">' + h(L('noChecks')) + '</div>') + '</div></div>';
};
K.fields = function (b, i, c) {
  var o = objAt(c, b.path);
  return '<div class="card">' + head(b) + '<div class="grid">' + (b.fields || []).map(function (f) { return '<div class="f"><div class="l">' + h(f.label) + '</div><div class="v">' + fmt(get(o, f.field), f.format) + '</div></div>'; }).join('') + '</div></div>';
};
K.actions = function (b, i, c) { OBJ[i] = objAt(c, b.path); return '<div class="act-bar" id="bd' + i + '">' + BODY.actions(b, i) + '</div>'; };
BODY.actions = function (b, i) { return actionsHtml(b.actions, i, -1); };
K.note = function (b, i, c) { var o = objAt(c, b.path); return '<div class="note-b ' + h(b.tone || '') + '" role="note"><i>' + (b.tone === 'warn' || b.tone === 'bad' ? '!' : b.tone === 'good' ? '\u2713' : 'i') + '</i><div>' + md(fill(b.text || '', o)) + '</div></div>'; };

/* review and picker state is kept per row key (not position), so it survives a re-read that reorders the rows;
   repeated key values get an occurrence suffix so each row keeps its own state */
var KEYS = {};
function setRows(i, b, rows) {
  ROWS[i] = rows;
  var seen = {};
  KEYS[i] = rows.map(function (r, j) {
    var v = b.key ? get(r, b.key) : undefined;
    if (v == null || v === '') return '#' + j;
    var base = 'k:' + String(v); seen[base] = (seen[base] || 0) + 1;
    return seen[base] > 1 ? base + '#' + seen[base] : base;
  });
  return rows;
}
function rk(b, r, j, i) { return (KEYS[i] && KEYS[i][j]) || '#' + j; }

/* review: proposed items the person approves, edits and commits; one write per approved item */
function onCount(b, i) { var st = S[i], n = 0; (ROWS[i] || []).forEach(function (r, j) { var key = rk(b, r, j, i); if (st.on[key] && !st.res[key]) n++; }); return n; }
function rowWith(b, i, j) { var r0 = ROWS[i][j], r = Object.assign({}, r0), e = S[i].edit[rk(b, r0, j, i)] || {}; for (var f in e) r[f] = e[f]; return r; }
K.review = function (b, i, c) {
  var rows = setRows(i, b, listAt(c, b.path));
  var st = S[i] = S[i] || { on: {}, edit: {}, res: {}, done: false, confirming: false, running: null };
  rows.forEach(function (r, j) { var key = rk(b, r, j, i); if (st.on[key] == null) st.on[key] = r.found !== false; });
  return '<div class="card">' + head(b, rows.length) + '<div id="bd' + i + '">' + BODY.review(b, i) + '</div></div>';
};
function reviewSummary(b, i) {
  var st = S[i], n = 0, tot = 0;
  ROWS[i].forEach(function (r, j) { if (st.on[rk(b, r, j, i)]) { n++; if (b.total) tot += Number(get(rowWith(b, i, j), b.total.field)) || 0; } });
  var count = { n: num(n, 0), total: num(ROWS[i].length, 0) };
  var status = st.done ? L('approvedOf', count) : L('selected', { n: L('of', count) });
  return '<b>' + h(status) + '</b>' + (b.total ? '<span class="sep">\u00b7</span><span>' + h(b.total.label) + ' <b>' + h(plain(tot, b.total.format || 'number')) + '</b></span>' : '');
}
BODY.review = function (b, i) {
  var st = S[i], rows = ROWS[i];
  if (!rows.length) return '<div class="empty">' + h(L('nothingToReview')) + '</div>';
  var all = rows.every(function (r, j) { return st.on[rk(b, r, j, i)]; });
  var html = '<div class="rv-sum"><label class="all"><input type="checkbox" data-all="' + i + '"' + (all ? ' checked' : '') + (st.done || st.running != null ? ' disabled' : '') + '/>' + h(L('all')) + '</label><span class="sum" role="status" id="sum' + i + '">' + reviewSummary(b, i) + '</span></div><div class="scroll">';
  rows.forEach(function (r0, j) {
    var key = rk(b, r0, j, i), r = rowWith(b, i, j), res = st.res[key], on = st.on[key], locked = st.done || !!res || st.running != null;
    var id = 'review-' + i + '-' + j;
    html += '<div class="rv' + (on ? '' : ' off') + (r.found === false || res && !res.ok ? ' flag' : '') + '"><input type="checkbox" aria-labelledby="' + id + '" data-sel="' + i + ':' + j + '"' + (on ? ' checked' : '') + (locked ? ' disabled' : '') + '/><div class="grow"><div class="t" id="' + id + '">' + h(get(r, b.titleField)) + (r.found === false ? ' <span class="chip bad">' + h(L('notFound')) + '</span>' : '') + '</div>' + meta(b.columns, r) +
      (b.edit && b.edit.length && !res && !st.done ? '<div class="eds">' + b.edit.map(function (e) {
        var v = get(r, e.field); v = v == null ? '' : v;
        var at = i + ':' + j + ':' + h(e.field);
        return '<label>' + h(e.label) + (e.options && e.options.length ? '<select data-edit="' + at + '"' + (locked ? ' disabled' : '') + '>' + (e.options.map(String).indexOf(String(v)) < 0 ? '<option selected>' + h(v) + '</option>' : '') + e.options.map(function (o) { return '<option' + (String(o) === String(v) ? ' selected' : '') + '>' + h(o) + '</option>'; }).join('') + '</select>' : '<input data-edit="' + at + '" value="' + h(v) + '"' + (locked ? ' disabled' : '') + '/>') + '</label>';
      }).join('') + '</div>' : '') +
      '</div><div class="st">' + (res ? (res.ok ? '<span class="chip good">\u2713 ' + h(res.text) + '</span>' : '<span class="chip bad" title="' + h(res.text) + '">\u2715 ' + h(res.text.slice(0, 60)) + '</span>') : st.running === key ? '<span class="spin"></span>' : '') + '</div></div>';
  });
  var n = onCount(b, i), label = b.commit && b.commit.label || L('commit');
  html += '</div><div class="foot">' + (st.done ? '<span class="muted" role="status">' + h(st.summary || L('done')) + '</span>'
    : st.running != null ? '<span class="muted"><span class="spin"></span> ' + h(L('committing')) + '</span>'
    : st.confirming ? '<span class="cf" role="status">' + h(fill(b.commit.confirm, {}, { count: n })) + '</span><button class="btn" data-no="r' + i + '">' + h(L('cancel')) + '</button><button class="btn primary" data-commit-yes="' + i + '"' + (n ? '' : ' disabled') + '>' + h(L('yesAction', { label: label.toLocaleLowerCase(LOC) })) + '</button>'
    : '<span class="muted">' + h(L('nothingWritten')) + '</span><button class="btn primary" data-commit="' + i + '"' + (n ? '' : ' disabled') + '>' + h(label) + (n ? ' (' + n + ')' : '') + '</button>') + '</div>';
  return html;
};
function refOf(sc) {
  if (!sc || typeof sc !== 'object') return '';
  var o = sc.created || sc.updated || sc.record || sc;
  for (var k in o) if (/(_ref|_id|^id|reference|number)$/i.test(k) && o[k] != null && typeof o[k] !== 'object') return String(o[k]);
  return sc.message ? String(sc.message).slice(0, 40) : '';
}
function commit(i) {
  var b = V.blocks[i], st = S[i], total = ROWS[i].length, done = 0, failed = 0, lines = [], items = [];
  // What to write is fixed when the commit starts; a re-read during the commit cannot change it.
  ROWS[i].forEach(function (r, j) { var key = rk(b, r, j, i); if (st.on[key] && !st.res[key]) items.push({ key: key, row: rowWith(b, i, j) }); });
  st.confirming = false;
  var lineTpl = b.line || '{' + b.titleField + '}';
  function step(k) {
    if (k >= items.length) {
      st.running = null; st.done = true;
      var skipped = total - done - failed;
      st.summary = [L('committed', { n: done })].concat(failed ? [L('failedPart', { n: failed })] : [], skipped ? [L('skippedPart', { n: skipped })] : []).join(' \u00b7 ');
      refresh(i);
      followUp(fill(b.message || L('defaultMessage'), {}, { done: done, failed: failed, skipped: skipped, count: done + failed, list: lines.join('\n') }));
      return;
    }
    var it = items[k];
    // Unticked since the commit started: skip it.
    if (!st.on[it.key]) { step(k + 1); return; }
    st.running = it.key; refresh(i);
    callTool(b.commit.tool, mapArgs(b.commit.args, it.row)).then(function (r) {
      var sc = structured(r);
      if (r && r.isError) { failed++; st.res[it.key] = { ok: false, text: text(r) }; lines.push('- ' + L('lineFailed', { line: fill(lineTpl, it.row), error: text(r) })); }
      else { done++; st.res[it.key] = { ok: true, text: refOf(sc) || L('done') }; lines.push('- ' + fill(lineTpl, it.row, { result: sc || {} })); }
    }, function (e) { failed++; st.res[it.key] = { ok: false, text: e.message }; lines.push('- ' + L('lineFailed', { line: fill(lineTpl, it.row), error: e.message })); })
      .then(function () { step(k + 1); });
  }
  step(0);
}

/* picker: choose from many records, optionally with a dependent option for each */
function depsFor(b, i, r) { if (!b.assign) return []; return (DEPS[i] || []).filter(function (d) { return String(get(d, b.assign.match)).toLowerCase() === String(get(r, b.assign.on)).toLowerCase(); }); }
/** A chosen option is remembered by what it is (an id-like field, else its title), not by its place in the list. */
function optId(b, d) {
  for (var k in d) if (/(_id|_ref|^id)$/i.test(k) && d[k] != null && typeof d[k] !== 'object') return k + '=' + String(d[k]);
  return 'title=' + String(get(d, b.assign.titleField));
}
function chosenOpt(b, i, r, key) { var ds = depsFor(b, i, r), want = S[i].pick[key]; for (var n = 0; n < ds.length; n++) if (optId(b, ds[n]) === want) return ds[n]; return ds[0]; }
K.picker = function (b, i, c) {
  var rows = setRows(i, b, listAt(c, b.path));
  DEPS[i] = b.assign ? listAt(c, b.assign.path) : [];
  var st = S[i] = S[i] || { q: '', fac: {}, on: {}, pick: {}, sent: false };
  var facets = (b.facets || []).map(function (f) { var vals = []; rows.forEach(function (r) { var v = get(r, f); if (v != null && v !== '' && vals.indexOf(String(v)) < 0) vals.push(String(v)); }); return { f: f, vals: vals.slice(0, 8) }; }).filter(function (x) { return x.vals.length > 1; });
  var tools = (rows.length > 6 ? '<input data-q="' + i + '" aria-label="' + h(L('search')) + '" placeholder="' + h(L('search')) + '" value="' + h(st.q) + '"/>' : '') + facets.map(function (x) { return '<span class="fg">' + x.vals.map(function (v) { return '<button class="facet' + (st.fac[x.f] === v ? ' on' : '') + '" aria-pressed="' + (st.fac[x.f] === v) + '" data-facet="' + i + '" data-f="' + h(x.f) + '" data-v="' + h(v) + '">' + h(v) + '</button>'; }).join('') + '</span>'; }).join('');
  return '<div class="card">' + head(b, rows.length) + (tools ? '<div class="pk-tools">' + tools + '</div>' : '') + '<div id="bd' + i + '">' + BODY.picker(b, i) + '</div></div>';
};
function pickerVisible(b, i) {
  var st = S[i], q = st.q.toLowerCase();
  return ROWS[i].map(function (r, j) { return { r: r, j: j, key: rk(b, r, j, i) }; }).filter(function (x) {
    for (var f in st.fac) if (st.fac[f] != null && String(get(x.r, f)) !== st.fac[f]) return false;
    return !q || JSON.stringify(x.r).toLowerCase().indexOf(q) >= 0;
  });
}
BODY.picker = function (b, i) {
  var st = S[i], vis = pickerVisible(b, i);
  if (b.groupBy) vis.sort(function (a, z) { return cmp(groupKey(a.r, b.groupBy), groupKey(z.r, b.groupBy)); });
  var html = '<div class="scroll">', last = null;
  vis.forEach(function (x) {
    if (b.groupBy) { var g = groupKey(x.r, b.groupBy); if (g !== last) { last = g; html += '<div class="pk-grp"><span>' + h(g) + ' \u00b7 ' + vis.filter(function (y) { return groupKey(y.r, b.groupBy) === g; }).length + '</span>' + (st.sent ? '' : '<button class="lnk" data-grp="' + i + '" data-g="' + h(g) + '">' + h(L('selectAll')) + '</button>') + '</div>'; } }
    var on = !!st.on[x.key], ds = on ? depsFor(b, i, x.r) : [];
    var id = 'pick-' + i + '-' + x.j;
    html += '<div class="pk' + (on ? ' on' : '') + '"><input type="checkbox" aria-labelledby="' + id + '" data-sel="' + i + ':' + x.j + '"' + (on ? ' checked' : '') + (st.sent ? ' disabled' : '') + '/><div class="grow"><div class="pk-t" id="' + id + '">' + h(get(x.r, b.titleField)) + (b.statusField ? ' ' + chip(get(x.r, b.statusField)) : '') + '</div>' + (b.subtitleField ? '<div class="pk-s">' + h(get(x.r, b.subtitleField)) + '</div>' : '') + meta(b.columns, x.r) +
      (on && b.assign ? '<div class="as"><span>' + h(b.assign.label) + '</span>' + (ds.length ? '<select data-pick="' + i + ':' + x.j + '"' + (st.sent ? ' disabled' : '') + '>' + ds.map(function (d) { var sel = chosenOpt(b, i, x.r, x.key); return '<option value="' + h(optId(b, d)) + '"' + (d === sel ? ' selected' : '') + '>' + h(get(d, b.assign.titleField)) + (b.assign.fields || []).map(function (f) { return ' \u00b7 ' + h(f.label) + ' ' + h(plain(get(d, f.field), f.format)); }).join('') + '</option>'; }).join('') + '</select>' : '<span class="chip bad">' + h(L('noMatch')) + '</span>') + '</div>' : '') + '</div></div>';
  });
  if (!vis.length) html += '<div class="empty">' + h(L('nothingMatches')) + '</div>';
  var n = 0; ROWS[i].forEach(function (r, j) { if (st.on[rk(b, r, j, i)]) n++; });
  return html + '</div><div class="foot">' + (st.sent ? '<span class="muted">\u2713 ' + h(L('sent')) + '</span>' : '<span class="muted">' + h(L('selected', { n: n })) + '</span><button class="btn primary" data-submit="' + i + '"' + (n ? '' : ' disabled') + '>' + h(b.submit && b.submit.label || L('continue')) + (n ? ' (' + n + ')' : '') + '</button>') + '</div>';
};
function submitPicker(i) {
  var b = V.blocks[i], st = S[i], chosen = [];
  ROWS[i].forEach(function (r, j) { var key = rk(b, r, j, i); if (st.on[key]) chosen.push({ r: r, key: key }); });
  var keys = chosen.map(function (x) { return get(x.r, b.key); });
  var lines = chosen.map(function (x) { var opt = chosenOpt(b, i, x.r, x.key) || {}; return '- ' + fill(b.line || '{' + b.titleField + '}', x.r, { option: opt }); });
  var extra = { count: chosen.length, list: lines.join('\n'), keys: keys };
  var msg = fill(b.submit && b.submit.message || L('defaultPick'), {}, extra);
  st.sent = true; refresh(i);
  if (b.submit && b.submit.tool) {
    callTool(b.submit.tool, mapArgs(b.submit.args, {}, extra)).then(function (r) {
      if (r && r.isError) { st.sent = false; flash = { ok: false, text: text(r) }; draw(); } else followUp(msg);
    }, function (e) { st.sent = false; flash = { ok: false, text: e.message }; draw(); });
  } else followUp(msg);
}
/* form: a short form that runs a tool */
K.form = function (b, i, c) {
  var tool = TOOLS[b.tool] || { inputSchema: { properties: {} } }, props = tool.inputSchema.properties || {}, req = tool.inputSchema.required || [];
  var names = (b.inputs && b.inputs.length ? b.inputs : Object.keys(props)).filter(function (n) { return props[n]; });
  var d = data() || {}, options = d.options || {}, defaults = Object.assign({}, d.defaults || {}, input || {});
  return (b.intro ? '<div class="note-b" style="margin-bottom:12px"><i>i</i><div>' + md(b.intro) + '</div></div>' : '') + '<div class="card">' + head(b) + '<form data-form="' + i + '">' + names.map(function (n) {
    var p = props[n] || {}, label = p.title || n.replace(/_/g, ' '), v = defaults[n] == null ? '' : defaults[n], opts = p.enum || options[n], field;
    if (opts && opts.length) field = '<select name="' + h(n) + '"><option value=""></option>' + opts.map(function (o) { var ov = typeof o === 'object' ? (o.value != null ? o.value : o.id) : o; var ot = typeof o === 'object' ? (o.label || o.name || ov) : o; return '<option value="' + h(ov) + '"' + (String(ov) === String(v) ? ' selected' : '') + '>' + h(ot) + '</option>'; }).join('') + '</select>';
    else if (p.type === 'boolean') field = '<select name="' + h(n) + '"><option value=""></option><option value="true"' + (v === true ? ' selected' : '') + '>' + h(L('yes')) + '</option><option value="false"' + (v === false ? ' selected' : '') + '>' + h(L('no')) + '</option></select>';
    else if (p.type === 'number' || p.type === 'integer') field = '<input type="number" step="any" name="' + h(n) + '" value="' + h(v) + '"/>';
    else if (/date/.test(n) && !/time/.test(n)) field = '<input type="date" name="' + h(n) + '" value="' + h(String(v).slice(0, 10)) + '"/>';
    else if ((p.description || '').length > 140 || /note|text|reason|comment/.test(n)) field = '<textarea name="' + h(n) + '" rows="2">' + h(v) + '</textarea>';
    else field = '<input name="' + h(n) + '" value="' + h(v) + '"/>';
    return '<label class="fl' + (/textarea/.test(field) ? ' wide' : '') + '">' + h(label) + (req.indexOf(n) >= 0 ? ' <span class="req">*</span>' : '') + field + (p.description ? '<small>' + h(p.description) + '</small>' : '') + '</label>';
  }).join('') + '<div class="act-bar wide"><button class="btn primary" type="submit">' + h(b.submitLabel || L('submit')) + '</button></div></form></div>';
};
function submitForm(i, el) {
  var b = V.blocks[i], tool = TOOLS[b.tool] || { inputSchema: { properties: {} } }, props = tool.inputSchema.properties || {}, fd = new FormData(el), a = {};
  fd.forEach(function (v, n) { if (v === '' || !props[n]) return; var p = props[n]; a[n] = p.type === 'number' || p.type === 'integer' ? Number(v) : p.type === 'boolean' ? v === 'true' : p.type === 'array' ? String(v).split(',').map(function (s) { return s.trim(); }) : v; });
  var btn = el.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = L('working');
  callTool(b.tool, a).then(function (r) {
    if (r && r.isError) { flash = { ok: false, text: text(r) }; }
    else { var sc = structured(r), n = sc && (sc.total != null ? sc.total : Array.isArray(sc.items) ? sc.items.length : null); flash = { ok: true, text: n != null ? L('actionDoneRecords', { label: b.submitLabel || L('done'), n: n }) : L('actionDone', { label: b.submitLabel || L('done') }) }; if (b.message) followUp(fill(b.message, a)); }
    draw();
  }, function (e) { flash = { ok: false, text: e.message }; draw(); });
}

/* ---------- row and record actions ---------- */
function runAction(i, j, k) {
  var b = V.blocks[i], a = b.actions[k], row = j >= 0 ? (ROWS[i] || [])[j] || {} : OBJ[i] || {};
  CONFIRM = null; root.classList.add('busy');
  callTool(a.tool, mapArgs(a.args, row)).then(function (r) {
    if (r && r.isError) { flash = { ok: false, text: text(r) }; return null; }
    flash = { ok: true, text: L('actionDone', { label: a.label }) };
    if (a.message) followUp(fill(a.message, row, { result: structured(r) || {} }));
    // Show the change by re-reading, but only through a read-only opening tool (never repeat a write).
    return currentTool && TOOLS[currentTool] && TOOLS[currentTool].readOnly ? callTool(currentTool, input) : null;
  }).then(function (r) { if (r && !r.isError) result = r; root.classList.remove('busy'); draw(); }, function (e) { flash = { ok: false, text: e.message }; root.classList.remove('busy'); draw(); });
}

/* ---------- events (delegated) ---------- */
function updateDecision() {
  root.querySelectorAll('[data-all]').forEach(function (all) {
    all.indeterminate = !all.checked && !!root.querySelector('[data-sel^="' + all.getAttribute('data-all') + ':"]:checked');
  });
  var badge = document.getElementById('decision');
  if (!badge) return;
  if (V.purpose === 'review' && V.blocks.some(function (b) { return b.kind === 'review'; })) badge.hidden = !root.querySelector('[data-commit],[data-commit-yes]');
  if (V.purpose === 'collect' && V.blocks.some(function (b) { return b.kind === 'picker'; })) badge.hidden = !root.querySelector('[data-submit],form');
}
function refresh(i) {
  var el = document.getElementById('bd' + i), b = V.blocks[i];
  if (el && BODY[b.kind]) {
    var scroll = el.querySelector('.scroll'), top = scroll && scroll.scrollTop;
    el.innerHTML = BODY[b.kind](b, i);
    if (top && (scroll = el.querySelector('.scroll'))) scroll.scrollTop = top;
  } else redraw(i);
  updateDecision();
}
function redraw(i) { var el = root.querySelector('[data-b="' + i + '"]'), b = V.blocks[i]; if (el && K[b.kind]) el.innerHTML = K[b.kind](b, i, ctx()); }

/* ---------- choosing what to work on, when the host could not show the server's form ---------- */
function canPick() { return !!(currentTool && TOOLS[currentTool] && TOOLS[currentTool].readOnly); }
function chooser(d) {
  var fields = d.choose.filter(function (x) { return x && x.arg && Array.isArray(x.options) && x.options.length; }), can = canPick();
  var top = '<div class="ch-head"><i>?</i><div><div class="ch-t">' + h(d.message || L('chooseTitle')) + '</div><div class="ch-s">' + h(can ? L('chooseHint') : L('chooseInChat')) + '</div></div></div>';
  if (fields.length === 1) {
    var x = fields[0];
    return '<div class="ch">' + top + '<div class="ch-f">' + h(x.title || x.arg) + '</div><div class="ch-list">' + x.options.map(function (o, j) {
      var parts = String(o.label || o.value).split(' \u00b7 ');
      return '<button class="ch-o" data-pick-arg="' + h(x.arg) + '" data-pick-j="' + j + '"' + (can ? '' : ' disabled') + '><b>' + h(parts[0]) + '</b>' + (parts.length > 1 ? '<span>' + h(parts.slice(1).join(' \u00b7 ')) + '</span>' : '') + '</button>';
    }).join('') + '</div></div>';
  }
  return '<div class="ch">' + top + '<div class="ch-sel">' + fields.map(function (x) {
    return '<label class="fl">' + h(x.title || x.arg) + '<select data-pick-field="' + h(x.arg) + '">' + x.options.map(function (o) { return '<option value="' + h(o.value) + '">' + h(o.label || o.value) + '</option>'; }).join('') + '</select></label>';
  }).join('') + '</div><div class="act-bar"><button class="btn primary" data-pick-go="1"' + (can ? '' : ' disabled') + '>' + h(L('continue')) + '</button></div></div>';
}
function choiceFor(arg) { var d = data() || {}; return (d.choose || []).filter(function (y) { return y.arg === arg; })[0]; }
/* the view re-reads its own read-only tool with the choice, and tells the conversation what was picked */
function pickAndRun(picks) {
  if (!canPick()) return;
  var args = Object.assign({}, input);
  picks.forEach(function (p) { args[p.x.arg] = p.o.value; });
  input = args; result = null; draw();
  callTool(currentTool, args).then(function (r) {
    result = r; S = {}; draw();
    if (!(r && r.isError)) followUp(L('picked', { list: picks.map(function (p) { return (p.x.title || p.x.arg) + ': ' + (p.o.label || p.o.value); }).join('; ') }));
  }, function (e) { result = { isError: true, content: [{ type: 'text', text: e.message }] }; draw(); });
}
root.addEventListener('click', function (e) {
  var pk = e.target.closest('[data-pick-arg],[data-pick-go]');
  if (!pk) return;
  if (pk.hasAttribute('data-pick-arg')) {
    var x = choiceFor(pk.getAttribute('data-pick-arg')), o = x && x.options[Number(pk.getAttribute('data-pick-j'))];
    if (o) pickAndRun([{ x: x, o: o }]);
    return;
  }
  var picks = [];
  Array.prototype.forEach.call(root.querySelectorAll('[data-pick-field]'), function (s) {
    var x2 = choiceFor(s.getAttribute('data-pick-field')), o2 = x2 && x2.options.filter(function (z) { return String(z.value) === s.value; })[0];
    if (o2) picks.push({ x: x2, o: o2 });
  });
  if (picks.length) pickAndRun(picks);
});
root.addEventListener('click', function (e) {
  var t = e.target.closest('[data-act],[data-yes],[data-no],[data-sort],[data-commit],[data-commit-yes],[data-submit],[data-facet],[data-grp]');
  if (!t) return;
  var p;
  if (t.hasAttribute('data-act')) {
    p = t.getAttribute('data-act').split(':').map(Number);
    var a = V.blocks[p[0]].actions[p[2]], row = p[1] >= 0 ? ROWS[p[0]][p[1]] : OBJ[p[0]];
    if (a.confirm) {
      var prev = CONFIRM;
      CONFIRM = { i: p[0], j: p[1], k: p[2], text: fill(a.confirm, row) };
      if (prev && prev.i !== p[0]) refresh(prev.i);
      refresh(p[0]);
    } else runAction(p[0], p[1], p[2]);
  } else if (t.hasAttribute('data-yes')) {
    // Only the prompt that is showing can be confirmed.
    if (CONFIRM && t.getAttribute('data-yes') === CONFIRM.i + ':' + CONFIRM.j + ':' + CONFIRM.k) runAction(CONFIRM.i, CONFIRM.j, CONFIRM.k);
  } else if (t.hasAttribute('data-no')) {
    var which = t.getAttribute('data-no');
    if (which.charAt(0) === 'r') { var ri0 = Number(which.slice(1)); if (S[ri0]) { S[ri0].confirming = false; refresh(ri0); } }
    else if (CONFIRM && which === CONFIRM.i + ':' + CONFIRM.j + ':' + CONFIRM.k) { var ci = CONFIRM.i; CONFIRM = null; refresh(ci); }
  } else if (t.hasAttribute('data-sort')) {
    p = t.getAttribute('data-sort').split(':').map(Number);
    var st = S[p[0]]; st.dir = st.sort === p[1] ? -st.dir : 1; st.sort = p[1]; refresh(p[0]);
  } else if (t.hasAttribute('data-commit')) {
    var ri = Number(t.getAttribute('data-commit'));
    if (V.blocks[ri].commit.confirm) { S[ri].confirming = true; refresh(ri); } else commit(ri);
  } else if (t.hasAttribute('data-commit-yes')) commit(Number(t.getAttribute('data-commit-yes')));
  else if (t.hasAttribute('data-submit')) submitPicker(Number(t.getAttribute('data-submit')));
  else if (t.hasAttribute('data-facet')) {
    var fi = Number(t.getAttribute('data-facet')), f = t.getAttribute('data-f'), v = t.getAttribute('data-v');
    S[fi].fac[f] = S[fi].fac[f] === v ? null : v; redraw(fi);
  } else if (t.hasAttribute('data-grp')) {
    var gi = Number(t.getAttribute('data-grp')), g = t.getAttribute('data-g'), gb = V.blocks[gi];
    pickerVisible(gb, gi).forEach(function (x) { if (groupKey(x.r, gb.groupBy) === g) S[gi].on[x.key] = true; }); refresh(gi);
  }
});
/** The state key of the row shown at position j of block i. */
function keyAt(i, j) { return rk(V.blocks[i], ROWS[i][j], j, i); }
root.addEventListener('input', function (e) {
  var t = e.target;
  if (t.hasAttribute('data-q')) { var i = Number(t.getAttribute('data-q')); S[i].q = t.value; refresh(i); }
  else if (t.hasAttribute('data-edit')) {
    var p = t.getAttribute('data-edit').split(':'), bi = Number(p[0]), key = keyAt(bi, Number(p[1])), f = p.slice(2).join(':');
    if (S[bi].running != null || S[bi].done) return;
    S[bi].edit[key] = S[bi].edit[key] || {}; S[bi].edit[key][f] = t.value;
    var el = document.getElementById('sum' + bi); if (el) el.innerHTML = reviewSummary(V.blocks[bi], bi);
  }
});
root.addEventListener('change', function (e) {
  var t = e.target, p, i;
  if (t.hasAttribute('data-sel')) { p = t.getAttribute('data-sel').split(':').map(Number); S[p[0]].on[keyAt(p[0], p[1])] = t.checked; refresh(p[0]); }
  else if (t.hasAttribute('data-all')) { i = Number(t.getAttribute('data-all')); if (S[i].running != null) return; ROWS[i].forEach(function (r, j) { var key = keyAt(i, j); if (!S[i].res[key]) S[i].on[key] = t.checked; }); refresh(i); }
  else if (t.hasAttribute('data-pick')) { p = t.getAttribute('data-pick').split(':').map(Number); S[p[0]].pick[keyAt(p[0], p[1])] = t.value; }
});
root.addEventListener('submit', function (e) { var f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); submitForm(Number(f.getAttribute('data-form')), f); });

/* ---------- drawing ---------- */
var risen = null;
function draw() {
  var formOnly = V.blocks.every(function (b) { return b.kind === 'form' || b.kind === 'note'; });
  if (!result && !formOnly) { root.innerHTML = '<div class="loading"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>'; return; }
  if (result && result.isError) { root.innerHTML = '<div class="err">' + h(text(result)) + '</div>'; return; }
  var d = data();
  if (d && d.status === 'choose' && Array.isArray(d.choose)) { root.innerHTML = chooser(d); return; }
  var c = ctx(), f = flash, fresh = result !== risen; flash = null; risen = result;
  try {
    root.innerHTML = (f ? '<div class="' + (f.ok ? 'ok' : 'err') + '">' + h(f.text) + '</div>' : '') + '<div class="blocks">' +
      V.blocks.map(function (b, i) { return '<section class="w-' + h(b.width || 'full') + (fresh ? ' rise" style="animation-delay:' + i * 70 + 'ms' : '') + '" data-b="' + i + '">' + (K[b.kind] ? K[b.kind](b, i, c) : '') + '</section>'; }).join('') + '</div>';
  } catch (e) { root.innerHTML = '<div class="err">' + h(L('cannotShow', { error: e.message })) + '</div>'; return; }
  updateDecision();
  if (fresh) countUp();
}
/* KPI and hero numbers count up once, when a result is first shown */
function countUp() {
  if (!window.requestAnimationFrame || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var els = root.querySelectorAll('[data-n]'), t0 = null;
  if (!els.length) return;
  function frame(ts) {
    if (t0 == null) t0 = ts;
    var p = Math.min(1, (ts - t0) / 750), e = 1 - Math.pow(1 - p, 3);
    for (var j = 0; j < els.length; j++) {
      var n = Number(els[j].getAttribute('data-n')), x = p < 1 ? n * e : n;
      els[j].textContent = plain(p < 1 && Math.abs(n) >= 10 ? Math.round(x) : x, els[j].getAttribute('data-f'));
    }
    if (p < 1) window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}

var last = 0, ready = false;
function reportSize(force) {
  var hgt = Math.ceil(root.parentElement.getBoundingClientRect().height || document.documentElement.scrollHeight);
  if (mode === 'inline') hgt = Math.min(hgt, inlineLimit);
  hgt = Math.max(1, hgt);
  if (!force && Math.abs(hgt - last) <= 2) return;
  last = hgt;
  if (ready) notify('ui/notifications/size-changed', { height: hgt });
}
new ResizeObserver(function () { reportSize(false); }).observe(document.body);

if (oa) {
  input = oa.toolInput || {}; if (oa.toolOutput) result = { structuredContent: oa.toolOutput };
  if (oa.theme) theme(oa.theme);
  if (fsBtn && oa.requestDisplayMode) fsBtn.hidden = false;
  window.addEventListener('openai:set_globals', function () { if (mcp) return; input = oa.toolInput || input; if (oa.toolOutput) result = { structuredContent: oa.toolOutput }; draw(); });
}
draw();

/* The MCP Apps handshake: ui/initialize, then ui/notifications/initialized. Hosts wait for it (Cowork gives up after
   10 seconds), so the view says it is ready even when the host refuses the request or does not answer in time. */
function initialized() {
  if (ready) return;
  ready = true;
  notify('ui/notifications/initialized', {});
  reportSize(true);
  setTimeout(fetchResult, 4000);
}
/* A result the host did not pass along (Cowork drops results over 64 KiB) is fetched on demand, but only by
   re-running a read-only opening tool: a write is never repeated. */
function fetchResult() {
  if (result || !currentTool || !TOOLS[currentTool] || !TOOLS[currentTool].readOnly) return;
  callTool(currentTool, input || {}).then(function (r) { if (!result && r) { result = r; draw(); } }, function () {});
}
request('ui/initialize', { appInfo: { name: 'studio-demo-view', version: '2.1.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2026-01-26' }, 30000)
  .then(function (r) { mcp = true; hostContext(r && r.hostContext); initialized(); }, function () { initialized(); });
setTimeout(initialized, 5000);
})();
`;
