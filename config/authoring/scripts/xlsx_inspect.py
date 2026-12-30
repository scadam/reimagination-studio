#!/usr/bin/env python3
"""Inspect an Excel workbook without Excel: its sheets (hidden and very hidden too), the formulas behind the figures (each
distinct formula once, with the cells it fills), defined names, tables, validation lists, links to other workbooks,
what-if data tables, pivot tables, queries and macros, and the error values in its saved results. With --cells it also
lists the value and formula of every cell in the ranges asked for. Standard library only; the workbook is only read.

Usage:
  python scripts/xlsx_inspect.py <workbook.xlsx> [output.json]
  python scripts/xlsx_inspect.py <workbook.xlsx> --cells "Inputs!B4:D20" --cells "Calc!F12" [output.json]
Writes JSON to output.json, or to standard output. Exit code 2 when the file cannot be read as a workbook.
"""
import argparse
import datetime as dt
import json
import posixpath
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from urllib.parse import unquote

M = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
P = "{http://schemas.openxmlformats.org/package/2006/relationships}"
XM = "{http://schemas.microsoft.com/office/excel/2006/main}"
X14 = "{http://schemas.microsoft.com/office/spreadsheetml/2009/9/main}"
MAX_GROUPS = 60
MAX_ERRORS = 50


def col_index(ref):
    n = 0
    for ch in re.match(r"\$?([A-Z]+)", ref).group(1):
        n = n * 26 + ord(ch) - 64
    return n - 1


def col_name(i):
    return "" if i < 0 else col_name(i // 26 - 1) + chr(65 + i % 26)


def split_ref(ref):
    m = re.match(r"\$?([A-Z]+)\$?(\d+)$", ref)
    return (int(m.group(2)), col_index(m.group(1))) if m else (0, 0)


def read(z, name):
    try:
        return z.read(name)
    except KeyError:
        return None


UNREADABLE = []


def xml(z, name):
    """A part as XML, or None when it is missing or broken (a broken part is listed in the output, not fatal)."""
    data = read(z, name) if name else None
    if not data:
        return None
    try:
        return ET.fromstring(data)
    except ET.ParseError as error:
        UNREADABLE.append("%s: %s" % (name, error))
        return None


def stream(z, part):
    """A sheet's elements as each one ends, holding one row at a time: sheets can run to hundreds of megabytes."""
    with z.open(part) as f:
        data = None
        for event, el in ET.iterparse(f, events=("start", "end")):
            if event == "start":
                if el.tag == M + "sheetData":
                    data = el
                continue
            yield el
            if el.tag == M + "row" and data is not None:
                data.remove(el)


def rels(z, part):
    folder, base = posixpath.split(part)
    root = xml(z, posixpath.join(folder, "_rels", base + ".rels"))
    out = {}
    for r in (root.findall(P + "Relationship") if root is not None else []):
        external = r.get("TargetMode") == "External"
        target = r.get("Target", "")
        if not external:
            target = target[1:] if target.startswith("/") else posixpath.normpath(posixpath.join(folder, target))
        out[r.get("Id")] = (r.get("Type", "").rsplit("/", 1)[-1], target, external)
    return out


def text_of(el):
    return "".join(t.text or "" for t in el.iter(M + "t")) if el is not None else ""


def date_styles(z):
    root = xml(z, "xl/styles.xml")
    if root is None:
        return set()
    custom = {int(f.get("numFmtId")): f.get("formatCode", "") for f in root.iter(M + "numFmt")}

    def is_date(i):
        if 14 <= i <= 22 or 27 <= i <= 36 or 45 <= i <= 47 or 50 <= i <= 58:
            return True
        code = re.sub(r'"[^"]*"|\\.|\[[^\]]*\]', "", custom.get(i, ""))
        return bool(re.search(r"[dy]", code, re.I) or (re.search(r"h", code, re.I) and re.search(r"[ms]", code, re.I)))

    xfs = root.find(M + "cellXfs")
    return {n for n, xf in enumerate(xfs.findall(M + "xf") if xfs is not None else []) if is_date(int(xf.get("numFmtId", "0")))}


def serial_date(value, date1904):
    try:
        serial = float(value)
    except ValueError:
        return value
    if serial < 0 or serial > 2958465:
        return value
    moment = dt.datetime(1899, 12, 30) + dt.timedelta(days=serial + (1462 if date1904 else 0))
    return moment.strftime("%Y-%m-%d %H:%M") if serial % 1 else moment.strftime("%Y-%m-%d")


REF = re.compile(r"(^|[^A-Za-z0-9_.$])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![A-Za-z0-9_(])")
# Text inside a formula that is never a cell reference: strings, quoted sheet names and table references such as Table1[[#This Row],[Q4 E5]].
LITERALS = re.compile(r'"(?:[^"]|"")*"|\'(?:[^\']|\'\')*\'|\[(?:[^\[\]]|\[[^\[\]]*\])*\]')


def pattern(formula, row, col):
    """The formula with its relative references written from the cell's point of view, so copies group together."""
    return _refs(formula, lambda c_abs, c, r_abs, r: ("C%d" % (col_index(c) + 1) if c_abs else "C[%d]" % (col_index(c) - col),
                                                      "R" + r if r_abs else "R[%d]" % (int(r) - row)), r1c1=True)


def shifted(formula, rows, cols):
    """A shared formula as Excel shows it in a cell that many rows and columns from the cell that holds its text."""
    return _refs(formula, lambda c_abs, c, r_abs, r: (c if c_abs else col_name(col_index(c) + cols), r if r_abs else str(int(r) + rows)))


def _refs(formula, move, r1c1=False):
    strings = []

    def keep(m):
        strings.append(m.group(0))
        return "\0%d\0" % (len(strings) - 1)

    bare = LITERALS.sub(keep, formula)

    def each(m):
        pre, c_abs, c, r_abs, r = m.groups()
        cc, rr = move(c_abs, c, r_abs, r)
        return pre + (rr + cc if r1c1 else c_abs + cc + r_abs + rr)

    return re.sub(r"\0(\d+)\0", lambda m: strings[int(m.group(1))], REF.sub(each, bare))


def where(g):
    """Where a group of cells is: one range when they fill it, else its bounding range and how many cells."""
    top, bottom, left, right = g["top"], g["bottom"], g["left"], g["right"]
    box = "%s%d" % (col_name(left), top) if (top, left) == (bottom, right) else "%s%d:%s%d" % (col_name(left), top, col_name(right), bottom)
    return box if (bottom - top + 1) * (right - left + 1) == g["count"] else "%d cells in %s" % (g["count"], box)


def widen(g, row, col):
    g["count"] += 1
    g["top"], g["bottom"] = min(g["top"], row), max(g["bottom"], row)
    g["left"], g["right"] = min(g["left"], col), max(g["right"], col)


def in_range(ref, rng):
    if ":" not in rng:
        return ref == rng.replace("$", "")
    a, b = rng.replace("$", "").split(":")
    (r1, c1), (r2, c2), (r, c) = split_ref(a), split_ref(b), split_ref(ref)
    return min(r1, r2) <= r <= max(r1, r2) and min(c1, c2) <= c <= max(c1, c2)


def cell_value(c, shared, dates, date1904):
    v = c.find(M + "v")
    t = c.get("t")
    if t == "s" and v is not None and v.text:
        return shared[int(v.text)] if int(v.text) < len(shared) else ""
    if t == "inlineStr":
        return text_of(c.find(M + "is"))
    if t == "b" and v is not None:
        return v.text == "1"
    if v is None or v.text is None:
        return None
    if t in ("e", "str"):
        return v.text
    if c.get("s") is not None and int(c.get("s")) in dates:
        return serial_date(v.text, date1904)
    try:
        return float(v.text) if any(ch in v.text for ch in ".eE") else int(v.text)
    except ValueError:
        return v.text


def inspect(path, wanted):
    with open(path, "rb") as f:
        if f.read(8) == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
            raise ValueError("it is encrypted (a sensitivity label or a password protects it) or saved in the old .xls format. "
                             "Ask for a copy saved as .xlsx without encryption")
    z = zipfile.ZipFile(path)
    wb = xml(z, "xl/workbook.xml")
    if wb is None:
        raise ValueError("not an Excel workbook (xl/workbook.xml is missing)")
    wb_rels = rels(z, "xl/workbook.xml")
    pr = wb.find(M + "workbookPr")
    date1904 = pr is not None and pr.get("date1904") in ("1", "true")
    sst = xml(z, "xl/sharedStrings.xml")
    shared = [text_of(si) for si in (sst.findall(M + "si") if sst is not None else [])]
    dates = date_styles(z)

    sheets = []
    for s in wb.iter(M + "sheet"):
        kind, target, _ = wb_rels.get(s.get(R + "id"), ("", "", False))
        sheets.append({"name": s.get("name"), "state": s.get("state", "visible"), "kind": "chartsheet" if kind == "chartsheet" else "worksheet", "part": target})

    links = []
    for n, ref in enumerate(wb.iter(M + "externalReference"), start=1):
        part = wb_rels.get(ref.get(R + "id"), ("", "", False))[1]
        root = xml(z, part)
        book = root.find(M + "externalBook") if root is not None else None
        target = rels(z, part).get(book.get(R + "id") if book is not None else "", ("", "", False))[1] if part else ""
        links.append({"index": n, "workbook": unquote(target) or "(no path recorded)",
                      "sheets": [s.get("val") for s in (root.iter(M + "sheetName") if root is not None else [])], "formulas_using": 0, "example": None})

    names = []
    for d in wb.iter(M + "definedName"):
        if d.get("name") == "_xlnm._FilterDatabase":
            continue
        local = d.get("localSheetId")
        scope = sheets[int(local)]["name"] if local is not None and int(local) < len(sheets) else None
        names.append({"name": d.get("name"), "scope": scope, "hidden": d.get("hidden") in ("1", "true"), "refers_to": d.text})

    caches = {}
    for pc in wb.iter(M + "pivotCache"):
        root = xml(z, wb_rels.get(pc.get(R + "id"), ("", "", False))[1])
        src = root.find(".//" + M + "worksheetSource") if root is not None else None
        if src is None:
            caches[pc.get("cacheId")] = "an external source"
        else:
            caches[pc.get("cacheId")] = src.get("name") or "%s%s" % (src.get("sheet") + "!" if src.get("sheet") else "", src.get("ref") or "")

    out = {"workbook": posixpath.basename(path.replace("\\", "/")), "sheets": [], "defined_names": names, "tables": [], "validation": [],
           "external_links": links, "data_tables": [], "pivot_tables": [], "connections": [], "macros": read(z, "xl/vbaProject.bin") is not None,
           "error_cells": 0, "errors": [], "cells": {}}
    parts = set(z.namelist())
    for sheet in sheets:
        entry = {"name": sheet["name"], "state": sheet["state"], "kind": sheet["kind"]}
        out["sheets"].append(entry)
        if sheet["kind"] != "worksheet" or sheet["part"] not in parts:
            continue
        groups, shared_formulas, pending = {}, {}, {}
        values = formula_cells = hidden_rows = hidden_columns = merged = 0
        asked = [rng.split("!", 1)[1] for rng in wanted if "!" in rng and rng.split("!", 1)[0].strip("'") == sheet["name"]]
        try:
            for el in stream(z, sheet["part"]):
                tag = el.tag
                if tag == M + "dimension":
                    entry["used_range"] = el.get("ref")
                elif tag == M + "col" and el.get("hidden") in ("1", "true"):
                    hidden_columns += int(el.get("max", 0)) - int(el.get("min", 0)) + 1
                elif tag == M + "mergeCell":
                    merged += 1
                elif tag == M + "sheetProtection":
                    entry["protected"] = True
                elif tag in (M + "dataValidation", X14 + "dataValidation"):
                    sqref = el.get("sqref") or (el.findtext(XM + "sqref") or "")
                    f1 = el.find(M + "formula1")
                    if f1 is None:
                        f1 = el.find(X14 + "formula1")
                    rule = None
                    if f1 is not None:
                        rule = f1.findtext(XM + "f") if f1.find(XM + "f") is not None else f1.text
                    out["validation"].append({"sheet": sheet["name"], "range": sqref, "type": el.get("type", "any"), "rule": rule})
                elif tag == M + "row":
                    if el.get("hidden") in ("1", "true"):
                        hidden_rows += 1
                    for c in el.findall(M + "c"):
                        ref = c.get("r", "")
                        r, col = split_ref(ref)
                        f = c.find(M + "f")
                        formula = None
                        if f is not None and f.get("t") == "dataTable":
                            two, by_row = f.get("dt2D") == "1", f.get("dtr") == "1"
                            out["data_tables"].append({"sheet": sheet["name"], "range": f.get("ref") or ref, "two_inputs": two,
                                                       "row_input": f.get("r1") if two or by_row else None,
                                                       "column_input": f.get("r2") if two else None if by_row else f.get("r1")})
                        elif f is not None:
                            formula_cells += 1
                            body = (f.text or "").strip()
                            si = f.get("si") if f.get("t") == "shared" else None
                            if si is not None and not body:
                                # A copy of a shared formula joins the group of the cell that holds the formula's text.
                                if si in shared_formulas:
                                    text, key, (orow, ocol) = shared_formulas[si]
                                    widen(groups[key], r, col)
                                    formula = shifted(text, r - orow, col - ocol)
                                else:
                                    pending.setdefault(si, []).append((r, col))
                            elif body:
                                shown = "{=%s}" % body if f.get("t") == "array" else "=" + body
                                key = ("array:" if f.get("t") == "array" else "") + pattern(body, r, col)
                                g = groups.setdefault(key, {"formula": shown, "count": 0, "top": r, "bottom": r, "left": col, "right": col})
                                widen(g, r, col)
                                formula = shown
                                if si is not None:
                                    shared_formulas[si] = (shown, key, (r, col))
                                    for pr, pc in pending.pop(si, []):
                                        widen(g, pr, pc)
                            for m in re.finditer(r"\[(\d+)\]", body):
                                for link in links:
                                    if link["index"] == int(m.group(1)):
                                        link["formulas_using"] += 1
                                        link["example"] = link["example"] or "%s!%s" % (sheet["name"], ref)
                        value = cell_value(c, shared, dates, date1904)
                        if c.get("t") == "e" and value:
                            out["error_cells"] += 1
                            if len(out["errors"]) < MAX_ERRORS:
                                out["errors"].append({"cell": "%s!%s" % (sheet["name"], ref), "value": value})
                        if value not in (None, ""):
                            values += 1
                        if any(in_range(ref, rng) for rng in asked):
                            out["cells"]["%s!%s" % (sheet["name"], ref)] = {"value": value, "formula": formula}
        except ET.ParseError as error:
            UNREADABLE.append("%s: %s" % (sheet["part"], error))
        entry.update({"values": values, "formula_cells": formula_cells, "hidden_rows": hidden_rows, "hidden_columns": hidden_columns,
                      "merged_ranges": merged, "protected": entry.get("protected", False)})
        all_groups = list(groups.values())
        top = sorted(all_groups, key=lambda g: -g["count"])[:MAX_GROUPS]
        top.sort(key=lambda g: (g["top"], g["left"]))
        entry["formulas"] = [{"cells": where(g), "count": g["count"], "formula": g["formula"]} for g in top]
        entry["distinct_formulas"] = len(all_groups)
        for kind, target, external in rels(z, sheet["part"]).values():
            # Only the parts read here are parsed: a sheet also points at drawings, printer settings (binary) and more.
            part = xml(z, target) if kind in ("table", "pivotTable") and not external else None
            if part is None:
                continue
            if kind == "table":
                out["tables"].append({"name": part.get("displayName") or part.get("name"), "sheet": sheet["name"], "range": part.get("ref"),
                                      "columns": [tc.get("name") for tc in part.iter(M + "tableColumn")]})
            elif kind == "pivotTable":
                loc = part.find(M + "location")
                out["pivot_tables"].append({"name": part.get("name"), "sheet": sheet["name"], "range": loc.get("ref") if loc is not None else None,
                                            "source": caches.get(part.get("cacheId"))})
    conns = xml(z, "xl/connections.xml")
    for cn in (conns.findall(M + "connection") if conns is not None else []):
        db = cn.find(M + "dbPr")
        out["connections"].append({"name": cn.get("name"), "power_query": bool(db is not None and "Microsoft.Mashup" in (db.get("connection") or "")),
                                   "description": cn.get("description")})
    if UNREADABLE:
        out["unreadable_parts"] = UNREADABLE
    return out


def main():
    parser = argparse.ArgumentParser(description="Inspect an Excel workbook's structure and formulas (standard library only).")
    parser.add_argument("workbook")
    parser.add_argument("output", nargs="?")
    parser.add_argument("--cells", action="append", default=[], help='a range to list in full, e.g. "Inputs!B4:D20"')
    args = parser.parse_args()
    try:
        result = inspect(args.workbook, args.cells)
    except (zipfile.BadZipFile, ValueError, ET.ParseError, OSError) as error:
        print("Could not read %s as a workbook: %s" % (args.workbook, error), file=sys.stderr)
        sys.exit(2)
    text = json.dumps(result, ensure_ascii=False, indent=1)
    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(text)
    else:
        sys.stdout.write(text + "\n")


if __name__ == "__main__":
    main()
