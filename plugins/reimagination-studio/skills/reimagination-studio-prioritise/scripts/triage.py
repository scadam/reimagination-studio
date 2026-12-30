#!/usr/bin/env python3
"""Triage a long list the way the Skill Harvest framework does: value 35%, applicability 25%, feasibility 25%, cost match 15%.

  python3 triage.py ITEMS.json [--top 6] [--out FILE.xlsx] [--customer NAME] [--updates FILE.json] [--card] [--ask record|add]

ITEMS.json is {"source": "where the list came from", "items": [...]}, each item:
  {"id": "i1", "title": "in the customer's words", "department": "business unit", "owner": "a role", "kind": "use_case" or "issue",
   "scores": {"value": {"score": 1-5, "why": "one line of evidence"}, "applicability": {...}, "feasibility": {...}, "cost": {...}},
   "route": "personal_skill", "team_skill", "certified_plugin", "agent", "automation" or "not_ai",
   "merge_into": "the id of the item it repeats" (optional), "why": "the reason in one line" (optional),
   "source": "where it was found" (optional), "scenario": "the closest library scenario" (optional),
   "register_id": "the register row's ID" (optional)}

The model judges each score; this script does the arithmetic, so the same scores always give the same answer: the weighted score,
the decision, the ranking and the top few (no more than half of them from one department). It writes the workbook (Summary,
Every item, How it is scored), with --updates what to record against each register row, and with --card an Adaptive Card for
render_ui (CARD, TEXT and ASK, as Launchpad's kit prints them). Python 3 standard library; openpyxl for the workbook (a CSV is
written instead when it is missing).
"""
import argparse
import csv
import datetime as dt
import json
import math
import os
import sys

WEIGHTS = {"value": 0.35, "applicability": 0.25, "feasibility": 0.25, "cost": 0.15}
NAMES = {"value": "Value", "applicability": "Applicability", "feasibility": "Feasibility", "cost": "Cost match"}
ROUTES = {"personal_skill": "Personal skill", "team_skill": "Team skill", "certified_plugin": "Certified plugin", "agent": "Agent",
          "automation": "Automation", "not_ai": "Not an AI problem"}
BUILD, PILOT, PERSONAL, LATER, PARK, MERGE, NOT_AI = ("Build and roll out", "Pilot in one team", "Keep personal", "Later", "Park",
                                                      "Merge", "Not for AI")
ORDER = [BUILD, PILOT, PERSONAL, LATER, PARK, MERGE, NOT_AI]
STATUS = {BUILD: "Build", PILOT: "Pilot", PERSONAL: "Personal", LATER: "Later", PARK: "Parked", MERGE: "Merged", NOT_AI: "Not for AI"}
FILL = {BUILD: "DCF2E3", PILOT: "DCEBFB", PERSONAL: "EEEEF2", LATER: "EEEEF2", PARK: "FFF1D6", MERGE: "F3F3F3", NOT_AI: "FBE3E3"}
MAXCARD = 24000

try:
    sys.stdout.reconfigure(encoding="utf-8")
except (AttributeError, ValueError):
    pass


def clip(s, n):
    s = " ".join(str(s or "").split())
    return s if len(s) <= n else s[:n - 1].rstrip(" ,;:·") + "…"


def whole(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return None


def check(items):
    """Every problem with the scores, one sentence each; none means the list can be triaged."""
    fix, seen = [], set()
    ids = {str(it.get("id", "")).strip() for it in items}
    for n, it in enumerate(items, 1):
        iid = str(it.get("id", "")).strip()
        label = iid or "item " + str(n)
        if not iid:
            fix.append(label + ": add an id")
        elif iid in seen:
            fix.append(label + ": the id is used twice")
        seen.add(iid)
        if not str(it.get("title", "")).strip():
            fix.append(label + ": add the title, in the customer's words")
        if it.get("kind", "use_case") not in ("use_case", "issue"):
            fix.append(label + ": kind is use_case or issue")
        scores = it.get("scores") if isinstance(it.get("scores"), dict) else {}
        for k in WEIGHTS:
            s = scores.get(k)
            v = whole(s.get("score")) if isinstance(s, dict) else None
            if v is None or not 1 <= v <= 5:
                fix.append(label + ": " + NAMES[k].lower() + " needs a whole score from 1 to 5")
            elif not str(s.get("why", "")).strip():
                fix.append(label + ": " + NAMES[k].lower() + " needs one line of evidence (why)")
        if it.get("route") not in ROUTES:
            fix.append(label + ": route is one of " + ", ".join(ROUTES))
        m = str(it.get("merge_into") or "").strip()
        if m and m == iid:
            fix.append(label + ": an item cannot merge into itself")
        elif m and m not in ids:
            fix.append(label + ": merge_into names " + m + ", which is not in the list")
    by = {str(it.get("id", "")).strip(): it for it in items}
    for iid in by:
        path, cur = [], iid
        while cur and cur in by and by[cur].get("merge_into"):
            if cur in path:
                fix.append(iid + ": merge_into goes round in a circle (" + " > ".join(path + [cur]) + ")")
                break
            path.append(cur)
            cur = str(by[cur]["merge_into"]).strip()
    return fix


def weighted(it):
    return round(sum(whole(it["scores"][k]["score"]) * w for k, w in WEIGHTS.items()), 2)


def decide(it, total):
    if it.get("merge_into"):
        return MERGE
    if it["route"] == "not_ai":
        return NOT_AI
    if whole(it["scores"]["feasibility"]["score"]) == 1:
        return PARK
    if total >= 4.0:
        return BUILD
    if total >= 3.0:
        return PILOT
    return LATER if it.get("kind") == "issue" else PERSONAL


def root_of(it, by):
    cur, hops = it, 0
    while cur.get("merge_into") and hops < len(by):
        nxt = by.get(str(cur["merge_into"]).strip())
        if not nxt:
            break
        cur, hops = nxt, hops + 1
    return cur


def reason(it, decision, by):
    if decision == MERGE:
        return "Same work as: " + str(root_of(it, by).get("title", ""))
    if it.get("why"):
        return str(it["why"])
    key = "feasibility" if decision == PARK else "value"
    return str(it["scores"][key]["why"])


def triage(items):
    by = {str(it["id"]).strip(): it for it in items}
    rows = []
    for it in items:
        total = weighted(it)
        decision = decide(it, total)
        rows.append({
            "id": str(it["id"]).strip(), "title": str(it["title"]).strip(), "department": str(it.get("department") or "").strip(),
            "owner": str(it.get("owner") or "").strip(), "kind": "Business issue" if it.get("kind") == "issue" else "Use case",
            "scores": {k: whole(it["scores"][k]["score"]) for k in WEIGHTS}, "why": {k: str(it["scores"][k].get("why", "")) for k in WEIGHTS},
            "score": total, "decision": decision, "route": it["route"], "reason": reason(it, decision, by),
            "same_as": str(root_of(it, by).get("title", "")) if decision == MERGE else "", "source": str(it.get("source") or ""),
            "scenario": str(it.get("scenario") or ""), "register_id": str(it.get("register_id") or ""), "rank": None,
        })
    live = [r for r in rows if r["decision"] != MERGE]
    live.sort(key=lambda r: (-r["score"], -r["scores"]["feasibility"], -r["scores"]["value"], r["title"].lower()))
    for n, r in enumerate(live, 1):
        r["rank"] = n
    merged = [r for r in rows if r["decision"] == MERGE]
    merged.sort(key=lambda r: r["title"].lower())
    return live + merged


def top_few(ranked, n):
    """The highest-scoring items to build or pilot; no more than half of them from one department, unless nothing else is left."""
    pool = [r for r in ranked if r["decision"] in (BUILD, PILOT)]
    cap = max(1, math.ceil(n / 2))
    chosen, per = [], {}
    for r in pool:
        if len(chosen) >= n:
            break
        d = r["department"].lower()
        if d and per.get(d, 0) >= cap:
            continue
        chosen.append(r)
        per[d] = per.get(d, 0) + 1
    for r in pool:
        if len(chosen) >= n:
            break
        if r not in chosen:
            chosen.append(r)
    return sorted(chosen, key=lambda r: r["rank"])


def counts(ranked):
    c = {d: 0 for d in ORDER}
    for r in ranked:
        c[r["decision"]] += 1
    return c


def warnings(ranked):
    """What looks inconsistent, for the model to check; it does not stop the triage."""
    return [r["id"] + ": routed to a personal skill but scored to " + r["decision"].lower() + "; check the route"
            for r in ranked if r["route"] == "personal_skill" and r["decision"] in (BUILD, PILOT)]


def score_text(v):
    """Two decimals, so a score just under a threshold (3.95) never reads as the threshold itself."""
    return "{:.2f}".format(v)


def count_line(c):
    parts = [(BUILD, "to build"), (PILOT, "to pilot"), (PERSONAL, "kept personal"), (LATER, "later"), (PARK, "parked"),
             (MERGE, "merged"), (NOT_AI, "not for AI")]
    return " · ".join(str(c[d]) + " " + w for d, w in parts if c[d])


# ---------------------------------------------------------------- the workbook
def write_workbook(path, ranked, top, c, customer, source):
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
    except ImportError:
        out = os.path.splitext(path)[0] + ".csv"
        with open(out, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["Rank", "Item", "Business unit", "Score", "Decision", "Route", "Why"])
            for r in ranked:
                w.writerow([r["rank"] or "", r["title"], r["department"], r["score"], r["decision"], ROUTES[r["route"]], r["reason"]])
        return out
    wb = Workbook()
    head = Font(bold=True, color="FFFFFF")
    band = PatternFill("solid", fgColor="0F6CBD")
    wrap = Alignment(wrap_text=True, vertical="top")

    def table(ws, start, columns, rows, widths):
        for i, name in enumerate(columns, 1):
            cell = ws.cell(row=start, column=i, value=name)
            cell.font, cell.fill = head, band
        for n, values in enumerate(rows, start + 1):
            for i, v in enumerate(values, 1):
                cell = ws.cell(row=n, column=i, value=v)
                cell.alignment = wrap
        for i, wdt in enumerate(widths, 1):
            ws.column_dimensions[ws.cell(row=start, column=i).column_letter].width = wdt

    def colour(ws, first_row, rows, col):
        for n, r in enumerate(rows, first_row):
            ws.cell(row=n, column=col).fill = PatternFill("solid", fgColor=FILL[r["decision"]])

    s = wb.active
    s.title = "Summary"
    s["A1"] = (customer + ": " if customer else "") + "what to build first"
    s["A1"].font = Font(bold=True, size=16)
    s["A2"] = "From " + (source or "the list") + " · " + str(len(ranked)) + " items · triaged " + dt.date.today().strftime("%d %B %Y")
    s["A3"] = count_line(c)
    tr = [[r["rank"], r["title"], r["department"], r["score"], r["decision"], ROUTES[r["route"]], r["reason"]] for r in top]
    table(s, 5, ["Rank", "Item", "Business unit", "Score", "Decision", "Route", "Why"], tr, [7, 48, 22, 8, 20, 18, 70])
    colour(s, 6, top, 5)
    s.freeze_panes = "A6"

    e = wb.create_sheet("Every item")
    cols = ["Rank", "Item", "Business unit", "Owner", "Kind", "Value", "Applicability", "Feasibility", "Cost match", "Score", "Decision",
            "Route", "Why", "Value: evidence", "Applicability: evidence", "Feasibility: evidence", "Cost match: evidence", "Same as",
            "Source", "Library scenario", "Register ID"]
    er = [[r["rank"] or "", r["title"], r["department"], r["owner"], r["kind"], r["scores"]["value"], r["scores"]["applicability"],
           r["scores"]["feasibility"], r["scores"]["cost"], r["score"], r["decision"], ROUTES[r["route"]], r["reason"], r["why"]["value"],
           r["why"]["applicability"], r["why"]["feasibility"], r["why"]["cost"], r["same_as"], r["source"], r["scenario"], r["register_id"]]
          for r in ranked]
    table(e, 1, cols, er, [7, 44, 20, 20, 14, 8, 8, 8, 8, 8, 20, 18, 60, 50, 50, 50, 50, 30, 30, 30, 14])
    colour(e, 2, ranked, 11)
    e.freeze_panes = "C2"
    e.auto_filter.ref = e.dimensions

    h = wb.create_sheet("How it is scored")
    rules = [["Value", "35%", "What changes for the business when it is right (time, cost, risk, revenue, quality), how often and for how many"],
             ["Applicability", "25%", "How many people or teams could use it as it is"],
             ["Feasibility", "25%", "Rules written down, data in Microsoft 365 or a ready plugin, no new system; 1 parks it"],
             ["Cost match", "15%", "What it costs to run or build against what it returns"],
             ["", "", ""],
             ["Build and roll out", "4.0 or more", "A certified plugin, a team skill or an agent, rolled out"],
             ["Pilot in one team", "3.0 to 3.9", "Tried in one team first, then decided"],
             ["Keep personal (Later, for an issue)", "below 3.0", "Stays the person's own skill, or waits"],
             ["Park", "feasibility 1", "Cannot be done well today: say what would change that"],
             ["Merge", "a duplicate", "Joins the item it repeats"],
             ["Not for AI", "route", "Policy, ownership, data or process design: the action to take instead"],
             ["", "", ""],
             ["The top few", "", "The highest to build or pilot; no more than half from one department"],
             ["", "", "People decide: the scores are a proposal, with the evidence for each"]]
    table(h, 1, ["Measure or decision", "Weight or rule", "What it means"], rules, [34, 16, 90])
    wb.save(path)
    return path


# ---------------------------------------------------------------- the card
def TB(text, **k):
    d = {"type": "TextBlock", "text": text, "wrap": True}
    d.update(k)
    return d


def card(ranked, top, c, customer, source, ask):
    sub = str(len(ranked)) + " items from " + clip(source or "the list", 60) + " · " + count_line(c)
    title = (str(len(top)) + " to build first" if top else "Nothing to build yet") + (" at " + customer if customer else "")
    body = [{"type": "Container", "style": "accent", "bleed": True, "items": [
        TB("Triage", size="Small", weight="Bolder"), TB(clip(title, 120), size="Large", weight="Bolder", spacing="None"),
        TB(clip(sub, 220), isSubtle=True, spacing="Small")]}]
    for r in top:
        style = "Good" if r["decision"] == BUILD else "Accent"
        body.append({"type": "Container", "spacing": "Small", "items": [{"type": "ColumnSet", "columns": [
            {"type": "Column", "width": "auto", "verticalContentAlignment": "Center", "items": [TB(str(r["rank"]), weight="Bolder", color="Accent")]},
            {"type": "Column", "width": "stretch", "items": [
                TB(clip(r["title"], 140), weight="Bolder"),
                TB(clip(" · ".join(x for x in [r["department"], r["decision"], ROUTES[r["route"]]] if x), 140), size="Small", spacing="None"),
                TB(clip(r["reason"], 200), size="Small", isSubtle=True, spacing="None")]},
            {"type": "Column", "width": "auto", "verticalContentAlignment": "Center", "items": [
                {"type": "Badge", "text": score_text(r["score"]), "style": style, "appearance": "Tint"}]}]}]})
    body.append({"type": "FactSet", "spacing": "Medium", "facts": [{"title": d, "value": str(c[d])} for d in ORDER if c[d]]})
    body.append(TB("Every item, with its scores and the evidence for each, is in the workbook. People decide: nothing is recorded "
                   "without your yes.", size="Small", isSubtle=True, spacing="Medium"))
    out = {"type": "AdaptiveCard", "version": "1.6", "body": body}
    s = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    while len(s) > MAXCARD and len(body) > 3:
        body.pop(-3)
        s = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    text = ["**" + title + "**", "", "_" + sub + "_", "", "| # | Item | Business unit | Score | Decision | Route |", "|---|---|---|---|---|---|"]
    text += ["| " + " | ".join([str(r["rank"]), r["title"].replace("|", "/"), r["department"].replace("|", "/"), score_text(r["score"]),
                                r["decision"], ROUTES[r["route"]]]) + " |" for r in top]
    if ask == "record":
        words = ("**Shall I record these decisions in the register?** Reply **record**, or name a change (\"move 3 to pilot\", \"merge 4 "
                 "into 2\").")
    elif ask == "add":
        words = ("**Shall I add the top " + str(len(top)) + " to the register, so you can track them there?** Reply **add**, or name a "
                 "change (\"swap 5 for 8\").")
    else:
        words = "Reply with any change, or say what you would like next."
    return s, "\n".join(text), words


def main():
    ap = argparse.ArgumentParser(description="Triage a long list: scores in, decisions and the top few out.")
    ap.add_argument("items")
    ap.add_argument("--top", type=int, default=6)
    ap.add_argument("--out")
    ap.add_argument("--customer", default="")
    ap.add_argument("--updates")
    ap.add_argument("--card", action="store_true")
    ap.add_argument("--ask", choices=["record", "add", "none"], default="none")
    a = ap.parse_args()
    with open(a.items, encoding="utf-8") as f:
        data = json.load(f)
    items = data.get("items") if isinstance(data, dict) else data
    if not isinstance(items, list) or not items:
        print("FIX the file needs a list of items")
        return 1
    problems = check(items)
    for p in problems:
        print("FIX " + p)
    if problems:
        print("NOT TRIAGED · " + str(len(problems)) + " to fix")
        return 1
    source = data.get("source", "") if isinstance(data, dict) else ""
    ranked = triage(items)
    top = top_few(ranked, max(1, a.top))
    c = counts(ranked)
    print("TRIAGE " + str(len(ranked)) + " items · " + count_line(c))
    for w in warnings(ranked):
        print("WARN " + w)
    print("TOP")
    for r in top:
        print(" · ".join([str(r["rank"]), r["title"], r["department"] or "-", score_text(r["score"]), r["decision"], ROUTES[r["route"]],
                          clip(r["reason"], 160)]))
    print("END TOP")
    if a.out:
        print("WORKBOOK " + write_workbook(a.out, ranked, top, c, a.customer, source))
    if a.updates:
        rows = [{"register_id": r["register_id"], "title": r["title"], "status": STATUS[r["decision"]], "decision": r["decision"],
                 "score": r["score"], "route": ROUTES[r["route"]], "reason": r["reason"], "same_as": r["same_as"],
                 "top": r in top} for r in ranked]
        with open(a.updates, "w", encoding="utf-8") as f:
            json.dump({"triaged": dt.date.today().isoformat(), "rows": rows}, f, ensure_ascii=False, indent=1)
        print("UPDATES " + a.updates + " · " + str(sum(1 for r in rows if r["register_id"])) + " register rows")
    if a.card:
        cardjson, text, ask = card(ranked, top, c, a.customer, source, a.ask)
        print("CARD " + cardjson)
        print("TEXT")
        print(text)
        print("END TEXT")
        print("ASK")
        print(ask)
        print("END ASK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
