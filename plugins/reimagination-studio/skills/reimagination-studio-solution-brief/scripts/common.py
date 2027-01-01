"""Shared helpers for the Reimagination Studio solution brief scripts.

Holds the nineteen qualification tests, a small Markdown reader used for the
brief body and for demo documents, Word (python-docx) helpers and the cost
calculations. Standard library plus python-docx only.
"""
import json, math, os, re, sys

# ---------------------------------------------------------------- tests
GROUPS = [("work", "The work"), ("buyer", "The buyer"), ("persona", "The persona"),
          ("value", "The value"), ("demo", "The demonstration")]

TESTS = [
    dict(id=1, group="work", name="Not a person's judgement", cf=None),
    dict(id=2, group="work", name="Beyond the licence", cf="Is this beyond what Microsoft 365 Copilot already does?"),
    dict(id=3, group="work", name="Beyond rules-based volume", cf=None),
    dict(id=4, group="work", name="Many sources in, a finished pack out", cf=None),
    dict(id=5, group="work", name="Checkable", cf="Can every output be traced, so that checking costs far less than doing?"),
    dict(id=6, group="work", name="Beyond what the organisation owns", cf="Does nothing we already own or have approved do this?"),
    dict(id=7, group="work", name="Reachable inputs", cf=None),
    dict(id=8, group="buyer", name="Owns a constraint", cf="Is there a sponsor who owns the queue, spend or deadline and will fund the credits?"),
    dict(id=9, group="buyer", name="Holds the budget", cf=None),
    dict(id=10, group="buyer", name="Approvable this quarter", cf="Can we approve a proof of concept on our own material this quarter?"),
    dict(id=11, group="buyer", name="Ready for Reimagination Studio", cf=None),
    dict(id=12, group="persona", name="Delegable, reviewed, recurring work", cf=None),
    dict(id=13, group="persona", name="Scale", cf=None),
    dict(id=14, group="value", name="Conversion", cf="Will an owner's queue, spend or deadline move within weeks?"),
    dict(id=15, group="value", name="Economics", cf="Is the cost per outcome small against the value converted?"),
    dict(id=16, group="demo", name="Credible", cf="Does realistic input produce work our team could actually use?"),
    dict(id=17, group="demo", name="Ten minutes, Cowork only", cf=None),
    dict(id=18, group="demo", name="Beyond ambition and a chat answer", cf=None),
    dict(id=19, group="demo", name="Earns the next step", cf=None),
]
# The eight tests buyers ask, in the order section 7 presents them.
CUSTOMER_TESTS = [("Beyond the licence", [2]), ("Beyond what we already own", [6]), ("Checkable", [5]),
                  ("Conversion", [14]), ("Economics", [15]), ("A sponsor", [8, 9]),
                  ("Approvable this quarter", [10]), ("Credible", [16])]
RESULTS = {"pass": "Pass", "confirm": "To confirm", "fail": "Fail"}
TEST_BY_ID = {t["id"]: t for t in TESTS}

# The value case uses the words of the Reimagination Studio case, so the brief and the studio never disagree.
GOALS = {"revenue": "Increase Revenue", "cost": "Reduce Costs", "risk": "Manage Risks"}
KPI_TYPES = {"lagging": "Lagging", "leading": "Leading"}
RISK_ADJUSTMENT = 15  # percent taken off every gain, unless the organisation gives its own
RAMP_MONTHS = 3       # months for the benefit to build to its full rate


def load_spec(path):
    try:
        with open(path, encoding="utf-8") as f:
            spec = json.load(f)
    except json.JSONDecodeError as e:
        sys.exit(f"SPEC ERROR: {path} is not valid JSON (line {e.lineno}, column {e.colno}): {e.msg}")
    spec["_dir"] = os.path.dirname(os.path.abspath(path))
    return spec


def resolve(spec, rel):
    """Resolve a path given in the spec relative to the spec file."""
    return rel if os.path.isabs(rel) else os.path.join(spec["_dir"], rel)


def score_of(cand, tid):
    s = (cand.get("scores") or {}).get(str(tid)) or {}
    return (s.get("result") or "").lower(), s.get("evidence") or "", bool(s.get("internal"))


def counts(cand):
    c = {"pass": 0, "confirm": 0, "fail": 0}
    for t in TESTS:
        r, _, _ = score_of(cand, t["id"])
        if r in c:
            c[r] += 1
    return c


def combined(cand, ids):
    """Worst result across several tests (used for 'A sponsor' = tests 8 and 9)."""
    order = {"fail": 0, "confirm": 1, "pass": 2}
    res, ev = "pass", []
    for i in ids:
        r, e, internal = score_of(cand, i)
        if order.get(r, 1) < order.get(res, 2):
            res = r
        if e and not internal:
            ev.append(e)
    return res, " ".join(ev)


def selected(spec):
    sel = spec.get("selected")
    for c in spec.get("candidates", []):
        if c.get("id") == sel:
            return c
    return None


# ---------------------------------------------------------------- money
def fmt_money(v, cur="US$"):
    if v is None:
        return ""
    if abs(v - round(v)) < 1e-9:
        return f"{cur}{int(round(v)):,}"
    return f"{cur}{v:,.2f}"


def fmt_int(v):
    return f"{int(round(v)):,}"


def number(value, default=None):
    """A number from the spec, or the default when it is missing or not numeric."""
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def pct(value):
    return f"{value:g}%"


def cost_model(spec):
    """Compute the cost tables from the value block (never typed by hand)."""
    v = spec.get("value") or {}
    price = float(v.get("credit_price", 0.01))
    pts = v.get("credits_points") or {}
    vols = [int(x) for x in v.get("volumes") or []]
    cur = v.get("currency_symbol", "US$")
    order = [("lower", "Lower"), ("middle", "Middle"), ("upper", "Upper")]
    per_run = [(lab, int(pts[k]), int(pts[k]) * price) for k, lab in order if k in pts]
    annual = [[(int(pts[k]) * n * price) for n in vols] for k, _ in order if k in pts]
    mid = None
    if "middle" in pts and vols:
        n = vols[len(vols) // 2]
        mid = dict(volume=n, credits=int(pts["middle"]) * n, cost=int(pts["middle"]) * n * price)
    risk = number(v.get("risk_adjustment_pct"), RISK_ADJUSTMENT)
    ramp = int(number(v.get("ramp_months"), RAMP_MONTHS))
    # What the outcomes must be worth, before the risk adjustment, to cover the credits once it is taken off the gains.
    cover = None
    flat = [x for row in annual for x in row]
    if flat and risk < 100:
        keep = 1 - risk / 100.0
        up = lambda x: math.ceil(round(x, 6))
        cover = dict(low=up(min(flat) / keep), high=up(max(flat) / keep), mid=up(mid["cost"] / keep) if mid else None)
    oo = v.get("one_off") or {}
    one_off = dict(label=oo.get("label", "one-off cost"), amount=number(oo.get("amount"))) if number(oo.get("amount")) else None
    return dict(price=price, cur=cur, per_run=per_run, vols=vols, annual=annual, mid=mid,
                risk=risk, ramp=ramp, cover=cover, one_off=one_off,
                unit=v.get("unit_name", "run"), unit_plural=v.get("unit_plural", (v.get("unit_name", "run") + "s")),
                period=v.get("volume_period", "a year"), basis=v.get("price_basis", "list price"))


# ---------------------------------------------------------------- markdown
PLACEHOLDER = re.compile(r"\[(?:[^\[\]\n]*?\bto confirm\b[^\[\]\n]*|x|y|z|record in rehearsal[^\[\]\n]*|Add [^\[\]\n]*)\](?!\()", re.I)
INLINE = re.compile(r"(\*\*(?P<b>.+?)\*\*)|(\*(?P<i>[^*\s][^*]*?)\*)|(`(?P<c>[^`]+)`)|(\[(?P<lt>[^\]]+)\]\((?P<lu>[^)\s]+)\))")


def inline_runs(text):
    """Split inline Markdown into runs: dicts with text, b, i, code, link, hl."""
    runs = []

    def plain(t):
        pos = 0
        for m in PLACEHOLDER.finditer(t):
            if m.start() > pos:
                runs.append(dict(text=t[pos:m.start()]))
            runs.append(dict(text=m.group(0), hl=True))
            pos = m.end()
        if pos < len(t):
            runs.append(dict(text=t[pos:]))

    pos = 0
    for m in INLINE.finditer(text):
        if m.start() > pos:
            plain(text[pos:m.start()])
        if m.group("b") is not None:
            for r in inline_runs(m.group("b")):
                r["b"] = True
                runs.append(r)
        elif m.group("i") is not None:
            for r in inline_runs(m.group("i")):
                r["i"] = True
                runs.append(r)
        elif m.group("c") is not None:
            runs.append(dict(text=m.group("c"), code=True))
        else:
            runs.append(dict(text=m.group("lt"), link=m.group("lu")))
        pos = m.end()
    if pos < len(text):
        plain(text[pos:])
    return runs


def strip_inline(text):
    return "".join(r["text"] for r in inline_runs(text))


TOKEN_LINE = re.compile(r"^\{\{\s*([a-z_]+)(?::\s*([^}]+?))?\s*\}\}$")


def parse_md(md):
    """Return a list of blocks from a restricted Markdown dialect."""
    lines = md.replace("\r\n", "\n").split("\n")
    blocks, i, para = [], 0, []

    def flush():
        if para:
            blocks.append(("para", " ".join(s.strip() for s in para)))
            para.clear()

    while i < len(lines):
        ln = lines[i]
        s = ln.strip()
        if not s:
            flush(); i += 1; continue
        m = TOKEN_LINE.match(s)
        if m:
            flush(); blocks.append(("token", m.group(1), (m.group(2) or "").strip())); i += 1; continue
        if s.startswith("#"):
            flush()
            level = len(s) - len(s.lstrip("#"))
            blocks.append(("heading", min(level, 4), s[level:].strip())); i += 1; continue
        if s.startswith("|"):
            flush(); rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(lines[i].strip()); i += 1
            cells = [[c.strip() for c in r.strip("|").split("|")] for r in rows]
            if len(cells) >= 2 and all(re.fullmatch(r":?-{2,}:?", c.replace(" ", "")) for c in cells[1] if c):
                blocks.append(("table", cells[0], cells[2:]))
            else:
                blocks.append(("table", cells[0], cells[1:]))
            continue
        if s.startswith(">"):
            flush(); q = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                q.append(lines[i].strip()[1:].strip()); i += 1
            m2 = re.match(r"\[!(\w+)\]\s*(.*)", q[0]) if q else None
            if m2:
                blocks.append(("callout", m2.group(1).upper(), m2.group(2), q[1:]))
            else:
                blocks.append(("callout", "QUOTE", "", q))
            continue
        if re.match(r"^[-*] ", s) or re.match(r"^\d+[.)] ", s):
            flush()
            numbered = bool(re.match(r"^\d+[.)] ", s))
            items = []
            while i < len(lines):
                t = lines[i]
                ts = t.strip()
                if not ts:
                    # a blank line ends the list unless the next line continues it
                    if i + 1 < len(lines) and (re.match(r"^\s*[-*] ", lines[i + 1]) or re.match(r"^\s*\d+[.)] ", lines[i + 1])):
                        i += 1; continue
                    break
                mm = re.match(r"^(\s*)([-*]|\d+[.)]) (.*)$", t)
                if mm:
                    level = 1 if len(mm.group(1)) >= 2 else 0
                    if level == 0 and (mm.group(2)[0].isdigit()) != numbered:
                        break
                    items.append([level, mm.group(3).strip()])
                elif t.startswith("  ") and items:
                    items[-1][1] += " " + ts
                else:
                    break
                i += 1
            blocks.append(("numbers" if numbered else "bullets", items)); continue
        if re.fullmatch(r"-{3,}|\*{3,}", s):
            flush(); i += 1; continue
        para.append(s); i += 1
    flush()
    return blocks


def md_headings(md, level=1):
    return [t for k, *rest in parse_md(md) if k == "heading" for (lv, t) in [rest] if lv == level]


# ---------------------------------------------------------------- docx helpers
def docx_helpers():
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    return OxmlElement, qn


def set_cell_fill(cell, hex_fill):
    OxmlElement, qn = docx_helpers()
    tcPr = cell._tc.get_or_add_tcPr()
    for old in tcPr.findall(qn("w:shd")):
        tcPr.remove(old)
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto"); shd.set(qn("w:fill"), hex_fill)
    tcPr.append(shd)


def set_cell_margins(table, top=60, bottom=60, left=90, right=90):
    OxmlElement, qn = docx_helpers()
    tblPr = table._tbl.tblPr
    mar = OxmlElement("w:tblCellMar")
    for side, v in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        el = OxmlElement(f"w:{side}"); el.set(qn("w:w"), str(v)); el.set(qn("w:type"), "dxa"); mar.append(el)
    tblPr.append(mar)


def set_table_borders(table, color="BFBFBF", size=4):
    OxmlElement, qn = docx_helpers()
    tblPr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single"); el.set(qn("w:sz"), str(size)); el.set(qn("w:space"), "0"); el.set(qn("w:color"), color)
        borders.append(el)
    tblPr.append(borders)


def set_col_widths(table, widths_cm):
    """Set both the grid and every cell, so Word and LibreOffice agree on column widths."""
    OxmlElement, qn = docx_helpers()
    from docx.shared import Cm
    grid = table._tbl.tblGrid
    cols = grid.findall(qn("w:gridCol"))
    for gc, w in zip(cols, widths_cm):
        gc.set(qn("w:w"), str(int(w / 2.54 * 1440)))
    for row in table.rows:
        for c, w in zip(row.cells, widths_cm):
            c.width = Cm(w)
    tblPr = table._tbl.tblPr
    tw = tblPr.find(qn("w:tblW"))
    if tw is None:
        tw = OxmlElement("w:tblW"); tblPr.append(tw)
    tw.set(qn("w:w"), str(int(sum(widths_cm) / 2.54 * 1440))); tw.set(qn("w:type"), "dxa")


def set_repeat_header(row):
    OxmlElement, qn = docx_helpers()
    trPr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:tblHeader"); el.set(qn("w:val"), "true"); trPr.append(el)


def set_cant_split(row):
    OxmlElement, qn = docx_helpers()
    trPr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:cantSplit"); el.set(qn("w:val"), "true"); trPr.append(el)


def add_field(paragraph, instr, placeholder=""):
    OxmlElement, qn = docx_helpers()
    def fld(t):
        r = OxmlElement("w:r"); fc = OxmlElement("w:fldChar"); fc.set(qn("w:fldCharType"), t)
        if t == "begin":
            fc.set(qn("w:dirty"), "true")
        r.append(fc); return r
    paragraph._p.append(fld("begin"))
    r = OxmlElement("w:r"); it = OxmlElement("w:instrText"); it.set(qn("xml:space"), "preserve"); it.text = f" {instr} "; r.append(it)
    paragraph._p.append(r)
    paragraph._p.append(fld("separate"))
    run = paragraph.add_run(placeholder)
    paragraph._p.append(fld("end"))
    return run


def add_hyperlink(paragraph, url, text, color="2F5597"):
    OxmlElement, qn = docx_helpers()
    from docx.opc.constants import RELATIONSHIP_TYPE as RT
    r_id = paragraph.part.relate_to(url, RT.HYPERLINK, is_external=True)
    h = OxmlElement("w:hyperlink"); h.set(qn("r:id"), r_id)
    r = OxmlElement("w:r"); rPr = OxmlElement("w:rPr")
    c = OxmlElement("w:color"); c.set(qn("w:val"), color); rPr.append(c)
    u = OxmlElement("w:u"); u.set(qn("w:val"), "single"); rPr.append(u)
    r.append(rPr); t = OxmlElement("w:t"); t.text = text; t.set(qn("xml:space"), "preserve"); r.append(t)
    h.append(r); paragraph._p.append(h)


def set_run_fonts(run, latin="Calibri", east_asia=None):
    OxmlElement, qn = docx_helpers()
    run.font.name = latin
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts"); rPr.insert(0, rFonts)
    for k in ("w:ascii", "w:hAnsi", "w:cs"):
        rFonts.set(qn(k), latin)
    rFonts.set(qn("w:eastAsia"), east_asia or latin)


def style_fonts(style, latin, east_asia):
    OxmlElement, qn = docx_helpers()
    style.font.name = latin
    rPr = style.element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts"); rPr.insert(0, rFonts)
    for k in ("w:ascii", "w:hAnsi", "w:cs"):
        rFonts.set(qn(k), latin)
    rFonts.set(qn("w:eastAsia"), east_asia)
    for k in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
        if rFonts.get(qn(k)) is not None:
            del rFonts.attrib[qn(k)]


def east_asia_font(lang):
    lang = (lang or "").lower()
    if lang.startswith("ja"):
        return "Yu Gothic"
    if lang.startswith("zh"):
        return "Microsoft YaHei"
    if lang.startswith("ko"):
        return "Malgun Gothic"
    return "Calibri"


def add_runs(paragraph, text, size=None, color=None, east_asia="Calibri", bold=None):
    from docx.shared import Pt, RGBColor
    from docx.enum.text import WD_COLOR_INDEX
    for r in inline_runs(text):
        if r.get("link"):
            add_hyperlink(paragraph, r["link"], r["text"])
            continue
        run = paragraph.add_run(r["text"])
        set_run_fonts(run, "Consolas" if r.get("code") else "Calibri", east_asia)
        if r.get("b") or bold:
            run.bold = True
        if r.get("i"):
            run.italic = True
        if r.get("hl"):
            run.font.highlight_color = WD_COLOR_INDEX.YELLOW
        if size:
            run.font.size = Pt(size)
        if color:
            run.font.color.rgb = RGBColor.from_string(color)
    return paragraph


def col_widths(header, rows, total_cm, min_cm=1.4, char_cm=0.2):
    """Column widths in cm: every column fits its longest word, the rest is shared by text length."""
    n = len(header)
    mins, weights = [], []
    for j in range(n):
        head = strip_inline(header[j])
        vals = [strip_inline(r[j]) if j < len(r) else "" for r in rows]
        words = [w for v in [head] + vals for w in re.split(r"[\s/]+", v.replace("<br>", " ")) if w]
        longest = max((len(w) for w in words), default=4)
        mins.append(min(4.5, max(min_cm, longest * char_cm + 0.4)))
        avg = sum(len(v) for v in vals) / max(1, len(vals))
        mx = max([len(v) for v in vals] + [len(head)])
        weights.append(max(1.0, avg + 0.15 * mx))
    spare = total_cm - sum(mins)
    if spare <= 0:
        scale = total_cm / sum(mins)
        return [m * scale for m in mins]
    tw = sum(weights)
    return [m + spare * w / tw for m, w in zip(mins, weights)]


def safe_name(s):
    s = re.sub(r'[\\/:*?"<>|]+', "-", s).strip()
    return re.sub(r"\s+", " ", s)


def base_name(meta, kind):
    parts = [meta.get("customer"), meta.get("unit"), meta.get("process")]
    stem = " - ".join(p for p in parts if p)
    return safe_name(f"{stem} - {kind} v{meta.get('version', '1')} - {meta.get('month', '')}".rstrip(" -"))
