#!/usr/bin/env python3
"""Build the solution brief Word document from brief.json (data) and brief.md (prose).

Usage:
  python build_brief.py --spec brief.json --body brief.md --out "Name.docx" [--customer-copy]

--customer-copy  leaves out Appendix B (internal notes) and any source or evidence marked internal.
Tokens such as {{scorecard}} or {{prompt:P1}} in brief.md are replaced with content built from
brief.json, so the Word brief and the comparison page always agree.
"""
import argparse, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TESTS, TEST_BY_ID, GROUPS, CUSTOMER_TESTS, RESULTS, GOALS, KPI_TYPES, load_spec, selected, score_of,
                    combined, counts, cost_model, pct, fmt_money, fmt_int, parse_md, strip_inline, add_runs, add_field,
                    set_cell_fill, set_cell_margins, set_table_borders, set_repeat_header, set_cant_split, set_col_widths,
                    col_widths, style_fonts, east_asia_font, docx_helpers)
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT

NAVY, VIOLET, GREY, BODY, HEAD_FILL, ZEBRA = "1F2A5A", "5B3FD0", "595959", "262626", "1F3864", "F4F5FA"
PAGE_W, MARGIN = 21.0, 2.2
CONTENT_W = PAGE_W - 2 * MARGIN
KNOWN = {"doc_control", "contents", "candidates_table", "scorecard", "full_scorecard", "data_sources", "value_map",
         "value_model", "cost_tables", "prompt", "prompts", "demo_files", "planted_flaw", "routine_items", "mcp_servers",
         "sources", "decisions", "page_break"}


class Builder:
    def __init__(self, spec, customer_copy=False):
        self.spec, self.meta = spec, spec.get("meta", {})
        self.cc = customer_copy
        self.ea = east_asia_font(self.meta.get("language", "en-GB"))
        self.doc = Document()
        self.warnings = []
        self._setup()

    # ------------------------------------------------------------ setup
    def _setup(self):
        d, OxmlElement, qn = self.doc, *docx_helpers()
        sec = d.sections[0]
        sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
        sec.left_margin = sec.right_margin = Cm(MARGIN)
        sec.top_margin, sec.bottom_margin = Cm(2.2), Cm(2.0)
        sec.header_distance = sec.footer_distance = Cm(1.0)
        st = d.styles
        normal = st["Normal"]
        style_fonts(normal, "Calibri", self.ea)
        normal.font.size = Pt(11)
        normal.font.color.rgb = RGBColor.from_string(BODY)
        pf = normal.paragraph_format
        pf.space_after, pf.space_before, pf.line_spacing = Pt(6), Pt(0), 1.12
        rPr = normal.element.get_or_add_rPr()
        lang = OxmlElement("w:lang"); lang.set(qn("w:val"), self.meta.get("language", "en-GB")); rPr.append(lang)
        for name, size, color, before, after in (("Heading 1", 16, NAVY, 18, 6), ("Heading 2", 13, NAVY, 12, 4),
                                                 ("Heading 3", 11.5, VIOLET, 10, 3), ("Heading 4", 11, BODY, 8, 2)):
            s = st[name]
            style_fonts(s, "Calibri", self.ea)
            s.font.size, s.font.bold, s.font.italic = Pt(size), True, False
            s.font.color.rgb = RGBColor.from_string(color)
            s.paragraph_format.space_before, s.paragraph_format.space_after = Pt(before), Pt(after)
            s.paragraph_format.keep_with_next = True
        for name in ("List Bullet", "List Bullet 2"):
            style_fonts(st[name], "Calibri", self.ea)
            st[name].paragraph_format.space_after = Pt(3)
        # header and footer (the cover page has neither)
        sec.different_first_page_header_footer = True
        hp = sec.header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        status = self.meta.get("status", "Draft for discussion")
        add_runs(hp, f"{status}  |  {self.meta.get('customer', '')}  |  {self.meta.get('process', '')}",
                 size=8.5, color="808080", east_asia=self.ea)
        fp = sec.footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = fp.add_run("Page "); r.font.size = Pt(8.5); r.font.color.rgb = RGBColor.from_string("808080")
        add_field(fp, "PAGE", "1").font.size = Pt(8.5)
        r = fp.add_run(" of "); r.font.size = Pt(8.5); r.font.color.rgb = RGBColor.from_string("808080")
        add_field(fp, "NUMPAGES", "1").font.size = Pt(8.5)
        uf = OxmlElement("w:updateFields"); uf.set(qn("w:val"), "true")
        d.settings.element.append(uf)
        cp = d.core_properties
        cp.title = self.meta.get("title", "Solution brief")
        cp.subject = f"Copilot Cowork solution brief: {self.meta.get('customer', '')} {self.meta.get('unit', '')}".strip()
        cp.author = self.meta.get("author_short", "Microsoft")
        cp.keywords = "Reimagination Studio; Copilot Cowork; solution brief"
        cp.comments = "Built by the Reimagination Studio solution brief skill."

    # ------------------------------------------------------------ primitives
    def label(self, text):
        p = self.para(text, size=10, color=NAVY, bold=True, after=3)
        p.paragraph_format.keep_with_next = True
        return p

    def para(self, text, size=None, color=None, bold=None, align=None, after=None, before=None, style=None):
        p = self.doc.add_paragraph(style=style) if style else self.doc.add_paragraph()
        self._mark_break(p)
        add_runs(p, text, size=size, color=color, east_asia=self.ea, bold=bold)
        if align:
            p.alignment = align
        if after is not None:
            p.paragraph_format.space_after = Pt(after)
        if before is not None:
            p.paragraph_format.space_before = Pt(before)
        return p

    def spacer(self, pts=4):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = Pt(pts)
        return p

    def table(self, header, rows, widths=None, size=9.5, zebra=True, first_bold=False):
        if not rows:
            rows = [["" for _ in header]]
        n = len(header)
        rows = [list(r) + [""] * (n - len(r)) if len(r) < n else list(r[:n]) for r in rows]
        t = self.doc.add_table(rows=1 + len(rows), cols=n)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        set_table_borders(t)
        set_cell_margins(t)
        widths = widths or col_widths(header, rows, CONTENT_W)
        for j, h in enumerate(header):
            c = t.rows[0].cells[j]
            c.width = Cm(widths[j])
            set_cell_fill(c, HEAD_FILL)
            add_runs(c.paragraphs[0], h, size=size, color="FFFFFF", bold=True, east_asia=self.ea)
            c.paragraphs[0].paragraph_format.keep_with_next = True  # the header row stays with the first row
        set_repeat_header(t.rows[0])
        for i, r in enumerate(rows):
            row = t.rows[i + 1]
            set_cant_split(row)
            for j in range(n):
                c = row.cells[j]
                c.width = Cm(widths[j])
                parts = re.split(r"<br\s*/?>", str(r[j]))
                p = c.paragraphs[0]
                for k, part in enumerate(parts):
                    if k:
                        p = c.add_paragraph()
                    part = part.strip()
                    if part.startswith("- "):
                        part = "\u2022 " + part[2:]
                    add_runs(p, part, size=size, east_asia=self.ea, bold=True if (first_bold and j == 0) else None)
                if zebra and i % 2 == 1:
                    set_cell_fill(c, ZEBRA)
        for row in t.rows:
            for c in row.cells:
                for p in c.paragraphs:
                    p.paragraph_format.space_after, p.paragraph_format.space_before = Pt(2), Pt(1)
                    p.paragraph_format.line_spacing = 1.05
        set_col_widths(t, widths)
        self._mark_break(t)
        self.spacer(6)
        return t

    def boxed(self, label, body_lines, fill="F3F0FF", accent=VIOLET, size=10.5):
        OxmlElement, qn = docx_helpers()
        t = self.doc.add_table(rows=1, cols=1)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        c = t.rows[0].cells[0]
        set_col_widths(t, [CONTENT_W])
        self._mark_break(t)
        set_cell_fill(c, fill)
        set_cell_margins(t, 100, 100, 160, 140)
        tcPr = c._tc.get_or_add_tcPr()
        b = OxmlElement("w:tcBorders")
        for edge, val, sz, col in (("left", "single", 24, accent), ("top", "nil", 0, "auto"),
                                   ("bottom", "nil", 0, "auto"), ("right", "nil", 0, "auto")):
            el = OxmlElement(f"w:{edge}"); el.set(qn("w:val"), val)
            if val != "nil":
                el.set(qn("w:sz"), str(sz)); el.set(qn("w:space"), "0"); el.set(qn("w:color"), col)
            b.append(el)
        tcPr.append(b)
        p = c.paragraphs[0]
        if label:
            add_runs(p, label, size=9, color=accent, bold=True, east_asia=self.ea)
            p.paragraph_format.space_after = Pt(3)
            p = None
        for k, line in enumerate(body_lines):
            q = p if (p is not None and k == 0) else c.add_paragraph()
            add_runs(q, line, size=size, east_asia=self.ea)
            q.paragraph_format.space_after = Pt(3)
        self.spacer(6)

    def bullets(self, items):
        for level, text in items:
            p = self.doc.add_paragraph(style="List Bullet 2" if level else "List Bullet")
            self._mark_break(p)
            add_runs(p, text, east_asia=self.ea)

    def numbers(self, items):
        n = 0
        for level, text in items:
            n += 1
            p = self.doc.add_paragraph()
            self._mark_break(p)
            pf = p.paragraph_format
            pf.left_indent, pf.first_line_indent, pf.space_after = Cm(0.75 + 0.6 * level), Cm(-0.6), Pt(3)
            pf.tab_stops.add_tab_stop(Cm(0.75 + 0.6 * level))
            add_runs(p, f"{n}.\t{text}", east_asia=self.ea)

    def page_break(self):
        # Applied as 'page break before' on the next paragraph, so a full page never leaves a blank one.
        self._pending_break = True

    def _mark_break(self, obj):
        if not getattr(self, "_pending_break", False):
            return
        self._pending_break = False
        if hasattr(obj, "paragraph_format"):
            obj.paragraph_format.page_break_before = True
        else:  # a table: mark the first paragraph of its first cell
            obj.rows[0].cells[0].paragraphs[0].paragraph_format.page_break_before = True

    # ------------------------------------------------------------ front matter
    def cover(self, body_blocks):
        m = self.meta
        kicker = m.get("kicker") or f"Copilot Cowork solution brief  |  {m.get('customer', '')} {m.get('unit', '')}".strip()
        self.para(kicker.upper(), size=9.5, color=VIOLET, bold=True, after=10, before=60)
        self.para(m.get("title", "Solution brief"), size=26, color=NAVY, bold=True, after=8)
        if m.get("subtitle"):
            self.para(m["subtitle"], size=13, color=GREY, after=14)
        if m.get("prepared_for"):
            self.para(f"Prepared for {m['prepared_for']}", size=11, after=4)
        vline = f"Version {m.get('version', '1')}  |  {m.get('date', '')}  |  {m.get('author', '')}  |  {m.get('status', 'Draft for discussion')}"
        p = self.para(vline, size=9.5, color=GREY, after=6)
        OxmlElement, qn = docx_helpers()
        pPr = p._p.get_or_add_pPr()
        bdr = OxmlElement("w:pBdr"); bottom = OxmlElement("w:bottom")
        for k, v in (("w:val", "single"), ("w:sz", "18"), ("w:space", "8"), ("w:color", "7B5CF5")):
            bottom.set(qn(k), v)
        bdr.append(bottom); pPr.append(bdr)
        if self.cc:
            self.para("Customer copy: internal notes are not included.", size=9.5, color=GREY, after=18)
        else:
            self.para(" ", after=18)

    def doc_control(self):
        m = self.meta
        cls = m.get("classification", "Confidential. Appendix B is internal and is removed before sharing.")
        if self.cc:
            cls = m.get("customer_classification", "Confidential. Prepared by Microsoft for discussion.")
        rows = [["Version", f"{m.get('version', '1')}.0" if str(m.get('version', '1')).isdigit() else str(m.get('version'))],
                ["Date", m.get("date", "")], ["Author", m.get("author", "")], ["Prepared for", m.get("prepared_for", "")],
                ["Session", m.get("session", "[to confirm]")], ["Status", m.get("status", "Draft for discussion")],
                ["Classification", cls],
                ["Change log", m.get("change_log", f"v{m.get('version', '1')}, first issue.")]]
        self.label("Document control")
        self.table(["Item", "Detail"], rows, widths=[3.6, CONTENT_W - 3.6], first_bold=True, zebra=False)

    def contents(self, h1s):
        OxmlElement, qn = docx_helpers()
        if len(h1s) > 9:
            self.page_break()
        self.label("Contents")
        items = h1s or ["Right-click and choose Update Field to build the table of contents."]
        first = self.doc.add_paragraph()
        # TOC field whose cached result lists the section titles; Word refreshes it on opening.
        r = OxmlElement("w:r"); fc = OxmlElement("w:fldChar"); fc.set(qn("w:fldCharType"), "begin"); fc.set(qn("w:dirty"), "true"); r.append(fc); first._p.append(r)
        r = OxmlElement("w:r"); it = OxmlElement("w:instrText"); it.set(qn("xml:space"), "preserve"); it.text = ' TOC \\o "1-1" \\h \\z \\u '; r.append(it); first._p.append(r)
        r = OxmlElement("w:r"); fc = OxmlElement("w:fldChar"); fc.set(qn("w:fldCharType"), "separate"); r.append(fc); first._p.append(r)
        paras = [first]
        for k, t in enumerate(items):
            p = first if k == 0 else self.doc.add_paragraph()
            if k:
                paras.append(p)
            add_runs(p, strip_inline(t), size=10.5, east_asia=self.ea)
            p.paragraph_format.space_after = Pt(2)
        r = OxmlElement("w:r"); fc = OxmlElement("w:fldChar"); fc.set(qn("w:fldCharType"), "end"); r.append(fc); paras[-1]._p.append(r)

    # ------------------------------------------------------------ tokens
    def token(self, name, arg):
        s, m = self.spec, self.meta
        cust = m.get("customer", "the customer")
        sel = selected(s)
        if name == "page_break":
            self.page_break()
        elif name == "doc_control":
            self.doc_control()
        elif name == "candidates_table":
            rows = []
            for c in s.get("candidates", []):
                k = counts(c)
                verdict = {"selected": "Selected", "viable": "Viable, later", "reshaped": "Reshaped", "rejected": "Not taken forward"}.get(c.get("verdict", ""), c.get("verdict", ""))
                rows.append([f"**{c.get('name', '')}**", verdict, str(k["pass"]), str(k["confirm"]), str(k["fail"]), c.get("verdict_line", "")])
            self.table(["Candidate process", "Verdict", "Pass", "To confirm", "Fail", "Why"], rows,
                       widths=[3.6, 2.2, 1.1, 1.5, 1.1, CONTENT_W - 9.5])
        elif name == "scorecard":
            if not sel:
                return self.warnings.append("scorecard: no selected candidate")
            rows = []
            for label, ids in CUSTOMER_TESTS:
                res, ev = combined(sel, ids)
                q = TEST_BY_ID[ids[0]]["cf"].replace("we already own", f"{cust} already owns").replace("our own", "its own") if TEST_BY_ID[ids[0]]["cf"] else ""
                rows.append([f"**{label}**", TEST_BY_ID[ids[0]]["cf"] or "", ev or "[to confirm]", RESULTS.get(res, res)])
            self.table(["Test", f"The question {cust} will ask", "How this scenario answers", "Assessment"], rows,
                       widths=[2.6, 3.9, CONTENT_W - 8.6, 2.1])
        elif name == "full_scorecard":
            if not sel:
                return
            rows = []
            for gid, glabel in GROUPS:
                for t in [t for t in TESTS if t["group"] == gid]:
                    r, e, internal = score_of(sel, t["id"])
                    if internal and self.cc:
                        e = "(internal evidence not included)"
                    rows.append([glabel, f"{t['id']}. {t['name']}", RESULTS.get(r, r or "Not scored"), e])
            self.table(["Group", "Test", "Result", "Evidence"], rows, widths=[2.4, 3.8, 1.9, CONTENT_W - 8.1], size=9)
        elif name == "data_sources":
            rows = [[d.get("input", ""), d.get("lives_in", ""), {"file": "Files", "mcp": "MCP server", "both": "Files and MCP server"}.get(d.get("approach", ""), d.get("approach", "")), d.get("reason", "")]
                    for d in s.get("data_sources", [])]
            self.table(["Input", "Where it lives today", "How the demonstration gets it", "Why"], rows)
        elif name == "value_map":
            rows = []
            for r in (s.get("value") or {}).get("map") or []:
                kpi = f"**{r.get('kpi', '')}**" + (" (hero KPI)" if r.get("hero") else "")
                if r.get("measure"):
                    kpi += f"<br>{r['measure']}"
                tactic = r.get("tactic", "")
                if r.get("skill") and r["skill"] not in tactic:
                    tactic += f"<br>Skill: `{r['skill']}`"
                who = r.get("owner") or f"[{cust} to confirm: owner]"
                if r.get("baseline_source"):
                    who += f"<br>Baseline: {r['baseline_source']}"
                rows.append([GOALS.get(r.get("goal"), r.get("goal", "")), r.get("strategy", ""), tactic, kpi,
                             KPI_TYPES.get(r.get("type"), r.get("type", "")), who])
            if not rows:
                return self.warnings.append("value_map: value.map is empty")
            self.table(["Goal", "Strategy", "Tactic, by the enabler", "KPI", "Type", "Owner and baseline source"], rows,
                       widths=[1.9, 2.5, 4.2, 3.3, 1.5, CONTENT_W - 13.4], size=9)
            worth = [[f"**{r.get('kpi', '')}**", r["worth"]] for r in (s.get("value") or {}).get("map") or [] if r.get("worth")]
            if worth:
                self.label("What each KPI is worth")
                self.table(["KPI", "Route to money, and where the figures come from"], worth, widths=[4.2, CONTENT_W - 4.2], size=9)
        elif name == "value_model":
            v = s.get("value", {})
            if v.get("symbols"):
                self.table(["Symbol", "Meaning", "Source"], [[x.get("symbol", ""), x.get("meaning", ""), x.get("source", "")] for x in v["symbols"]],
                           widths=[1.8, CONTENT_W - 6.8, 5.0])
            if v.get("formulas"):
                self.table(["Quantity", "Formula"], [[x.get("quantity", ""), x.get("formula", "")] for x in v["formulas"]],
                           widths=[4.2, CONTENT_W - 4.2])
            cm = cost_model(s)
            once = (f", plus the one-off cost ({cm['one_off']['label']}: {fmt_money(cm['one_off']['amount'], cm['cur'])}) once"
                    if cm["one_off"] else "")
            self.label("From benefit to return")
            self.table(["Step", "How it is worked out"], [
                ["Potential benefit", "For each KPI that carries money: the change in the KPI, multiplied by the items counted a year and by the money "
                                      "for each item, as set out for each KPI under the value map. Money counts where the change earns or keeps revenue, stops a cost or avoids a loss, and each pound is counted once. "
                                      "Hands-on time is the means, never the money: the capacity it releases is put to work, and that work is what is priced."],
                ["Risk adjustment", f"{pct(cm['risk'])} is taken off every gain as an allowance for uncertainty, a planning convention to be replaced by "
                                    f"{cust}'s own. A loss is counted in full."],
                ["Cost", f"Credits multiplied by the price per credit, plus any other running cost{once}."],
                ["Net benefit", "In the first year: the benefit after the risk adjustment, less the cost."],
                ["ROI", "Net benefit divided by cost."],
                ["Payback", f"The month in which the running total turns positive. The benefit builds evenly over {cm['ramp']} months to its full rate."],
            ], widths=[3.4, CONTENT_W - 3.4])
        elif name == "cost_tables":
            cm = cost_model(s)
            cur = cm["cur"]
            unit = cm["unit"]
            self.label(f"Cost per {unit} at {cm['basis']}")
            self.table(["Planning point", f"Credits per {unit}", f"Cost per {unit} at {fmt_money(cm['price'], cur)} per credit"],
                       [[lab, fmt_int(cr), fmt_money(cost, cur)] for lab, cr, cost in cm["per_run"]])
            if cm["vols"]:
                self.label("Annual cost of credits at illustrative volumes")
                hdr = [f"Credits per {unit}"] + [f"{fmt_int(n)} {cm['unit_plural']} {cm['period']}" for n in cm["vols"]]
                rows = [[fmt_int(cr)] + [fmt_money(x, cur) for x in ann] for (lab, cr, _), ann in zip(cm["per_run"], cm["annual"])]
                self.table(hdr, rows)
            note = s.get("value", {}).get("illustrative_note") or (
                f"Illustrative volumes, not {cust} data. Credits per {unit} are planning points, to be replaced by the credits recorded in rehearsal and in the proof of concept.")
            self.para(note, size=9.5, color=GREY)
            if cm["mid"]:
                mid = cm["mid"]
                mid_cr = int(s["value"]["credits_points"]["middle"])
                self.para(f"In the middle case, {fmt_int(mid['volume'])} {cm['unit_plural']} {cm['period']} at {fmt_int(mid_cr)} credits each, "
                          f"the annual credit cost is {fmt_money(mid['cost'], cur)} ({fmt_int(mid['credits'])} credits).")
            if cm["cover"]:
                cv = cm["cover"]
                text = (f"To cover the credits once a {pct(cm['risk'])} risk adjustment is taken off the gains, the outcomes must be worth between "
                        f"{fmt_money(cv['low'], cur)} and {fmt_money(cv['high'], cur)} {cm['period']} before the adjustment")
                if cv.get("mid") is not None:
                    text += f", and {fmt_money(cv['mid'], cur)} in the middle case"
                text += "."
                if cm["one_off"]:
                    text += f" The one-off cost ({cm['one_off']['label']}), {fmt_money(cm['one_off']['amount'], cur)}, falls once in the first year."
                self.para(text)
        elif name in ("prompt", "prompts"):
            prompts = s.get("demo", {}).get("prompts", [])
            chosen = [p for p in prompts if name == "prompts" or p.get("id") == arg]
            if not chosen:
                self.warnings.append(f"prompt token: no prompt with id {arg!r}")
            for p in chosen:
                label = p.get("title", p.get("id", "Prompt"))
                if p.get("when"):
                    label += f" ({p['when'].lower() if p['when'][0].isupper() and not p['when'][:2].isupper() else p['when']})"
                self.boxed(label, [x.strip() for x in p.get("text", "").split("\n\n") if x.strip()])
        elif name == "demo_files":
            rows = [[f"**{f.get('name', '')}**", f.get("format", "").upper(), f.get("description", ""), f.get("role", "")]
                    for f in s.get("demo", {}).get("files", [])]
            self.table(["File", "Format", "Content", "Role in the demonstration"], rows, widths=[4.0, 1.4, CONTENT_W - 9.0, 3.6], size=9)
        elif name == "planted_flaw":
            fl = s.get("demo", {}).get("flaw", {})
            for para in [x for x in (fl.get("summary", "")).split("\n\n") if x.strip()]:
                self.para(para)
        elif name == "routine_items":
            self.bullets([[0, x] for x in s.get("demo", {}).get("routine_items", [])])
        elif name == "mcp_servers":
            self.mcp()
        elif name == "sources":
            rows = []
            for x in s.get("sources", []):
                if x.get("internal") and self.cc:
                    continue
                src = x.get("source", "")
                if x.get("url"):
                    src += f"<br>{x['url']}"
                rows.append([src, x.get("date", ""), x.get("supports", ""), x.get("grade", "")])
            self.table(["Source", "Date", "What it supports", "Evidence grade"], rows, widths=[6.2, 2.2, CONTENT_W - 11.2, 2.8], size=8.5)
        elif name == "decisions":
            rows = [[x.get("question", ""), x.get("answer", ""), x.get("note", "")] for x in s.get("decisions", [])]
            if rows:
                self.table(["Question asked", "Choice", "Note"], rows)
        elif name == "contents":
            pass  # handled in build()
        else:
            self.warnings.append(f"unknown token {{{{{name}}}}}")

    def mcp(self):
        servers = self.spec.get("mcp_servers") or []
        if not servers:
            self.para("No MCP server is needed: the demonstration and the proof of concept work from files in Microsoft 365.")
            return
        for sv in servers:
            self._mark_break(self.doc.add_paragraph(f"{sv.get('title') or sv.get('name', '')}", style="Heading 3"))
            if sv.get("purpose"):
                self.para(sv["purpose"])
            props = [["System of record", sv.get("system", "[Customer to confirm: system]")],
                     ["Access", sv.get("access", "Read-only. No tool changes a record.")],
                     ["Authentication", sv.get("auth", "Microsoft Entra ID, on behalf of the signed-in user")],
                     ["Demonstration", sv.get("demo_hosting", "Demo MCP server hosted by Reimagination Studio, with synthetic records")],
                     ["Production", sv.get("prod_hosting", "[Customer to confirm: hosting, for example behind the customer's API management]")]]
            self.table(["Item", "Detail"], props, widths=[3.6, CONTENT_W - 3.6], first_bold=True, zebra=False)
            rows = []
            for t in sv.get("tools", []):
                props_ = (t.get("input_schema") or {}).get("properties", {})
                req = set((t.get("input_schema") or {}).get("required", []))
                ins = "<br>".join(f"`{k}`{' (required)' if k in req else ''}: {v.get('description', v.get('type', ''))}" for k, v in props_.items()) or "None"
                rows.append([f"`{t.get('name', '')}`", t.get("description", ""), ins, t.get("returns", "")])
            self.label("Tools")
            self.table(["Tool", "What it does", "Inputs", "Returns"], rows, widths=[4.1, 4.3, 4.6, CONTENT_W - 13.0], size=8.5)
            fx = sv.get("_fixtures_loaded") or {}
            for fname, recs in fx.items():
                if not recs:
                    continue
                cols = list(recs[0].keys())[:6]
                self.label(f"Sample data: {fname} ({len(recs)} records; first {min(5, len(recs))} shown)")
                self.table(cols, [[str(r.get(c, "")) for c in cols] for r in recs[:5]], size=8.5)

    # ------------------------------------------------------------ build
    def build(self, body_md):
        blocks = parse_md(body_md)
        if self.cc:
            out, skip = [], False
            for b in blocks:
                if b[0] == "heading" and b[1] == 1:
                    skip = strip_inline(b[2]).lower().startswith("appendix b")
                if not skip:
                    out.append(b)
            blocks = out
        h1s = [strip_inline(b[2]) for b in blocks if b[0] == "heading" and b[1] == 1]
        self.cover(blocks)
        self.doc_control()
        self.contents(h1s)
        self.page_break()
        for b in blocks:
            k = b[0]
            if k == "heading":
                self._mark_break(self.doc.add_paragraph(strip_inline(b[2]), style=f"Heading {b[1]}"))
            elif k == "para":
                self.para(b[1])
            elif k == "bullets":
                self.bullets(b[1])
            elif k == "numbers":
                self.numbers(b[1])
            elif k == "table":
                self.table(b[1], b[2])
            elif k == "callout":
                kind, title, lines = b[1], b[2], b[3]
                text = [x for x in " \n".join(lines).split("\n") if x.strip()]
                body = [" ".join(x.strip() for x in lines)] if kind != "PROMPT" else [" ".join(lines)]
                if kind == "PROMPT":
                    self.boxed(title or "Prompt", body)
                elif kind in ("NOTE", "QUOTE", "TIP", "IMPORTANT", "WARNING"):
                    self.boxed(title, body, fill="F4F5FA", accent=NAVY if kind != "WARNING" else "C0392B", size=10)
                else:
                    self.boxed(title, body)
            elif k == "token":
                if b[1] not in KNOWN:
                    self.warnings.append(f"unknown token {{{{{b[1]}}}}}")
                self.token(b[1], b[2])
        return self.doc


def load_fixtures(spec):
    import json
    for sv in spec.get("mcp_servers") or []:
        out = {}
        for name, val in (sv.get("fixtures") or {}).items():
            if isinstance(val, str):
                p = val if os.path.isabs(val) else os.path.join(spec["_dir"], val)
                with open(p, encoding="utf-8") as f:
                    out[name] = json.load(f)
            else:
                out[name] = val
        sv["_fixtures_loaded"] = out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True)
    ap.add_argument("--body", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--customer-copy", action="store_true")
    a = ap.parse_args()
    spec = load_spec(a.spec)
    load_fixtures(spec)
    with open(a.body, encoding="utf-8") as f:
        body = f.read()
    b = Builder(spec, a.customer_copy)
    doc = b.build(body)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    doc.save(a.out)
    for w in b.warnings:
        print("WARNING:", w)
    print(f"BRIEF {a.out}")


if __name__ == "__main__":
    main()
