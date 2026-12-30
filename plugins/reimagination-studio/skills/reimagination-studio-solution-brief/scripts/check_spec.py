#!/usr/bin/env python3
"""Check brief.json and brief.md before building. Prints ERROR lines (fix before building) and
WARNING lines (review), then a summary. Exit code 1 when there are errors.

Usage:
  python check_spec.py --spec brief.json --body brief.md
"""
import argparse, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TESTS, TEST_BY_ID, CUSTOMER_TESTS, GOALS, KPI_TYPES, load_spec, selected, score_of, counts, number,
                    parse_md, strip_inline, md_headings, PLACEHOLDER)

FULL_SECTIONS = ["1.", "2.", "3.", "4.", "5.", "6.", "7.", "8.", "9.", "10.", "11.", "12.", "appendix a", "appendix b", "appendix c"]
TOKENS_FULL = ["scorecard", "value_map", "cost_tables", "demo_files", "sources"]
BANNED = [r"\bseamless(ly)?\b", r"\bunlock(s|ing)?\b", r"\bempower(s|ing)?\b", r"\bgame[- ]chang", r"\brevolutioni[sz]e", r"\blanes?\b",
          r"\bsupercharg", r"\btransformative\b", r"\bit is not [^.]{1,60}, it is\b"]
CONTRACTIONS = r"\b(it's|don't|doesn't|can't|won't|isn't|aren't|we're|you're|they're|we'll|that's|there's|let's|wouldn't|shouldn't|couldn't)\b"
INTERNAL = r"\b(CRM|pipeline|consumption|account plan|compete note)\b"
COMPETITORS = r"\b(ChatGPT|OpenAI|Claude|Gemini|Glean|Writer\.com)\b"
CODES = r"\b(?:[PDT]\d{1,2}(?:\.\d)?)\b"
HOURS = r"\b(hours? saved|saves? \d+ hours|time saved)\b"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True)
    ap.add_argument("--body", required=True)
    a = ap.parse_args()
    s = load_spec(a.spec)
    body = open(a.body, encoding="utf-8").read()
    E, W = [], []
    m = s.get("meta", {})
    for k in ("customer", "unit", "process", "title", "date", "month", "version", "author", "prepared_for"):
        if not m.get(k):
            (E if k in ("customer", "process", "title") else W).append(f"meta.{k} is missing")
    fmt = m.get("format", "full")
    # candidates and tests
    cands = s.get("candidates", [])
    if len(cands) < 3:
        W.append(f"only {len(cands)} candidate(s); the comparison page is stronger with three to five")
    ids = [c.get("id") for c in cands]
    if len(set(ids)) != len(ids):
        E.append("candidate ids are not unique")
    for c in cands:
        for t in TESTS:
            r, e, _ = score_of(c, t["id"])
            if r not in ("pass", "confirm", "fail"):
                E.append(f"{c.get('id')}: test {t['id']} ({t['name']}) has no result (pass, confirm or fail)")
            elif len(e.strip()) < 15:
                W.append(f"{c.get('id')}: test {t['id']} evidence is missing or too short")
        if not c.get("verdict"):
            E.append(f"{c.get('id')}: verdict missing (selected, viable, reshaped or rejected)")
        # numbers quoted in the verdict line must match the scores
        k_ = counts(c)
        words = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split())}
        line = (c.get("verdict_line") or "").lower()
        for num, kind in re.findall(r"\b(\d+|" + "|".join(words) + r")\b(?: of 19)? (?:tests? )?(pass|to confirm|fail)", line):
            n = int(num) if num.isdigit() else words[num]
            key = {"pass": "pass", "to confirm": "confirm", "fail": "fail"}[kind]
            if n != k_[key]:
                E.append(f"{c.get('id')}: verdict_line says {num} {kind}, but the scores give {k_[key]}")
    sel = selected(s)
    if not sel:
        E.append("'selected' does not match a candidate id")
    else:
        k = counts(sel)
        if k["fail"]:
            E.append(f"the selected process fails {k['fail']} test(s): {', '.join(str(t['id']) for t in TESTS if score_of(sel, t['id'])[0] == 'fail')}. Reshape it or choose another")
        if sel.get("verdict") != "selected":
            E.append("the selected candidate's verdict must be 'selected'")
        for c in cands:
            if c is not sel and c.get("verdict") == "selected":
                E.append(f"{c.get('id')} is marked selected but is not 'selected'")
            if c is not sel and counts(c)["pass"] > k["pass"] and counts(c)["fail"] == 0:
                W.append(f"{c.get('id')} passes more tests than the selected process with no Fail; say why in selection_rationale")
    if len(s.get("selection_rationale", [])) < 2:
        W.append("selection_rationale should give at least two reasons, each tied to tests")
    if not s.get("weakest_test"):
        W.append("weakest_test is missing")
    # value
    v = s.get("value", {})
    pts = v.get("credits_points", {})
    if not all(k in pts for k in ("lower", "middle", "upper")):
        E.append("value.credits_points needs lower, middle and upper")
    elif not (pts["lower"] < pts["middle"] < pts["upper"]):
        E.append("value.credits_points must rise from lower to upper")
    if not v.get("volumes"):
        W.append("value.volumes is empty, so there is no annual cost table")
    # The value case follows the Reimagination Studio case. Briefs written to spec 2.0 only get warnings.
    ver = tuple(int(x) for x in re.findall(r"\d+", str(s.get("spec_version", "2.0")))[:2] or [2, 0])
    issue = E if ver >= (2, 1) else W
    vmap = v.get("map") or []
    if not vmap:
        issue.append("value.map is empty: add the value map (goal, strategy, tactic by enabler, KPI and its type), as in the Reimagination Studio case")
    else:
        if not 3 <= len(vmap) <= 6:
            W.append(f"value.map has {len(vmap)} KPI(s); three to six is usual")
        if len([r for r in vmap if r.get("hero")]) != 1:
            issue.append("value.map needs exactly one KPI with hero: true, the movement the team would commit to")
        if not any(r.get("type") == "leading" for r in vmap):
            W.append("value.map has no leading KPI; include at least one that moves in the first weeks")
        for r in vmap:
            k = r.get("kpi") or "(no name)"
            for key in ("kpi", "measure", "goal", "strategy", "tactic", "type", "owner"):
                if not str(r.get(key) or "").strip():
                    issue.append(f"value.map {k}: {key} is missing")
            if r.get("goal") and r["goal"] not in GOALS:
                E.append(f"value.map {k}: goal must be revenue, cost or risk")
            if r.get("type") and r["type"] not in KPI_TYPES:
                E.append(f"value.map {k}: type must be lagging or leading")
            tactic = r.get("tactic") or ""
            if len(tactic) > 200:
                W.append(f"value.map {k}: the tactic is {len(tactic)} characters; keep it to 200")
            if tactic and " by " not in tactic:
                W.append(f"value.map {k}: write the tactic as '<tactic> by <enabler>'")
            if not r.get("baseline_source"):
                W.append(f"value.map {k}: baseline_source is missing (where the baseline will be read from)")
            worth = str(r.get("worth") or "").strip()
            if not worth:
                W.append(f"value.map {k}: worth is missing (the route from this KPI to money, or why none is claimed)")
            elif len(worth) > 400:
                W.append(f"value.map {k}: worth is {len(worth)} characters; keep it to 400")
    ra = number(v.get("risk_adjustment_pct"), 15)
    if v.get("risk_adjustment_pct") is not None and number(v.get("risk_adjustment_pct")) is None:
        E.append("value.risk_adjustment_pct must be a number")
    elif ra == 0:
        W.append("value.risk_adjustment_pct is 0: say why in section 8, because the studio takes 15% off every gain unless the customer gives its own")
    elif not 0 <= ra <= 50:
        E.append("value.risk_adjustment_pct must be between 0 and 50")
    rm = number(v.get("ramp_months"), 3)
    if not 1 <= rm <= 24:
        E.append("value.ramp_months must be between 1 and 24")
    if v.get("one_off") and (not v["one_off"].get("label") or number(v["one_off"].get("amount")) is None):
        E.append("value.one_off needs a label and a numeric amount, and is only for a cost the evidence names")
    # demo
    d = s.get("demo", {})
    files = d.get("files", [])
    names = [f.get("name", "") for f in files]
    if len(set(names)) != len(names):
        E.append("demo file names are not unique")
    for f in files:
        fmt_ = (f.get("format") or os.path.splitext(f.get("name", ""))[1][1:]).lower()
        if fmt_ not in ("docx", "xlsx", "csv", "pptx", "eml", "txt", "md", "json", "pdf"):
            E.append(f"{f.get('name')}: unsupported format {fmt_}")
        if not os.path.splitext(f.get("name", ""))[1]:
            E.append(f"{f.get('name')}: file name needs an extension")
        if fmt_ in ("docx", "pdf") and not (f.get("content_md") or f.get("content_md_file")):
            E.append(f"{f.get('name')}: no content_md or content_md_file")
        if fmt_ == "xlsx" and not f.get("sheets"):
            E.append(f"{f.get('name')}: no sheets")
        for sh in f.get("sheets", []):
            if sh.get("rows_csv") and not os.path.exists(os.path.join(s["_dir"], sh["rows_csv"])):
                E.append(f"{f.get('name')}: rows_csv not found: {sh['rows_csv']}")
    prompts = d.get("prompts", [])
    if files and (not prompts or not prompts[0].get("text", "").strip()):
        W.append("give the seller a short request that starts the job")
    if files and not d.get("routine_items"):
        W.append("describe the finished result to show the customer in demo.routine_items")
    for p in prompts:
        t = p.get("text", "")
        if re.search(r"\b(send|email|post)\b", t, re.I) and not re.search(r"(do not|don't|without) send", t, re.I):
            W.append(f"prompt {p.get('id')} mentions sending; add 'Do not send anything'")
        for ref in re.findall(r"\b(\d{2} [^\n,;]+?\.(?:docx|xlsx|csv|pptx|eml|txt|md|json|pdf))\b", t):
            if ref not in names:
                E.append(f"prompt {p.get('id')} names a file that is not in demo.files: {ref}")
    fl = d.get("flaw", {})
    if fl and not fl.get("markers"):
        W.append("demo.flaw.markers is empty; the pack builder cannot prove the planted flaw is in the files")
    for mk in fl.get("markers", []):
        if mk.get("file") not in names:
            E.append(f"flaw marker names a file that is not in demo.files: {mk.get('file')}")
    # data sources and MCP
    ds = s.get("data_sources", [])
    servers = s.get("mcp_servers") or []
    if any(x.get("approach") in ("mcp", "both") for x in ds) and not servers:
        E.append("data_sources uses MCP but mcp_servers is empty")
    if servers and not any(x.get("approach") in ("mcp", "both") for x in ds):
        W.append("mcp_servers is set but no data_sources entry explains why the data needs a system rather than files")
    for sv in servers:
        if not sv.get("tools"):
            E.append(f"MCP server {sv.get('name')}: no tools")
        for t in sv.get("tools", []):
            if not re.fullmatch(r"[a-z][a-z0-9_]{2,63}", t.get("name", "")):
                E.append(f"MCP tool name must be snake_case: {t.get('name')}")
            sch = t.get("input_schema") or {}
            if sch.get("type") != "object":
                E.append(f"MCP tool {t.get('name')}: input_schema.type must be 'object'")
            if t.get("write") and "draft" not in (t.get("description", "").lower()):
                W.append(f"MCP tool {t.get('name')} writes; keep writes to drafts and state the human gate")
            if t.get("fixture") and t.get("fixture") not in (sv.get("fixtures") or {}):
                E.append(f"MCP tool {t.get('name')} reads fixture '{t.get('fixture')}', which is not defined")
        for fname, val in (sv.get("fixtures") or {}).items():
            if isinstance(val, str) and not os.path.exists(os.path.join(s["_dir"], val)):
                E.append(f"fixture file not found: {val}")
            if isinstance(val, list) and len(val) < 3:
                W.append(f"fixture {fname} has fewer than three records")
    # sources
    if len([x for x in s.get("sources", []) if not x.get("internal")]) < 2:
        W.append("fewer than two public sources are logged")
    # body
    blocks = parse_md(body)
    h1 = [strip_inline(t).lower() for t in md_headings(body, 1)]
    if fmt == "full":
        for sec in FULL_SECTIONS:
            if not any(h.startswith(sec) for h in h1):
                E.append(f"brief.md has no top-level section starting '{sec}'")
        for tok in TOKENS_FULL:
            if not re.search(r"\{\{\s*" + tok, body):
                W.append(f"brief.md does not use {{{{{tok}}}}}")
        if servers and "{{mcp_servers}}" not in body.replace(" ", ""):
            E.append("mcp_servers is set but brief.md has no {{mcp_servers}} token")
        # section 1 opens with the case in brief, in the studio's words
        sec1 = re.search(r"^# 1\..*?(?=^# |\Z)", body, re.S | re.M)
        if sec1:
            t1 = sec1.group(0).lower()
            for label in ("business challenge", "solution overview", "hero kpi", "complexity"):
                if label not in t1:
                    issue.append(f"section 1 has no '{label}' paragraph: open the summary with the case in brief")
            if "complexity" in t1 and not re.search(r"complexity[^\n]{0,60}\b(low|medium|high)\b", t1):
                issue.append("section 1: state the complexity as low, medium or high, with one sentence on what makes it so")
            hero = next((r for r in vmap if r.get("hero")), None)
            if hero and str(hero.get("kpi") or "").lower() not in t1:
                W.append(f"section 1 does not name the hero KPI '{hero.get('kpi')}'")
    for p in prompts:
        if not re.search(r"\{\{\s*prompts?\s*(:\s*" + re.escape(p.get("id", "")) + r")?\s*\}\}", body):
            W.append(f"prompt {p.get('id')} is not placed in brief.md ({{{{prompt:{p.get('id')}}}}})")
    # body text outside Appendix B
    outside, inside, cur = [], [], None
    for b in blocks:
        if b[0] == "token":
            continue
        if b[0] == "heading" and b[1] == 1:
            cur = strip_inline(b[2]).lower()
        txt = " ".join(str(x) for x in b[1:] if isinstance(x, str)) if b[0] != "table" else " ".join(" ".join(r) for r in [b[1]] + b[2])
        if b[0] in ("bullets", "numbers"):
            txt = " ".join(t for _, t in b[1])
        (inside if cur and cur.startswith("appendix b") else outside).append(txt)
    out_txt = "\n".join(outside)
    for pat in BANNED:
        for mt in set(re.findall(pat, out_txt, re.I)):
            W.append(f"style: avoid '{mt if isinstance(mt, str) else mt[0]}'")
    for mt in set(re.findall(CONTRACTIONS, out_txt, re.I)):
        W.append(f"style: contraction '{mt}'")
    for mt in set(re.findall(INTERNAL, out_txt)):
        W.append(f"internal term outside Appendix B: '{mt}'")
    for mt in set(re.findall(COMPETITORS, out_txt)):
        W.append(f"competitor named outside Appendix B: '{mt}'")
    for mt in set(re.findall(CODES, out_txt)):
        W.append(f"code-style name '{mt}': use words")
    for mt in re.finditer(HOURS, out_txt, re.I):
        before = out_txt[max(0, mt.start() - 45):mt.start()].lower()
        if not any(n in before for n in ("rather than", "not ", "never", "no ")):
            W.append(f"check '{mt.group(0)}': hours are context only, never the value")
            break
    ph = PLACEHOLDER.findall(body)
    # skill names in section 6 should have Appendix A specs
    sec6 = re.search(r"^# 6\..*?(?=^# )", body, re.S | re.M)
    appa = re.search(r"^# Appendix A.*?(?=^# )", body, re.S | re.M)
    if sec6 and appa:
        tables = [b for b in parse_md(sec6.group(0)) if b[0] == "table"]
        names = [strip_inline(r[0]).strip() for r in (tables[0][2] if tables else []) if r]
        for nm in names:
            if re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)+", nm) and nm not in appa.group(0):
                W.append(f"skill '{nm}' is in the section 6 table but has no specification in Appendix A")
        if tables and not any(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)+", n) for n in names):
            W.append("the first table in section 6 should list skills by their kebab-case names in its first column")
    # each skill names the KPI it moves and who converts the result: the studio's conversion test
    if appa and fmt == "full":
        kpis = [str(r.get("kpi") or "").lower() for r in vmap if r.get("kpi")]
        for m in re.finditer(r"^## ([a-z0-9]+(?:-[a-z0-9]+)+)[ \t]*\n(.*?)(?=^## |\Z)", appa.group(0), re.S | re.M):
            nm, spec_txt = m.group(1), m.group(2).lower()
            for field, label in (("kpi it moves", "KPI it moves"), ("converted by", "Converted by")):
                if not re.search(r"\|\s*" + field + r"\s*\|", spec_txt):
                    issue.append(f"skill '{nm}': Appendix A has no '{label}' row")
            moves = re.search(r"\|\s*kpi it moves\s*\|(.*?)\|", spec_txt)
            if moves and kpis and not any(k in moves.group(1) for k in kpis):
                W.append(f"skill '{nm}': 'KPI it moves' does not name a KPI in value.map")
        for r in vmap:
            if r.get("skill") and r["skill"] not in appa.group(0):
                W.append(f"value.map {r.get('kpi')}: skill '{r['skill']}' has no specification in Appendix A")
    for e in E:
        print("ERROR:", e)
    for w in W:
        print("WARNING:", w)
    print(f"SUMMARY: {len(E)} error(s), {len(W)} warning(s), {len(ph)} placeholder(s) to confirm, "
          f"{len(cands)} candidate(s), {len(files)} demo file(s), {len(servers)} MCP server(s)")
    sys.exit(1 if E else 0)


if __name__ == "__main__":
    main()
