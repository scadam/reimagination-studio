"""sample_files: writes a skill's made-up sample files from assets/sample-files.json (Reimagination Studio).

Usage: python3 sample_files.py SAMPLES.json OUT_DIR

SAMPLES.json (schema "cowork-samples/1"):
  company    the made-up organisation, for the guide
  about      one or two sentences on what the files stand for
  answers    [{"question", "answer"}]: what to answer if Cowork asks (the guide's "If Cowork asks" table)
  documents  [{"file", "kind", "title", "purpose", "blocks" | "sheets", "mail"}]
    kind     xlsx, csv, docx, md or eml (the file name ends with it)
    sheets   xlsx and csv: [{"name", "columns": [...], "rows": [[...], ...]}]. A value "=..." is a formula, a value
             "YYYY-MM-DD" a date; numbers stay numbers. csv uses the first sheet.
    blocks   docx, md and eml: [{"kind": "heading", "text", "level"} | {"kind": "paragraph", "text"} |
             {"kind": "bullets", "items": [...]} | {"kind": "table", "columns": [...], "rows": [[...]]}]
    mail     eml: {"from", "to", "subject", "date"}, with roles or made-up names, never addresses (the script gives
             each an example.com address)

It also writes "About these sample files.docx": what each file stands for and the answers to anything Cowork asks.
Everything is made up and labelled so. Needs openpyxl and python-docx (both in Copilot Cowork). Writes only into
OUT_DIR and never overwrites a file that is already there.
"""
from __future__ import annotations

import csv
import datetime as dt
import email.utils
import json
import os
import re
import sys
from email.message import EmailMessage

KINDS = ("xlsx", "csv", "docx", "md", "eml")
LABEL = "Made-up data for demonstration. Every name, figure and record is invented. Safe to use and share."
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def fail(msg):
    print(f"sample_files: {msg}", file=sys.stderr)
    sys.exit(2)


def safe_name(name):
    name = os.path.basename(str(name or "").strip())
    if not name or name.startswith(".") or re.search(r'[\\/:*?"<>|]', name):
        fail(f"'{name}' is not a usable file name")
    return name


def text_of(blocks):
    out = []
    for b in blocks or []:
        k = b.get("kind")
        if k == "heading":
            out.append(str(b.get("text", "")))
        elif k == "paragraph":
            out.append(str(b.get("text", "")))
        elif k == "bullets":
            out.extend(f"- {x}" for x in b.get("items", []))
        elif k == "table":
            cols = [str(c) for c in b.get("columns", [])]
            out.append(" | ".join(cols))
            out.extend(" | ".join("" if v is None else str(v) for v in r) for r in b.get("rows", []))
        out.append("")
    return "\n".join(out).strip() + "\n"


def cell_value(v):
    if isinstance(v, str) and DATE.match(v):
        try:
            return dt.date.fromisoformat(v)
        except ValueError:
            return v
    return v


def write_xlsx(doc, path):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    wb = Workbook()
    wb.remove(wb.active)
    for sh in doc.get("sheets") or []:
        ws = wb.create_sheet(str(sh.get("name") or "Data")[:31])
        cols = [str(c) for c in sh.get("columns", [])]
        ws.append(cols)
        for c in ws[1]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="2B3A4A")
            c.alignment = Alignment(vertical="center", wrap_text=True)
        for r in sh.get("rows", []):
            ws.append([cell_value(v) for v in r])
        for col in ws.iter_cols(min_row=2):
            for c in col:
                if isinstance(c.value, dt.date):
                    c.number_format = "yyyy-mm-dd"
        for i, name in enumerate(cols, start=1):
            width = max([len(name)] + [len(str(r[i - 1])) for r in sh.get("rows", []) if len(r) >= i and r[i - 1] is not None])
            ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = max(9, min(48, width + 2))
        ws.freeze_panes = "A2"
    about = wb.create_sheet("About")
    about.append([doc.get("title") or doc["file"]])
    about["A1"].font = Font(bold=True, size=13)
    if doc.get("purpose"):
        about.append([doc["purpose"]])
    about.append([LABEL])
    about.column_dimensions["A"].width = 100
    wb.save(path)


def write_csv(doc, path):
    sheets = doc.get("sheets") or []
    if not sheets:
        fail(f"{doc['file']} has no sheet")
    sh = sheets[0]
    with open(path, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(sh.get("columns", []))
        for r in sh.get("rows", []):
            w.writerow(["" if v is None else v for v in r])


def write_docx(doc, path, blocks=None, title=None, label=LABEL):
    from docx import Document
    from docx.shared import Pt, RGBColor
    d = Document()
    d.core_properties.author = "Made-up sample"
    d.add_heading(title or doc.get("title") or doc["file"], level=0)
    p = d.add_paragraph()
    run = p.add_run(label)
    run.italic, run.font.size = True, Pt(9)
    run.font.color.rgb = RGBColor(0x5C, 0x63, 0x70)
    for b in blocks if blocks is not None else (doc.get("blocks") or []):
        k = b.get("kind")
        if k == "heading":
            d.add_heading(str(b.get("text", "")), level=min(3, max(1, int(b.get("level") or 1))))
        elif k == "paragraph":
            d.add_paragraph(str(b.get("text", "")))
        elif k == "bullets":
            for x in b.get("items", []):
                d.add_paragraph(str(x), style="List Bullet")
        elif k == "table":
            cols = [str(c) for c in b.get("columns", [])]
            rows = b.get("rows", [])
            t = d.add_table(rows=1, cols=max(1, len(cols)))
            t.style = "Light Grid Accent 1"
            for i, c in enumerate(cols):
                t.rows[0].cells[i].text = c
            for r in rows:
                cells = t.add_row().cells
                for i, v in enumerate(r[:len(cols)]):
                    cells[i].text = "" if v is None else str(v)
    d.save(path)


def write_md(doc, path):
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(f"# {doc.get('title') or doc['file']}\n\n_{LABEL}_\n\n")
        for b in doc.get("blocks") or []:
            k = b.get("kind")
            if k == "heading":
                fh.write("#" * (1 + min(3, max(1, int(b.get("level") or 1)))) + f" {b.get('text', '')}\n\n")
            elif k == "paragraph":
                fh.write(f"{b.get('text', '')}\n\n")
            elif k == "bullets":
                fh.write("".join(f"- {x}\n" for x in b.get("items", [])) + "\n")
            elif k == "table":
                cols = [str(c) for c in b.get("columns", [])]
                fh.write("| " + " | ".join(cols) + " |\n|" + "---|" * len(cols) + "\n")
                for r in b.get("rows", []):
                    fh.write("| " + " | ".join("" if v is None else str(v) for v in r) + " |\n")
                fh.write("\n")


def address(who, fallback):
    """'General Counsel' becomes 'General Counsel' at general.counsel, example.com. The JSON names roles, never addresses."""
    name = str(who or "").strip() or fallback
    if "<" in name or re.fullmatch(r"[^@\s]+@[^@\s]+", name):
        return name
    local = re.sub(r"[^a-z0-9]+", ".", name.lower()).strip(".") or "someone"
    return f"{name} <{local}@example.com>"


def write_eml(doc, path):
    mail = doc.get("mail") or {}
    msg = EmailMessage()
    msg["From"] = address(mail.get("from"), "Sender")
    msg["To"] = address(mail.get("to"), "You")
    msg["Subject"] = mail.get("subject") or doc.get("title") or doc["file"]
    when = mail.get("date")
    try:
        msg["Date"] = email.utils.format_datetime(dt.datetime.fromisoformat(when)) if when else email.utils.formatdate()
    except ValueError:
        msg["Date"] = email.utils.formatdate()
    msg["X-Sample-Data"] = "made up"
    msg.set_content(text_of(doc.get("blocks")) + f"\n-- \n{LABEL}\n")
    with open(path, "wb") as fh:
        fh.write(bytes(msg))


WRITERS = {"xlsx": write_xlsx, "csv": write_csv, "docx": write_docx, "md": write_md, "eml": write_eml}


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    try:
        with open(argv[1], encoding="utf-8-sig") as fh:
            spec = json.load(fh)
    except (OSError, ValueError) as exc:
        fail(f"cannot read {argv[1]}: {exc}")
    docs = spec.get("documents") if isinstance(spec, dict) else None
    if not isinstance(docs, list) or not docs:
        fail("the file has no documents")
    out = argv[2]
    os.makedirs(out, exist_ok=True)
    written = []
    for doc in docs:
        name = safe_name(doc.get("file"))
        kind = str(doc.get("kind") or name.rsplit(".", 1)[-1]).lower()
        if kind not in KINDS or not name.lower().endswith("." + kind):
            fail(f"{name}: kind must be one of {', '.join(KINDS)} and match the file name")
        doc["file"] = name
        path = os.path.join(out, name)
        if os.path.exists(path):
            print(f"kept (already there): {path}")
            continue
        WRITERS[kind](doc, path)
        written.append(path)
        print(path)
    guide = os.path.join(out, "About these sample files.docx")
    if not os.path.exists(guide):
        blocks = [{"kind": "paragraph", "text": spec.get("about") or "Made-up files for trying the skill."},
                  {"kind": "heading", "text": "The files", "level": 1},
                  {"kind": "table", "columns": ["File", "What it stands for"],
                   "rows": [[d["file"], d.get("purpose") or d.get("title") or ""] for d in docs]}]
        answers = [a for a in spec.get("answers") or [] if isinstance(a, dict) and a.get("question")]
        if answers:
            blocks += [{"kind": "heading", "text": "If Cowork asks", "level": 1},
                       {"kind": "table", "columns": ["Question", "Answer"],
                        "rows": [[a["question"], a.get("answer", "")] for a in answers]}]
        write_docx({"file": "About these sample files.docx"}, guide, blocks=blocks,
                   title=f"About these sample files{' - ' + spec['company'] if spec.get('company') else ''}")
        print(guide)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
