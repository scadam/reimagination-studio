#!/usr/bin/env python3
"""Build the process selection page: the selected process against the other candidates.

Usage:
  python build_comparison.py --spec brief.json --out "Name.html"

One self-contained HTML file (no external fonts, scripts or images). It is written to be
shareable with the customer: evidence or sources marked "internal" in brief.json are withheld.
"""
import argparse, html, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import TESTS, TEST_BY_ID, GROUPS, CUSTOMER_TESTS, RESULTS, load_spec, selected, score_of, counts

E = lambda s: html.escape(str(s or ""), quote=True)
SYM = {"pass": "\u2713", "confirm": "?", "fail": "\u2715"}
VERDICT = {"selected": "Selected", "viable": "Viable, later", "reshaped": "Reshaped", "rejected": "Not taken forward"}
ROUTE = {"capacity": "Capacity", "external_spend": "External spend", "both": "Capacity and external spend"}
CF_IDS = {i for _, ids in CUSTOMER_TESTS for i in ids}
DASH = "\u2013"

CSS = """
:root{--ink:#1d1b2e;--muted:#5d5a72;--line:#e4e1ef;--bg:#f6f5fb;--card:#fff;--violet:#5b3fd0;--navy:#1f2a5a;
--pass:#1e7f4f;--passbg:#e6f4ec;--conf:#9a6400;--confbg:#fff3d6;--fail:#b3261e;--failbg:#fde7e5;
--grad:linear-gradient(110deg,#2F80ED 0%,#7B5CF5 38%,#D24BC4 72%,#F59E73 100%)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 "Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif}
.hero{background:#16112b;color:#fff;padding:40px 6vw 30px;position:relative}
.hero .kicker{text-transform:uppercase;letter-spacing:.12em;font-size:12px;font-weight:600;color:#c9c2f2}
.hero h1{font-size:clamp(26px,3.2vw,40px);line-height:1.15;margin:10px 0 8px;max-width:980px}
.hero .lede{font-size:17px;color:#e3e0f5;margin:0 0 12px;max-width:900px}
.hero .meta{font-size:13px;color:#aaa3d0}
.hero .bar{position:absolute;left:0;right:0;bottom:0;height:5px;background:var(--grad)}
main{max-width:1180px;margin:0 auto;padding:26px 4vw 40px}
section{margin:0 0 30px}
h2{font-size:21px;margin:0 0 12px;color:var(--navy)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px;box-shadow:0 1px 2px rgba(30,20,80,.04)}
.summary{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:18px;align-items:start}
@media(max-width:860px){.summary{grid-template-columns:1fr}}
.selected{border:2px solid transparent;background:linear-gradient(#fff,#fff) padding-box,var(--grad) border-box}
.selected h3{font-size:22px;margin:6px 0 6px}
.chip{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:2px 10px;border:1px solid var(--line);color:var(--muted);background:#faf9fe}
.chip.sel{background:var(--grad);color:#fff;border:0}
.chip.r-pass{color:var(--pass);background:var(--passbg);border-color:#bfe3cf}
.chip.r-confirm{color:var(--conf);background:var(--confbg);border-color:#f1dca6}
.chip.r-fail{color:var(--fail);background:var(--failbg);border-color:#f3c3be}
.facts{list-style:none;padding:0;margin:12px 0 0;display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;font-size:14px}
.facts b{display:block;font-size:12px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
.stack{display:flex;height:10px;border-radius:6px;overflow:hidden;margin:12px 0 4px;background:#eee}
.stack span{display:block;height:100%}.s-pass{background:var(--pass)}.s-confirm{background:#e0a526}.s-fail{background:var(--fail)}
.stacklbl{font-size:13px;color:var(--muted)}
.others{display:grid;gap:10px}
.mini h4{margin:4px 0 2px;font-size:16px}.mini p{margin:4px 0 0;font-size:13.5px;color:var(--muted)}
ol.reasons{margin:0;padding-left:22px}ol.reasons li{margin:0 0 10px}
.tchip{display:inline-block;font-size:12px;margin:2px 4px 0 0;padding:1px 8px;border-radius:6px;background:#efecfb;color:var(--violet);font-weight:600}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}
.seg button{font:inherit;font-size:13px;border:1px solid var(--line);background:#fff;padding:6px 12px;cursor:pointer;color:var(--ink)}
.seg button:first-child{border-radius:8px 0 0 8px}.seg button:last-child{border-radius:0 8px 8px 0}
.seg button[aria-pressed=true]{background:var(--navy);color:#fff;border-color:var(--navy)}
.legend{font-size:13px;color:var(--muted);margin-left:auto;display:flex;gap:10px;flex-wrap:wrap}
.matrix-wrap{overflow:auto;border:1px solid var(--line);border-radius:14px;background:#fff}
table.matrix{border-collapse:separate;border-spacing:0;width:100%;min-width:720px;font-size:14px}
.matrix th,.matrix td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:center;vertical-align:middle}
.matrix thead th{position:sticky;top:0;background:#fbfaff;z-index:2;font-size:13px;line-height:1.3}
.matrix th.test{text-align:left;position:sticky;left:0;background:#fff;z-index:1;min-width:230px;font-weight:500}
.matrix thead th.test{z-index:3;background:#fbfaff}
.matrix tr.group th{background:#f1eff9;text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);position:sticky;left:0}
.matrix th.selcol,.matrix td.selcol{background:#f7f4ff}
.matrix thead th.selcol{box-shadow:inset 0 4px 0 #7B5CF5}
.cell{font:inherit;cursor:pointer;border:1px solid transparent;border-radius:8px;min-width:96px;padding:4px 8px;font-size:13px;font-weight:600}
.cell.r-pass{color:var(--pass);background:var(--passbg)}.cell.r-confirm{color:var(--conf);background:var(--confbg)}.cell.r-fail{color:var(--fail);background:var(--failbg)}
.cell:focus-visible,.cell.active{outline:2px solid var(--violet);outline-offset:1px}
.cf-mark{font-size:11px;color:var(--violet);font-weight:700;margin-left:6px}
.tot{font-size:12px;color:var(--muted);font-weight:500;display:block;margin-top:2px}
.evidence{margin-top:12px;min-height:64px;position:sticky;bottom:12px;z-index:4;box-shadow:0 6px 24px rgba(30,20,80,.12)}
.evidence .who{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
.whynot{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}
.whynot h4{margin:6px 0 6px;font-size:16px}.whynot p{margin:6px 0;font-size:14px}
.whynot .lab{font-size:12px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
ul.confirm{margin:0;padding-left:20px}ul.confirm li{margin:0 0 8px}
table.src{border-collapse:collapse;width:100%;font-size:13.5px;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}
table.src th{background:var(--navy);color:#fff;text-align:left;padding:8px 10px;font-weight:600}
table.src td{padding:8px 10px;border-top:1px solid var(--line);vertical-align:top}
table.src a{color:var(--violet);word-break:break-all}
footer{max-width:1180px;margin:0 auto;padding:0 4vw 40px;color:var(--muted);font-size:12.5px}
.hidden{display:none}
@media print{body{background:#fff}.hero{background:#fff;color:#000;padding:10px 0}.hero .kicker,.hero .lede,.hero .meta{color:#333}
.controls,.evidence{display:none}.matrix-wrap{overflow:visible;border:0}.card{box-shadow:none;break-inside:avoid}tr.hidden{display:table-row!important}}
"""

JS = r"""
const D = JSON.parse(document.getElementById('rs-data').textContent);
const ev = document.getElementById('evidence');
document.querySelectorAll('.cell').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.cell.active').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  const c = D.candidates[b.dataset.c], t = D.tests[b.dataset.t], s = c.scores[b.dataset.t] || {};
  ev.innerHTML = '';
  const who = document.createElement('div'); who.className = 'who'; who.textContent = c.name + '  \u00b7  ' + t.id + '. ' + t.name;
  const res = document.createElement('div'); res.innerHTML = '<span class="chip r-' + (s.result||'confirm') + '">' + (D.labels[s.result] || 'Not scored') + '</span>';
  const p = document.createElement('p'); p.textContent = s.evidence || 'No evidence recorded.';
  ev.append(who, res, p);
}));
const rows = [...document.querySelectorAll('tbody tr.trow')];
function filt(mode){
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  rows.forEach(r => r.classList.toggle('hidden', (mode === 'cf' && r.dataset.cf !== '1') || (mode === 'diff' && r.dataset.diff !== '1')));
  document.querySelectorAll('tr.group').forEach(g => {
    let n = g.nextElementSibling, any = false;
    while (n && n.classList.contains('trow')) { if (!n.classList.contains('hidden')) any = true; n = n.nextElementSibling; }
    g.classList.toggle('hidden', !any);
  });
}
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => filt(b.dataset.mode)));
"""


def chip(result):
    return f'<span class="chip r-{E(result)}">{SYM.get(result, "")} {E(RESULTS.get(result, "Not scored"))}</span>'


def build(spec):
    m = spec.get("meta", {})
    cands = list(spec.get("candidates", []))
    sel = selected(spec)
    if not sel:
        sys.exit("SPEC ERROR: 'selected' does not match any candidate id")
    cands.sort(key=lambda c: (c is not sel, {"viable": 0, "reshaped": 1, "rejected": 2}.get(c.get("verdict"), 3)))
    others = [c for c in cands if c is not sel]

    # public data for the evidence panel (internal evidence withheld)
    pub = []
    for c in cands:
        sc = {}
        for t in TESTS:
            r, e, internal = score_of(c, t["id"])
            sc[str(t["id"])] = {"result": r, "evidence": "Internal evidence is held by the account team." if internal else e}
        pub.append({"name": c.get("name", ""), "scores": sc})
    data = {"candidates": pub, "tests": {str(t["id"]): {"id": t["id"], "name": t["name"]} for t in TESTS}, "labels": RESULTS}

    def stack(c):
        k = counts(c); tot = max(1, sum(k.values()))
        bars = "".join(f'<span class="s-{r}" style="width:{100 * k[r] / tot:.1f}%"></span>' for r in ("pass", "confirm", "fail") if k[r])
        return (f'<div class="stack" role="img" aria-label="{k["pass"]} pass, {k["confirm"]} to confirm, {k["fail"]} fail">{bars}</div>'
                f'<div class="stacklbl">{k["pass"]} pass \u00b7 {k["confirm"]} to confirm \u00b7 {k["fail"]} fail, across 19 tests</div>')

    wk = spec.get("weakest_test") or {}
    wk_txt = f'{wk.get("test", "")}. {TEST_BY_ID.get(wk.get("test"), {}).get("name", "")}' if wk.get("test") else ""
    facts = [("Sponsor", sel.get("buyer")), ("Delegated by", sel.get("persona")),
             ("Constraint", ROUTE.get(sel.get("route"), sel.get("route"))), ("Weakest test", (wk_txt + (f": {wk.get('note')}" if wk.get("note") else "")) if wk_txt else "")]
    facts_html = "".join(f"<li><b>{E(a)}</b>{E(b)}</li>" for a, b in facts if b)
    sel_card = (f'<div class="card selected"><span class="chip sel">Selected</span><h3>{E(sel.get("name"))}</h3>'
                f'<p>{E(sel.get("summary"))}</p>{stack(sel)}<ul class="facts">{facts_html}</ul></div>')
    mini = "".join(f'<div class="card mini"><span class="chip">{E(VERDICT.get(c.get("verdict"), c.get("verdict")))}</span>'
                   f'<h4>{E(c.get("name"))}</h4>{stack(c)}<p>{E(c.get("verdict_line"))}</p></div>' for c in others)

    reasons = "".join("<li>" + E(r.get("text") if isinstance(r, dict) else r) + "<br>" +
                      "".join(f'<span class="tchip">{t}. {E(TEST_BY_ID.get(t, {}).get("name", ""))}</span>' for t in (r.get("tests", []) if isinstance(r, dict) else []))
                      + "</li>" for r in spec.get("selection_rationale", []))

    # matrix
    head = '<th class="test" scope="col">Test</th>' + "".join(
        f'<th scope="col" class="{"selcol" if c is sel else ""}">{E(c.get("name"))}<span class="tot">{E(VERDICT.get(c.get("verdict"), ""))} \u00b7 {counts(c)["pass"]}/19 pass</span></th>' for c in cands)
    body = []
    for gid, glabel in GROUPS:
        body.append(f'<tr class="group"><th colspan="{len(cands) + 1}" scope="rowgroup">{E(glabel)}</th></tr>')
        for t in [t for t in TESTS if t["group"] == gid]:
            res = [score_of(c, t["id"])[0] for c in cands]
            diff = "1" if len(set(res)) > 1 else "0"
            cf = "1" if t["id"] in CF_IDS else "0"
            mark = '<span class="cf-mark" title="One of the eight tests customers ask">\u25cf</span>' if cf == "1" else ""
            cells = []
            for ci, c in enumerate(cands):
                r, e, internal = score_of(c, t["id"])
                tip = "Internal evidence is held by the account team." if internal else e
                cells.append(f'<td class="{"selcol" if c is sel else ""}"><button class="cell r-{E(r or "confirm")}" data-c="{ci}" data-t="{t["id"]}" '
                             f'title="{E(tip)}" aria-label="{E(c.get("name"))}, {E(t["name"])}: {E(RESULTS.get(r, "Not scored"))}">'
                             f'{SYM.get(r, DASH)} {E(RESULTS.get(r, "Not scored"))}</button></td>')
            body.append(f'<tr class="trow" data-cf="{cf}" data-diff="{diff}"><th class="test" scope="row">{t["id"]}. {E(t["name"])}{mark}</th>{"".join(cells)}</tr>')

    whynot = []
    for c in others:
        fails = [t for t in TESTS if score_of(c, t["id"])[0] == "fail"]
        conf = [t for t in TESTS if score_of(c, t["id"])[0] == "confirm"]
        deciding = "".join(f'<span class="chip r-fail">\u2715 {t["id"]}. {E(t["name"])}</span> ' for t in fails) or \
                   "".join(f'<span class="chip r-confirm">? {t["id"]}. {E(t["name"])}</span> ' for t in conf[:3])
        whynot.append(f'<div class="card"><span class="chip">{E(VERDICT.get(c.get("verdict"), c.get("verdict")))}</span><h4>{E(c.get("name"))}</h4>'
                      f'<div class="lab">Deciding tests</div><div>{deciding or "None failed"}</div>'
                      f'<p>{E(c.get("why_not") or c.get("verdict_line"))}</p>'
                      + (f'<div class="lab">What would change the verdict</div><p>{E(c.get("would_change_if"))}</p>' if c.get("would_change_if") else "") + "</div>")

    confirm_items = "".join(f'<li><b>{t["id"]}. {E(t["name"])}.</b> {E(score_of(sel, t["id"])[1] if not score_of(sel, t["id"])[2] else "Held by the account team.")}</li>'
                            for t in TESTS if score_of(sel, t["id"])[0] == "confirm")
    srcs = "".join(f'<tr><td>{E(s.get("source"))}' + (f'<br><a href="{E(s.get("url"))}">{E(s.get("url"))}</a>' if s.get("url") else "") +
                   f'</td><td>{E(s.get("date"))}</td><td>{E(s.get("supports"))}</td><td>{E(s.get("grade"))}</td></tr>'
                   for s in spec.get("sources", []) if not s.get("internal"))
    nxt = spec.get("next_step") or "A working session in Reimagination Studio on the customer's own process, then a proof of concept with a decision rule agreed in advance."
    cust = f'{m.get("customer", "")} {m.get("unit", "")}'.strip()
    title = f'Process selection: {cust}'
    datajson = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    return f"""<!doctype html>
<html lang="{E(m.get('language', 'en-GB'))}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title><style>{CSS}</style></head><body>
<header class="hero"><div class="kicker">Reimagination Studio \u00b7 Copilot Cowork \u00b7 Process selection</div>
<h1>{E(sel.get('name'))}</h1>
<p class="lede">Why this is the first process to reimagine with Copilot Cowork for {E(cust)}, and how it compares with the {len(others)} other candidates.</p>
<div class="meta">Version {E(m.get('version', '1'))} \u00b7 {E(m.get('date'))} \u00b7 Prepared by Microsoft for discussion \u00b7 Planning view; nothing here is measured yet</div><div class="bar"></div></header>
<main>
<section class="summary" aria-label="Summary">{sel_card}<div class="others">{mini}</div></section>
<section id="why"><h2>Why this process best meets the tests</h2><div class="card"><ol class="reasons">{reasons}</ol>
<p style="margin:8px 0 0;font-size:14px"><b>Next step:</b> {E(nxt)}</p></div></section>
<section id="compare"><h2>How the candidates compare</h2>
<div class="controls"><div class="seg" role="group" aria-label="Filter tests"><button data-mode="all" aria-pressed="true">All 19 tests</button><button data-mode="cf" aria-pressed="false">The eight customers ask</button><button data-mode="diff" aria-pressed="false">Differences only</button></div>
<div class="legend"><span class="chip r-pass">\u2713 Pass</span><span class="chip r-confirm">? To confirm</span><span class="chip r-fail">\u2715 Fail</span><span><span class="cf-mark">\u25cf</span> asked by customers</span></div></div>
<div class="matrix-wrap"><table class="matrix"><thead><tr>{head}</tr></thead><tbody>{''.join(body)}</tbody></table></div>
<div id="evidence" class="evidence card" aria-live="polite"><span class="who">Evidence</span><p style="margin:4px 0 0">Select any result to read the evidence behind it.</p></div></section>
<section id="whynot"><h2>Why not the others</h2><div class="whynot">{''.join(whynot)}</div></section>
<section id="confirm"><h2>What we still need to confirm</h2><div class="card">{('<ul class="confirm">' + confirm_items + '</ul>') if confirm_items else '<p>Nothing is outstanding.</p>'}
<p style="margin:6px 0 0;font-size:13.5px;color:#5d5a72">Each item becomes a discovery question for the working session. A process with any Fail is not taken forward.</p></div></section>
<section id="sources"><h2>Sources</h2><table class="src"><thead><tr><th>Source</th><th>Date</th><th>What it supports</th><th>Grade</th></tr></thead><tbody>{srcs}</tbody></table></section>
</main>
<footer>Prepared by Microsoft with Reimagination Studio. The tests ask whether the work suits Copilot Cowork, whether a buyer owns and funds it, whether the persona can delegate it, whether value converts, and whether it makes a credible demonstration. Value is measured as cost per outcome rather than hours saved, and remains a hypothesis until a proof of concept measures it.</footer>
<script type="application/json" id="rs-data">{datajson}</script><script>{JS}</script></body></html>"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    spec = load_spec(a.spec)
    page = build(spec)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        f.write(page)
    print(f"PAGE {a.out}")


if __name__ == "__main__":
    main()
