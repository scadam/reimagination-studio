"""cwkit: the shared output kit for Copilot Cowork scenario skills (version 1.1, Reimagination Studio edition).

One self-contained file that ships next to a scenario skill's own scripts. It reads messy user files, and it
turns one dictionary, the PACK MODEL, into the outputs the work needs: an answer for the chat, an email draft that
Outlook opens unsent (or a Teams message to copy), a Word document, a PowerPoint deck or an Excel workbook that opens
on a visual Summary sheet, and always a one-page web page called "What Cowork did" and a result card for the chat,
plus the welcome card. KIT.md documents every public function and the PACK MODEL.

Dependencies: the Python 3.12 standard library, openpyxl, python-docx and python-pptx. xlsxwriter writes the
workbook when it is installed (formulas then keep their calculated values), otherwise openpyxl writes it with the
values in place of formulas. matplotlib draws the chart picture in the Word document when it is installed. Nothing
is fetched from the network and nothing is written outside the paths the caller gives.

Public API
  Formatting and IO  save_json, load_json, fmt_money, fmt_num, fmt_pct, nice_date, plural, slug, cite_ids, norm
  Readers            discover, read_tables, read_text, read_any, find_column, to_number, to_date
  Builders           build_workbook, build_document, build_deck, build_message, build_page, result_card,
                     welcome_card, question_options, check_model, strip_labels, build_all
  Narrative checks   numbers_in, check_text
Command line         python3 cwkit.py build MODEL.json OUT_DIR [--card PATH] [--welcome PATH]
                     python3 cwkit.py check MODEL.json | read FILE | version

Reimagination Studio edition (1.1.0+studio.2), based on version 1.1.0. Six changes, each keeping the output of
version 1.1.0 when unused:
  - The outputs the work needs: outputs.make lists them, most important first, from "answer", "message",
    "document", "deck" and "workbook" (one to three, never both document and deck). outputs.answer holds an answer
    for the chat ({title, text: [paragraphs]}) and outputs.message a message ({channel: email | teams, to, cc,
    subject, body: [paragraphs], file}): an email is built as an .eml draft that Outlook opens unsent (X-Unsent: 1),
    a Teams message builds no file. The page and the result card are always built, and say only what was made.
    Without outputs.make a model builds the workbook and the document (or the deck) as before.
  - The explanation: page.how ([{step, read: [source ids], found, did, left}], one per step) shows on the page as
    "How it was done", and page.check (two to five things to check before using the output) under it. The result
    card names the first thing to check. meta.steps holds the work's own two to six steps.
  - Brand: meta.accent (and an optional meta.palette of #RRGGBB colours) also colour the charts and the light tints
    of tiles, slides and the web page, so every output carries the organisation's colours. An accent too light for white
    text on it is darkened until it reads.
  - The first slide of a deck leads with the result: the headline and up to three key figures under the title.
  - meta.kpi takes movement_label, benefit_label, intro and fine, for a KPI from the organisation's own case rather
    than from comparable accounts.
  - Status words: the statuses of everyday work (Sent, Answered, Follow-up, Waiting, On hold, Declined, Cancelled,
    Planned, Deferred and more) have a tone of their own, without meta.status_tones.
"""
from __future__ import annotations

import ast
import copy
import csv
import datetime as dt
import email
import email.policy
import email.utils
import hashlib
import html as _html
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import unicodedata
import zipfile
from html.parser import HTMLParser

KIT_VERSION = "1.1.0+studio.2"
SCHEMA = "cowork-pack/1"

try:  # optional: the preferred workbook writer
    import xlsxwriter
except Exception:  # noqa: BLE001 - any import failure means "not available"
    xlsxwriter = None

# ============================================================================================ palette and statuses
ACCENT = "#2464B4"
INK = "#0F1725"
SUBTLE = "#41556F"
LINE = "#D4E3ED"
HEAD = "#123D70"          # dark header row of every table
TILE = "#DDEFFB"
TILE_EDGE = "#BDD7EA"
BAND = "#F1F8FC"          # light row banding
TONES = {                 # tone: (text colour, fill colour)
    "good": ("#107C10", "#DFF6DD"),
    "warn": ("#8A5300", "#FFF4CE"),
    "bad": ("#C50F1F", "#FDE7E9"),
    "neutral": ("#4F5866", "#EEF1F5"),
}
PALETTE = [ACCENT, "#123D70", "#5086A1", "#116475", "#596B80", "#965B19", "#346648", "#8EBBE6"]
PAIR = ["#9CC3E8", ACCENT]   # two series: the comparison is light, the current one is the accent
SOFT = "#F1F8FC"         # the lightest tint: the headline box
TOTAL = ACCENT            # the total bars of a waterfall
_BASE = {"ACCENT": ACCENT, "PAIR": list(PAIR), "PALETTE": list(PALETTE), "TILE": TILE, "TILE_EDGE": TILE_EDGE,
         "SOFT": SOFT}

STATUS_WORDS = {
    "good": ["supported", "pass", "passed", "resolved", "met", "on track", "closed", "done", "complete",
             "completed", "approved", "agreed", "explained", "reconciled", "matched", "steady", "in place", "yes",
             "ok", "good", "on time", "within limit", "within tolerance", "ready", "confirmed", "answered", "sent",
             "delivered", "accepted", "signed off", "live", "active", "kept", "saved", "shared", "published"],
    "warn": ["partly supported", "partially supported", "warning", "needs decision", "at risk", "open",
             "partly met", "watch", "pending", "in progress", "carried forward", "to confirm", "needs review",
             "medium", "partial", "due soon", "awaiting", "check", "draft", "query", "amber", "monitor",
             "follow-up", "follow up", "to follow up", "needs follow-up", "waiting", "awaiting reply", "in review", "for review",
             "to do", "action", "action needed", "on hold", "chased", "to chase", "reminder sent"],
    "bad": ["unsupported", "fail", "failed", "gap", "conflict", "late", "not met", "drift", "overdue", "missing",
            "breach", "high", "blocked", "critical", "error", "exception", "rejected", "not reconciled",
            "off track", "no", "red", "stop", "unanswered", "not answered", "declined", "cancelled", "canceled", "not sent"],
    "neutral": ["info", "information", "n/a", "na", "set aside", "not used", "low", "not applicable", "unknown",
                "none", "not checked", "found in checks", "noted", "not started", "planned", "scheduled", "proposed",
                "paused", "parked", "deferred", "fyi"],
}
STATUS_DEFAULT_TONE = "neutral"
_STATUS_INDEX = sorted(((w, t) for t, ws in STATUS_WORDS.items() for w in ws), key=lambda x: -len(x[0]))


def status_tone(status, overrides=None):
    """Return the tone of a status word: 'good', 'warn', 'bad' or 'neutral'.

    Matching ignores case. An exact word wins, then the longest known word the status starts with, so
    'Not met' is red although it ends in 'met'. overrides maps extra words to tones (meta.status_tones)."""
    s = re.sub(r"\s+", " ", str(status or "").strip().lower())
    for k, v in (overrides or {}).items():
        if s == str(k).strip().lower():
            return v if v in TONES else STATUS_DEFAULT_TONE
    for w, t in _STATUS_INDEX:
        if s == w:
            return t
    for k, v in (overrides or {}).items():
        if s.startswith(str(k).strip().lower()):
            return v if v in TONES else STATUS_DEFAULT_TONE
    for w, t in _STATUS_INDEX:
        if len(w) > 2 and (s.startswith(w + " ") or s.startswith(w + ",") or s.startswith(w + ":")):
            return t
    return STATUS_DEFAULT_TONE


def known_status(status, overrides=None):
    """True when the status is a known word (or an override), so it gets a meaningful colour."""
    s = re.sub(r"\s+", " ", str(status or "").strip().lower())
    if s in {str(k).strip().lower() for k in (overrides or {})}:
        return True
    return any(s == w or s.startswith(w + " ") for w, _ in _STATUS_INDEX)


# ============================================================================================ formatting and IO
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December"]
CURRENCY_SYMBOLS = {"USD": "US$", "GBP": "£", "EUR": "€", "JPY": "¥", "CNY": "CN¥", "INR": "₹", "AUD": "A$",
                    "CAD": "C$", "NZD": "NZ$", "SGD": "S$", "HKD": "HK$", "BRL": "R$", "MXN": "MX$", "KRW": "₩",
                    "ZAR": "R", "CHF": "CHF ", "SEK": "SEK ", "NOK": "NOK ", "DKK": "DKK ", "AED": "AED ",
                    "SAR": "SAR ", "PLN": "PLN ", "": ""}
UNIT_SUFFIX = {"": "", "k": "K", "m": "M", "bn": "B"}
UNIT_WORDS = {"": "", "k": "thousands", "m": "millions", "bn": "billions"}
CURRENCY_WORDS = {"USD": "US dollars", "GBP": "pounds sterling", "EUR": "euros", "JPY": "Japanese yen",
                  "CNY": "Chinese yuan", "INR": "Indian rupees", "AUD": "Australian dollars",
                  "CAD": "Canadian dollars", "CHF": "Swiss francs", "SGD": "Singapore dollars"}


def save_json(path, data):
    """Write data as UTF-8 JSON (indented, non-ASCII kept). Creates the folder. Returns the path."""
    folder = os.path.dirname(os.path.abspath(path))
    os.makedirs(folder, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=1, ensure_ascii=False, default=_json_default)
        fh.write("\n")
    return path


def _json_default(o):
    if isinstance(o, (dt.date, dt.datetime)):
        return o.isoformat()
    if isinstance(o, (set, tuple)):
        return list(o)
    return str(o)


def load_json(path):
    """Read a JSON file (a byte order mark is tolerated)."""
    with open(path, encoding="utf-8-sig") as fh:
        return json.load(fh)


def _num(v):
    """A float from a number or numeric text, else None."""
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return None if (isinstance(v, float) and (math.isnan(v) or math.isinf(v))) else float(v)
    return to_number(v)


def fmt_money(n, unit="", signed=False, currency="USD", decimals=None, symbol=True):
    """Format an amount that is expressed in the model's unit.

    fmt_money(197.4, 'k') -> 'US$197K'   fmt_money(38.4) -> 'US$38.40'   fmt_money(-1234) -> '-US$1,234'
    fmt_money(1850, 'k', signed=True, symbol=False) -> '+1,850' (plain, for tables whose header states the unit).
    unit is '', 'k', 'm' or 'bn'. Whole amounts under 1,000 keep no decimals, other amounts under 1,000 keep two."""
    x = _num(n)
    if x is None:
        return "n/a" if n is None or str(n).strip() == "" else str(n)
    unit = (unit or "").lower()
    if decimals is None:
        if unit in ("m", "bn"):
            decimals = 1
        elif unit == "k":
            decimals = 0 if abs(x) >= 10 or abs(x - round(x)) < 1e-9 else 1
        else:
            decimals = 0 if abs(x) >= 1000 or abs(x - round(x)) < 1e-9 else 2
    body = f"{abs(x):,.{decimals}f}"
    zero = float(body.replace(",", "")) == 0
    sign = "" if zero else ("-" if x < 0 else ("+" if signed else ""))
    if not symbol:
        return f"{sign}{body}"
    sym = CURRENCY_SYMBOLS.get((currency or "").upper(), (currency or "") + " ")
    return f"{sign}{sym}{body}{UNIT_SUFFIX.get(unit, '')}"


def fmt_num(n, decimals=None, signed=False):
    """1234.5 -> '1,234.5'. decimals=None keeps whole numbers whole and shows up to two decimals otherwise."""
    x = _num(n)
    if x is None:
        return "n/a" if n is None or str(n).strip() == "" else str(n)
    if decimals is None:
        decimals = 0 if abs(x - round(x)) < 1e-9 else (1 if abs(x) >= 100 else 2)
    body = f"{abs(x):,.{decimals}f}"
    zero = float(body.replace(",", "")) == 0
    sign = "" if zero else ("-" if x < 0 else ("+" if signed else ""))
    return sign + body


def fmt_pct(x, decimals=1, signed=False, already_percent=False):
    """0.123 -> '12.3%'. The kit stores percentages as fractions, as Excel does. already_percent=True reads 12.3."""
    v = _num(x)
    if v is None:
        return "n/a" if x is None or str(x).strip() == "" else str(x)
    v = v if already_percent else v * 100
    body = f"{abs(v):,.{decimals}f}"
    zero = float(body.replace(",", "")) == 0
    sign = "" if zero else ("-" if v < 0 else ("+" if signed else ""))
    return f"{sign}{body}%"


def nice_date(v, short=False, weekday=False):
    """'2026-11-16' -> '16 November 2026' (short=True: '16 Nov 2026'). Text that is not a date is returned as is."""
    d = to_date(v)
    if d is None:
        return "" if v is None else str(v)
    month = MONTHS[d.month - 1][:3] if short else MONTHS[d.month - 1]
    out = f"{d.day} {month} {d.year}"
    if weekday:
        out = d.strftime("%A") + " " + out
    return out


def plural(n, word, many=None):
    """plural(1, 'item') -> '1 item', plural(3, 'query') -> '3 queries', plural(2, 'person', 'people')."""
    x = _num(n)
    k = int(round(x)) if x is not None else 0
    if k == 1:
        return f"1 {word}"
    if many is None:
        if re.search(r"[^aeiou]y$", word):
            many = word[:-1] + "ies"
        elif re.search(r"(s|x|z|ch|sh)$", word):
            many = word + "es"
        else:
            many = word + "s"
    return f"{k:,} {many}"


def slug(s, sep="-"):
    """'Contoso Harbour Hotel, Week 46' -> 'contoso-harbour-hotel-week-46'."""
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", sep, s).strip(sep)


def safe_filename(s, limit=150):
    """Remove characters that Windows, OneDrive and SharePoint do not allow in file names."""
    s = re.sub(r'[\\/:*?"<>|\x00-\x1f#%]+', " ", str(s or ""))
    s = re.sub(r"\s+", " ", s).strip().strip(".")
    return s[:limit].rstrip() or "Cowork output"


_CITE_GROUP = re.compile(r"\[([^\[\]]{1,120})\]")
_CITE_ONLY = re.compile(r"^\s*S\d+(?:\s*(?:,|;|and|&|-|–|to)\s*S?\d+)*\s*$", re.I)
_CITE_ANY = re.compile(r"\[\s*S\d+(?:\s*(?:,|;|and|&|-|–|to)\s*S?\d+)*\s*\]", re.I)


def cite_ids(text, loose=False):
    """Source ids cited in text: 'Up 11% [S2, S5]' -> ['S2', 'S5']. '[S2-S4]' gives S2, S3 and S4.

    Only bracketed citations count unless loose=True, which also finds bare ids such as 'S2 sheet Rooms'."""
    out = []

    def add(x):
        if x not in out:
            out.append(x)
    t = str(text or "")
    for m in _CITE_GROUP.finditer(t):
        g = m.group(1)
        if not _CITE_ONLY.match(g):
            continue
        for a, b in re.findall(r"S(\d+)\s*(?:-|–|to)\s*S?(\d+)", g, flags=re.I):
            if int(b) >= int(a) and int(b) - int(a) < 50:
                for k in range(int(a), int(b) + 1):
                    add(f"S{k}")
        for k in re.findall(r"S(\d+)", g, flags=re.I):
            add(f"S{int(k)}")
    if loose:
        for k in re.findall(r"\bS(\d+)\b", t):
            add(f"S{int(k)}")
    return out


def strip_cites(text):
    """The text without its bracketed citations."""
    return re.sub(r"\s+([.,;:])", r"\1", re.sub(r"\s*" + _CITE_ANY.pattern, "", str(text or ""), flags=re.I)).strip()


def split_cites(text):
    """Split text into (piece, is_citation) parts so renderers can style citations."""
    t, out, pos = str(text or ""), [], 0
    for m in _CITE_ANY.finditer(t):
        if m.start() > pos:
            out.append((t[pos:m.start()], False))
        out.append((m.group(0), True))
        pos = m.end()
    if pos < len(t):
        out.append((t[pos:], False))
    return out


_ABBR = {"qty": "quantity", "amt": "amount", "desc": "description", "dept": "department", "no": "number",
         "num": "number", "nbr": "number", "yr": "year", "wk": "week", "mth": "month", "mgr": "manager",
         "acct": "account", "acc": "account", "ref": "reference", "cust": "customer", "addr": "address",
         "pct": "percent", "avg": "average", "rev": "revenue", "center": "centre", "dt": "date", "id": "id",
         "nr": "number", "cnt": "count", "tot": "total", "val": "value", "prev": "previous", "py": "prior year"}


def norm(s):
    """Lower case, accents removed, '&' as 'and', '%' as 'percent', common abbreviations expanded, single spaced."""
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode("ascii").lower()
    s = s.replace("&", " and ").replace("%", " percent ").replace("#", " number ")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return " ".join(_ABBR.get(w, w) for w in s.split())


# ============================================================================================ readers
_SKIP_NAMES = {"thumbs.db", "desktop.ini", ".ds_store", "icon\r"}
_SKIP_EXT = {".tmp", ".lnk", ".crdownload", ".part", ".partial", ".swp", ".lock"}
KINDS = {".xlsx": "Workbook", ".xlsm": "Workbook", ".xls": "Workbook", ".xlsb": "Workbook", ".ods": "Workbook",
         ".csv": "Data", ".tsv": "Data", ".json": "Data", ".xml": "Data", ".parquet": "Data",
         ".docx": "Document", ".doc": "Document", ".rtf": "Document", ".odt": "Document",
         ".md": "Text", ".txt": "Text", ".eml": "Mail", ".msg": "Mail", ".pdf": "PDF",
         ".pptx": "Presentation", ".ppt": "Presentation", ".html": "Web page", ".htm": "Web page",
         ".png": "Image", ".jpg": "Image", ".jpeg": "Image", ".gif": "Image", ".zip": "Archive",
         ".vtt": "Transcript"}


def _skip(name):
    low = name.lower()
    return (low in _SKIP_NAMES or low.startswith((".", "~$", "~")) or low == "__macosx"
            or os.path.splitext(low)[1] in _SKIP_EXT)


def _natural(s):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", s)]


def _sha1(path):
    h = hashlib.sha1()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _guess_kind(name):
    ext = os.path.splitext(name)[1].lower()
    kind = KINDS.get(ext, "Other")
    low = norm(os.path.splitext(name)[0])
    if kind in ("Document", "Text", "PDF", "Data"):
        if re.search(r"\b(teams|channel|chat)\b", low):
            return "Teams"
        if re.search(r"\b(email|emails|mail|outlook|inbox|replies|reply)\b", low):
            return "Mail"
    return kind


def _unzip(zpath, dest, depth, budget):
    """Extract a zip safely (no absolute paths, no '..', no hidden files, size and count limits)."""
    out = []
    try:
        with zipfile.ZipFile(zpath) as z:
            for info in z.infolist():
                name = info.filename.replace("\\", "/")
                parts = [p for p in name.split("/") if p]
                if (info.is_dir() or not parts or any(p == ".." or _skip(p) for p in parts)
                        or name.startswith("/") or info.flag_bits & 0x1):
                    continue
                if budget["files"] <= 0 or budget["bytes"] - info.file_size < 0:
                    break
                target = os.path.join(dest, *parts)
                os.makedirs(os.path.dirname(target), exist_ok=True)
                with z.open(info) as src, open(target, "wb") as dst:
                    shutil.copyfileobj(src, dst)
                budget["files"] -= 1
                budget["bytes"] -= info.file_size
                if target.lower().endswith(".zip") and depth < 3:
                    sub = os.path.splitext(target)[0] + "_unzipped"
                    out.extend(_unzip(target, sub, depth + 1, budget))
                else:
                    out.append(target)
    except (zipfile.BadZipFile, OSError, RuntimeError):
        pass
    return out


def discover(input_dir, work_dir=None, unzip=True):
    """Inventory every usable file under input_dir (a folder, a file or a list of them).

    Zip files are unzipped into work_dir/unzipped/ (when work_dir is given), temporary and hidden files are
    skipped, and each file gets an id S1, S2 ... in natural name order. Returns a list of dicts with id, path,
    name, rel (path relative to its root), ext, kind (Workbook, Data, Document, Mail, Teams, PDF, Text,
    Presentation, Web page, Image, Archive, Other), size, sha1, from_zip and duplicate_of (id of an identical
    file seen earlier, else None)."""
    roots = [input_dir] if isinstance(input_dir, (str, os.PathLike)) else list(input_dir or [])
    found = []   # (rel, path, from_zip)
    budget = {"files": 5000, "bytes": 500 * 1024 * 1024}
    for root in roots:
        root = os.path.abspath(str(root))
        if os.path.isfile(root):
            pairs = [(os.path.basename(root), root)]
            base = os.path.dirname(root)
        else:
            pairs, base = [], root
            for d, dirs, files in os.walk(root):
                dirs[:] = sorted(x for x in dirs if not _skip(x) and x not in ("__pycache__",))
                for f in sorted(files):
                    if not _skip(f):
                        p = os.path.join(d, f)
                        pairs.append((os.path.relpath(p, base), p))
        for rel, p in pairs:
            if p.lower().endswith(".zip") and unzip and work_dir:
                dest = os.path.join(os.path.abspath(work_dir), "unzipped", slug(os.path.splitext(rel)[0]) or "zip")
                for x in _unzip(p, dest, 1, budget):
                    found.append((os.path.relpath(x, os.path.join(os.path.abspath(work_dir), "unzipped")), x,
                                  os.path.basename(p)))
            else:
                found.append((rel, p, ""))
    found.sort(key=lambda t: (_natural(t[2]), _natural(t[0])))
    inv, seen = [], {}
    for i, (rel, p, zname) in enumerate(found, start=1):
        try:
            size, sha = os.path.getsize(p), _sha1(p)
        except OSError:
            continue
        name = os.path.basename(p)
        entry = {"id": f"S{len(inv) + 1}", "path": p, "name": name, "rel": rel.replace("\\", "/"),
                 "ext": os.path.splitext(name)[1].lower(), "kind": _guess_kind(name), "size": size, "sha1": sha,
                 "from_zip": zname, "duplicate_of": seen.get(sha)}
        seen.setdefault(sha, entry["id"])
        inv.append(entry)
    return inv


_MONTH_IX = {m.lower(): i + 1 for i, m in enumerate(MONTHS)}
_MONTH_IX.update({m[:3].lower(): i + 1 for i, m in enumerate(MONTHS)})
_MONTH_IX["sept"] = 9


def to_date(v, dayfirst=True):
    """Read a date from a cell or text. Returns datetime.date or None.

    Understands date and datetime objects, Excel serial numbers, '2026-11-09', '2026-11-09T07:00', '09/11/2026'
    (day first unless dayfirst=False or the day is clearly second), '9 November 2026', '9 Nov 26', 'Nov 9, 2026'
    and 'Monday 9 November 2026'."""
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    if isinstance(v, (int, float)):
        if 20000 <= v <= 80000:
            return dt.date(1899, 12, 30) + dt.timedelta(days=int(v))
        return None
    s = str(v).strip()
    if not s or len(s) > 60:
        return None
    s = re.sub(r"^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+", "", s, flags=re.I)

    def mk(y, m, d):
        y = int(y)
        y = y + 2000 if y < 100 else y
        try:
            return dt.date(y, int(m), int(d))
        except ValueError:
            return None
    m = re.match(r"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$", s)
    if m:
        return mk(m.group(1), m.group(2), m.group(3))
    m = re.match(r"^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[T\s].*)?$", s)
    if m:
        a, b, y = int(m.group(1)), int(m.group(2)), m.group(3)
        if a > 12 >= b:
            return mk(y, b, a)
        if b > 12 >= a:
            return mk(y, a, b)
        return mk(y, b, a) if dayfirst else mk(y, a, b)
    m = re.match(r"^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]+)\.?,?[\s-]+(\d{2}|\d{4})\b", s)
    if m:
        key = m.group(2).lower()
        mon = _MONTH_IX.get(key) or _MONTH_IX.get(key[:3])
        if mon:
            return mk(m.group(3), mon, m.group(1))
    m = re.match(r"^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b", s)
    if m and m.group(1).lower()[:3] in _MONTH_IX:
        return mk(m.group(3), _MONTH_IX[m.group(1).lower()[:3]], m.group(2))
    m = re.match(r"^(\d{4})(\d{2})(\d{2})$", s)
    if m:
        return mk(m.group(1), m.group(2), m.group(3))
    return None


_NUM_WORDS = {"k": 1e3, "thousand": 1e3, "m": 1e6, "mn": 1e6, "mm": 1e6, "million": 1e6, "bn": 1e9, "b": 1e9,
              "billion": 1e9}


def to_number(v):
    """Read a number from a cell or text. Returns float or None.

    Understands '(1,234)' as -1234, '1.2k' as 1200, '3.4m' as 3,400,000, 'US$3,400', '£1 234', '1.234,56',
    '12%' as 0.12, '1234-' as -1234, the unicode minus sign and '-' (a dash alone means zero, as in accounts).
    Blanks, 'n/a', 'TBC' and Excel errors give None."""
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return None if isinstance(v, float) and (math.isnan(v) or math.isinf(v)) else float(v)
    s = str(v).strip().replace("\u2212", "-").replace("\u2013", "-").replace("\u00a0", " ")
    if not s:
        return None
    if s in ("-", "--", "—", "–"):
        return 0.0
    low = s.lower()
    if low in ("n/a", "na", "nil", "none", "tbc", "tbd", "null", "nan", "?") or low.startswith("#"):
        return 0.0 if low == "nil" else None
    neg = False
    if s.startswith("(") and s.endswith(")"):
        neg, s = True, s[1:-1].strip()
    if s.endswith("-") and re.match(r"^[\d.,\s]+-$", s):
        neg, s = True, s[:-1]
    if s.endswith(" CR") or s.endswith(" Cr"):
        neg, s = True, s[:-3]
    s = re.sub(r"^(US\$|USD|GBP|EUR|JPY|AUD|CAD|CHF|C\$|A\$|S\$|HK\$|NZ\$|R\$|[$£€¥₹₩])\s*", "", s, flags=re.I)
    s = re.sub(r"\s*(USD|GBP|EUR|JPY|AUD|CAD|CHF|[$£€¥₹])$", "", s, flags=re.I)
    pct = s.endswith("%")
    if pct:
        s = s[:-1].strip()
    mult = 1.0
    m = re.match(r"^([+-]?[\d.,\s']+?)\s*(k|thousand|m|mn|mm|million|bn|b|billion)\.?$", s, flags=re.I)
    if m:
        s, mult = m.group(1), _NUM_WORDS[m.group(2).lower()]
    if s.startswith("(") and s.endswith(")"):
        neg, s = not neg, s[1:-1]
    s = s.replace(" ", "").replace("'", "")
    if re.match(r"^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$", s):            # 1.234.567,89
        s = s.replace(".", "").replace(",", ".")
    elif re.match(r"^[+-]?\d+,\d{1,2}$", s):                          # 12,5 (decimal comma)
        s = s.replace(",", ".")
    else:
        s = s.replace(",", "")
    try:
        n = float(s) * mult
    except ValueError:
        return None
    if pct:
        n /= 100.0
    return -n if neg else n


def find_column(header, *aliases):
    """Find the header name that best matches any alias. Returns the original header text or None.

    header is a list of names (or a table from read_tables). Matching is normalised (case, punctuation, accents,
    '&', '%', common abbreviations such as 'qty' and 'dept'): an exact match first, then a header that contains
    the alias as whole words (the tightest one), then close spellings. Aliases are tried in the order given."""
    if isinstance(header, dict):
        header = header.get("header") or []
    cands = [(h, norm(h)) for h in (header or []) if str(h or "").strip()]
    if not cands:
        return None
    nal = [norm(a) for a in aliases if str(a or "").strip()]
    for na in nal:
        for h, nh in cands:
            if nh == na:
                return h
    for na in nal:
        best = None
        for h, nh in cands:
            if re.search(r"(^| )" + re.escape(na) + r"( |$)", nh):
                score = len(nh) - len(na)
                if best is None or score < best[0]:
                    best = (score, h)
        if best:
            return best[1]
    import difflib
    for na in nal:
        best = None
        ta = set(na.split())
        for h, nh in cands:
            th = set(nh.split())
            jac = len(ta & th) / max(1, len(ta | th))
            ratio = difflib.SequenceMatcher(None, na, nh).ratio()
            score = max(jac, ratio)
            if (jac >= 0.6 or ratio >= 0.86) and (best is None or score > best[0]):
                best = (score, h)
        if best:
            return best[1]
    return None


def _cell_value(v):
    """Normalise a raw cell: strip text, dates to ISO text, whole floats to int."""
    if isinstance(v, str):
        v = v.replace("\u00a0", " ").strip()
        return v if v else None
    if isinstance(v, dt.datetime):
        return v.date().isoformat() if (v.hour, v.minute, v.second) == (0, 0, 0) else v.strftime("%Y-%m-%d %H:%M")
    if isinstance(v, dt.date):
        return v.isoformat()
    if isinstance(v, dt.time):
        return v.strftime("%H:%M")
    if isinstance(v, float) and v.is_integer() and abs(v) < 1e15:
        return int(v)
    return v


def _is_texty(v):
    return isinstance(v, str) and to_number(v) is None and to_date(v) is None


def _split_tables(grid, sheet, source):
    """Find the tables in a sheet: title lines, a header row, data rows. Several stacked tables are split."""
    rows = [(i + 1, list(r)) for i, r in enumerate(grid)]
    info = []
    for n, r in rows:
        ne = [v for v in r if v is not None]
        info.append((n, r, len(ne), sum(1 for v in ne if _is_texty(v))))
    width = max([c for _, _, c, _ in info[:80]] or [0])
    tables, i = [], 0

    def is_header(k):
        n, r, c, t = info[k]
        return c >= max(2, math.ceil(0.5 * width)) and t >= 0.75 * c and c >= 2

    while i < len(info):
        start = i
        while i < len(info) and not is_header(i) and (i - start) < 40:
            i += 1
        if i >= len(info) or not is_header(i):
            i = start
            while i < len(info) and info[i][2] == 0:
                i += 1
            if i >= len(info):
                break
        else:
            # a title line that a comma split into cells can look like a header: prefer a fuller header row a few
            # rows lower, as long as no data row comes first
            k = i + 1
            while k < len(info) and k <= i + 8:
                c_, t_ = info[k][2], info[k][3]
                if c_ and not is_header(k) and t_ < c_:
                    break
                if is_header(k) and c_ > info[i][2]:
                    i = k
                k += 1
        titles = [" ".join(str(v) for v in info[k][1] if v is not None) for k in range(start, i) if info[k][2]]
        hn, hr = info[i][0], info[i][1]
        cols = [j for j, v in enumerate(hr) if v is not None]
        data, nums, j = [], [], i + 1
        last_blank = False
        while j < len(info):
            n, r, c, t = info[j]
            if c == 0:
                last_blank = True
                j += 1
                continue
            if last_blank and (is_header(j) or (c == 1 and t == 1 and j + 1 < len(info) and
                                                 any(is_header(k) for k in range(j + 1, min(j + 4, len(info)))))):
                break
            last_blank = False
            data.append(r)
            nums.append(n)
            j += 1
        lo = min(cols + [k for r in data for k, v in enumerate(r) if v is not None] or [0])
        hi = max(cols + [k for r in data for k, v in enumerate(r) if v is not None] or [0])
        header, used = [], {}
        for k in range(lo, hi + 1):
            h = hr[k] if k < len(hr) else None
            h = str(h).strip() if h is not None else f"Column {k - lo + 1}"
            if h in used:
                used[h] += 1
                h = f"{h} ({used[h]})"
            else:
                used[h] = 1
            header.append(h)
        recs, notes = [], []
        for n, r in zip(nums, data):
            vals = [r[k] if k < len(r) else None for k in range(lo, hi + 1)]
            ne = [v for v in vals if v is not None]
            if len(ne) == 1 and isinstance(ne[0], str) and len(ne[0]) > 30 and n > (nums[-1] if nums else 0) - 3 \
                    and re.match(r"^(source|note|notes|extracted|prepared|generated|\*)", ne[0], re.I):
                notes.append(ne[0])
                continue
            rec = {header[k]: vals[k] for k in range(len(header))}
            rec["_row"] = n
            recs.append(rec)
        tables.append({"source": source, "sheet": sheet, "title": titles, "header": header, "header_row": hn,
                       "rows": recs, "row_numbers": [r["_row"] for r in recs], "notes": notes,
                       "first_column": lo + 1})
        i = j
    out = []
    for t in tables:      # a note line under a table (split into cells by commas) is a note, not a new table
        line = ", ".join(str(h) for h in t["header"] if not re.match(r"^Column \d+$", str(h)))
        if not t["rows"] and out and re.match(r"^(source|sources|note|notes|extracted|prepared|generated|printed|"
                                               r"run on|\*)", line, re.I):
            out[-1]["notes"].append(line)
            continue
        out.append(t)
    return out


def read_tables(path, sheets=None, max_rows=200000):
    """Read every table in a .xlsx, .xlsm, .csv or .tsv file. Returns a list (empty when nothing is readable).

    Each table: source (file name), path, sheet, hidden, title (text lines above the header), header (unique
    names), header_row and row_numbers (Excel row numbers, for citations such as 'S2 sheet Rooms row 14'),
    rows (dicts keyed by header, each with '_row'), notes (source lines below the table) and warnings (for
    example formulas saved without values). The header row is found even when title rows sit above it, and
    stacked tables separated by a blank row and a new header are returned separately."""
    ext = os.path.splitext(str(path))[1].lower()
    name = os.path.basename(str(path))
    out = []
    try:
        if ext in (".csv", ".tsv", ".txt"):
            raw = open(path, "rb").read()
            text = None
            for enc in ("utf-8-sig", "cp1252", "latin-1"):
                try:
                    text = raw.decode(enc)
                    break
                except UnicodeDecodeError:
                    continue
            sample = text[:20000]
            try:
                dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
            except csv.Error:
                dialect = csv.excel_tab if ext == ".tsv" else csv.excel
            grid = []
            for k, r in enumerate(csv.reader(io.StringIO(text), dialect)):
                if k >= max_rows:
                    break
                grid.append([_cell_value(_coerce_csv(x)) for x in r])
            out = _split_tables(grid, os.path.splitext(name)[0], name)
        elif ext in (".xlsx", ".xlsm"):
            import openpyxl
            big = os.path.getsize(path) > 8 * 1024 * 1024
            wb = openpyxl.load_workbook(path, data_only=True, read_only=big)
            wf = None
            for ws in wb.worksheets:
                if sheets and ws.title not in sheets:
                    continue
                grid = []
                for k, r in enumerate(ws.iter_rows(values_only=True)):
                    if k >= max_rows:
                        break
                    grid.append([_cell_value(v) for v in r])
                while grid and not any(v is not None for v in grid[-1]):
                    grid.pop()
                tabs = _split_tables(grid, ws.title, name)
                hidden = getattr(ws, "sheet_state", "visible") != "visible"
                for t in tabs:
                    t["hidden"] = hidden
                    t["warnings"] = []
                    blanks = [(r["_row"], h) for r in t["rows"] for h in t["header"] if r.get(h) is None]
                    if blanks and not big:
                        if wf is None:
                            wf = openpyxl.load_workbook(path, data_only=False)
                        wsf, missing = wf[ws.title], 0
                        cix = {h: t["first_column"] + k for k, h in enumerate(t["header"])}
                        for rn, h in blanks[:5000]:
                            fv = wsf.cell(row=rn, column=cix[h]).value
                            if isinstance(fv, str) and fv.startswith("="):
                                missing += 1
                        if missing:
                            t["warnings"].append(f"{missing} formula cells were saved without values and read as "
                                                 f"blank. Open and save the file in Excel, or recalculate them.")
                out.extend(tabs)
        for t in out:
            t["path"] = str(path)
            t.setdefault("hidden", False)
            t.setdefault("warnings", [])
            t["n_rows"] = len(t["rows"])
    except Exception:  # noqa: BLE001 - a messy file must never stop the run
        return []
    return out


def _coerce_csv(x):
    s = x.strip()
    if s == "":
        return None
    n = to_number(s) if re.match(r"^[\s(+\-$£€¥]*\d", s) and not re.search(r"[a-zA-Z]{3,}", s) else None
    if n is not None and not to_date(s) and not re.match(r"^0\d+$", s):
        return n
    return s


class _HTMLText(HTMLParser):
    BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "table", "section", "article",
             "blockquote", "pre", "ul", "ol", "hr", "td", "th"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head"):
            self.skip += 1
        elif tag in self.BLOCK:
            self.parts.append("\n\n" if tag in ("p", "div", "li", "tr", "h1", "h2", "h3", "h4") else "\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head") and self.skip:
            self.skip -= 1
        elif tag in ("td", "th"):
            self.parts.append(" | ")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def _html_to_text(s):
    p = _HTMLText()
    try:
        p.feed(s)
        p.close()
    except Exception:  # noqa: BLE001
        pass
    t = "".join(p.parts)
    t = re.sub(r"[ \t\r\f\v]+", " ", t)
    return re.sub(r"\n\s*\n\s*(\n\s*)+", "\n\n", t).strip()


def _paras_from_text(text, page=None):
    out = []
    for block in re.split(r"\n\s*\n", text or ""):
        lines = [ln.rstrip() for ln in block.strip("\n").split("\n")]
        if not any(x.strip() for x in lines):
            continue
        if all(re.match(r"^\s*([-*•]|\d+[.)])\s+", ln) for ln in lines if ln.strip()):
            for ln in lines:
                if ln.strip():
                    out.append({"text": re.sub(r"^\s*([-*•]|\d+[.)])\s+", "", ln).strip(), "level": 0,
                                "style": "List", "page": page})
            continue
        m = re.match(r"^(#{1,6})\s+(.*)$", lines[0].strip())
        if m and len(lines) == 1:
            out.append({"text": m.group(2).strip(), "level": len(m.group(1)), "style": "Heading", "page": page})
            continue
        out.append({"text": re.sub(r"\s+", " ", " ".join(x.strip() for x in lines)).strip(), "level": 0,
                    "style": "Normal", "page": page})
    return out


def read_text(path):
    """Read the text of a .docx, .md, .txt, .eml, .pdf, .pptx or .html file.

    Returns a dict: path, name, kind, title, paragraphs (index from 1, text, level 0 for body text or 1 to 6 for
    headings, style, page or slide when known), tables (index, header, rows as lists, records as dicts),
    headers (mail: from, to, cc, date, subject), attachments, text (all text) and error (None when read, else
    a plain reason such as 'unreadable: no PDF text tool is available'). It never raises."""
    ext = os.path.splitext(str(path))[1].lower()
    res = {"path": str(path), "name": os.path.basename(str(path)), "kind": _guess_kind(os.path.basename(str(path))),
           "title": "", "paragraphs": [], "tables": [], "headers": {}, "attachments": [], "text": "", "error": None}
    paras, tables = [], []
    try:
        if ext == ".docx":
            import docx
            from docx.table import Table
            from docx.text.paragraph import Paragraph
            d = docx.Document(path)
            for child in d.element.body.iterchildren():
                tag = child.tag.rsplit("}", 1)[-1]
                if tag == "p":
                    p = Paragraph(child, d)
                    t = p.text.strip()
                    if not t:
                        continue
                    try:
                        st = p.style.name if p.style is not None else "Normal"
                    except Exception:  # noqa: BLE001 - an unknown style must not stop the read
                        st = "Normal"
                    m = re.match(r"Heading (\d)", st)
                    level = int(m.group(1)) if m else (1 if st == "Title" else 0)
                    paras.append({"text": t, "level": level, "style": st, "page": None})
                    if st == "Title" and not res["title"]:
                        res["title"] = t
                elif tag == "tbl":
                    tb = Table(child, d)
                    rows = []
                    for r in tb.rows:
                        cells, prev = [], None
                        for c in r.cells:
                            if c._tc is prev:
                                continue
                            prev = c._tc
                            cells.append(c.text.strip())
                        rows.append(cells)
                    tables.append(rows)
        elif ext in (".md", ".txt", ".markdown", ".vtt"):
            raw = open(path, "rb").read()
            text = raw.decode("utf-8-sig", errors="replace")
            body, cur = [], []
            for ln in text.splitlines():
                if ln.strip().startswith("|") and ln.strip().endswith("|"):
                    cells = [c.strip() for c in ln.strip().strip("|").split("|")]
                    if all(re.match(r"^:?-{2,}:?$", c) for c in cells if c):
                        continue
                    cur.append(cells)
                    continue
                if cur:
                    tables.append(cur)
                    cur = []
                    body.append("")
                body.append(ln)
            if cur:
                tables.append(cur)
            paras = _paras_from_text("\n".join(body))
        elif ext == ".eml":
            with open(path, "rb") as fh:
                msg = email.message_from_binary_file(fh, policy=email.policy.default)
            for k in ("From", "To", "Cc", "Date", "Subject"):
                if msg[k]:
                    res["headers"][k.lower()] = str(msg[k])
            try:
                d = email.utils.parsedate_to_datetime(str(msg["Date"])) if msg["Date"] else None
                if d:
                    res["headers"]["date_iso"] = d.isoformat()
            except (TypeError, ValueError):
                pass
            res["title"] = res["headers"].get("subject", "")
            texts = []
            body = None
            try:
                body = msg.get_body(preferencelist=("plain", "html"))
            except Exception:  # noqa: BLE001
                body = None
            parts = [body] if body is not None else [p for p in msg.walk() if p.get_content_maintype() == "text"]
            for part in parts:
                try:
                    c = part.get_content()
                except Exception:  # noqa: BLE001
                    c = (part.get_payload(decode=True) or b"").decode("utf-8", "replace")
                texts.append(_html_to_text(c) if part.get_content_subtype() == "html" else c)
            for part in msg.walk():
                fn = part.get_filename()
                if fn:
                    res["attachments"].append(fn)
            paras = _paras_from_text("\n\n".join(texts))
        elif ext == ".pdf":
            pages = None
            exe = shutil.which("pdftotext")
            if exe:
                try:
                    r = subprocess.run([exe, "-enc", "UTF-8", str(path), "-"], capture_output=True, timeout=120)
                    if r.returncode == 0:
                        pages = r.stdout.decode("utf-8", "replace").split("\f")
                except (OSError, subprocess.SubprocessError):
                    pages = None
            if pages is None:
                try:
                    import pypdf
                    pages = [(p.extract_text() or "") for p in pypdf.PdfReader(str(path)).pages]
                except ImportError:
                    res["error"] = "unreadable: no PDF text tool is available (pdftotext or pypdf)"
                except Exception as exc:  # noqa: BLE001
                    res["error"] = f"unreadable: the PDF could not be opened ({type(exc).__name__})"
            for k, pg in enumerate(pages or [], start=1):
                paras.extend(_paras_from_text(pg, page=k))
            if pages is not None and not paras:
                res["error"] = "unreadable: the PDF has no text layer (it may be a scanned image)"
        elif ext == ".pptx":
            import pptx
            prs = pptx.Presentation(path)
            for k, slide in enumerate(prs.slides, start=1):
                for shp in slide.shapes:
                    if getattr(shp, "has_text_frame", False) and shp.has_text_frame:
                        for p in shp.text_frame.paragraphs:
                            t = "".join(r.text for r in p.runs).strip()
                            if t:
                                paras.append({"text": t, "level": 0, "style": "Slide", "page": k})
                    if getattr(shp, "has_table", False) and shp.has_table:
                        tables.append([[c.text.strip() for c in r.cells] for r in shp.table.rows])
        elif ext in (".html", ".htm"):
            raw = open(path, "rb").read().decode("utf-8", "replace")
            m = re.search(r"<title[^>]*>(.*?)</title>", raw, re.I | re.S)
            res["title"] = _html.unescape(m.group(1).strip()) if m else ""
            paras = _paras_from_text(_html_to_text(raw))
        elif ext == ".json":
            raw = open(path, "rb").read().decode("utf-8-sig", "replace")
            paras = _paras_from_text(raw[:200000])
        elif ext == ".msg":
            res["error"] = "unreadable: Outlook .msg files cannot be read here. Save the message as .eml or PDF."
        elif ext in (".doc", ".xls", ".ppt", ".rtf", ".odt"):
            res["error"] = f"unreadable: {ext} is an older format. Save it as .docx, .xlsx or .pptx and try again."
        elif ext in (".xlsx", ".xlsm", ".csv", ".tsv"):
            for t in read_tables(path):
                tables.append([t["header"]] + [[r.get(h) for h in t["header"]] for r in t["rows"]])
        else:
            res["error"] = f"unreadable: {ext or 'this file type'} is not a supported file type"
    except Exception as exc:  # noqa: BLE001 - a messy file must never stop the run
        res["error"] = f"unreadable: {type(exc).__name__}: {str(exc)[:160]}"
    for k, p in enumerate(paras, start=1):
        p["index"] = k
    res["paragraphs"] = paras
    for k, rows in enumerate(tables, start=1):
        rows = [[("" if c is None else str(c)) for c in r] for r in rows if any(str(c or "").strip() for c in r)]
        head = rows[0] if rows else []
        recs = [dict(zip(head, r)) for r in rows[1:]] if head else []
        res["tables"].append({"index": k, "header": head, "rows": rows, "records": recs})
    if not res["title"]:
        res["title"] = next((p["text"] for p in paras if p["level"]), paras[0]["text"][:120] if paras else "")
    res["text"] = "\n\n".join(p["text"] for p in paras)
    if tables:
        res["text"] += "\n\n" + "\n".join(" | ".join(r) for t in res["tables"] for r in t["rows"])
    return res


def read_any(path):
    """Read any supported file: tables for workbooks and CSV files, text for everything else (see read_text).
    Returns {'path', 'name', 'kind', 'tables', 'text', 'error'}."""
    ext = os.path.splitext(str(path))[1].lower()
    if ext in (".xlsx", ".xlsm", ".csv", ".tsv"):
        tabs = read_tables(path)
        return {"path": str(path), "name": os.path.basename(str(path)), "kind": _guess_kind(str(path)),
                "tables": tabs, "text": None,
                "error": None if tabs else "unreadable: no table could be read from this file"}
    t = read_text(path)
    return {"path": t["path"], "name": t["name"], "kind": t["kind"], "tables": t["tables"], "text": t,
            "error": t["error"]}


# ============================================================================================ narrative checks
_NUM_RE = re.compile(r"(?<![\w.\-/])[-+(]?(?:US\$|\$|£|€)?\d[\d,]*(?:\.\d+)?\)?(?:%|k|m|bn|K|M)?(?![\w/])")
_DATE_TEXT = re.compile(r"\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:"
                        + "|".join(m[:3] for m in MONTHS) + r")[a-z]*\.?(?:\s+\d{4})?\b|\b(?:"
                        + "|".join(MONTHS) + r")\s+\d{4}\b", re.I)


def numbers_in(text):
    """Every number written in a text, as floats in the units written ('12%' gives 12.0, 'US$1,850' gives 1850).
    Citations such as [S12], dates and week or row numbers written as 'week 46' are ignored."""
    t = _CITE_ANY.sub(" ", str(text or ""))
    t = re.sub(r"\b\d{4}-\d{2}-\d{2}\b", " ", t)
    t = _DATE_TEXT.sub(" ", t)
    t = re.sub(r"\b(week|wk|row|rows|paragraph|para|page|line|sheet|S|step|section|room|floor|level|q)\s*\d+\b",
               " ", t, flags=re.I)
    out = []
    for m in _NUM_RE.finditer(t):
        s = m.group(0)
        if re.fullmatch(r"(19|20)\d\d", s.strip("()+-")):
            continue
        n = to_number(s.replace("%", "")) if s.endswith("%") else to_number(s)
        if n is not None:
            out.append(n)
    return out


_PROMISE = re.compile(r"\b(I|we|Cowork) (have |has )?(sent|emailed|posted|published|submitted|approved|changed|"
                      r"deleted|updated the source)\b|\b(guarantee[sd]?|promise[sd]?|will definitely)\b", re.I)
_CONTRACTION = re.compile(r"\b\w+(n't|'re|'ve|'ll|'d|'m)\b|\b(it's|that's|there's|here's|what's|let's|who's)\b",
                          re.I)


def check_text(text, allowed_numbers=(), source_ids=(), tolerance=0.006, where="text"):
    """Check one narrative text: citations exist, every number appears in allowed_numbers (within tolerance,
    relative), nothing is promised or claimed as sent, and there are no contractions or semicolons.
    Returns a list of problems (empty means fine). Use it in a scenario's check step."""
    probs = []
    ids = {str(s).upper() for s in source_ids}
    for c in cite_ids(text):
        if ids and c.upper() not in ids:
            probs.append(f"{where}: cites {c}, which is not a source")
    allowed = [abs(float(x)) for x in allowed_numbers if _num(x) is not None]
    if allowed_numbers is not None and len(allowed) > 0:
        for n in numbers_in(text):
            a = abs(n)
            if a in (0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100):
                continue
            if not any(abs(a - b) <= max(tolerance * max(a, b), 0.5 if a >= 10 else 0.005) or
                       abs(a - b * 100) <= max(tolerance * a, 0.05) or abs(a * 1000 - b) <= tolerance * b
                       for b in allowed):
                probs.append(f"{where}: the number {fmt_num(n)} is not in the evidence")
    if _PROMISE.search(str(text or "")):
        probs.append(f"{where}: says something was sent, approved or promised")
    if _CONTRACTION.search(str(text or "")):
        probs.append(f"{where}: uses a contraction ({_CONTRACTION.search(str(text)).group(0)})")
    if ";" in str(text or ""):
        probs.append(f"{where}: uses a semicolon")
    return probs


# ============================================================================================ the PACK MODEL
COL_TYPES = ("text", "int", "number", "money", "pct", "date", "status", "cite", "bool", "link")
CHART_TYPES = ("bar", "column", "stacked_bar", "stacked_column", "doughnut", "line", "waterfall")
CHECK_RESULTS = ("Pass", "Warning", "Fail", "Info")
DEFAULT_WIDTH = {"text": 30, "int": 9, "number": 11, "money": 12, "pct": 9, "date": 12, "status": 16, "cite": 11,
                 "bool": 8, "link": 28}
_RESULT_ALIASES = {"pass": "Pass", "passed": "Pass", "ok": "Pass", "fail": "Fail", "failed": "Fail",
                   "warning": "Warning", "warn": "Warning", "info": "Info", "information": "Info"}
_UNIT_ALIASES = {"": "", "k": "k", "000": "k", "000s": "k", "thousand": "k", "thousands": "k", "m": "m",
                 "mn": "m", "million": "m", "millions": "m", "bn": "bn", "billion": "bn", "billions": "bn"}
DEFAULT_STEPS = ["Reads every source", "Reconciles and checks", "Drafts with sources", "Lists open questions"]
OUTPUT_KINDS = ("answer", "message", "document", "deck", "workbook")
MESSAGE_CHANNELS = ("email", "teams")
NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"]


def _s(v):
    """Plain text from any value (None gives '')."""
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def _lower_first(s):
    """'Weekly property review' -> 'weekly property review' but 'QBR pack' and 'P&L pack' stay as they are."""
    s = _s(s)
    if len(s) > 1 and s[0].isupper() and (s[1].islower() or s[1] == " "):
        w = s.split(" ", 1)[0]
        if not (len(w) > 1 and w[1:].islower() and w.lower() in ("contoso", "fabrikam", "microsoft")):
            return s[0].lower() + s[1:]
    return s


def _role_phrase(s):
    """'General manager' -> 'the general manager', 'Isaac Fielder' stays, 'CFO' -> 'the CFO', 'You' -> 'you'."""
    s = _s(s)
    if not s:
        return "the reviewer"
    if s.lower() in ("you", "the user"):
        return "you"
    if s.lower().startswith("the ") or "," in s:
        return s if not s.startswith("The ") else "t" + s[1:]
    words = s.split()
    if len(words) >= 2 and all(w[:1].isupper() for w in words[:2]) and words[1][1:].islower():
        return s
    if words[0].isupper() and len(words[0]) > 1:
        return "the " + s
    return "the " + s[0].lower() + s[1:]


def _does(who, third, plain):
    """The decider with the verb in agreement: 'the Finance Director approves' or 'you approve'."""
    return f"{who} {plain if who.lower() == 'you' else third}"


def _count_word(n):
    """3 -> 'Three', 12 -> '12' (the start of a sentence)."""
    return NUMBER_WORDS[n] if 0 <= n < len(NUMBER_WORDS) else str(n)


def _paras(v):
    """Paragraphs from a list, or from one text split at its blank lines."""
    if isinstance(v, str):
        v = re.split(r"\n\s*\n", v)
    return [_s(p) for p in _as_list(v) if _s(p)]


def _cap(s):
    s = _s(s)
    return s[:1].upper() + s[1:] if s else s


def _as_list(v):
    if v is None or v == "":
        return []
    if isinstance(v, (list, tuple)):
        return list(v)
    return [v]


def _ids(v):
    """Source ids from a list, 'S1, S3' or '[S1]'."""
    out = []
    for x in _as_list(v):
        for k in re.findall(r"S\d+", str(x), flags=re.I):
            k = "S" + k[1:]
            if k not in out:
                out.append(k)
    return out


def _hex(c, default):
    c = _s(c)
    return c if re.fullmatch(r"#[0-9A-Fa-f]{6}", c) else default


def _norm_cols(cols, rows):
    """Columns with every key filled in. Infers columns from the first row when none are given."""
    if not cols and rows:
        cols = []
        for k, v in (rows[0] or {}).items():
            if str(k).startswith("_"):
                continue
            t = "number" if isinstance(v, (int, float)) and not isinstance(v, bool) else "text"
            if re.search(r"status|result", str(k), re.I):
                t = "status"
            cols.append({"key": k, "label": _cap(str(k).replace("_", " ")), "type": t})
    out, seen = [], set()
    for c in cols or []:
        if isinstance(c, str):
            c = {"key": c}
        c = dict(c)
        key = _s(c.get("key")) or f"col{len(out) + 1}"
        while key in seen:
            key += "_"
        seen.add(key)
        c["key"] = key
        c["label"] = _s(c.get("label")) or _cap(key.replace("_", " "))
        t = _s(c.get("type")).lower() or "text"
        c["type"] = t if t in COL_TYPES else "text"
        w = _num(c.get("width"))
        c["width"] = max(4.0, min(80.0, w)) if w else DEFAULT_WIDTH[c["type"]]
        f = c.get("formula")
        c["expr"] = f if isinstance(f, str) and "{" in f else (_s(c.get("expr")) or None if f is True else None)
        c["better"] = _s(c.get("better")).lower() or None
        c["decimals"] = int(c["decimals"]) if _num(c.get("decimals")) is not None else None
        out.append(c)
    return out


def _norm_chart(ch, i):
    ch = dict(ch or {})
    ch["id"] = _s(ch.get("id")) or ("main" if i == 0 else f"chart{i + 1}")
    t = _s(ch.get("type")).lower().replace(" ", "_").replace("-", "_") or "column"
    t = {"stacked": "stacked_column", "pie": "doughnut", "donut": "doughnut", "hbar": "bar",
         "bar_stacked": "stacked_bar", "column_stacked": "stacked_column"}.get(t, t)
    ch["type"] = t if t in CHART_TYPES else "column"
    ch["title"] = _s(ch.get("title"))
    ch["unit"] = _s(ch.get("unit"))
    ch["categories"] = [_s(c) for c in _as_list(ch.get("categories"))]
    series = []
    for k, sr in enumerate(_as_list(ch.get("series"))):
        if isinstance(sr, (list, tuple)):
            sr = {"name": f"Series {k + 1}", "values": list(sr)}
        sr = dict(sr or {})
        vals = [_num(v) for v in _as_list(sr.get("values"))]
        n = len(ch["categories"])
        vals = (vals + [None] * n)[:n] if n else vals
        series.append({"name": _s(sr.get("name")) or f"Series {k + 1}", "values": vals,
                       "color": _hex(sr.get("color"), "")})
    ch["series"] = series
    fmt = _s(ch.get("format")).lower()
    if not fmt:
        fmt = "pct" if ch["unit"] in ("%", "percent", "per cent") else "number"
    ch["format"] = fmt if fmt in ("number", "money", "pct", "int") else "number"
    ch["note"] = _s(ch.get("note"))
    ch["x_title"] = _s(ch.get("x_title"))
    ch["y_title"] = _s(ch.get("y_title")) or ch["unit"]
    ch["increase_is_good"] = ch.get("increase_is_good", True) is not False
    tot = ch.get("totals")
    n = len(ch["categories"])
    ch["totals"] = sorted({int(x) % n for x in _as_list(tot) if _num(x) is not None}) if (tot and n) else (
        [0, n - 1] if n >= 3 else ([0] if n else []))
    return ch


def _luminance(c):
    """Relative luminance of a #RRGGBB colour (WCAG)."""
    c = _hex(c, "#000000").lstrip("#")
    ch = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in ch]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def _readable(accent):
    """The accent, darkened until white text on it has a contrast of at least 4.5 to 1 (titles sit on it)."""
    c = accent
    for _ in range(12):
        if 1.05 / (_luminance(c) + 0.05) >= 4.5:
            return c
        c = _mix(c, "#000000", 0.12)
    return c


def _tone_like(c):
    """True when a colour is close in hue to the good green or the bad red, so it would read as one of them."""
    import colorsys
    c = _hex(c, "#000000").lstrip("#")
    h, l, sat = colorsys.rgb_to_hls(*(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)))
    deg = h * 360
    return sat > 0.3 and 0.15 < l < 0.85 and (deg < 20 or deg > 335 or 85 < deg < 160)


def _brand(accent, palette=()):
    """Charts and tints in the brand's colours: the accent leads, then the palette, then the kit's own colours.
    The default accent keeps every colour of version 1.1."""
    global ACCENT, PAIR, PALETTE, TILE, TILE_EDGE, SOFT, TOTAL
    if accent.upper() == _BASE["ACCENT"].upper() and not palette:
        ACCENT, PAIR, PALETTE = _BASE["ACCENT"], list(_BASE["PAIR"]), list(_BASE["PALETTE"])
        TILE, TILE_EDGE, SOFT, TOTAL = _BASE["TILE"], _BASE["TILE_EDGE"], _BASE["SOFT"], _BASE["ACCENT"]
        return
    ACCENT = accent
    PAIR = [_mix(accent, "#FFFFFF", 0.55), accent]
    seen, pal = set(), []
    for c in [accent] + list(palette) + _BASE["PALETTE"][1:]:
        k = c.upper()
        if k not in seen and _luminance(c) < 0.75:
            seen.add(k)
            pal.append(c)
    PALETTE = pal[:8]
    # A brand red or green would read as a decrease or an increase: totals then take the first colour that does not.
    TOTAL = next((c for c in PALETTE if not _tone_like(c)), HEAD)
    TILE, TILE_EDGE, SOFT = _mix(accent, "#FFFFFF", 0.92), _mix(accent, "#FFFFFF", 0.78), _mix(accent, "#FFFFFF", 0.95)


def _prep(model):
    """Return a normalised deep copy of a PACK MODEL with every optional key filled in."""
    if isinstance(model, dict) and model.get("_prepared"):
        return model
    m = copy.deepcopy(model) if isinstance(model, dict) else {}
    meta = m.get("meta") if isinstance(m.get("meta"), dict) else {}
    m["meta"] = meta
    meta["company"] = _s(meta.get("company")) or "Contoso"
    meta["work"] = _s(meta.get("work")) or _s(meta.get("pack_title")) or "Cowork pack"
    meta["pack_title"] = _s(meta.get("pack_title")) or meta["work"]
    meta["pack_lower"] = _s(meta.get("pack_title_lower")) or _lower_first(meta["pack_title"])
    meta["scenario_title"] = _s(meta.get("scenario_title")) or f"Help me with the {_lower_first(meta['work'])}"
    meta["period"] = _s(meta.get("period"))
    d = to_date(meta.get("as_of"))
    meta["as_of_date"] = d or dt.date.today()
    meta["as_of"] = meta["as_of_date"].isoformat()
    meta["run_date"] = nice_date(meta["as_of_date"])
    meta["currency"] = (_s(meta.get("currency")) or "USD").upper()
    meta["unit"] = _UNIT_ALIASES.get(_s(meta.get("unit")).lower(), "")
    cw = CURRENCY_WORDS.get(meta["currency"], meta["currency"])
    meta["unit_label"] = _s(meta.get("unit_label")) or (cw + (", " + UNIT_WORDS[meta["unit"]] if meta["unit"] else ""))
    meta["decider"] = _s(meta.get("decider")) or "Reviewer"
    meta["decider_phrase"] = _role_phrase(meta["decider"])
    for k in ("skill", "industry", "persona", "function", "preparer", "reviewer", "source_choice", "basis"):
        meta[k] = _s(meta.get(k))
    meta["status"] = _s(meta.get("status")) or "Draft for review"
    steps = [_s(x) for x in _as_list(meta.get("steps")) if _s(x)] or list(DEFAULT_STEPS)
    meta["steps"] = steps
    for k in ("step_results", "step_details"):
        meta[k] = ([_s(x) for x in _as_list(meta.get(k))] + [""] * len(steps))[:len(steps)]
    meta["people_steps"] = [_s(x) for x in _as_list(meta.get("people_steps")) if _s(x)] or [
        "You choose the information Cowork uses",
        f"{_cap(_does(meta['decider_phrase'], 'reviews and approves', 'review and approve'))} the {meta['pack_lower']}"]
    kpi = meta.get("kpi") if isinstance(meta.get("kpi"), dict) else {}
    meta["kpi"] = kpi
    meta["accent"] = _readable(_hex(meta.get("accent"), _BASE["ACCENT"]))
    meta["palette"] = [c for c in (_hex(x, "") for x in _as_list(meta.get("palette"))) if c]
    _brand(meta["accent"], meta["palette"])
    meta["status_tones"] = {str(k): str(v) for k, v in (meta.get("status_tones") or {}).items()}
    stem = _s(meta.get("file_stem")) or " - ".join(x for x in (meta["company"], meta["pack_title"], meta["period"]) if x)
    meta["file_stem"] = safe_filename(stem, 110)
    meta["what_this_is"] = _s(meta.get("what_this_is"))

    m["headline"] = _s(m.get("headline"))
    m["summary"] = [_s(x) for x in _as_list(m.get("summary")) if _s(x)]
    kp = []
    for t in _as_list(m.get("kpis")):
        t = dict(t or {})
        v, typ = t.get("value"), _s(t.get("type")).lower()
        if _num(v) is not None and not isinstance(v, str):
            v = (fmt_money(v, meta["unit"], currency=meta["currency"]) if typ == "money" else fmt_pct(v)
                 if typ == "pct" else fmt_num(v))
        tone = _s(t.get("tone")).lower()
        kp.append({"label": _s(t.get("label")), "value": _s(v), "note": _s(t.get("note")),
                   "tone": tone if tone in TONES else "neutral"})
    m["kpis"] = kp
    src = []
    for k, x in enumerate(_as_list(m.get("sources")), start=1):
        x = dict(x or {})
        sid = _s(x.get("id")) or f"S{k}"
        used = x.get("used", True)
        used = not (used is False or _s(used).lower() in ("false", "no", "0", "set aside"))
        src.append({"id": sid, "title": _s(x.get("title")) or _s(x.get("file")) or sid, "file": _s(x.get("file")),
                    "stands_for": _s(x.get("stands_for")), "kind": _s(x.get("kind")) or "Document", "used": used,
                    "note": _s(x.get("note"))})
    m["sources"] = src
    chk = []
    for k, c in enumerate(_as_list(m.get("checks")), start=1):
        c = dict(c or {})
        r = _s(c.get("result"))
        chk.append({"id": _s(c.get("id")) or f"C{k}", "name": _s(c.get("name")), "detail": _s(c.get("detail")),
                    "result": _RESULT_ALIASES.get(r.lower(), r or "Info"), "sources": _ids(c.get("sources"))})
    m["checks"] = chk
    reg = dict(m.get("register") or {})
    reg["rows"] = [dict(r) for r in _as_list(reg.get("rows")) if isinstance(r, dict)]
    reg["columns"] = _norm_cols(reg.get("columns"), reg["rows"])
    reg["sheet"] = _s(reg.get("sheet")) or "Items for review"
    reg["title"] = _s(reg.get("title")) or reg["sheet"]
    reg["intro"] = _s(reg.get("intro"))
    keys = [c["key"] for c in reg["columns"]]
    sc = [k for k in _as_list(reg.get("summary_columns")) if k in keys]
    if not sc:
        sc = [c["key"] for c in reg["columns"] if c["type"] not in ("cite", "link")][:4]
    reg["summary_columns"] = sc
    reg["summary_rows"] = max(0, int(_num(reg.get("summary_rows")) or 8))
    reg["totals"] = [k for k in _as_list(reg.get("totals")) if k in keys]
    m["register"] = reg
    fnd = []
    for k, f in enumerate(_as_list(m.get("findings")), start=1):
        f = dict(f or {})
        g = {x: _s(f.get(x)) for x in ("title", "severity", "status", "what", "why", "evidence", "action",
                                         "owner", "confirm_with")}
        g["id"] = _s(f.get("id")) or f"F{k}"
        g["status"] = g["status"] or "Open"
        g["sources"] = _ids(f.get("sources")) or cite_ids(" ".join(str(f.get(x, "")) for x in
                                                                   ("what", "why", "evidence", "action")), True)
        fnd.append(g)
    m["findings"] = fnd
    m["questions"] = [{"q": _s(q.get("q") or q.get("question")), "answer": _s(q.get("answer")),
                       "sources": _ids(q.get("sources"))} for q in _as_list(m.get("questions")) if isinstance(q, dict)]
    m["open_items"] = [{"item": _s(o.get("item")), "owner": _s(o.get("owner")), "due": _s(o.get("due")),
                        "status": _s(o.get("status")) or "Open"} for o in _as_list(m.get("open_items"))
                       if isinstance(o, dict)]
    m["drafts"] = [{k: _s(dd.get(k)) for k in ("to", "cc", "subject", "body", "purpose")}
                   for dd in _as_list(m.get("drafts")) if isinstance(dd, dict)]
    charts, seen = [], set()
    for i, ch in enumerate(_as_list(m.get("charts"))):
        c = _norm_chart(ch, i)
        if c["id"] in seen:
            c["id"] = f"{c['id']}_{i + 1}"
        seen.add(c["id"])
        charts.append(c)
    m["charts"] = charts
    sheets = []
    for sh in _as_list(m.get("sheets")):
        sh = dict(sh or {})
        sh["rows"] = [dict(r) for r in _as_list(sh.get("rows")) if isinstance(r, dict)]
        sh["columns"] = _norm_cols(sh.get("columns"), sh["rows"])
        sh["name"] = _s(sh.get("name")) or "Data"
        sh["title"] = _s(sh.get("title")) or sh["name"]
        sh["intro"] = _s(sh.get("intro"))
        sh["chart"] = _s(sh.get("chart")) or None
        sh["totals"] = [k for k in _as_list(sh.get("totals")) if k in [c["key"] for c in sh["columns"]]]
        sheets.append(sh)
    m["sheets"] = sheets
    doc = dict(m.get("doc") or {})
    doc["title"] = _s(doc.get("title")) or meta["pack_title"]
    doc["subtitle"] = _s(doc.get("subtitle")) or " · ".join(x for x in (meta["company"], meta["period"]) if x)
    secs = []
    for sec in _as_list(doc.get("sections")):
        sec = dict(sec or {})
        tb = sec.get("table") if isinstance(sec.get("table"), dict) else None
        if tb:
            tb = {"rows": [dict(r) for r in _as_list(tb.get("rows")) if isinstance(r, dict)],
                  "columns": tb.get("columns"), "title": _s(tb.get("title"))}
            tb["columns"] = _norm_cols(tb["columns"], tb["rows"])
        co = sec.get("callout")
        co = {"tone": "neutral", "text": _s(co)} if isinstance(co, str) else (dict(co) if isinstance(co, dict) else None)
        if co:
            co["tone"] = _s(co.get("tone")).lower() if _s(co.get("tone")).lower() in TONES else "neutral"
            co["text"] = _s(co.get("text"))
        secs.append({"heading": _s(sec.get("heading")), "level": 2 if _num(sec.get("level")) == 2 else 1,
                     "paragraphs": [_s(p) for p in _as_list(sec.get("paragraphs")) if _s(p)],
                     "bullets": [_s(p) for p in _as_list(sec.get("bullets")) if _s(p)], "table": tb,
                     "callout": co if co and co["text"] else None, "chart": _s(sec.get("chart")) or None})
    doc["sections"] = secs
    m["doc"] = doc
    appr = [dict(a) for a in _as_list(m.get("approval")) if isinstance(a, dict)]
    if not appr:
        appr = [{"role": "Prepared by", "name": meta["preparer"] or "Prepared with Cowork", "date": meta["run_date"]},
                {"role": f"Approved by ({_lower_first(meta['decider'])})", "name": meta["reviewer"], "date": ""}]
    m["approval"] = [{"role": _s(a.get("role")), "name": _s(a.get("name")), "date": _s(a.get("date"))} for a in appr]
    page = dict(m.get("page") or {})
    page["how_to_read"] = [_s(x) for x in _as_list(page.get("how_to_read")) if _s(x)]
    page["next_steps"] = [_s(x) for x in _as_list(page.get("next_steps")) if _s(x)]
    page["manager_note"] = _s(page.get("manager_note"))
    page["chart"] = _s(page.get("chart")) or "main"
    how = []
    for x in _as_list(page.get("how")):
        if isinstance(x, dict):
            k = len(how)
            how.append({"step": _s(x.get("step")) or (meta["steps"][k] if k < len(meta["steps"]) else ""),
                        "read": _ids(x.get("read")), "found": _s(x.get("found")), "did": _s(x.get("did")),
                        "left": _s(x.get("left"))})
    page["how"] = how
    page["check"] = [_s(x) for x in _as_list(page.get("check")) if _s(x)]
    # A step without its own detail takes what page.how says it did, so the document and the welcome card have it.
    for k, x in enumerate(how[:len(meta["steps"])]):
        if not meta["step_details"][k] and x["did"]:
            meta["step_details"][k] = x["did"]
    m["page"] = page
    outs = dict(m.get("outputs") or {})
    kind = _s(outs.get("document_kind")).lower()
    deck = kind in ("powerpoint", "pptx", "deck", "slides")
    # Without outputs.make a model builds what version 1.1 built: the workbook and the document or the deck.
    outs["_legacy"] = outs.get("make") is None
    if outs["_legacy"]:
        make = ["workbook", "deck" if deck else "document"]
    else:
        make = []
        for x in _as_list(outs.get("make")):
            k = _s(x).lower()
            if k in OUTPUT_KINDS and k not in make:
                make.append(k)
    outs["make"] = make
    outs["document_kind"] = "powerpoint" if "deck" in make else "word"
    ans = outs.get("answer") if isinstance(outs.get("answer"), dict) else {}
    outs["answer"] = {"title": _s(ans.get("title")), "text": _paras(ans.get("text"))}
    msg = outs.get("message") if isinstance(outs.get("message"), dict) else {}
    outs["message"] = {"channel": _s(msg.get("channel")).lower() or "email", "to": _s(msg.get("to")),
                       "cc": [_s(x) for x in _as_list(msg.get("cc")) if _s(x)], "subject": _s(msg.get("subject")),
                       "body": _paras(msg.get("body")), "file": _s(msg.get("file"))}
    suffix = _s(outs.get("document_suffix"))
    ext = ".pptx" if outs["document_kind"] == "powerpoint" else ".docx"
    stem = meta["file_stem"]
    files = {}
    for k in make:
        if k == "workbook":
            files["workbook"] = stem + ".xlsx"
        elif k in ("document", "deck"):
            files["document"] = stem + (f" - {suffix}" if suffix else "") + ext
        elif k == "message" and outs["message"]["channel"] == "email":
            name = re.sub(r"\.eml$", "", outs["message"]["file"], flags=re.I).strip()
            files["message"] = safe_filename(name or stem + " - email draft", 150) + ".eml"
    files["page"] = stem + " - what Cowork did.html"
    outs["files"] = files
    outs["workbook_label"] = _s(outs.get("workbook_label")) or f"{meta['pack_title']} workbook"
    outs["document_label"] = _s(outs.get("document_label")) or (
        f"{meta['pack_title']} slides" if outs["document_kind"] == "powerpoint" else meta["pack_title"])
    outs["message_label"] = _s(outs.get("message_label")) or (
        "Teams message" if outs["message"]["channel"] == "teams" else "Email draft")
    m["outputs"] = outs
    m["_prepared"] = True
    return m


def _chart(m, cid):
    return next((c for c in m["charts"] if c["id"] == cid), None) if cid else None


def _src_by_id(m):
    return {s["id"]: s for s in m["sources"]}


def _check_counts(m):
    c = {r: 0 for r in CHECK_RESULTS}
    for x in m["checks"]:
        c[x["result"] if x["result"] in c else "Info"] += 1
    return c


def _what_this_is(m):
    mt = m["meta"]
    if mt["what_this_is"]:
        return mt["what_this_is"]
    n_src = sum(1 for s in m["sources"] if s["used"])
    parts = [f"A draft {mt['pack_lower']} for {mt['company']}" + (f", {mt['period']}" if mt["period"] else "") + "."]
    parts.append(f"Cowork read {plural(n_src, 'source')}, ran {plural(len(m['checks']), 'check')} and drafted it "
                 f"for {mt['decider_phrase']} to review.")
    return " ".join(parts)


def _source_sentence(mt):
    """meta.source_choice as a sentence: 'the sample files' gives 'Cowork worked from the sample files.'"""
    sc = mt["source_choice"]
    if not sc:
        return ""
    if sc[0].isupper() and sc.endswith("."):
        return sc
    return f"Cowork worked from {sc.rstrip('.')}."


def _footer_line(m):
    n_src = sum(1 for s in m["sources"] if s["used"])
    return (f"Prepared by Cowork from {plural(n_src, 'source')} on {m['meta']['run_date']}. Every figure is "
            f"calculated by a script and every explanation cites its source. Nothing has been sent or changed.")


def _made(m, kind):
    """True when the run makes this output: 'answer', 'message', 'document', 'deck' or 'workbook'."""
    return kind in m["outputs"]["make"]


def _lead(m):
    """What the run leads with: 'answer', 'message', or 'file' (a document, a deck, a workbook or only the page)."""
    first = (m["outputs"]["make"] or [""])[0]
    return first if first in ("answer", "message") else "file"


def _email(m):
    """True when the run makes a message and it is an email, built as an .eml draft."""
    return _made(m, "message") and m["outputs"]["message"]["channel"] == "email"


def _answer_sources(m, text=None):
    """The titles of the sources an answer cites: those of one paragraph, else those of the whole answer."""
    src = _src_by_id(m)
    ids = cite_ids(text) if text else []
    if not ids:
        for t in m["outputs"]["answer"]["text"]:
            ids += [i for i in cite_ids(t) if i not in ids]
    return [src[i]["title"] for i in ids if i in src]


# --------------------------------------------------------------------------- typed cells (shared by all outputs)
def _eval_expr(expr, values):
    """Evaluate a column formula such as '{this_week}-{last_week}' for one row (for cached values)."""
    def rep(mt):
        n = _num(values.get(mt.group(1)))
        if n is None:
            raise ValueError(mt.group(1))
        return repr(n)
    try:
        py = re.sub(r"\{([^{}]+)\}", rep, expr).replace("<>", "!=").replace("^", "**")
        py = re.sub(r"(?<![<>!=])=(?!=)", "==", py)
        return _ev(ast.parse(py, mode="eval").body)
    except Exception:  # noqa: BLE001 - an expression we cannot evaluate keeps the model's value
        return None


def _ev(n):
    ops = {ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b, ast.Mult: lambda a, b: a * b,
           ast.Div: lambda a, b: a / b, ast.Pow: lambda a, b: a ** b}
    if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
        return float(n.value)
    if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.USub, ast.UAdd)):
        v = _ev(n.operand)
        return -v if isinstance(n.op, ast.USub) else v
    if isinstance(n, ast.BinOp) and type(n.op) in ops:
        return ops[type(n.op)](_ev(n.left), _ev(n.right))
    if isinstance(n, ast.Compare) and len(n.ops) == 1:
        a, b = _ev(n.left), _ev(n.comparators[0])
        cmp = {ast.Lt: a < b, ast.Gt: a > b, ast.LtE: a <= b, ast.GtE: a >= b, ast.Eq: a == b, ast.NotEq: a != b}
        return float(cmp[type(n.ops[0])])
    if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
        f = n.func.id.upper()
        if f == "IF" and len(n.args) == 3:
            return _ev(n.args[1]) if _ev(n.args[0]) else _ev(n.args[2])
        if f == "IFERROR" and len(n.args) == 2:
            try:
                return _ev(n.args[0])
            except ZeroDivisionError:
                return _ev(n.args[1])
        args = [_ev(a) for a in n.args]
        fn = {"ABS": lambda: abs(args[0]), "MIN": lambda: min(args), "MAX": lambda: max(args),
              "SUM": lambda: sum(args), "ROUND": lambda: round(args[0], int(args[1]) if len(args) > 1 else 0)}
        if f in fn:
            return float(fn[f]())
    raise ValueError("unsupported expression")


def _row_value(row, col):
    """The value of a typed cell, using the column formula when the row has no value."""
    v = row.get(col["key"])
    if col.get("expr") and (v is None or v == ""):
        v = _eval_expr(col["expr"], row)
    return v


def _decimals(col, rows, unit):
    if col.get("decimals") is not None:
        return col["decimals"]
    if col["type"] == "pct":
        return 1
    if col["type"] == "int":
        return 0
    vals = [_num(_row_value(r, col)) for r in rows]
    vals = [v for v in vals if v is not None]
    frac = any(abs(v - round(v)) > 1e-9 for v in vals)
    if col["type"] == "money":
        return (1 if frac else 0) if unit in ("m", "bn") else (2 if frac and max(map(abs, vals or [0])) < 10000 else 0)
    return (2 if max(map(abs, vals or [0])) < 100 else 1) if frac else 0


def _cell_text(v, col, m, decimals=None):
    """A typed value as display text (Word, web page, cards)."""
    t = col["type"]
    if v is None or (isinstance(v, str) and not v.strip()):
        return ""
    if t in ("int", "number", "money", "pct") and _num(v) is None:
        return _s(v)
    if t == "int":
        return fmt_num(v, 0, signed=bool(col.get("signed")))
    if t == "number":
        return fmt_num(v, decimals, signed=bool(col.get("signed")))
    if t == "money":
        return fmt_money(v, m["meta"]["unit"], signed=bool(col.get("signed")), currency=m["meta"]["currency"],
                         decimals=decimals, symbol=bool(col.get("symbol")))
    if t == "pct":
        return fmt_pct(v, 1 if decimals is None else decimals, signed=bool(col.get("signed")))
    if t == "date":
        return nice_date(v, short=True)
    if t == "cite":
        return ", ".join(_ids(v)) or _s(v)
    if t == "bool":
        return "Yes" if (v is True or _s(v).lower() in ("yes", "true", "y", "1")) else "No"
    if t == "link":
        return _s(v.get("text") or v.get("url")) if isinstance(v, dict) else _s(v)
    return _s(v)


def _num_tone(v, col):
    """Tone for a number: red when negative, or green and red when the column says which way is better."""
    n = _num(v)
    if n is None or n == 0:
        return None
    if col.get("better") == "higher":
        return "good" if n > 0 else "bad"
    if col.get("better") == "lower":
        return "good" if n < 0 else "bad"
    return "bad" if n < 0 else None


# --------------------------------------------------------------------------- check_model
_NARRATIVE = re.compile(r"\b\w+n't\b|\b\w+'(re|ve|ll|d|m)\b|\b(it's|that's|there's|here's|what's|let's|who's)\b", re.I)


def check_model(model):
    """Check a PACK MODEL before building. Returns a list of problems, each starting with 'Error:', 'Warning:'
    or 'Style:'. An empty list means the model is complete and consistent. The builders still run when there
    are problems, but fix every one before you publish."""
    errs, warns, style = [], [], []
    if not isinstance(model, dict):
        return ["Error: the model is not a dictionary."]
    if model.get("schema") != SCHEMA:
        warns.append(f"schema should be '{SCHEMA}'.")
    raw = model.get("meta") if isinstance(model.get("meta"), dict) else {}
    for k in ("skill", "pack_title", "scenario_title", "company", "period", "as_of", "decider", "steps",
              "step_results", "file_stem"):
        if not raw.get(k):
            errs.append(f"meta.{k} is missing.")
    if raw.get("as_of") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", _s(raw.get("as_of"))):
        errs.append("meta.as_of must be an ISO date such as 2026-11-16.")
    if not isinstance(raw.get("kpi"), dict) or not _s((raw.get("kpi") or {}).get("label")):
        errs.append("meta.kpi.label is missing (the KPI this work moves).")
    m = _prep(model)
    mt = m["meta"]
    outs, pg = m["outputs"], m["page"]
    new = not outs["_legacy"]
    if not 2 <= len(mt["steps"]) <= 6:
        warns.append(f"meta.steps has {len(mt['steps'])} steps. Use two to six: the work's own steps, as the "
                     "person names them.")
    if raw.get("step_results") and len(_as_list(raw.get("step_results"))) != len(mt["steps"]):
        warns.append("meta.step_results should have one result per step.")
    raw_o = model.get("outputs") if isinstance(model.get("outputs"), dict) else {}
    if new:
        asked = [_s(x).lower() for x in _as_list(raw_o.get("make"))]
        if not 1 <= len(asked) <= 3:
            errs.append("outputs.make must list one to three outputs, most important first, from answer, message, "
                        "document, deck and workbook.")
        for x in asked:
            if x not in OUTPUT_KINDS:
                errs.append(f"outputs.make has '{x}', which is not answer, message, document, deck or workbook.")
        if len(set(asked)) != len(asked):
            errs.append("outputs.make names the same output twice.")
        if "document" in outs["make"] and "deck" in outs["make"]:
            errs.append("outputs.make has both document and deck. Choose one: a deck only when the person presents "
                        "the work.")
        if _s(raw_o.get("document_kind")):
            warns.append("outputs.document_kind is not used with outputs.make, which says document or deck.")
        if _made(m, "answer") and (not outs["answer"]["title"] or not outs["answer"]["text"]):
            errs.append("outputs.answer needs a title and text (a list of paragraphs) when outputs.make has answer.")
        if _made(m, "message"):
            mg = outs["message"]
            if mg["channel"] not in MESSAGE_CHANNELS:
                errs.append("outputs.message.channel must be 'email' or 'teams'.")
            if not mg["to"]:
                errs.append("outputs.message.to is missing. Name the role the message is for.")
            if not mg["body"]:
                errs.append("outputs.message.body is missing. Give the message as a list of paragraphs.")
            if mg["channel"] == "email" and not mg["subject"]:
                errs.append("outputs.message.subject is missing. An email needs a subject.")
        for k in ("answer", "message"):
            if raw_o.get(k) and not _made(m, k):
                warns.append(f"outputs.{k} is set, but outputs.make has no {k}, so it is not used.")
        if not pg["how"]:
            errs.append("page.how is missing. With outputs.make the page explains each step: what Cowork read, what "
                        "it found, what it did and why, and what it left to the person.")
        if not pg["check"]:
            warns.append("page.check is missing. List two to five things the person checks before using the output.")
    raw_how = _as_list((model.get("page") or {}).get("how")) if isinstance(model.get("page"), dict) else []
    known_ids = {s["id"] for s in m["sources"]}
    for i, x in enumerate(raw_how, start=1):
        if not isinstance(x, dict):
            errs.append(f"page.how[{i}] must be an object with step, read, found, did and left.")
            continue
        for k in ("found", "did"):
            if not _s(x.get(k)):
                errs.append(f"page.how[{i}].{k} is missing.")
        if not _s(x.get("step")):
            warns.append(f"page.how[{i}].step is missing. Name the step as meta.steps names it.")
        elif i <= len(mt["steps"]) and norm(x.get("step")) != norm(mt["steps"][i - 1]):
            warns.append(f"page.how[{i}].step '{_s(x.get('step'))}' is not meta.steps[{i}] '{mt['steps'][i - 1]}'. "
                         "Use the same name: the welcome card and the narration follow meta.steps.")
        reads = _as_list(x.get("read"))
        if not reads:
            warns.append(f"page.how[{i}].read is empty. Say which sources the step read.")
        for v in reads:
            ids = re.findall(r"S\d+", _s(v), flags=re.I)
            if not ids:
                errs.append(f"page.how[{i}].read has '{_s(v)[:40]}', which is not a source id such as S1.")
            for k in ids:
                if "S" + k[1:] not in known_ids:
                    errs.append(f"page.how[{i}].read has {'S' + k[1:]}, which is not in sources.")
    if pg["how"] and len(pg["how"]) != len(mt["steps"]):
        warns.append(f"page.how has {plural(len(pg['how']), 'entry')} for {plural(len(mt['steps']), 'step')}. Write "
                     "one for each step.")
    if pg["check"] and not 2 <= len(pg["check"]) <= 5:
        warns.append(f"page.check has {plural(len(pg['check']), 'item')}. List two to five things to check.")
    if raw.get("file_stem") and safe_filename(raw["file_stem"], 110) != _s(raw["file_stem"]):
        warns.append("meta.file_stem has characters that file names cannot hold. They were replaced.")
    if len(mt["file_stem"]) > 80:
        warns.append("meta.file_stem is longer than 80 characters. Shorten it so file names stay readable.")
    kp = mt["kpi"]
    blob = " ".join(_s(kp.get(k)) for k in ("movement", "benefit", "cost", "basis"))
    if re.search(r"time saved|hours? saved|hours a (week|year)", blob, re.I) and re.search(r"[$£€¥]|US\$", blob):
        warns.append("meta.kpi seems to present time saved as money. Present time saved as time only.")
    if not m["headline"]:
        errs.append("headline is missing.")
    elif len(m["headline"]) > 320:
        warns.append("headline is longer than 320 characters. Keep it to one sentence.")
    if not 1 <= len(m["summary"]) <= 4 and not (new and not m["summary"]):
        warns.append(f"summary has {len(m['summary'])} sentences. Use two to four.")
    if not 3 <= len(m["kpis"]) <= 5 and not (new and len(m["kpis"]) < 3):
        warns.append(f"kpis has {len(m['kpis'])} tiles. Use three to five.")
    for i, t in enumerate(m["kpis"], start=1):
        if not t["label"] or not t["value"]:
            errs.append(f"kpis[{i}] needs a label and a value.")
        if len(t["value"]) > 16:
            warns.append(f"kpis[{i}] value '{t['value']}' is long. Tiles read best with 16 characters or fewer.")
    raw_tiles = [dict(t or {}) for t in _as_list(model.get("kpis"))]
    for i, t in enumerate(raw_tiles, start=1):
        if _s(t.get("tone")) and _s(t.get("tone")).lower() not in TONES:
            warns.append(f"kpis[{i}].tone must be good, bad, warn or neutral.")
    ids = [s["id"] for s in m["sources"]]
    if not ids:
        warns.append("sources is empty. Every pack should list what Cowork read.")
    for s in m["sources"]:
        if not re.fullmatch(r"S\d+", s["id"]):
            errs.append(f"source id '{s['id']}' must look like S1, S2.")
        if not s["file"]:
            warns.append(f"source {s['id']} has no file name.")
        if not s["used"] and not s["note"]:
            warns.append(f"source {s['id']} is set aside but has no note saying why.")
    if len(set(ids)) != len(ids):
        errs.append("source ids are not unique.")
    known = set(ids)
    texts = _model_texts(m)
    for where, txt in texts:
        for c in cite_ids(txt):
            if c not in known:
                errs.append(f"{where} cites {c}, which is not in sources.")
    for where, ids_ in [(f"checks[{i}]", c["sources"]) for i, c in enumerate(m["checks"], 1)] + \
                       [(f"questions[{i}]", q["sources"]) for i, q in enumerate(m["questions"], 1)]:
        for c in ids_:
            if c not in known:
                errs.append(f"{where}.sources has {c}, which is not in sources.")
    for i, c in enumerate(m["checks"], start=1):
        if c["result"] not in CHECK_RESULTS:
            warns.append(f"checks[{i}].result '{c['result']}' should be Pass, Warning, Fail or Info.")
        if not c["name"]:
            errs.append(f"checks[{i}] has no name.")
    tones = mt["status_tones"]
    reg = m["register"]
    book = _made(m, "workbook")
    if not reg["rows"] and book:
        warns.append("register has no rows. The Summary sheet shows an empty list.")
    _check_table("register", reg["columns"], reg["rows"], tones, errs, warns)
    for k in _as_list((model.get("register") or {}).get("summary_columns")):
        if k not in [c["key"] for c in reg["columns"]]:
            errs.append(f"register.summary_columns has '{k}', which is not a column key.")
    for i, f in enumerate(m["findings"], start=1):
        if not f["title"]:
            errs.append(f"findings[{i}] has no title.")
        if not known_status(f["status"], tones):
            warns.append(f"findings[{i}].status '{f['status']}' is not a known status. Add it to meta.status_tones.")
    for i, o in enumerate(m["open_items"], start=1):
        if o["due"] and not to_date(o["due"]):
            warns.append(f"open_items[{i}].due '{o['due']}' is not a date.")
    for i, d in enumerate(m["drafts"], start=1):
        if not d["subject"] or not d["body"]:
            warns.append(f"drafts[{i}] needs a subject and a body.")
    cids = [c["id"] for c in m["charts"]]
    if m["charts"] and "main" not in cids:
        warns.append("no chart has id 'main'. The Summary sheet and the page show the main chart.")
    for c in m["charts"]:
        if not c["title"]:
            errs.append(f"chart '{c['id']}' has no title.")
        if not c["categories"] or not c["series"]:
            errs.append(f"chart '{c['id']}' needs categories and at least one series.")
        raw_c = next((x for x in _as_list(model.get("charts")) if isinstance(x, dict) and _s(x.get("id")) == c["id"]),
                     {})
        for sr in _as_list(raw_c.get("series")):
            vals = _as_list(sr.get("values") if isinstance(sr, dict) else sr)
            if len(vals) != len(c["categories"]):
                errs.append(f"chart '{c['id']}' series has {len(vals)} values for {len(c['categories'])} categories.")
            if any(_num(v) is None and v is not None for v in vals):
                errs.append(f"chart '{c['id']}' has values that are not numbers.")
        if not c["y_title"] and c["type"] != "doughnut":
            warns.append(f"chart '{c['id']}' has no unit or y_title, so its value axis has no label.")
        if c["type"] == "waterfall" and c["series"]:
            v = c["series"][0]["values"]
            run, ok = None, True
            for k, x in enumerate(v):
                if x is None:
                    continue
                if k in c["totals"]:
                    if run is not None and abs(run - x) > max(0.5, abs(x) * 0.001):
                        ok = False
                    run = x
                else:
                    run = (run or 0) + x
            if not ok:
                warns.append(f"chart '{c['id']}' waterfall steps do not add up to its totals.")
    names = [m["register"]["sheet"]] + [s["name"] for s in m["sheets"]]
    for nm in names if book else []:
        if len(nm) > 31 or re.search(r"[\[\]:*?/\\]", nm):
            errs.append(f"sheet name '{nm}' must be 31 characters or fewer without []:*?/\\.")
    if book and len({n.lower() for n in names}) != len(names):
        errs.append("sheet names are not unique.")
    extra = [s["name"] for s in m["sheets"] if norm(s["name"]) != "run record"]
    if extra and not book:
        warns.append(f"sheets {', '.join(extra)} are built only into a workbook, and outputs.make has none. The page "
                     "shows only the Run record sheet.")
    for sh in m["sheets"]:
        if sh["chart"] and sh["chart"] not in cids:
            errs.append(f"sheet '{sh['name']}' refers to chart '{sh['chart']}', which does not exist.")
        _check_table(f"sheet '{sh['name']}'", sh["columns"], sh["rows"], tones, errs, warns)
    for i, sec in enumerate(m["doc"]["sections"], start=1):
        if not sec["heading"]:
            errs.append(f"doc.sections[{i}] has no heading.")
        if sec["table"]:
            _check_table(f"doc.sections[{i}].table", sec["table"]["columns"], sec["table"]["rows"], tones, errs, warns)
        if sec["chart"] and sec["chart"] not in cids:
            errs.append(f"doc.sections[{i}] refers to chart '{sec['chart']}', which does not exist.")
    if not m["doc"]["sections"] and (_made(m, "document") or _made(m, "deck")):
        warns.append("doc.sections is empty. The document has only the standard parts.")
    if m["charts"] and m["page"]["chart"] not in cids:
        errs.append(f"page.chart '{m['page']['chart']}' is not a chart id.")
    if not m["page"]["manager_note"]:
        warns.append("page.manager_note is missing. The page shows a default note.")
    kind = _s((model.get("outputs") or {}).get("document_kind")).lower()
    if kind and kind not in ("word", "powerpoint"):
        errs.append("outputs.document_kind must be 'word' or 'powerpoint'.")
    for where, txt in texts:
        if where.endswith(".evidence"):
            continue
        hit = _NARRATIVE.search(txt)
        if hit:
            style.append(f"{where} uses a contraction ('{hit.group(0)}'). Write it in full.")
        if ";" in txt:
            style.append(f"{where} uses a semicolon. Use two sentences.")
        if where.startswith("outputs.message.") and cite_ids(txt):
            warns.append(f"{where} cites sources. The people who read the message do not have them: name the "
                         "document instead. The citations are left out of the message.")
    return ([f"Error: {x}" for x in errs] + [f"Warning: {x}" for x in warns] + [f"Style: {x}" for x in style])


def _check_table(where, cols, rows, tones, errs, warns):
    keys = [c["key"] for c in cols]
    for c in cols:
        if c["expr"]:
            for k in re.findall(r"\{([^{}]+)\}", c["expr"]):
                if k not in keys:
                    errs.append(f"{where} column '{c['key']}' formula uses '{k}', which is not a column key.")
    unknown = set()
    for r in rows:
        for c in cols:
            v = r.get(c["key"])
            if c["type"] == "status" and _s(v) and not known_status(v, tones):
                unknown.add(_s(v))
            if c["type"] in ("int", "number", "money", "pct") and v not in (None, "") and _num(v) is None:
                warns.append(f"{where} column '{c['key']}' has text '{_s(v)[:30]}' where a number is expected.")
    if rows and cols and all(all(r.get(k) in (None, "") for k in keys) for r in rows):
        errs.append(f"{where} rows do not use the column keys.")
    for u in sorted(unknown):
        warns.append(f"{where} status '{u}' is not a known status. Add it to meta.status_tones.")


def _model_texts(m):
    """(where, text) for every narrative text in a prepared model."""
    out = [("headline", m["headline"])] + [(f"summary[{i}]", t) for i, t in enumerate(m["summary"], 1)]
    out += [(f"kpis[{i}].note", t["note"]) for i, t in enumerate(m["kpis"], 1)]
    for i, f in enumerate(m["findings"], 1):
        for k in ("title", "what", "why", "evidence", "action"):
            out.append((f"findings[{i}].{k}", f[k]))
    for i, q in enumerate(m["questions"], 1):
        out += [(f"questions[{i}].q", q["q"]), (f"questions[{i}].answer", q["answer"])]
    for i, c in enumerate(m["checks"], 1):
        out.append((f"checks[{i}].detail", c["detail"]))
    for i, sec in enumerate(m["doc"]["sections"], 1):
        out += [(f"doc.sections[{i}].paragraphs[{j}]", p) for j, p in enumerate(sec["paragraphs"], 1)]
        out += [(f"doc.sections[{i}].bullets[{j}]", p) for j, p in enumerate(sec["bullets"], 1)]
        if sec["callout"]:
            out.append((f"doc.sections[{i}].callout", sec["callout"]["text"]))
    out += [("page.manager_note", m["page"]["manager_note"])]
    out += [(f"page.next_steps[{i}]", t) for i, t in enumerate(m["page"]["next_steps"], 1)]
    for i, x in enumerate(m["page"]["how"], 1):
        out += [(f"page.how[{i}].{k}", x[k]) for k in ("found", "did", "left")]
    out += [(f"page.check[{i}]", t) for i, t in enumerate(m["page"]["check"], 1)]
    o = m["outputs"]
    if _made(m, "answer"):
        out += [("outputs.answer.title", o["answer"]["title"])]
        out += [(f"outputs.answer.text[{i}]", t) for i, t in enumerate(o["answer"]["text"], 1)]
    if _made(m, "message"):
        out += [("outputs.message.subject", o["message"]["subject"])]
        out += [(f"outputs.message.body[{i}]", t) for i, t in enumerate(o["message"]["body"], 1)]
    for i, r in enumerate(m["register"]["rows"], 1):
        for c in m["register"]["columns"]:
            if c["type"] == "text":
                out.append((f"register.rows[{i}].{c['key']}", _s(r.get(c["key"]))))
    return [(w, t) for w, t in out if t]


# ============================================================================================ charts (shared)
def _wrap(text, width, max_lines=3):
    """Word-wrap text to lines of at most width characters (the last line ends with '...' when cut)."""
    words, lines, cur = _s(text).split(), [], ""
    for w in words:
        while len(w) > width:
            if cur:
                lines.append(cur)
                cur = ""
            lines.append(w[:width - 1] + "-")
            w = w[width - 1:]
        if cur and len(cur) + 1 + len(w) > width:
            lines.append(cur)
            cur = w
        else:
            cur = (cur + " " + w).strip()
    if cur:
        lines.append(cur)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = lines[-1][:max(1, width - 3)].rstrip() + "..."
    return lines or [""]


def _nice_ticks(lo, hi, n=5):
    """Round axis limits and a tick step that covers lo..hi with about n ticks."""
    if hi == lo:
        hi = lo + (abs(lo) or 1)
    raw = (hi - lo) / max(1, n)
    mag = 10 ** math.floor(math.log10(raw))
    step = next(k * mag for k in (1, 2, 2.5, 5, 10) if k * mag >= raw)
    a, b = math.floor(lo / step + 1e-9) * step, math.ceil(hi / step - 1e-9) * step
    ticks, v = [], a
    while v <= b + step * 1e-6:
        ticks.append(round(v, 10))
        v += step
    return a, b, step, ticks


def _chart_decimals(ch):
    vals = [abs(v) for s in ch["series"] for v in s["values"] if v is not None]
    if ch["format"] == "pct":
        return 0 if all(abs(v * 100 - round(v * 100)) < 1e-9 for v in vals) else 1
    if not vals or all(abs(v - round(v)) < 1e-9 for v in vals) or ch["format"] == "int":
        return 0
    mx = max(vals)
    return 0 if mx >= 100 else (1 if mx >= 10 else 2)


def _chart_fmt(ch, signed=False, decimals=None):
    d = _chart_decimals(ch) if decimals is None else decimals
    if ch["format"] == "pct":
        return lambda v: fmt_pct(v, d, signed=signed)
    return lambda v: fmt_num(v, d, signed=signed)


def _waterfall(ch):
    """Bars of a waterfall: (label, low, high, kind, value) with kind 'total', 'up' or 'down'."""
    vals = ch["series"][0]["values"] if ch["series"] else []
    bars, run = [], 0.0
    for k, (cat, v) in enumerate(zip(ch["categories"], vals)):
        v = v or 0.0
        if k in ch["totals"]:
            bars.append((cat, min(0.0, v), max(0.0, v), "total", v))
            run = v
        else:
            bars.append((cat, min(run, run + v), max(run, run + v), "up" if v >= 0 else "down", v))
            run += v
    return bars


def _waterfall_axis_min(bars):
    """Start the axis above zero when every bar sits far from zero (the start is then stated on the chart)."""
    if not bars:
        return 0.0
    lows = [b[1] if b[3] != "total" else b[2] for b in bars]
    highs = [b[2] for b in bars]
    lo, hi = min(lows), max(highs)
    if lo <= 0 or hi <= 0 or (hi - lo) / hi > 0.35:
        return 0.0
    a, _, step, _ = _nice_ticks(lo * 0.9, hi, 6)
    return max(0.0, a)


def _series_colours(ch):
    n = len(ch["series"])
    base = [ACCENT] if n == 1 else (PAIR if n == 2 else PALETTE)
    return [s["color"] or base[k % len(base)] for k, s in enumerate(ch["series"])]


def chart_svg(ch, m=None, width=960):
    """Inline SVG for a normalised chart (bar, column, stacked_bar, stacked_column, doughnut, line, waterfall).
    Colours follow the page's CSS classes so that dark mode works. No title: the page shows it above."""
    E = _html.escape
    t = ch["type"]
    fv = _chart_fmt(ch)
    cols = _series_colours(ch)
    good, bad = TONES["good"][0], TONES["bad"][0]
    out = []
    label = E(ch["title"] or "Chart")
    if t == "doughnut":
        vals = [max(0.0, v or 0.0) for v in (ch["series"][0]["values"] if ch["series"] else [])]
        tot = sum(vals) or 1.0
        n = len(vals)
        h = max(300, 40 + 30 * n)
        cx, cy, R, r = 170, h / 2, 130, 80
        out.append(f'<svg class="cv" viewBox="0 0 {width} {h}" width="100%" role="img" aria-label="{label}">')
        a0 = -math.pi / 2
        for k, v in enumerate(vals):
            a1 = a0 + 2 * math.pi * v / tot
            if v <= 0:
                continue
            col = PALETTE[k % len(PALETTE)]
            if v >= tot * 0.9999:
                out.append(f'<circle cx="{cx}" cy="{cy:.1f}" r="{(R + r) / 2:.1f}" fill="none" stroke="{col}" '
                           f'stroke-width="{R - r}"/>')
            else:
                big = 1 if a1 - a0 > math.pi else 0
                p = [(cx + R * math.cos(a0), cy + R * math.sin(a0)), (cx + R * math.cos(a1), cy + R * math.sin(a1)),
                     (cx + r * math.cos(a1), cy + r * math.sin(a1)), (cx + r * math.cos(a0), cy + r * math.sin(a0))]
                out.append(f'<path d="M{p[0][0]:.1f},{p[0][1]:.1f} A{R},{R} 0 {big} 1 {p[1][0]:.1f},{p[1][1]:.1f} '
                           f'L{p[2][0]:.1f},{p[2][1]:.1f} A{r},{r} 0 {big} 0 {p[3][0]:.1f},{p[3][1]:.1f} Z" '
                           f'fill="{col}" class="sl"/>')
            if v / tot >= 0.06:
                am = (a0 + a1) / 2
                out.append(f'<text x="{cx + (R + r) / 2 * math.cos(am):.1f}" y="{cy + (R + r) / 2 * math.sin(am) + 5:.1f}"'
                           f' text-anchor="middle" class="in">{E(fmt_pct(v / tot, 0))}</text>')
            a0 = a1
        out.append(f'<text x="{cx}" y="{cy - 2:.1f}" text-anchor="middle" class="big">{E(fv(sum(vals)))}</text>'
                   f'<text x="{cx}" y="{cy + 20:.1f}" text-anchor="middle" class="tk">{E(ch["unit"] or "Total")}</text>')
        y0 = cy - (n * 30) / 2 + 10
        for k, (cat, v) in enumerate(zip(ch["categories"], vals)):
            y = y0 + k * 30
            out.append(f'<rect x="360" y="{y - 11:.1f}" width="14" height="14" rx="3" fill="{PALETTE[k % len(PALETTE)]}"/>'
                       f'<text x="384" y="{y + 1:.1f}" class="lb">{E(_wrap(cat, 52, 1)[0])}</text>'
                       f'<text x="{width - 110}" y="{y + 1:.1f}" text-anchor="end" class="lb">{E(fv(v))}</text>'
                       f'<text x="{width - 10}" y="{y + 1:.1f}" text-anchor="end" class="tk">{E(fmt_pct(v / tot, 1))}</text>')
        out.append("</svg>")
        return "".join(out)

    cats = ch["categories"]
    n = max(1, len(cats))
    series = ch["series"]
    legend = []
    if t == "waterfall":
        bars = _waterfall(ch)
        up, down = (good, bad) if ch["increase_is_good"] else (bad, good)
        legend = [("Increase", up), ("Decrease", down), ("Total", TOTAL)]
        axis_min = _waterfall_axis_min(bars)
        lo = axis_min if axis_min > 0 else min([0.0] + [b[1] for b in bars])
        hi = max([0.0] + [b[2] for b in bars])
    elif t in ("stacked_column", "stacked_bar"):
        pos = [sum(max(0.0, s["values"][k] or 0.0) for s in series) for k in range(len(cats))]
        neg = [sum(min(0.0, s["values"][k] or 0.0) for s in series) for k in range(len(cats))]
        lo, hi = min([0.0] + neg), max([0.0] + pos)
        legend = [(s["name"], c) for s, c in zip(series, cols)]
    else:
        allv = [v for s in series for v in s["values"] if v is not None]
        lo, hi = min([0.0] + allv), max([0.0] + allv)
        if t == "line" and allv and min(allv) > 0 and (max(allv) - min(allv)) / max(allv) < 0.5:
            lo = _nice_ticks(min(allv) * 0.95, max(allv), 5)[0]
        if len(series) > 1:
            legend = [(s["name"], c) for s, c in zip(series, cols)]
    a, b, step, ticks = _nice_ticks(lo, hi + (hi - lo) * (0.08 if t != "line" else 0.04), 5)
    if t == "waterfall" and axis_min > 0:
        a = axis_min
        ticks = [x for x in ticks if x >= a]
    tf = _chart_fmt(ch, decimals=(0 if step >= 1 else (1 if step >= 0.1 else 2)) if ch["format"] != "pct" else
                    (0 if step * 100 >= 1 else 1))
    leg_h = 30 if legend else 0

    if t in ("bar", "stacked_bar"):
        lab_w = min(300, max(80, 7.2 * max([len(c) for c in cats] + [6]) + 14))
        lab_w = min(lab_w, 300)
        per = 30 if (t == "stacked_bar" or len(series) == 1) else 14 * len(series) + 14
        top = 10 + leg_h
        hgt = top + per * n + 34 + (24 if ch["y_title"] else 0)
        x0, x1 = lab_w + 10, width - 80
        sx = lambda v: x0 + (v - a) / (b - a) * (x1 - x0)
        out.append(f'<svg class="cv" viewBox="0 0 {width} {hgt:.0f}" width="100%" role="img" aria-label="{label}">')
        for tv in ticks:
            out.append(f'<line x1="{sx(tv):.1f}" x2="{sx(tv):.1f}" y1="{top}" y2="{top + per * n}" class="gl"/>'
                       f'<text x="{sx(tv):.1f}" y="{top + per * n + 18}" text-anchor="middle" class="tk">{E(tf(tv))}</text>')
        for k, cat in enumerate(cats):
            yc = top + per * k + per / 2
            ln = _wrap(cat, int(lab_w / 7.2), 2)
            for j, l in enumerate(ln):
                out.append(f'<text x="{lab_w}" y="{yc + 5 - 8 * (len(ln) - 1) + 16 * j:.1f}" text-anchor="end" '
                           f'class="lb">{E(l)}</text>')
            if t == "stacked_bar":
                pp, nn = 0.0, 0.0
                for s, c in zip(series, cols):
                    v = s["values"][k] or 0.0
                    s0, s1 = (pp, pp + v) if v >= 0 else (nn + v, nn)
                    pp, nn = (pp + v, nn) if v >= 0 else (pp, nn + v)
                    out.append(f'<rect x="{sx(s0):.1f}" y="{yc - 10:.1f}" width="{max(0.5, sx(s1) - sx(s0)):.1f}" '
                               f'height="20" fill="{c}"/>')
                out.append(f'<text x="{sx(pp) + 6:.1f}" y="{yc + 5:.1f}" class="lb">{E(fv(pp + nn))}</text>')
            else:
                bh = 20 if len(series) == 1 else 12
                for j, (s, c) in enumerate(zip(series, cols)):
                    v = s["values"][k]
                    if v is None:
                        continue
                    yb = yc - (bh * len(series)) / 2 + j * bh + (0 if len(series) == 1 else 1)
                    xa, xb = sorted((sx(0 if a <= 0 <= b else a), sx(v)))
                    out.append(f'<rect x="{xa:.1f}" y="{yb:.1f}" width="{max(0.5, xb - xa):.1f}" '
                               f'height="{bh - (0 if len(series) == 1 else 2)}" rx="2" fill="{c}"/>')
                    lx, anc = (xb + 6, "start") if v >= 0 else (xa - 6, "end")
                    out.append(f'<text x="{lx:.1f}" y="{yb + bh / 2 + 4:.1f}" text-anchor="{anc}" '
                               f'class="{"lb" if len(series) == 1 else "tk"}">{E(fv(v))}</text>')
        if a < 0 < b:
            out.append(f'<line x1="{sx(0):.1f}" x2="{sx(0):.1f}" y1="{top}" y2="{top + per * n}" class="zl"/>')
        if ch["y_title"]:
            out.append(f'<text x="{(x0 + x1) / 2:.1f}" y="{hgt - 6:.0f}" text-anchor="middle" class="at">'
                       f'{E(ch["y_title"])}</text>')
    else:
        slot_chars = max(6, int((width - 120) / n / 7.0))
        lines = max(len(_wrap(c, slot_chars, 3)) for c in cats) if cats else 1
        hgt = 380 if t != "line" else 350
        pad_l = 18 + (24 if ch["y_title"] else 0) + 8 * max(len(tf(x)) for x in ticks)
        top = 14 + leg_h
        bot = hgt - (14 + 16 * lines + (26 if ch["x_title"] else 0) + (16 if t == "waterfall" else 0))
        x0, x1 = pad_l, width - (70 if (t == "line" and len(series) > 1) else 16)
        sy = lambda v: bot - (v - a) / (b - a) * (bot - top)
        slot = (x1 - x0) / n
        out.append(f'<svg class="cv" viewBox="0 0 {width} {hgt}" width="100%" role="img" aria-label="{label}">')
        for tv in ticks:
            out.append(f'<line x1="{x0}" x2="{x1}" y1="{sy(tv):.1f}" y2="{sy(tv):.1f}" class="gl"/>'
                       f'<text x="{x0 - 8}" y="{sy(tv) + 4:.1f}" text-anchor="end" class="tk">{E(tf(tv))}</text>')
        if a < 0 < b:
            out.append(f'<line x1="{x0}" x2="{x1}" y1="{sy(0):.1f}" y2="{sy(0):.1f}" class="zl"/>')
        for k, cat in enumerate(cats):
            for j, l in enumerate(_wrap(cat, slot_chars, 3)):
                out.append(f'<text x="{x0 + slot * k + slot / 2:.1f}" y="{bot + 18 + 15 * j:.1f}" text-anchor="middle"'
                           f' class="tk">{E(l)}</text>')
        if t == "waterfall":
            bw = slot * 0.62
            for k, (cat, l0, l1, kind, v) in enumerate(bars):
                x = x0 + slot * k + (slot - bw) / 2
                col = TOTAL if kind == "total" else (up if kind == "up" else down)
                ya, yb = sy(max(l1, a)), sy(max(l0, a))
                out.append(f'<rect x="{x:.1f}" y="{ya:.1f}" width="{bw:.1f}" height="{max(1.5, yb - ya):.1f}" rx="3" '
                           f'fill="{col}"/>')
                txt = fv(v) if kind == "total" else _chart_fmt(ch, signed=True)(v)
                out.append(f'<text x="{x + bw / 2:.1f}" y="{ya - 7:.1f}" text-anchor="middle" class="lb">{E(txt)}</text>')
                if k < len(bars) - 1:
                    lvl = l1 if kind in ("total", "up") else l0
                    if kind == "total" and v < 0:
                        lvl = l0
                    out.append(f'<line x1="{x + bw:.1f}" x2="{x + slot:.1f}" y1="{sy(lvl):.1f}" y2="{sy(lvl):.1f}" '
                               f'class="cn"/>')
            if a > 0:
                out.append(f'<text x="{x0}" y="{hgt - 6}" class="tk">Axis starts at {E(tf(a))}</text>')
        elif t == "line":
            for j, (s, c) in enumerate(zip(series, cols)):
                pts = [(x0 + slot * k + slot / 2, sy(v)) for k, v in enumerate(s["values"]) if v is not None]
                if len(pts) > 1:
                    out.append(f'<polyline points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" '
                               f'stroke="{c}" stroke-width="2.6" stroke-linejoin="round"/>')
                for x, y in pts:
                    out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.6" fill="{c}"/>')
                vals = [(k, v) for k, v in enumerate(s["values"]) if v is not None]
                if len(series) == 1 and len(vals) <= 12:
                    for k, v in vals:
                        out.append(f'<text x="{x0 + slot * k + slot / 2:.1f}" y="{sy(v) - 10:.1f}" '
                                   f'text-anchor="middle" class="lb">{E(fv(v))}</text>')
                elif vals:
                    k, v = vals[-1]
                    out.append(f'<text x="{x0 + slot * k + slot / 2 + 8:.1f}" y="{sy(v) + 4:.1f}" class="lb" '
                               f'style="fill:{c}">{E(fv(v))}</text>')
        else:
            stacked = t == "stacked_column"
            gw = slot * (0.62 if stacked or len(series) == 1 else 0.78)
            for k in range(len(cats)):
                gx = x0 + slot * k + (slot - gw) / 2
                pp, nn = 0.0, 0.0
                for j, (s, c) in enumerate(zip(series, cols)):
                    v = s["values"][k]
                    if v is None:
                        continue
                    if stacked:
                        s0, s1 = (pp, pp + v) if v >= 0 else (nn + v, nn)
                        pp, nn = (pp + v, nn) if v >= 0 else (pp, nn + v)
                        out.append(f'<rect x="{gx:.1f}" y="{sy(s1):.1f}" width="{gw:.1f}" '
                                   f'height="{max(0.5, sy(s0) - sy(s1)):.1f}" fill="{c}"/>')
                    else:
                        bw = gw / len(series)
                        x = gx + j * bw
                        ya, yb = sorted((sy(v), sy(max(a, 0) if a <= 0 <= b else a)))
                        out.append(f'<rect x="{x + 1:.1f}" y="{ya:.1f}" width="{max(1, bw - 2):.1f}" '
                                   f'height="{max(0.5, yb - ya):.1f}" rx="2" fill="{c}"/>')
                        if len(series) <= 2 and n <= 14:
                            ty = ya - 7 if v >= 0 else yb + 16
                            out.append(f'<text x="{x + bw / 2:.1f}" y="{ty:.1f}" text-anchor="middle" '
                                       f'class="{"lb" if len(series) == 1 else "tk"}">{E(fv(v))}</text>')
                if stacked:
                    out.append(f'<text x="{gx + gw / 2:.1f}" y="{sy(pp) - 7:.1f}" text-anchor="middle" class="lb">'
                               f'{E(fv(pp + nn))}</text>')
        if ch["y_title"]:
            out.append(f'<text transform="translate(16,{(top + bot) / 2:.1f}) rotate(-90)" text-anchor="middle" '
                       f'class="at">{E(ch["y_title"])}</text>')
        if ch["x_title"]:
            out.append(f'<text x="{(x0 + x1) / 2:.1f}" y="{hgt - 8 - (16 if t == "waterfall" and a > 0 else 0)}" '
                       f'text-anchor="middle" class="at">{E(ch["x_title"])}</text>')
    if legend:
        x = 10
        for name, c in legend:
            out.append(f'<rect x="{x}" y="8" width="14" height="14" rx="3" fill="{c}"/>'
                       f'<text x="{x + 20}" y="20" class="tk">{E(_wrap(name, 40, 1)[0])}</text>')
            x += 34 + 7.2 * min(40, len(name))
    out.append("</svg>")
    return "".join(out)


def _chart_png(ch, m, width_in=6.5, dpi=200):
    """The chart as PNG bytes drawn with matplotlib, or None when matplotlib is not installed."""
    try:
        import logging
        import warnings
        import matplotlib
        matplotlib.use("Agg")
        warnings.filterwarnings("ignore", message="Glyph .* missing from font")
        import matplotlib.pyplot as plt
        logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)
    except Exception:  # noqa: BLE001 - the document is still complete without the picture
        return None
    plt.rcParams.update({"font.family": "sans-serif", "svg.hashsalt": "cwkit",
                         "font.sans-serif": ["Calibri", "Carlito", "Segoe UI", "Arial", "DejaVu Sans"],
                         "font.size": 9, "axes.edgecolor": "#C8D1DC", "axes.labelcolor": SUBTLE,
                         "xtick.color": SUBTLE, "ytick.color": SUBTLE})
    t, cats, series = ch["type"], ch["categories"], ch["series"]
    fv, cols = _chart_fmt(ch), _series_colours(ch)
    n = max(1, len(cats))
    h = 3.4 if t != "bar" and t != "stacked_bar" else min(6.0, 1.0 + 0.34 * n * (1 if len(series) == 1 else 1.4))
    fig, ax = plt.subplots(figsize=(width_in, h))
    try:
        if ch["title"]:
            ax.set_title(ch["title"], loc="left", fontsize=10.5, fontweight="bold", color=INK, pad=10)
        for sp in ("top", "right"):
            ax.spines[sp].set_visible(False)
        if t == "doughnut":
            vals = [max(0.0, v or 0.0) for v in series[0]["values"]] if series else []
            if sum(vals) > 0:
                wedges, _ = ax.pie(vals, colors=[PALETTE[k % len(PALETTE)] for k in range(len(vals))], startangle=90,
                                   counterclock=False, wedgeprops={"width": 0.36, "edgecolor": "white"})
                tot = sum(vals)
                ax.legend(wedges, [f"{c}  {fv(v)} ({fmt_pct(v / tot, 0)})" for c, v in zip(cats, vals)],
                          loc="center left", bbox_to_anchor=(1.0, 0.5), frameon=False, fontsize=8.5)
                ax.text(0, 0, fv(tot), ha="center", va="center", fontsize=12, fontweight="bold", color=INK)
            ax.set_aspect("equal")
        elif t in ("bar", "stacked_bar"):
            y = list(range(len(cats)))[::-1]
            lab = ["\n".join(_wrap(c, 28, 2)) for c in cats]
            if t == "stacked_bar":
                left = [0.0] * len(cats)
                for s, c in zip(series, cols):
                    v = [x or 0.0 for x in s["values"]]
                    ax.barh(y, v, left=left, color=c, label=s["name"], height=0.6)
                    left = [p + q for p, q in zip(left, v)]
            else:
                bh = 0.7 / max(1, len(series))
                for j, (s, c) in enumerate(zip(series, cols)):
                    yy = [k + (len(series) - 1) * bh / 2 - j * bh for k in y]
                    bars = ax.barh(yy, [x or 0.0 for x in s["values"]], height=bh * 0.92, color=c, label=s["name"])
                    ax.bar_label(bars, labels=[fv(x) if x is not None else "" for x in s["values"]], padding=3,
                                 fontsize=8, color=INK)
            ax.set_yticks(y, lab)
            ax.grid(axis="x", color="#E5E9F0", linewidth=0.8)
            ax.set_axisbelow(True)
            if ch["y_title"]:
                ax.set_xlabel(ch["y_title"])
        else:
            x = list(range(len(cats)))
            lab = ["\n".join(_wrap(c, max(6, int(70 / n)), 3)) for c in cats]
            if t == "waterfall":
                bars = _waterfall(ch)
                up, down = (TONES["good"][0], TONES["bad"][0]) if ch["increase_is_good"] else (
                    TONES["bad"][0], TONES["good"][0])
                a = _waterfall_axis_min(bars)
                colours = [TOTAL if k == "total" else (up if k == "up" else down) for _, _, _, k, _ in bars]
                bottoms = [max(l0, a) for _, l0, _, _, _ in bars]
                heights = [max(l1, a) - max(l0, a) for _, l0, l1, _, _ in bars]
                rects = ax.bar(x, heights, bottom=bottoms, color=colours, width=0.62)
                sfv = _chart_fmt(ch, signed=True)
                ax.bar_label(rects, labels=[fv(v) if k == "total" else sfv(v) for _, _, _, k, v in bars], padding=2,
                             fontsize=8, color=INK, fontweight="bold")
                if a > 0:
                    ax.set_ylim(bottom=a)
                    ax.text(0, -0.2, f"Axis starts at {_chart_fmt(ch)(a)}", transform=ax.transAxes, fontsize=7.5,
                            color=SUBTLE)
            elif t == "line":
                for s, c in zip(series, cols):
                    xs = [k for k, v in enumerate(s["values"]) if v is not None]
                    ax.plot(xs, [s["values"][k] for k in xs], marker="o", color=c, linewidth=2, markersize=4,
                            label=s["name"])
                    if xs:
                        ax.annotate(fv(s["values"][xs[-1]]), (xs[-1], s["values"][xs[-1]]), textcoords="offset points",
                                    xytext=(6, 0), va="center", fontsize=8, color=c, fontweight="bold")
            else:
                stacked = t == "stacked_column"
                bw = 0.62 if stacked or len(series) == 1 else 0.78 / len(series)
                bottom = [0.0] * len(cats)
                for j, (s, c) in enumerate(zip(series, cols)):
                    v = [q or 0.0 for q in s["values"]]
                    xx = x if stacked else [k - 0.39 + bw * (j + 0.5) for k in x]
                    rects = ax.bar(xx, v, width=bw * 0.94, bottom=bottom if stacked else None, color=c, label=s["name"])
                    if not stacked and len(series) <= 2:
                        ax.bar_label(rects, labels=[fv(q) if q is not None else "" for q in s["values"]], padding=2,
                                     fontsize=7.5, color=INK)
                    if stacked:
                        bottom = [p + q for p, q in zip(bottom, v)]
            ax.set_xticks(x, lab)
            ax.grid(axis="y", color="#E5E9F0", linewidth=0.8)
            ax.set_axisbelow(True)
            if ch["y_title"]:
                ax.set_ylabel(ch["y_title"])
            if ch["x_title"]:
                ax.set_xlabel(ch["x_title"])
        if t != "doughnut":
            from matplotlib.ticker import FuncFormatter
            axis = ax.xaxis if t in ("bar", "stacked_bar") else ax.yaxis
            axis.set_major_formatter(FuncFormatter(lambda v, _p: _chart_fmt(ch, decimals=None)(v)
                                                   if ch["format"] == "pct" else fmt_num(v, None)))
            if len(series) > 1:
                ax.legend(frameon=False, fontsize=8, loc="upper left", bbox_to_anchor=(0, 1.02), ncol=min(4, len(series)))
        buf = io.BytesIO()
        fig.savefig(buf, format="png", dpi=dpi, bbox_inches="tight", facecolor="white", metadata={"Software": None})
        return buf.getvalue()
    except Exception:  # noqa: BLE001 - a chart that cannot be drawn is left out, the rest of the document stays
        return None
    finally:
        plt.close(fig)


# ============================================================================================ workbook
XL_FONT = "Calibri"
TAB_REVIEW, TAB_DATA, TAB_REF = "#7FB2E5", "#9DB7D5", "#C9D3DF"
_XL_WHITE = "#FFFFFF"


def _xl_ref(r, c, absolute=False):
    s, n = "", c + 1
    while n:
        n, rem = divmod(n - 1, 26)
        s = chr(65 + rem) + s
    return f"${s}${r + 1}" if absolute else f"{s}{r + 1}"


# Advance widths of Calibri (measured on its metric twin Carlito) for characters 32 to 126, in hundredths of an
# em, regular then bold. They let the kit predict how text wraps in a cell, so row heights fit the text.
_CW_R = [23, 33, 40, 50, 51, 71, 68, 22, 30, 30, 50, 50, 25, 31, 25, 39, 51, 51, 51, 51, 51, 51, 51, 51, 51, 51, 27, 27,
         50, 50, 50, 46, 89, 58, 54, 53, 62, 49, 46, 63, 62, 25, 32, 52, 42, 85, 65, 66, 52, 67, 54, 46, 49, 64, 57, 89,
         52, 49, 47, 31, 39, 31, 50, 50, 29, 48, 53, 42, 53, 50, 31, 47, 53, 23, 24, 45, 23, 80, 53, 53, 53, 53, 35, 39,
         33, 53, 45, 71, 43, 45, 40, 31, 46, 31, 50]
_CW_B = [23, 33, 44, 50, 51, 73, 70, 23, 31, 31, 50, 50, 26, 31, 27, 43, 51, 51, 51, 51, 51, 51, 51, 51, 51, 51, 28, 28,
         50, 50, 50, 46, 90, 61, 56, 53, 63, 49, 46, 64, 63, 27, 33, 55, 42, 87, 66, 68, 53, 69, 56, 47, 50, 65, 59, 91,
         55, 52, 48, 32, 43, 32, 50, 50, 30, 49, 54, 42, 54, 50, 32, 47, 54, 25, 26, 48, 25, 81, 54, 54, 54, 54, 36, 40,
         35, 54, 47, 75, 46, 47, 40, 34, 48, 34, 50]


def _text_px(t, pt, bold=False):
    """Width in pixels (96 dpi) of text set in Calibri at pt points."""
    tab, em = (_CW_B if bold else _CW_R), 0
    for ch in t:
        o = ord(ch)
        em += tab[o - 32] if 32 <= o < 127 else (100 if o >= 0x2E80 else 56)
    return em / 100.0 * pt * 4.0 / 3.0


def _px_lines(text, avail, pt, bold=False):
    """Lines that text needs when it wraps at word boundaries in avail pixels."""
    space, lines, cur = _text_px(" ", pt, bold), 0, 0.0
    for para in str(text or "").split("\n"):
        lines += 1
        cur = 0.0
        for w in para.split():
            wp = _text_px(w, pt, bold)
            if cur and cur + space + wp > avail:
                lines += 1
                cur = 0.0
            while wp > avail:
                lines += 1
                wp -= avail
            cur = cur + (space if cur else 0) + wp
    return max(1, lines)


def _xl_lines(text, width, size=10.5, caps=False, bold=False, indent=True):
    """Wrapped line count of text in a cell (or merged range) width Excel units wide."""
    avail = width * 7.3 * 0.95 - (15 if indent else 7)
    return _px_lines(str(text or "").upper() if caps else text, max(20.0, avail), size, bold)


def _xl_h(lines, size=10.5, pad=6):
    return min(409, round(lines * size * 1.3 + pad, 1))


def _spans(total, k):
    """Split total grid columns into k near-equal (start, end) spans."""
    base, extra, out, c = total // k, total % k, [], 0
    for i in range(k):
        w = base + (1 if i < extra else 0)
        out.append((c, c + w - 1))
        c += w
    return out


def _alloc(total, weights, mins):
    """Share total grid columns in proportion to weights (largest remainder), each at least its minimum."""
    n = len(weights)
    if not n:
        return []
    mins = [max(1, x) for x in mins]
    while sum(mins) > total and max(mins) > 1:
        mins[mins.index(max(mins))] -= 1
    tw = sum(weights) or 1
    raw = [total * w / tw for w in weights]
    got = [max(mins[i], int(raw[i])) for i in range(n)]
    while sum(got) > total:
        i = max((i for i in range(n) if got[i] > mins[i]), key=lambda i: got[i] - raw[i], default=None)
        if i is None:
            break
        got[i] -= 1
    for i in sorted(range(n), key=lambda i: -(raw[i] - got[i]))[:max(0, total - sum(got))]:
        got[i] += 1
    out, c = [], 0
    for g in got:
        out.append((c, c + g - 1))
        c += g
    return out


def _xl_numfmt(col, d):
    t = col["type"]
    if t == "pct":
        body = "0" + ("." + "0" * d if d else "") + "%"
    elif t == "date":
        return "d mmm yyyy"
    else:
        body = "#,##0" + ("." + "0" * d if d else "")
    return f"+{body};-{body};{body}" if col.get("signed") else body


class _XW:
    """Workbook writer on xlsxwriter: formulas keep their calculated values and charts are native."""
    engine = "xlsxwriter"

    def __init__(self, path, props):
        self.wb = xlsxwriter.Workbook(path, {"in_memory": True, "strings_to_formulas": False,
                                             "strings_to_urls": False, "strings_to_numbers": False})
        self.wb.set_properties(props)
        self.wb.set_calc_mode("auto")
        self.cache, self.pending, self.data_row, self.heights = {}, [], 0, {}

    def fmt(self, st):
        key = tuple(sorted(st.items()))
        f = self.cache.get(key)
        if f is None:
            base = {"font_name": XL_FONT, "font_size": 10.5, "valign": "vcenter", "font_color": INK}
            base.update(st)
            f = self.cache[key] = self.wb.add_format(base)
        return f

    def sheet(self, name, tab=None):
        ws = self.wb.add_worksheet(name)
        if tab:
            ws.set_tab_color(tab)
        ws.hide_gridlines(2)
        return ws

    def col(self, ws, c, w):
        ws.set_column(c, c, w)

    def rowh(self, ws, r, h):
        ws.set_row(r, h)
        self.heights[(ws.name, r)] = h

    def breaks(self, ws, rows):
        if rows:
            ws.set_h_pagebreaks(sorted(set(rows)))

    def put(self, ws, r, c, v, st):
        f = self.fmt(st)
        if v is None or (isinstance(v, str) and v == ""):
            ws.write_blank(r, c, None, f)
        elif isinstance(v, bool):
            ws.write_string(r, c, "Yes" if v else "No", f)
        elif isinstance(v, (int, float)):
            ws.write_number(r, c, v, f)
        elif isinstance(v, dt.date):
            ws.write_datetime(r, c, dt.datetime(v.year, v.month, v.day), f)
        else:
            ws.write_string(r, c, str(v)[:32000], f)

    def formula(self, ws, r, c, f_, cached, st):
        ws.write_formula(r, c, f_, self.fmt(st), cached if cached is not None else "")

    def merge(self, ws, r1, c1, r2, c2, v, st):
        if r1 == r2 and c1 == c2:
            return self.put(ws, r1, c1, v, st)
        f = self.fmt(st)
        ws.merge_range(r1, c1, r2, c2, "", f)
        if v not in (None, ""):
            self.put(ws, r1, c1, v, st)

    def rich(self, ws, r, c, runs, st, c2=None):
        runs = [(t, x) for t, x in runs if t]
        if c2 is not None and c2 != c:
            ws.merge_range(r, c, r, c2, "", self.fmt(st))
        if len(runs) < 2:
            return self.put(ws, r, c, runs[0][0] if runs else "", dict(st, **(runs[0][1] if runs else {})))
        parts = []
        for t, x in runs:
            parts += [self.fmt(x), t]
        ws.write_rich_string(r, c, *parts, self.fmt(st))

    def link(self, ws, r, c, sheet, text, st, c2=None):
        if c2 is not None and c2 != c:
            ws.merge_range(r, c, r, c2, "", self.fmt(st))
        ws.write_url(r, c, "internal:'" + sheet.replace("'", "''") + "'!A1", self.fmt(st), string=text)

    def url(self, ws, r, c, url, text, st):
        ws.write_url(r, c, url, self.fmt(st), string=text or url)

    def view(self, ws, zoom=100, freeze=None, filt=None):
        ws.set_zoom(zoom)
        if freeze:
            ws.freeze_panes(*freeze)
        if filt:
            ws.autofilter(*filt)

    def page(self, ws, footer, repeat=None):
        ws.set_landscape()
        ws.set_paper(9)
        ws.fit_to_pages(1, 0)
        ws.set_margins(left=0.4, right=0.4, top=0.5, bottom=0.55)
        ws.set_footer(footer)
        if repeat is not None:
            ws.repeat_rows(repeat)

    def activate(self, ws):
        ws.activate()
        ws.set_first_sheet()

    def chart(self, ws, r, c, ch, w, h):
        """Insert a native chart of ch at (r, c), w by h pixels. Its data goes on the hidden 'Chart data' sheet."""
        t, cats, ser = ch["type"], ch["categories"], ch["series"]
        if not cats or not ser:
            return
        d = _chart_decimals(ch)
        nf = ("0" + ("." + "0" * d if d else "") + "%") if ch["format"] == "pct" else ("#,##0" + ("." + "0" * d if d
                                                                                              else ""))
        r0 = self.data_row
        bars = _waterfall(ch) if t == "waterfall" else None
        if bars and any(b[1] < 0 for b in bars):
            t, bars = "column", None
        if bars:
            fv, sfv = _chart_fmt(ch), _chart_fmt(ch, signed=True)
            rows = [["\n".join(_wrap(cat, 14, 3)) + "\n" + (fv(v) if k == "total" else sfv(v)),
                     lo if k != "total" else 0, hi - lo if k == "up" else 0, hi - lo if k == "down" else 0,
                     hi if k == "total" else 0] for cat, lo, hi, k, v in bars]
            head = ["Step", "Base", "Increase", "Decrease", "Total"]
        else:
            wrap = 16 if t in ("column", "stacked_column", "line") else 60
            rows = [["\n".join(_wrap(cat, wrap, 3))] + [sr["values"][k] for sr in ser] for k, cat in enumerate(cats)]
            head = [ch["x_title"] or "Category"] + [sr["name"] for sr in ser]
        self.pending.append((r0, [ch["title"]], head, rows))
        self.data_row += len(rows) + 4
        D, a, b = "Chart data", r0 + 2, r0 + 1 + len(rows)
        kind = {"column": ("column", None), "stacked_column": ("column", "stacked"), "bar": ("bar", None),
                "stacked_bar": ("bar", "stacked"), "line": ("line", None), "doughnut": ("doughnut", None),
                "waterfall": ("column", "stacked")}[t]
        cht = self.wb.add_chart({"type": kind[0], "subtype": kind[1]} if kind[1] else {"type": kind[0]})
        font = {"name": XL_FONT, "size": 9, "color": SUBTLE}
        cref = [D, a, 0, b, 0]
        if bars:
            up, down = (TONES["good"][0], TONES["bad"][0]) if ch["increase_is_good"] else (TONES["bad"][0],
                                                                                          TONES["good"][0])
            cht.add_series({"name": "Base", "categories": cref, "values": [D, a, 1, b, 1], "fill": {"none": True},
                            "border": {"none": True}})
            for k, (nm, col) in enumerate((("Increase", up), ("Decrease", down), ("Total", TOTAL)), start=2):
                cht.add_series({"name": nm, "categories": cref, "values": [D, a, k, b, k], "fill": {"color": col},
                                "border": {"none": True}, "gap": 55})
            cht.set_legend({"position": "top", "delete_series": [0], "font": font})
        elif t == "doughnut":
            cht.add_series({"name": ser[0]["name"], "categories": cref, "values": [D, a, 1, b, 1],
                            "points": [{"fill": {"color": PALETTE[k % len(PALETTE)]}, "border": {"color": "#FFFFFF"}}
                                       for k in range(len(cats))],
                            "data_labels": {"percentage": True, "font": {"name": XL_FONT, "size": 9, "bold": True,
                                                                         "color": "#FFFFFF"}}})
            cht.set_hole_size(55)
            cht.set_legend({"position": "right", "font": dict(font, size=9.5, color=INK)})
        else:
            cols = _series_colours(ch)
            labels = (t in ("column", "bar") and len(ser) <= 2 and len(cats) <= 14) or (t == "line" and len(ser) == 1
                                                                                         and len(cats) <= 12)
            for k, (sr, col) in enumerate(zip(ser, cols), start=1):
                o = {"name": sr["name"], "categories": cref, "values": [D, a, k, b, k]}
                if t == "line":
                    o["line"] = {"color": col, "width": 2.25}
                    o["marker"] = {"type": "circle", "size": 5, "fill": {"color": col}, "border": {"color": col}}
                else:
                    o["fill"] = {"color": col}
                    o["border"] = {"none": True}
                    o["gap"] = 70 if len(ser) > 1 else 55
                if labels:
                    o["data_labels"] = {"value": True, "num_format": nf, "position": "above" if t == "line" else
                                        "outside_end", "font": {"name": XL_FONT, "size": 8.5, "color": INK}}
                cht.add_series(o)
            cht.set_legend({"position": "top", "font": font} if len(ser) > 1 else {"none": True})
        amin = _waterfall_axis_min(bars) if bars else 0
        title = (ch["title"] or " ") + (f" (axis starts at {_chart_fmt(ch)(amin)})" if amin > 0 else "")
        cht.set_title({"name": title, "overlay": False,
                       "name_font": {"name": XL_FONT, "size": 11, "bold": True, "color": INK}})
        if t != "doughnut":
            val = {"num_format": nf, "num_font": font, "line": {"none": True},
                   "major_gridlines": {"visible": True, "line": {"color": "#E5E9F0"}}}
            if ch["y_title"]:
                val.update({"name": ch["y_title"], "name_font": {"name": XL_FONT, "size": 9, "bold": False,
                                                                  "color": SUBTLE}})
            cat = {"num_font": dict(font, color=INK), "line": {"color": "#C8D1DC"}}
            if ch["x_title"]:
                cat.update({"name": ch["x_title"], "name_font": {"name": XL_FONT, "size": 9, "bold": False,
                                                                  "color": SUBTLE}})
            if amin > 0:
                val["min"] = amin
            if kind[0] == "bar":
                cat["reverse"] = True
                cat["crossing"] = "max"
            cht.set_x_axis(cat)
            cht.set_y_axis(val)
        cht.set_chartarea({"border": {"color": LINE}, "fill": {"color": "#FFFFFF"}})
        cht.set_size({"width": int(w), "height": int(h)})
        ws.insert_chart(r, c, cht, {"x_offset": 2, "y_offset": 4, "object_position": 3})

    def close(self):
        if self.pending:
            ds = self.wb.add_worksheet("Chart data")
            ds.hide()
            ds.set_column(0, 0, 30)
            ds.set_column(1, 8, 13)
            bold = self.fmt({"bold": True})
            for r0, title, head, rows in self.pending:
                ds.write_row(r0, 0, title, bold)
                ds.write_row(r0 + 1, 0, head, bold)
                for k, row in enumerate(rows):
                    ds.write_row(r0 + 2 + k, 0, [x if x is not None else "" for x in row])
        self.wb.close()


class _OW:
    """Workbook writer on openpyxl, used only when xlsxwriter is not installed. It writes calculated values in place
    of formulas (openpyxl cannot store a formula's value, and some viewers do not recalculate), and simpler native
    charts. The layout is the same."""
    engine = "openpyxl"

    def __init__(self, path, props):
        import openpyxl
        self.path, self.props = path, props
        self.wb = openpyxl.Workbook()
        self.wb.remove(self.wb.active)
        self.cache, self.data_ws, self.data_row, self.heights = {}, None, 0, {}

    @staticmethod
    def _c(h):
        return "FF" + _hex(h, INK).lstrip("#").upper()

    def _style(self, st):
        key = tuple(sorted(st.items()))
        if key not in self.cache:
            from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
            s = dict({"font_name": XL_FONT, "font_size": 10.5, "valign": "vcenter", "font_color": INK}, **st)
            font = Font(name=s["font_name"], size=s["font_size"], bold=bool(s.get("bold")),
                        italic=bool(s.get("italic")), color=self._c(s["font_color"]),
                        underline="single" if s.get("underline") else None)
            fill = PatternFill("solid", fgColor=self._c(s["bg_color"])) if s.get("bg_color") else None
            al = Alignment(horizontal=s.get("align") if s.get("align") in ("left", "center", "right") else None,
                           vertical={"vcenter": "center", "top": "top", "bottom": "bottom"}.get(s.get("valign"),
                                                                                              "center"),
                           wrap_text=bool(s.get("text_wrap")), indent=float(s.get("indent", 0)))
            sides = {}
            for edge in ("left", "right", "top", "bottom"):
                w = s.get(edge, s.get("border"))
                if w:
                    sides[edge] = Side(style={2: "medium", 5: "thick"}.get(int(w), "thin"),
                                       color=self._c(s.get(edge + "_color", s.get("border_color", LINE))))
            self.cache[key] = (font, fill, al, Border(**sides) if sides else None, s.get("num_format"))
        return self.cache[key]

    def _apply(self, cell, st):
        font, fill, al, border, nf = self._style(st)
        cell.font, cell.alignment = font, al
        if fill:
            cell.fill = fill
        if border:
            cell.border = border
        if nf:
            cell.number_format = nf

    def sheet(self, name, tab=None):
        ws = self.wb.create_sheet(name)
        if tab:
            ws.sheet_properties.tabColor = _hex(tab, ACCENT).lstrip("#").upper()
        ws.sheet_view.showGridLines = False
        return ws

    def col(self, ws, c, w):
        from openpyxl.utils import get_column_letter
        ws.column_dimensions[get_column_letter(c + 1)].width = w

    def rowh(self, ws, r, h):
        ws.row_dimensions[r + 1].height = h
        self.heights[(ws.title, r)] = h

    def breaks(self, ws, rows):
        from openpyxl.worksheet.pagebreak import Break
        for r in sorted(set(rows)):
            ws.row_breaks.append(Break(id=r))

    def put(self, ws, r, c, v, st):
        cell = ws.cell(row=r + 1, column=c + 1)
        if isinstance(v, bool):
            v = "Yes" if v else "No"
        elif isinstance(v, dt.date) and not isinstance(v, dt.datetime):
            v = dt.datetime(v.year, v.month, v.day)
        elif isinstance(v, str):
            v = v[:32000] or None
        cell.value = v
        self._apply(cell, st)

    def formula(self, ws, r, c, f_, cached, st):
        self.put(ws, r, c, cached, st)

    def merge(self, ws, r1, c1, r2, c2, v, st):
        if (r1, c1) != (r2, c2):
            ws.merge_cells(start_row=r1 + 1, start_column=c1 + 1, end_row=r2 + 1, end_column=c2 + 1)
            for rr in range(r1, r2 + 1):
                for cc in range(c1, c2 + 1):
                    self._apply(ws.cell(row=rr + 1, column=cc + 1), st)
        self.put(ws, r1, c1, v, st)

    def rich(self, ws, r, c, runs, st, c2=None):
        runs = [(t, x) for t, x in runs if t]
        self.merge(ws, r, c, r, c2 if c2 is not None else c, "".join(t for t, _ in runs), st)
        try:
            from openpyxl.cell.rich_text import CellRichText, TextBlock
            from openpyxl.cell.text import InlineFont
            if len(runs) > 1:
                parts = []
                for t, x in runs:
                    y = dict(st, **x)
                    parts.append(TextBlock(InlineFont(rFont=XL_FONT, sz=y.get("font_size", 10.5),
                                                      b=bool(y.get("bold")), i=bool(y.get("italic")),
                                                      color=self._c(y.get("font_color", INK))), t))
                ws.cell(row=r + 1, column=c + 1).value = CellRichText(parts)
        except ImportError:
            pass

    def link(self, ws, r, c, sheet, text, st, c2=None):
        self.merge(ws, r, c, r, c2 if c2 is not None else c, text, st)
        ws.cell(row=r + 1, column=c + 1).hyperlink = "#'" + sheet.replace("'", "''") + "'!A1"

    def url(self, ws, r, c, url, text, st):
        self.put(ws, r, c, text or url, st)
        ws.cell(row=r + 1, column=c + 1).hyperlink = url

    def view(self, ws, zoom=100, freeze=None, filt=None):
        ws.sheet_view.zoomScale = zoom
        if freeze:
            ws.freeze_panes = ws.cell(row=freeze[0] + 1, column=freeze[1] + 1)
        if filt:
            ws.auto_filter.ref = f"{_xl_ref(filt[0], filt[1])}:{_xl_ref(filt[2], filt[3])}"

    def page(self, ws, footer, repeat=None):
        ws.page_setup.orientation, ws.page_setup.paperSize = "landscape", 9
        ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.page_margins.left = ws.page_margins.right = 0.4
        ws.page_margins.top, ws.page_margins.bottom = 0.5, 0.55
        left, _, right = footer.partition("&R")
        ws.oddFooter.left.text, ws.oddFooter.left.size = left.replace("&L", "").replace("&8", ""), 8
        ws.oddFooter.right.text, ws.oddFooter.right.size = right.replace("&8", ""), 8
        if repeat is not None:
            ws.print_title_rows = f"{repeat + 1}:{repeat + 1}"

    def activate(self, ws):
        self.wb.active = self.wb.worksheets.index(ws)
        for w in self.wb.worksheets:
            w.sheet_view.tabSelected = w is ws

    def chart(self, ws, r, c, ch, w, h):
        from openpyxl.chart import BarChart, DoughnutChart, LineChart, Reference
        from openpyxl.chart.label import DataLabelList
        t, cats, ser = ch["type"], ch["categories"], ch["series"]
        if not cats or not ser:
            return
        if self.data_ws is None:
            self.data_ws = self.wb.create_sheet("Chart data")
            self.data_ws.sheet_state = "hidden"
        D, r0 = self.data_ws, self.data_row + 1
        bars = _waterfall(ch) if t == "waterfall" else None
        if bars and any(b[1] < 0 for b in bars):
            t, bars = "column", None
        if bars:
            head = ["Step", "Base", "Increase", "Decrease", "Total"]
            rows = [[cat, lo if k != "total" else 0, hi - lo if k == "up" else 0, hi - lo if k == "down" else 0,
                     hi if k == "total" else 0] for cat, lo, hi, k, _v in bars]
        else:
            head = ["Category"] + [s["name"] for s in ser]
            rows = [[cat] + [s["values"][k] for s in ser] for k, cat in enumerate(cats)]
        D.cell(row=r0, column=1, value=ch["title"])
        for j, x in enumerate(head):
            D.cell(row=r0 + 1, column=j + 1, value=x)
        for i, row in enumerate(rows):
            for j, x in enumerate(row):
                D.cell(row=r0 + 2 + i, column=j + 1, value=x)
        self.data_row += len(rows) + 4
        a, b = r0 + 2, r0 + 1 + len(rows)
        if t == "doughnut":
            cht = DoughnutChart(holeSize=55)
        elif t == "line":
            cht = LineChart()
        else:
            cht = BarChart()
            cht.type = "bar" if t in ("bar", "stacked_bar") else "col"
            if t in ("stacked_bar", "stacked_column", "waterfall"):
                cht.grouping, cht.overlap = "stacked", 100
        cht.add_data(Reference(D, min_col=2, max_col=len(head), min_row=r0 + 1, max_row=b), titles_from_data=True)
        cht.set_categories(Reference(D, min_col=1, min_row=a, max_row=b))
        cols = [None, TONES["bad" if not ch["increase_is_good"] else "good"][0],
                TONES["good" if not ch["increase_is_good"] else "bad"][0], TOTAL] if bars else _series_colours(ch)
        for k, s in enumerate(cht.series):
            if t == "doughnut":
                break
            col = cols[k % len(cols)]
            if col is None:
                s.graphicalProperties.noFill = True
                s.graphicalProperties.line.noFill = True
            elif t == "line":
                s.graphicalProperties.line.solidFill = col.lstrip("#")
                s.graphicalProperties.line.width = 28000
            else:
                s.graphicalProperties.solidFill = col.lstrip("#")
                s.graphicalProperties.line.noFill = True
            if len(ser) == 1 or bars:
                if col is not None:
                    s.dLbls = DataLabelList()
                    s.dLbls.showVal = True
                    for att in ("showSerName", "showCatName", "showLegendKey", "showPercent"):
                        setattr(s.dLbls, att, False)
        cht.title = ch["title"] or None
        if t != "doughnut":
            cht.y_axis.title = ch["y_title"] or None
            cht.x_axis.title = ch["x_title"] or None
            cht.x_axis.delete = cht.y_axis.delete = False
            if bars and _waterfall_axis_min(bars) > 0:
                cht.y_axis.scaling.min = _waterfall_axis_min(bars)
            if t in ("bar", "stacked_bar"):
                cht.x_axis.scaling.orientation = "maxMin"
        if len(ser) == 1 and t != "doughnut" or bars:
            cht.legend = None
        cht.width, cht.height = w / 96 * 2.54, h / 96 * 2.54
        ws.add_chart(cht, _xl_ref(r, c))

    def close(self):
        p, pr = self.props, self.wb.properties
        pr.title, pr.subject, pr.creator = p.get("title"), p.get("subject"), p.get("author")
        pr.lastModifiedBy, pr.keywords, pr.category = p.get("author"), p.get("keywords"), p.get("category")
        pr.description = p.get("comments")
        pr.created = pr.modified = p.get("created")
        self.wb.save(self.path)


def build_workbook(model, path):
    """Build the Excel workbook. It opens on a Summary sheet that explains itself, then the register, the
    findings, the scenario's own sheets, checks, questions and open items, drafts (not sent) and sources."""
    m = _prep(model)
    mt = m["meta"]
    props = {"title": f"{mt['pack_title']}, {mt['period']}".strip(", "), "subject": mt["scenario_title"],
             "author": mt["company"], "manager": "", "company": mt["company"], "category": mt["status"],
             "keywords": ", ".join(x for x in ("Cowork", "draft for review", mt["function"]) if x),
             "comments": "Draft for review. Prepared with Microsoft 365 Copilot Cowork. Nothing has been sent.",
             "created": dt.datetime.combine(mt["as_of_date"], dt.time(9, 0))}
    X = _XW(path, props) if xlsxwriter is not None else _OW(path, props)
    used = {"summary", "chart data"}

    def uniq(name):
        nm = re.sub(r"[\[\]:*?/\\]", " ", name)[:31].strip() or "Sheet"
        base, k = nm, 2
        while nm.lower() in used:
            suffix = f" ({k})"
            nm, k = base[:31 - len(suffix)] + suffix, k + 1
        used.add(nm.lower())
        return nm
    plan = [("register", uniq(m["register"]["sheet"]), TAB_REVIEW)]
    if m["findings"]:
        plan.append(("findings", uniq("Findings"), TAB_REVIEW))
    for i, sh in enumerate(m["sheets"]):
        plan.append((f"sheet{i}", uniq(sh["name"]), TAB_DATA))
    if m["checks"]:
        plan.append(("checks", uniq("Checks"), TAB_REF))
    if m["questions"] or m["open_items"]:
        plan.append(("questions", uniq("Questions and open items"), TAB_REF))
    if m["drafts"]:
        plan.append(("drafts", uniq("Drafts (not sent)"), TAB_REF))
    plan.append(("sources", uniq("Sources"), TAB_REF))
    ws = X.sheet("Summary", mt["accent"])
    sheets = {role: X.sheet(name, tab) for role, name, tab in plan}
    names = {role: name for role, name, _ in plan}
    footer = (f"&L&8{mt['company'].replace('&', '&&')} · {mt['pack_title'].replace('&', '&&')} · "
              f"{mt['status'].replace('&', '&&')}&R&8Page &P of &N")
    _xl_summary(X, ws, m, names)
    X.page(ws, footer)
    reg = m["register"]
    _xl_sheet(X, sheets["register"], m, reg["title"], reg["intro"], reg["columns"], reg["rows"], footer,
              totals=reg["totals"], numbered=True)
    if "findings" in sheets:
        fcols = _norm_cols([{"key": "id", "label": "ID", "width": 6}, {"key": "title", "label": "Finding", "width": 32},
                            {"key": "severity", "label": "Severity", "type": "status", "width": 11},
                            {"key": "status", "label": "Status", "type": "status", "width": 15},
                            {"key": "what", "label": "What Cowork found", "width": 46},
                            {"key": "why", "label": "Why it matters", "width": 34},
                            {"key": "evidence", "label": "Evidence", "width": 30},
                            {"key": "action", "label": "What to do", "width": 34},
                            {"key": "owner", "label": "Owner", "width": 22},
                            {"key": "confirm_with", "label": "Who can confirm", "width": 18}], [])
        _xl_sheet(X, sheets["findings"], m, "Findings", "What Cowork found, why it matters, the evidence behind it "
                  "and who can confirm it. Numbers in brackets such as [S2] are the sources.", fcols, m["findings"],
                  footer)
    for i, sh in enumerate(m["sheets"]):
        _xl_sheet(X, sheets[f"sheet{i}"], m, sh["title"], sh["intro"], sh["columns"], sh["rows"], footer,
                  totals=sh["totals"], chart=_chart(m, sh["chart"]))
    if "checks" in sheets:
        ccols = _norm_cols([{"key": "id", "label": "ID", "width": 6}, {"key": "name", "label": "Check", "width": 40},
                            {"key": "result", "label": "Result", "type": "status", "width": 12},
                            {"key": "detail", "label": "What Cowork found", "width": 74},
                            {"key": "sources", "label": "Sources", "type": "cite", "width": 12}], [])
        cc = _check_counts(m)
        _xl_sheet(X, sheets["checks"], m, "Checks", f"Every check Cowork ran on the inputs before it calculated "
                  f"anything: {cc['Pass']} passed, {cc['Warning']} need a look and {cc['Fail']} failed.",
                  ccols, m["checks"], footer)
    if "questions" in sheets:
        _xl_questions(X, sheets["questions"], m, footer)
    if "drafts" in sheets:
        _xl_drafts(X, sheets["drafts"], m, footer)
    _xl_sources(X, sheets["sources"], m, footer)
    X.activate(ws)
    X.close()
    _fix_zip(path, mt["as_of_date"])
    return path


def _xl_banner(X, ws, m, title, intro, width_cols, widths, back=True):
    """Title rows of a detail sheet. Returns the next free row."""
    acc = m["meta"]["accent"]
    last = max(1, width_cols)
    X.rowh(ws, 0, 8)
    X.merge(ws, 1, 1, 1, last, title, {"bold": True, "font_size": 17, "font_color": _XL_WHITE, "bg_color": acc,
                                       "indent": 1})
    X.rowh(ws, 1, 32)
    w = sum(widths[:last]) if widths else 60
    X.merge(ws, 2, 1, 2, last, intro, {"font_size": 10.5, "font_color": _XL_WHITE, "bg_color": acc, "indent": 1,
                                       "text_wrap": True, "valign": "top"})
    X.rowh(ws, 2, max(22, _xl_h(_xl_lines(intro, w), 10.5, 8)))
    if back:
        X.link(ws, 3, last, "Summary", "Back to Summary", {"font_color": acc, "underline": 1, "align": "right",
                                                            "font_size": 9.5})
    X.rowh(ws, 3, 20)
    return 4


def _xl_cell(X, ws, r, c, v, col, m, d, band, fcols=None, row=None, rr=None):
    """Write one typed cell."""
    t = col["type"]
    st = {"text_wrap": True, "valign": "top", "bottom": 1, "bottom_color": LINE}
    if band:
        st["bg_color"] = BAND
    if t == "status":
        fg, bg = TONES[status_tone(v, m["meta"]["status_tones"])]
        if _s(v):
            st.update({"bold": True, "font_color": fg, "bg_color": bg, "align": "center", "font_size": 9.5,
                       "valign": "vcenter", "bottom_color": _XL_WHITE})
        return X.put(ws, r, c, _s(v), st)
    if t in ("int", "number", "money", "pct"):
        st.update({"num_format": _xl_numfmt(col, d), "align": "right", "valign": "top"})
        tone = _num_tone(v, col)
        if tone:
            st["font_color"] = TONES[tone][0]
        if col.get("expr") and fcols is not None:
            ok = all(k in fcols for k in re.findall(r"\{([^{}]+)\}", col["expr"]))
            if ok:
                f_ = "=" + re.sub(r"\{([^{}]+)\}", lambda mt: _xl_ref(rr, fcols[mt.group(1)]), col["expr"])
                return X.formula(ws, r, c, f_, _num(v), st)
        return X.put(ws, r, c, _num(v) if _num(v) is not None else _s(v), st)
    if t == "date":
        dd = to_date(v)
        st.update({"num_format": "d mmm yyyy", "align": "left"})
        return X.put(ws, r, c, dd if dd else _s(v), st)
    if t == "cite":
        st.update({"font_color": SUBTLE, "font_size": 9.5})
        return X.put(ws, r, c, _cell_text(v, col, m), st)
    if t == "bool":
        st["align"] = "center"
        return X.put(ws, r, c, _cell_text(v, col, m), st)
    if t == "link":
        url = _s(v.get("url")) if isinstance(v, dict) else _s(v)
        if re.match(r"^(https?://|mailto:)", url):
            st.update({"font_color": m["meta"]["accent"], "underline": 1})
            return X.url(ws, r, c, url[:2000], _cell_text(v, col, m), st)
        return X.put(ws, r, c, _cell_text(v, col, m), st)
    text = _s(v)
    if col.get("bold"):
        st["bold"] = True
    if cite_ids(text):
        return X.rich(ws, r, c, _xl_runs(text, st), st)
    return X.put(ws, r, c, text, st)


def _xl_runs(text, st):
    base = {k: v for k, v in st.items() if k in ("bold", "italic", "font_size", "font_color")}
    return [(p, dict(base, font_color=SUBTLE, font_size=8.5, bold=False) if cite else base)
            for p, cite in split_cites(text)]


def _xl_table(X, ws, r, c0, cols, rows, m, totals=(), numbered=False, header_h=None):
    """Write a typed table with a dark header row. Returns (header_row, last_row) of what was written."""
    unit = m["meta"]["unit"]
    allc = ([{"key": "_n", "label": "#", "type": "int", "width": 5}] if numbered else []) + list(cols)
    pos = {c["key"]: c0 + i for i, c in enumerate(allc)}
    hl = max(_xl_lines(c["label"], c["width"], 10, bold=True) for c in allc)
    for c in allc:
        X.put(ws, r, pos[c["key"]], c["label"], {"bold": True, "font_color": _XL_WHITE, "bg_color": HEAD,
                                                 "text_wrap": True, "font_size": 10, "align": "right" if c["type"] in (
                                                     "int", "number", "money", "pct") else ("center" if c["type"] in (
                                                         "status", "bool") or c["key"] == "_n" else "left")})
    X.rowh(ws, r, header_h or max(20, _xl_h(hl, 10, 6)))
    decs = {c["key"]: _decimals(c, rows, unit) for c in allc}
    rr = r
    for i, row in enumerate(rows):
        rr = r + 1 + i
        band = i % 2 == 1
        lines = 1
        for c in allc:
            v = (i + 1) if c["key"] == "_n" else _row_value(row, c)
            if c["key"] == "_n":
                X.put(ws, rr, pos["_n"], i + 1, {"align": "center", "valign": "top", "font_color": SUBTLE,
                                                 "bottom": 1, "bottom_color": LINE, **({"bg_color": BAND} if band else {})})
                continue
            _xl_cell(X, ws, rr, pos[c["key"]], v, c, m, decs[c["key"]], band, fcols=pos, row=row, rr=rr)
            if c["type"] in ("text", "link", "cite", "status"):
                lines = max(lines, _xl_lines(_cell_text(v, c, m), c["width"], 9.5 if c["type"] != "text" else 10.5,
                                             bold=bool(c.get("bold")) or c["type"] == "status"))
        X.rowh(ws, rr, max(19, _xl_h(lines, 10.5, 7)))
    if totals and rows:
        rt = rr + 1
        first_text = next((c["key"] for c in cols if c["type"] == "text"), cols[0]["key"])
        for c in allc:
            st = {"bold": True, "top": 1, "top_color": HEAD, "bottom": 1, "bottom_color": HEAD, "bg_color": "#EEF4FB"}
            if c["key"] in totals:
                st.update({"num_format": _xl_numfmt(c, decs[c["key"]]), "align": "right"})
                cached = sum(_num(_row_value(x, c)) or 0 for x in rows)
                X.formula(ws, rt, pos[c["key"]], f"=SUM({_xl_ref(r + 1, pos[c['key']])}:{_xl_ref(rr, pos[c['key']])})",
                          cached, st)
            else:
                X.put(ws, rt, pos[c["key"]], "Total" if c["key"] == first_text else "", st)
        X.rowh(ws, rt, 21)
        rr = rt
    return r, rr


def _xl_sheet(X, ws, m, title, intro, cols, rows, footer, totals=(), chart=None, numbered=False):
    """A detail sheet: banner, typed table with filters and a frozen header, totals and its chart."""
    allw = ([5] if numbered else []) + [c["width"] for c in cols]
    X.col(ws, 0, 2.2)
    for i, w in enumerate(allw):
        X.col(ws, 1 + i, w)
    if any(c["type"] == "money" for c in cols) and m["meta"]["unit_label"]:
        intro = (intro + " " if intro else "") + f"Amounts are in {m['meta']['unit_label']}."
    r = _xl_banner(X, ws, m, title, intro or " ", max(len(allw), 6 if len(allw) < 6 else len(allw)), allw)
    if not rows:
        X.merge(ws, r, 1, r, max(1, len(allw)), "Nothing to show here for this run.", {"italic": True,
                                                                                       "font_color": SUBTLE})
        X.page(ws, footer)
        return
    hr, last = _xl_table(X, ws, r, 1, cols, rows, m, totals=totals, numbered=numbered)
    X.view(ws, 100, freeze=(hr + 1, 0), filt=(hr, 1, hr + len(rows), len(allw)))
    if chart:
        if len(allw) <= 10:
            X.chart(ws, hr, len(allw) + 2, chart, 620, 360)
        else:
            X.chart(ws, last + 2, 1, chart, 900, 380)
    X.page(ws, footer, repeat=hr)


def _xl_heading(X, ws, r, c1, c2, text, m, size=14):
    X.merge(ws, r, c1, r, c2, text, {"bold": True, "font_size": size, "font_color": m["meta"]["accent"],
                                     "valign": "bottom"})
    X.rowh(ws, r, 26 if size >= 13 else 20)


def _xl_summary(X, ws, m, names):
    mt, acc = m["meta"], m["meta"]["accent"]
    tiles = m["kpis"][:5]
    G = 10 if len(tiles) == 5 else 12
    cw = round(138.0 / G, 2)
    W = cw * G
    L, R = 1, G
    X.col(ws, 0, 2.2)
    for c in range(L, R + 1):
        X.col(ws, c, cw)
    X.col(ws, R + 1, 2.2)
    X.view(ws, 90)
    X.rowh(ws, 0, 8)
    X.merge(ws, 1, L, 1, R, mt["pack_title"], {"bold": True, "font_size": 22, "font_color": _XL_WHITE,
                                               "bg_color": acc, "indent": 1})
    X.rowh(ws, 1, 40)
    sub = "  ·  ".join(x for x in (mt["company"], mt["period"], f"Amounts in {mt['unit_label']}" if
                                   mt["unit_label"] else "") if x)
    X.merge(ws, 2, L, 2, R, sub, {"font_size": 11, "font_color": _XL_WHITE, "bg_color": acc, "indent": 1})
    X.rowh(ws, 2, 24)
    wfg, wbg = TONES["warn"]
    X.merge(ws, 3, L, 3, L + 2, mt["status"].upper(), {"bold": True, "font_color": wfg, "bg_color": wbg,
                                                       "align": "center", "font_size": 10})
    prep = (f"Prepared by Cowork{' for ' + mt['preparer'] if mt['preparer'] else ''} on {mt['run_date']}. "
            f"Not approved until {_does(mt['decider_phrase'], 'signs', 'sign')} it off.")
    X.merge(ws, 3, L + 3, 3, R, prep, {"italic": True, "font_color": SUBTLE, "font_size": 10, "indent": 1})
    X.rowh(ws, 3, 22)
    X.rowh(ws, 4, 10)
    r = 5
    what = _what_this_is(m)
    X.merge(ws, r, L, r, L + 1, "What this is", {"bold": True, "font_color": acc, "font_size": 11, "valign": "top"})
    X.merge(ws, r, L + 2, r, R, what, {"text_wrap": True, "font_size": 11, "valign": "top"})
    X.rowh(ws, r, max(20, _xl_h(_xl_lines(what, cw * (G - 2), 11), 11, 6)))
    r += 1
    X.rowh(ws, r, 10)
    r += 1
    if tiles:
        spans = _spans(G, len(tiles))
        tw = cw * (spans[0][1] - spans[0][0] + 1)
        size = 24
        for t in tiles:
            for sz in (24, 20, 17, 15, 13, 12):
                size = min(size, sz)
                if _text_px(t["value"], sz, True) <= tw * 7.3 - 22:
                    break
        lab_lines = max(_xl_lines(t["label"], tw, 8.5, caps=True, bold=True) for t in tiles)
        note_lines = max(_xl_lines(t["note"], tw, 9.5, bold=t["tone"] != "neutral") for t in tiles)
        val_lines = max(_xl_lines(t["value"], tw, size, bold=True) for t in tiles)
        X.rowh(ws, r, max(20, _xl_h(lab_lines, 8.5, 8)))
        X.rowh(ws, r + 1, round(size * 1.45 * val_lines + 6, 1))
        X.rowh(ws, r + 2, max(22, _xl_h(note_lines, 9.5, 9)))
        for t, (a, b) in zip(tiles, spans):
            fg, bg = TONES[t["tone"]]
            edge = acc if t["tone"] == "neutral" else fg
            base = {"bg_color": TILE, "left": 5, "left_color": edge, "right": 5, "right_color": _XL_WHITE,
                    "indent": 1, "text_wrap": True, "align": "left"}
            X.merge(ws, r, L + a, r, L + b, t["label"].upper(), dict(base, bold=True, font_size=8.5, font_color=SUBTLE,
                                                                     valign="bottom"))
            X.merge(ws, r + 1, L + a, r + 1, L + b, t["value"], dict(base, bold=True, font_size=size, font_color=INK))
            X.merge(ws, r + 2, L + a, r + 2, L + b, t["note"], dict(base, font_size=9.5, valign="top",
                                                                    bold=t["tone"] != "neutral",
                                                                    font_color=fg if t["tone"] != "neutral" else SUBTLE))
        r += 3
    X.rowh(ws, r, 12)
    r += 1
    blocks = [r]
    _xl_heading(X, ws, r, L, R, "The story", m)
    r += 1
    story = " ".join(m["summary"])
    runs = [(m["headline"], {"bold": True, "font_size": 12.5, "font_color": INK})]
    if story:
        runs += [("\n", {"font_size": 11})] + _xl_runs(story, {"font_size": 11, "font_color": INK})
    lines_h = _xl_lines(m["headline"], W, 12.5, bold=True) * 12.5 * 1.3 + (
        _xl_lines(story, W, 11) * 11 * 1.3 if story else 0)
    X.rich(ws, r, L, runs, {"text_wrap": True, "valign": "top", "bg_color": "#F7FAFD", "border": 1,
                            "border_color": LINE, "indent": 1, "font_size": 11}, c2=R)
    X.rowh(ws, r, min(409, round(lines_h + 14, 1)))
    r += 1
    ch = _chart(m, m["page"]["chart"]) or (_chart(m, "main") or (m["charts"][0] if m["charts"] else None))
    if ch and ch["series"] and ch["categories"]:
        X.rowh(ws, r, 12)
        r += 1
        half = G // 2
        blocks.append(r)
        _xl_heading(X, ws, r, L, L + half - 1, "The result in one picture", m)
        X.merge(ws, r, L + half, r, R, ch["note"], {"italic": True, "font_color": SUBTLE, "font_size": 9.5,
                                                    "align": "right", "valign": "bottom", "text_wrap": True})
        nl = _xl_lines(ch["note"], cw * (G - half), 9.5, indent=False)
        X.rowh(ws, r, max(26, _xl_h(nl, 9.5, 6)))
        r += 1
        hpx = 400
        n_rows = int(math.ceil((hpx + 12) / 20.0))
        for k in range(n_rows):
            X.rowh(ws, r + k, 15)
        X.chart(ws, r, L, ch, int(G * (cw * 7 + 5)) - 6, hpx)
        r += n_rows
    # items for review
    reg = m["register"]
    X.rowh(ws, r, 12)
    r += 1
    blocks.append(r)
    _xl_heading(X, ws, r, L, R - 3, "Items for review", m)
    X.link(ws, r, R - 2, names["register"], "See the full list", {"font_color": acc, "underline": 1, "align": "right",
                                                                   "valign": "bottom"}, c2=R)
    r += 1
    if reg["title"] and reg["title"] != "Items for review":
        X.merge(ws, r, L, r, R, f"{reg['title']}. The first {min(len(reg['rows']), reg['summary_rows'])} of "
                                f"{plural(len(reg['rows']), 'row')}, in the order of the full list.",
                {"font_color": SUBTLE, "font_size": 9.5, "italic": True})
        X.rowh(ws, r, 18)
        r += 1
    cols = [c for k in reg["summary_columns"] for c in reg["columns"] if c["key"] == k][:6]
    rows = reg["rows"][:reg["summary_rows"]]
    if cols and rows:
        spans = _alloc(G, [c["width"] for c in cols], [2 if c["type"] in ("status", "date") else 1 for c in cols])
        decs = {c["key"]: _decimals(c, reg["rows"], mt["unit"]) for c in cols}
        for c, (a, b) in zip(cols, spans):
            X.merge(ws, r, L + a, r, L + b, c["label"], {"bold": True, "font_color": _XL_WHITE, "bg_color": HEAD,
                                                         "font_size": 10, "indent": 1 if c["type"] == "text" else 0,
                                                         "align": "right" if c["type"] in ("int", "number", "money",
                                                                                         "pct") else (
                                                             "center" if c["type"] == "status" else "left")})
        X.rowh(ws, r, 21)
        r += 1
        for i, row in enumerate(rows):
            lines = 1
            for c, (a, b) in zip(cols, spans):
                v = _row_value(row, c)
                width = cw * (b - a + 1)
                if c["type"] in ("int", "number", "money", "pct", "date", "status", "cite", "bool"):
                    if a == b:
                        _xl_cell(X, ws, r, L + a, v, c, m, decs[c["key"]], False)
                    else:
                        st = {"bottom": 1, "bottom_color": LINE, "valign": "top"}
                        if c["type"] == "status":
                            fg, bg = TONES[status_tone(v, mt["status_tones"])]
                            st = {"bold": True, "font_color": fg, "bg_color": bg, "align": "center", "font_size": 9.5,
                                  "bottom": 1, "bottom_color": _XL_WHITE, "text_wrap": True} if _s(v) else st
                            X.merge(ws, r, L + a, r, L + b, _s(v), st)
                        elif c["type"] in ("int", "number", "money", "pct"):
                            tone = _num_tone(v, c)
                            st.update({"num_format": _xl_numfmt(c, decs[c["key"]]), "align": "right", "bold": True})
                            if tone:
                                st["font_color"] = TONES[tone][0]
                            X.merge(ws, r, L + a, r, L + b, _num(v) if _num(v) is not None else _s(v), st)
                        elif c["type"] == "date":
                            X.merge(ws, r, L + a, r, L + b, nice_date(v, short=True), st)
                        else:
                            X.merge(ws, r, L + a, r, L + b, _cell_text(v, c, m), dict(st, font_color=SUBTLE,
                                                                                      font_size=9.5))
                else:
                    text = _cell_text(v, c, m)
                    st = {"bottom": 1, "bottom_color": LINE, "valign": "top", "text_wrap": True, "indent": 1,
                          "bold": c is cols[0]}
                    if cite_ids(text):
                        X.rich(ws, r, L + a, _xl_runs(text, st), st, c2=L + b)
                    else:
                        X.merge(ws, r, L + a, r, L + b, text, st)
                    lines = max(lines, _xl_lines(text, width, bold=c is cols[0]))
            X.rowh(ws, r, max(21, _xl_h(lines, 10.5, 8)))
            r += 1
        if len(reg["rows"]) > len(rows):
            X.link(ws, r, L, names["register"], f"{len(reg['rows']) - len(rows)} more on the '{names['register']}' "
                                                f"sheet", {"font_color": acc, "underline": 1, "font_size": 9.5}, c2=R)
            X.rowh(ws, r, 18)
            r += 1
    else:
        X.merge(ws, r, L, r, R, "There are no items for review in this run.", {"italic": True, "font_color": SUBTLE})
        r += 1
    # checks
    if m["checks"]:
        X.rowh(ws, r, 12)
        r += 1
        blocks.append(r)
        _xl_heading(X, ws, r, L, R - 3, "Checks", m)
        X.link(ws, r, R - 2, names["checks"], "See every check", {"font_color": acc, "underline": 1, "align": "right",
                                                                  "valign": "bottom"}, c2=R)
        r += 1
        cc = _check_counts(m)
        boxes = [(f"{cc['Pass']} passed", "good"), (f"{cc['Warning']} {'needs' if cc['Warning'] == 1 else 'need'} a "
                                                     f"look", "warn"),
                 (f"{cc['Fail']} failed", "bad")] + ([(f"{cc['Info']} for information", "neutral")] if cc["Info"] else [])
        for (txt, tone), (a, b) in zip(boxes, _spans(G, len(boxes))):
            fg, bg = TONES[tone]
            X.merge(ws, r, L + a, r, L + b, txt, {"bold": True, "font_color": fg, "bg_color": bg, "align": "center",
                                                  "font_size": 11, "right": 5, "right_color": _XL_WHITE})
        X.rowh(ws, r, 26)
        r += 1
        bad = [c for c in m["checks"] if c["result"] == "Fail"] + [c for c in m["checks"] if c["result"] == "Warning"]
        if not bad:
            X.merge(ws, r, L, r, R, "Every check passed.", {"font_color": TONES["good"][0], "bold": True})
            r += 1
        for c in bad[:8]:
            fg, bg = TONES[status_tone(c["result"])]
            X.merge(ws, r, L, r, L + 1, c["result"], {"bold": True, "font_color": fg, "bg_color": bg, "align": "center",
                                                      "font_size": 9.5, "valign": "top", "bottom": 1,
                                                      "bottom_color": _XL_WHITE})
            text = f"{c['name']}. {c['detail']}".strip()
            st = {"text_wrap": True, "valign": "top", "indent": 1, "bottom": 1, "bottom_color": LINE}
            X.rich(ws, r, L + 2, [(c["name"] + ". ", {"bold": True}), (c["detail"], {})], st, c2=R)
            X.rowh(ws, r, max(20, _xl_h(_xl_lines(text, cw * (G - 2)), 10.5, 7)))
            r += 1
    # how to read
    X.rowh(ws, r, 12)
    r += 1
    blocks.append(r)
    _xl_heading(X, ws, r, L, R, "How to read this workbook", m)
    r += 1
    desc = {"register": _first_sentence(m["register"]["intro"]) or "Every item for review, with its status and "
                                                                   "sources.",
            "findings": "What Cowork found, why it matters, the evidence and who can confirm it.",
            "checks": "Every check Cowork ran on the inputs, with its result.",
            "questions": "Questions to expect, with suggested answers, and the open items with their owners.",
            "drafts": "Messages Cowork drafted for you. None of them has been sent.",
            "sources": "Every file Cowork read, what it stands for and what was set aside."}
    for i, sh in enumerate(m["sheets"]):
        desc[f"sheet{i}"] = _first_sentence(sh["intro"]) or sh["title"]
    for role, name in names.items():
        X.link(ws, r, L, name, name, {"font_color": acc, "underline": 1, "bold": True, "valign": "top"}, c2=L + 2)
        txt = desc.get(role, "")
        X.merge(ws, r, L + 3, r, R, txt, {"font_color": INK, "text_wrap": True, "valign": "top", "indent": 1})
        X.rowh(ws, r, max(18, _xl_h(_xl_lines(txt, cw * (G - 3)), 10.5, 4)))
        r += 1
    for line in m["page"]["how_to_read"]:
        term, _, rest = line.partition(": ")
        if not rest:
            term, rest = "", line
        X.merge(ws, r, L, r, L + 2, term, {"bold": True, "valign": "top", "text_wrap": True})
        X.merge(ws, r, L + 3, r, R, _cap(rest), {"text_wrap": True, "valign": "top", "indent": 1})
        X.rowh(ws, r, max(18, _xl_h(max(_xl_lines(rest, cw * (G - 3)), _xl_lines(term, cw * 3, bold=True)), 10.5, 4)))
        r += 1
    legend = [("Green: done or supported", "good"), ("Amber: needs a look", "warn"), ("Red: needs action", "bad"),
              ("Grey: for information", "neutral")]
    for (txt, tone), (a, b) in zip(legend, _spans(G, 4)):
        fg, bg = TONES[tone]
        X.merge(ws, r, L + a, r, L + b, txt, {"bold": True, "font_color": fg, "bg_color": bg, "align": "center",
                                              "font_size": 9.5, "right": 5, "right_color": _XL_WHITE})
    X.rowh(ws, r, 22)
    r += 2
    foot = _footer_line(m)
    X.merge(ws, r, L, r, R, foot, {"italic": True, "font_color": SUBTLE, "font_size": 9.5, "text_wrap": True,
                                   "top": 1, "top_color": LINE, "valign": "top"})
    X.rowh(ws, r, max(20, _xl_h(_xl_lines(foot, W, 9.5), 9.5, 6)))
    _xl_breaks(X, ws, blocks, r, 2 * 20 + G * (cw * 7 + 5))


def _xl_breaks(X, ws, blocks, last, width_px):
    """Page breaks between the Summary's blocks so that a printed chart or table is never cut in two
    (A4 landscape, fitted to one page wide)."""
    scale = min(1.0, 784.0 / (width_px * 0.75))
    page = (595.3 - 0.5 * 72 - 0.55 * 72) / scale - 16
    key = ws.title if X.engine == "openpyxl" else ws.name
    hts = [X.heights.get((key, r), 15) for r in range(last + 1)]
    starts = [0] + [b for b in blocks if 0 < b <= last] + [last + 1]
    used, out = 0.0, []
    for a, b in zip(starts, starts[1:]):
        h = sum(hts[a:b])
        if used and used + h > page:
            out.append(a)
            used = 0.0
        used = (used + h) % page if h > page else used + h
    X.breaks(ws, out)


def _first_sentence(text):
    t = _s(text)
    m_ = re.match(r"^(.+?[.!?])(\s|$)", t)
    return m_.group(1) if m_ else t


def _xl_questions(X, ws, m, footer):
    cols_q = _norm_cols([{"key": "q", "label": "Question", "width": 46, "bold": True},
                         {"key": "answer", "label": "Suggested answer", "width": 72},
                         {"key": "sources", "label": "Sources", "type": "cite", "width": 12}], [])
    cols_o = _norm_cols([{"key": "item", "label": "Item", "width": 46}, {"key": "owner", "label": "Owner", "width": 24},
                         {"key": "due", "label": "Due", "type": "date", "width": 13},
                         {"key": "status", "label": "Status", "type": "status", "width": 16}], [])
    widths = [5, 46, 72, 16]
    X.col(ws, 0, 2.2)
    for i, w in enumerate(widths):
        X.col(ws, 1 + i, w)
    r = _xl_banner(X, ws, m, "Questions and open items", "Questions to expect when the pack is reviewed, with "
                   "suggested answers and their sources, and the open items with owners and dates.", 4, widths)
    first_hr = None
    if m["questions"]:
        _xl_heading(X, ws, r, 1, 4, "Questions to expect", m, 13)
        hr, last = _xl_table(X, ws, r + 1, 1, cols_q, m["questions"], m, numbered=True)
        first_hr = hr
        r = last + 2
    if m["open_items"]:
        _xl_heading(X, ws, r, 1, 4, "Open items", m, 13)
        X.col(ws, 3, max(24, widths[2]))
        hr, last = _xl_table(X, ws, r + 1, 1, cols_o, m["open_items"], m, numbered=True)
        first_hr = first_hr if first_hr is not None else hr
        r = last + 2
    X.view(ws, 100, freeze=(first_hr + 1, 0) if first_hr is not None else None)
    X.page(ws, footer)


def _xl_drafts(X, ws, m, footer):
    widths = [12, 96]
    X.col(ws, 0, 2.2)
    X.col(ws, 1, 12)
    X.col(ws, 2, 96)
    r = _xl_banner(X, ws, m, "Drafts (not sent)", "Messages Cowork drafted for you to check, change and send "
                   "yourself.", 2, widths)
    wfg, wbg = TONES["warn"]
    X.merge(ws, r, 1, r, 2, "These are drafts only. Cowork has not sent any of them.", {"bold": True,
                                                                                         "font_color": wfg,
                                                                                         "bg_color": wbg, "indent": 1})
    X.rowh(ws, r, 24)
    r += 2
    for i, d in enumerate(m["drafts"], start=1):
        _xl_heading(X, ws, r, 1, 2, f"Draft {i}: {d['subject'] or 'no subject'}", m, 12)
        r += 1
        for lab, val in (("To", d["to"]), ("Cc", d["cc"]), ("Subject", d["subject"]), ("Why", d["purpose"])):
            if not val:
                continue
            X.put(ws, r, 1, lab, {"bold": True, "font_color": SUBTLE, "valign": "top"})
            X.put(ws, r, 2, val, {"text_wrap": True, "valign": "top"})
            X.rowh(ws, r, max(18, _xl_h(_xl_lines(val, 96), 10.5, 4)))
            r += 1
        X.put(ws, r, 1, "Message", {"bold": True, "font_color": SUBTLE, "valign": "top"})
        X.put(ws, r, 2, d["body"], {"text_wrap": True, "valign": "top", "border": 1, "border_color": LINE,
                                    "bg_color": "#FBFCFE"})
        X.rowh(ws, r, max(40, _xl_h(_xl_lines(d["body"], 96), 10.5, 10)))
        r += 2
    X.page(ws, footer)


def _xl_sources(X, ws, m, footer):
    rows = [dict(s, used_text="Used" if s["used"] else "Set aside") for s in m["sources"]]
    cols = _norm_cols([{"key": "id", "label": "ID", "width": 6, "bold": True},
                       {"key": "title", "label": "Source", "width": 30},
                       {"key": "file", "label": "File", "width": 44},
                       {"key": "stands_for", "label": "What it stands for", "width": 32},
                       {"key": "kind", "label": "Kind", "width": 11},
                       {"key": "used_text", "label": "Used", "type": "status", "width": 11},
                       {"key": "note", "label": "Note", "width": 34}], [])
    m2 = dict(m, meta=dict(m["meta"], status_tones=dict(m["meta"]["status_tones"], Used="good")))
    X.col(ws, 0, 2.2)
    for i, c in enumerate(cols):
        X.col(ws, 1 + i, c["width"])
    r = _xl_banner(X, ws, m, "Sources Cowork read", "Every explanation cites these source numbers. Cowork read "
                   "them and changed none of them.", len(cols), [c["width"] for c in cols])
    hr, last = _xl_table(X, ws, r, 1, cols, rows, m2)
    X.view(ws, 100, freeze=(hr + 1, 0))
    r = last + 2
    mt = m["meta"]
    _xl_heading(X, ws, r, 1, len(cols), "What Cowork did", m, 13)
    r += 1
    acc = mt["accent"]
    for i, step in enumerate(mt["steps"], start=1):
        X.put(ws, r, 1, i, {"bold": True, "font_color": _XL_WHITE, "bg_color": acc, "align": "center", "valign": "top"})
        res, det = mt["step_results"][i - 1], mt["step_details"][i - 1]
        runs = [(step + ". ", {"bold": True})] + ([(res + ". " if not res.endswith(".") else res + " ",
                                                    {"bold": True, "font_color": acc})] if res else []) + [(det, {})]
        X.rich(ws, r, 2, runs, {"text_wrap": True, "valign": "top", "indent": 1}, c2=4)
        X.rowh(ws, r, max(20, _xl_h(_xl_lines(step + ". " + res + ". " + det, 106), 10.5, 6)))
        r += 1
    for p in mt["people_steps"]:
        X.put(ws, r, 1, "You", {"bold": True, "font_color": "#5B3DB0", "bg_color": "#F1ECFB", "align": "center",
                                "font_size": 9})
        X.merge(ws, r, 2, r, 4, p, {"indent": 1})
        X.rowh(ws, r, 20)
        r += 1
    X.page(ws, footer)


# ============================================================================================ Word document
W_FONT = "Calibri"
W_TEXT_CM = 17.0          # A4 width 21.0 cm less two 2.0 cm margins


def _w_rgb(h):
    from docx.shared import RGBColor
    h = _hex(h, INK).lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _w_el(tag, **attrs):
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    e = OxmlElement(tag)
    for k, v in attrs.items():
        e.set(qn("w:" + k), str(v))
    return e


def _w_replace(parent, child):
    """Put child into parent, replacing any earlier element with the same tag."""
    for old in parent.findall(child.tag):
        parent.remove(old)
    parent.append(child)


def _w_shade(cell, fill):
    _w_replace(cell._tc.get_or_add_tcPr(), _w_el("w:shd", val="clear", color="auto", fill=fill.lstrip("#")))


def _w_cell_border(cell, edge, color, sz=4):
    from docx.oxml.ns import qn
    pr = cell._tc.get_or_add_tcPr()
    b = pr.find(qn("w:tcBorders"))
    if b is None:
        b = _w_el("w:tcBorders")
        pr.append(b)
    _w_replace(b, _w_el("w:" + edge, val="single", sz=sz, space=0, color=color.lstrip("#")))


def _w_table_borders(t, color="D6DEE8", inside=True, outer=True, sz=4):
    b = _w_el("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        on = inside if edge.startswith("inside") else outer
        b.append(_w_el("w:" + edge, val="single" if on else "nil", sz=sz, space=0, color=color.lstrip("#")))
    _w_replace(t._tbl.tblPr, b)


def _w_margins(t, top=60, bottom=60, left=100, right=100):
    m = _w_el("w:tblCellMar")
    for k, v in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        m.append(_w_el("w:" + k, w=v, type="dxa"))
    _w_replace(t._tbl.tblPr, m)


def _w_widths(t, widths):
    """Fixed column widths in cm that Word and LibreOffice both respect."""
    from docx.shared import Cm
    from docx.oxml.ns import qn
    pr = t._tbl.tblPr
    _w_replace(pr, _w_el("w:tblW", w=int(sum(widths) * 567), type="dxa"))
    _w_replace(pr, _w_el("w:tblLayout", type="fixed"))
    for gc, w in zip(t._tbl.tblGrid.findall(qn("w:gridCol")), widths):
        gc.set(qn("w:w"), str(int(w * 567)))
    for row in t.rows:
        for i, w in enumerate(widths):
            if i < len(row.cells):
                row.cells[i].width = Cm(w)


def _w_run(p, text, bold=None, italic=None, color=None, size=None, font=None):
    from docx.shared import Pt
    r = p.add_run(text)
    if bold is not None:
        r.bold = bold
    if italic is not None:
        r.italic = italic
    if color:
        r.font.color.rgb = _w_rgb(color)
    if size:
        r.font.size = Pt(size)
    if font:
        r.font.name = font
    return r


def _w_cited(p, text, size=None, color=None, bold=None, italic=None):
    """Write text into a paragraph with its [S1] citations as small grey tags."""
    for piece, cite in split_cites(text):
        if cite:
            _w_run(p, piece, color=SUBTLE, size=max(7.5, (size or 10.5) - 2), bold=False, italic=False)
        else:
            _w_run(p, piece, bold=bold, italic=italic, color=color, size=size)


def _w_para(cell_or_doc, first=False):
    if first and hasattr(cell_or_doc, "paragraphs") and cell_or_doc.paragraphs:
        p = cell_or_doc.paragraphs[0]
    else:
        p = cell_or_doc.add_paragraph()
    return p


def _w_tight(p, before=0, after=0, line=None):
    from docx.shared import Pt
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.space_after = Pt(after)
    if line:
        p.paragraph_format.line_spacing = line
    return p


def _w_align(p, how):
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    if how in ("right", "center"):
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT if how == "right" else WD_ALIGN_PARAGRAPH.CENTER


def _w_field(p, instr, size=8.5):
    """A PAGE or NUMPAGES field."""
    def part(kind=None, txt=None, code=None):
        r = _w_run(p, "", size=size, color=SUBTLE)
        if kind:
            r._r.append(_w_el("w:fldChar", fldCharType=kind))
        if code:
            from docx.oxml import OxmlElement
            from docx.oxml.ns import qn
            it = OxmlElement("w:instrText")
            it.set(qn("xml:space"), "preserve")
            it.text = f" {code} "
            r._r.append(it)
        if txt:
            r.text = txt
    part("begin")
    part(code=instr)
    part("separate")
    part(txt="1")
    part("end")


def _w_row_flags(row, header=False, keep=True):
    pr = row._tr.get_or_add_trPr()
    if header:
        pr.append(_w_el("w:tblHeader", val="true"))
    if keep:
        pr.append(_w_el("w:cantSplit", val="true"))


def _w_table(doc, cols, rows, m, widths=None, header_fill=None, size=9.5, numbered=False, keep_rows=None):
    """A typed table: shaded header row (repeated on every page), status cells in colour, numbers aligned right."""
    from docx.enum.table import WD_TABLE_ALIGNMENT
    unit = m["meta"]["unit"]
    allc = ([{"key": "_n", "label": "#", "type": "int", "width": 4}] if numbered else []) + list(cols)
    if widths is None:
        raw = [max(c["width"], 9 if c["type"] == "status" else (8 if c["type"] in ("money", "date") else 4))
               for c in allc]
        widths = [round(W_TEXT_CM * w / sum(raw), 2) for w in raw]
    t = doc.add_table(rows=1, cols=len(allc))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    _w_table_borders(t, color="D6DEE8", inside=True)
    _w_margins(t, 50, 50, 90, 90)
    fill = header_fill or m["meta"]["accent"]
    for i, c in enumerate(allc):
        cell = t.rows[0].cells[i]
        p = _w_tight(cell.paragraphs[0])
        _w_align(p, "right" if c["type"] in ("int", "number", "money", "pct") and c["key"] != "_n" else
                 ("center" if c["type"] in ("status", "bool") else None))
        _w_run(p, c["label"], bold=True, color="#FFFFFF", size=size)
        _w_shade(cell, fill)
    _w_row_flags(t.rows[0], header=True)
    decs = {c["key"]: _decimals(c, rows, unit) for c in allc}
    for k, row in enumerate(rows):
        cells = t.add_row().cells
        longest = 0
        for i, c in enumerate(allc):
            v = (k + 1) if c["key"] == "_n" else _row_value(row, c)
            txt = _cell_text(v, c, m, decs[c["key"]])
            longest = max(longest, len(txt))
            p = _w_tight(cells[i].paragraphs[0])
            if c["type"] == "status":
                fg, bg = TONES[status_tone(v, m["meta"]["status_tones"])]
                _w_align(p, "center")
                if txt:
                    _w_shade(cells[i], bg)
                _w_run(p, txt, bold=True, color=fg, size=size - 0.5)
            elif c["type"] in ("int", "number", "money", "pct"):
                _w_align(p, "right" if c["key"] != "_n" else None)
                tone = _num_tone(v, c)
                _w_run(p, txt, bold=bool(tone) or bool(c.get("bold")), size=size,
                       color=TONES[tone][0] if tone else (SUBTLE if c["key"] == "_n" else None))
            elif c["type"] == "cite":
                _w_run(p, txt, color=SUBTLE, size=size - 1)
            else:
                _w_cited(p, txt, size=size, bold=bool(c.get("bold")) or None)
        if keep_rows is None or keep_rows:
            _w_row_flags(t.rows[-1], keep=longest < 420)
    _w_widths(t, widths)
    return t


def _w_box(doc, fill, edge, runs_fn, width=W_TEXT_CM, pad=110, edge_sz=24):
    """A one-cell shaded box with a coloured left edge. runs_fn(paragraph) writes the content."""
    t = doc.add_table(rows=1, cols=1)
    t.autofit = False
    _w_table_borders(t, inside=False, outer=False)
    _w_margins(t, pad, pad, pad + 40, pad + 40)
    c = t.rows[0].cells[0]
    _w_shade(c, fill)
    _w_cell_border(c, "left", edge, edge_sz)
    p = _w_tight(c.paragraphs[0], line=1.15)
    runs_fn(p, c)
    _w_widths(t, [width])
    _w_row_flags(t.rows[0], keep=True)
    return t


def _w_gap(doc, pt=4):
    p = doc.add_paragraph()
    _w_tight(p, 0, 0)
    _w_run(p, "", size=pt)
    from docx.shared import Pt
    p.paragraph_format.line_spacing = Pt(pt + 2)
    return p


def _w_setup(doc, m):
    from docx.shared import Cm, Pt
    from docx.enum.section import WD_ORIENT
    from docx.oxml.ns import qn
    mt = m["meta"]
    st = doc.styles["Normal"]
    st.font.name = W_FONT
    st.font.size = Pt(10.5)
    st.font.color.rgb = _w_rgb(INK)
    rpr = st.element.get_or_add_rPr()
    rf = rpr.find(qn("w:rFonts"))
    if rf is None:
        rf = _w_el("w:rFonts")
        rpr.append(rf)
    for att in ("ascii", "hAnsi", "eastAsia", "cs"):
        rf.set(qn("w:" + att), W_FONT)
    st.paragraph_format.space_after = Pt(6)
    st.paragraph_format.line_spacing = 1.12
    for name, size, colour, before in (("Title", 26, mt["accent"], 0), ("Heading 1", 15, mt["accent"], 16),
                                       ("Heading 2", 12, INK, 11), ("Heading 3", 11, INK, 8)):
        s = doc.styles[name]
        s.font.name = W_FONT
        s.font.size = Pt(size)
        s.font.bold = True
        s.font.italic = False
        s.font.color.rgb = _w_rgb(colour)
        rf = s.element.get_or_add_rPr().find(qn("w:rFonts"))
        if rf is not None:
            for att in list(rf.attrib):
                if att.endswith("Theme"):
                    del rf.attrib[att]
            rf.set(qn("w:ascii"), W_FONT)
            rf.set(qn("w:hAnsi"), W_FONT)
        s.paragraph_format.space_before = Pt(before)
        s.paragraph_format.space_after = Pt(4 if name != "Title" else 2)
        s.paragraph_format.keep_with_next = True
    ppr = doc.styles["Title"].element.get_or_add_pPr()
    for b in ppr.findall(qn("w:pBdr")):
        ppr.remove(b)
    for name in ("List Bullet", "List Number"):
        doc.styles[name].paragraph_format.space_after = Pt(3)
    sec = doc.sections[0]
    sec.orientation = WD_ORIENT.PORTRAIT
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(2.0)
    sec.top_margin, sec.bottom_margin = Cm(2.0), Cm(1.9)
    sec.header_distance, sec.footer_distance = Cm(0.9), Cm(0.9)
    return sec


def _w_header_footer(doc, sec, m):
    from docx.shared import Cm
    from docx.enum.text import WD_TAB_ALIGNMENT
    mt = m["meta"]
    for name in ("Header", "Footer"):
        try:
            doc.styles[name].paragraph_format.tab_stops.clear_all()
        except KeyError:
            pass
    sec.different_first_page_header_footer = True
    hp = sec.header.paragraphs[0]
    hp.paragraph_format.tab_stops.add_tab_stop(Cm(W_TEXT_CM), WD_TAB_ALIGNMENT.RIGHT)
    _w_run(hp, f"{mt['company']}  ·  {mt['pack_title']}", size=8.5, color=SUBTLE, bold=True)
    _w_run(hp, "\t" + mt["period"], size=8.5, color=SUBTLE)
    for foot in (sec.footer, sec.first_page_footer):
        fp = foot.paragraphs[0]
        fp.paragraph_format.tab_stops.add_tab_stop(Cm(W_TEXT_CM), WD_TAB_ALIGNMENT.RIGHT)
        _w_run(fp, f"{mt['status']}. Not approved. Nothing has been sent.", size=8.5, color=SUBTLE)
        _w_run(fp, "\tPage ", size=8.5, color=SUBTLE)
        _w_field(fp, "PAGE")
        _w_run(fp, " of ", size=8.5, color=SUBTLE)
        _w_field(fp, "NUMPAGES")


def _w_kpis(doc, m):
    """The KPI tiles as a key figures table: label, big value, coloured note, a coloured edge per tile."""
    from docx.enum.table import WD_TABLE_ALIGNMENT
    tiles = m["kpis"][:5]
    if not tiles:
        return
    n = len(tiles)
    w = W_TEXT_CM / n
    t = doc.add_table(rows=3, cols=n)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    _w_table_borders(t, color="C9DDF2", inside=False)
    _w_margins(t, 70, 70, 130, 90)
    longest = max(_text_px(x["value"], 10, True) for x in tiles)
    avail = w / 2.54 * 96 - 26
    size = next((s for s in (20, 18, 16, 14, 12) if longest * s / 10 <= avail), 11)
    for i, tl in enumerate(tiles):
        fg = TONES[tl["tone"]][0]
        edge = m["meta"]["accent"] if tl["tone"] == "neutral" else fg
        cells = [t.rows[r].cells[i] for r in range(3)]
        _w_run(_w_tight(cells[0].paragraphs[0]), tl["label"].upper(), bold=True, color=SUBTLE, size=7.5)
        _w_run(_w_tight(cells[1].paragraphs[0], 2, 2), tl["value"], bold=True, size=size, color=INK)
        _w_run(_w_tight(cells[2].paragraphs[0]), tl["note"], bold=tl["tone"] != "neutral",
               color=fg if tl["tone"] != "neutral" else SUBTLE, size=8.5)
        for c in cells:
            _w_shade(c, TILE)
            _w_cell_border(c, "left", edge, 24)
            if i < n - 1:
                _w_cell_border(c, "right", "#FFFFFF", 12)
    for r in t.rows:
        _w_row_flags(r, keep=True)
    _w_widths(t, [w] * n)


def _w_chart(doc, ch, m, width_cm=16.4):
    png = _chart_png(ch, m)
    if not png:
        return False
    from docx.shared import Cm
    doc.add_picture(io.BytesIO(png), width=Cm(width_cm))
    p = doc.paragraphs[-1]
    _w_align(p, "center")
    _w_tight(p, 6, 2)
    p.paragraph_format.keep_with_next = True
    cap = ch["note"] or ch["title"]
    if cap:
        cp = _w_tight(doc.add_paragraph(), 0, 8)
        _w_run(cp, cap, italic=True, color=SUBTLE, size=8.5)
    return True


def _w_list(doc, items, style="List Bullet", size=None):
    for it in items:
        p = doc.add_paragraph(style=style)
        _w_cited(p, it, size=size)


def build_document(model, path):
    """Build the Word document: front page (title, status, key figures, headline, story, main chart, findings at a
    glance), the scenario's sections, findings in detail, questions, open items, drafts (not sent), how the pack
    was prepared, sources and the approval block. A4 portrait."""
    import docx
    from docx.shared import Cm, Pt
    m = _prep(model)
    mt, acc = m["meta"], m["meta"]["accent"]
    doc = docx.Document()
    sec = _w_setup(doc, m)
    _w_header_footer(doc, sec, m)
    cp = doc.core_properties
    when = dt.datetime.combine(mt["as_of_date"], dt.time(9, 0))
    cp.author = cp.last_modified_by = mt["company"]
    cp.title = f"{m['doc']['title']}, {mt['period']}".strip(", ")
    cp.subject = mt["scenario_title"]
    cp.category, cp.keywords = mt["status"], ", ".join(x for x in ("Cowork", "draft for review", mt["function"]) if x)
    cp.comments = "Draft for review. Prepared with Microsoft 365 Copilot Cowork. Nothing has been sent."
    cp.created = cp.modified = cp.last_printed = when
    cp.revision = 1

    # ---------------------------------------------------------------- front
    doc.add_paragraph(m["doc"]["title"], style="Title")
    _w_run(_w_tight(doc.add_paragraph(), 0, 2), m["doc"]["subtitle"], bold=True, size=12.5, color=INK)
    basis = " ".join(x for x in (_cap(mt["basis"]) + "." if mt["basis"] else "",
                                 f"Amounts are in {mt['unit_label']}." if mt["unit_label"] else "") if x)
    if basis:
        _w_run(_w_tight(doc.add_paragraph(), 0, 8), basis, size=10, color=SUBTLE)
    wfg, wbg = TONES["warn"]

    def status_runs(p, _c):
        _w_run(p, f"{mt['status'].upper()}. NOT APPROVED. NOTHING HAS BEEN SENT. ", bold=True, color=wfg, size=9.5)
        _w_run(p, f"Prepared with Microsoft 365 Copilot Cowork on {mt['run_date']}"
               + (f" for {mt['preparer']}" if mt["preparer"] else "") + ". Every figure is calculated by a script "
               f"and every explanation cites its source. {_cap(_does(mt['decider_phrase'], 'approves', 'approve'))} "
               f"it in the approval "
               f"block at the end.", size=9.5, color=INK)
    _w_box(doc, wbg, "#E8C66A", status_runs, edge_sz=12)
    _w_gap(doc, 6)
    _w_kpis(doc, m)
    if m["headline"] or m["summary"]:
        doc.add_heading("The result in brief", level=1)
    if m["headline"]:
        _w_box(doc, SOFT, acc, lambda p, c: _w_cited(p, m["headline"], size=12, bold=True, color=INK))
        _w_gap(doc, 4)
    if m["summary"]:
        _w_cited(doc.add_paragraph(), " ".join(m["summary"]))
    ch = _chart(m, m["page"]["chart"]) or _chart(m, "main") or (m["charts"][0] if m["charts"] else None)
    if ch and ch["series"] and ch["categories"]:
        _w_chart(doc, ch, m)
    if m["findings"] or m["register"]["rows"]:
        doc.add_heading("At a glance", level=1)
        if m["findings"]:
            cols = _norm_cols([{"key": "id", "label": "ID", "width": 4, "bold": True},
                               {"key": "title", "label": "Finding", "width": 30},
                               {"key": "severity", "label": "Severity", "type": "status", "width": 10},
                               {"key": "status", "label": "Status", "type": "status", "width": 13},
                               {"key": "action", "label": "What to do", "width": 26},
                               {"key": "owner", "label": "Owner", "width": 15}], [])
            if not any(f["severity"] for f in m["findings"]):
                cols = [c for c in cols if c["key"] != "severity"]
            _w_table(doc, cols, m["findings"], m)
        else:
            reg = m["register"]
            cols = [c for k in reg["summary_columns"] for c in reg["columns"] if c["key"] == k]
            _w_table(doc, cols, reg["rows"][:max(reg["summary_rows"], 1)], m)
        np_ = _w_tight(doc.add_paragraph(), 3, 6)
        _w_run(np_, "Green means done or supported, amber needs a look and red needs action. [S1] and similar tags "
                    "are the sources listed at the end.", italic=True, size=8.5, color=SUBTLE)

    # ---------------------------------------------------------------- the scenario's own sections
    for s in m["doc"]["sections"]:
        if s["heading"]:
            doc.add_heading(s["heading"], level=s["level"])
        for ptxt in s["paragraphs"]:
            _w_cited(doc.add_paragraph(), ptxt)
        _w_list(doc, s["bullets"])
        if s["callout"]:
            fg, bg = TONES[s["callout"]["tone"]]
            edge = acc if s["callout"]["tone"] == "neutral" else fg
            _w_box(doc, bg if s["callout"]["tone"] != "neutral" else SOFT, edge,
                   lambda p, c, t_=s["callout"]["text"]: _w_cited(p, t_, size=10))
            _w_gap(doc, 4)
        if s["table"] and s["table"]["columns"]:
            if s["table"]["title"]:
                _w_run(_w_tight(doc.add_paragraph(), 4, 3), s["table"]["title"], bold=True, size=10)
            _w_table(doc, s["table"]["columns"], s["table"]["rows"], m)
            _w_gap(doc, 4)
        if s["chart"]:
            c2 = _chart(m, s["chart"])
            if c2 and c2["series"] and c2["categories"]:
                _w_chart(doc, c2, m)

    # ---------------------------------------------------------------- findings in detail
    if m["findings"] and m["doc"].get("findings_detail", True) is not False:
        doc.add_heading("Findings in detail", level=1)
        for f in m["findings"]:
            h = doc.add_heading(level=2)
            _w_run(h, f"{f['id']}  {f['title']}")
            sp = _w_tight(doc.add_paragraph(), 0, 4)
            for word in (f["status"], f["severity"] and f"{f['severity']} severity"):
                if word:
                    fg, _bg = TONES[status_tone(word.replace(" severity", ""), mt["status_tones"])]
                    _w_run(sp, f"{word}   ", bold=True, color=fg, size=9)
            if f["confirm_with"]:
                _w_run(sp, f"Confirm with {f['confirm_with']}", size=9, color=SUBTLE)
            sp.paragraph_format.keep_with_next = True
            for lab, key in (("What Cowork found", "what"), ("Why it matters", "why"), ("What to do", "action")):
                if f[key]:
                    p = doc.add_paragraph()
                    p.paragraph_format.keep_with_next = True
                    _w_run(p, lab + ". ", bold=True)
                    _w_cited(p, f[key])
            extra = [x for x in (f"Owner: {f['owner']}." if f["owner"] else "",
                                 f"Evidence: {f['evidence']}" if f["evidence"] else "") if x]
            if extra:
                p = _w_tight(doc.add_paragraph(), 0, 8)
                _w_run(p, "  ".join(extra), size=9, color=SUBTLE)

    # ---------------------------------------------------------------- questions, open items, drafts
    if m["questions"]:
        doc.add_heading("Questions to expect", level=1)
        _w_run(_w_tight(doc.add_paragraph(), 0, 6), "Questions the reviewer is likely to ask, with suggested answers "
               "and the sources behind them.", size=10, color=SUBTLE)
        for i, q in enumerate(m["questions"], start=1):
            qp = _w_tight(doc.add_paragraph(), 4, 2)
            qp.paragraph_format.keep_with_next = True
            _w_run(qp, f"{i}.  ", bold=True, color=acc)
            _w_cited(qp, q["q"], bold=True)
            if q["answer"]:
                ap = doc.add_paragraph()
                ap.paragraph_format.left_indent = Cm(0.6)
                _w_cited(ap, q["answer"], italic=False, color=INK)
                if q["sources"] and not cite_ids(q["answer"]):
                    _w_run(ap, f" [{', '.join(q['sources'])}]", color=SUBTLE, size=8.5)
    if m["open_items"]:
        doc.add_heading("Open items", level=1)
        cols = _norm_cols([{"key": "item", "label": "Item", "width": 40},
                           {"key": "owner", "label": "Owner", "width": 18},
                           {"key": "due", "label": "Due", "type": "date", "width": 10},
                           {"key": "status", "label": "Status", "type": "status", "width": 12}], [])
        _w_table(doc, cols, m["open_items"], m)
    if m["drafts"]:
        doc.add_heading("Drafts (not sent)", level=1)
        wp = _w_tight(doc.add_paragraph(), 0, 6)
        wp.paragraph_format.keep_with_next = True
        _w_run(wp, "These are drafts only. Cowork has not sent any of them. Check and change them before you send "
               "them yourself.", bold=True, size=10, color=wfg)
        for i, d in enumerate(m["drafts"], start=1):
            h = doc.add_heading(level=2)
            _w_run(h, f"Draft {i}: {d['subject'] or 'no subject'}")

            def draft_runs(p, c, d_=d):
                for lab, val in (("To", d_["to"]), ("Cc", d_["cc"]), ("Subject", d_["subject"]), ("Why", d_["purpose"])):
                    if val:
                        _w_run(p, f"{lab}: ", bold=True, color=SUBTLE, size=9.5)
                        _w_run(p, val + "\n", size=9.5)
                for k, para in enumerate(d_["body"].split("\n")):
                    q = c.add_paragraph() if k or d_["to"] or d_["subject"] else p
                    _w_tight(q, 0, 0, 1.12)
                    _w_run(q, para, size=10)
            _w_box(doc, "#FBFCFE", "#B9C7D6", draft_runs, edge_sz=12)
            _w_gap(doc, 6)

    # ---------------------------------------------------------------- how it was prepared
    doc.add_heading("How this pack was prepared", level=1)
    n_src = sum(1 for s in m["sources"] if s["used"])
    cc = _check_counts(m)
    _w_cited(doc.add_paragraph(), " ".join(x for x in (
        _source_sentence(mt), f"Cowork read {plural(n_src, 'source')}, ran {plural(len(m['checks']), 'check')} and "
        f"drafted this {mt['pack_lower']} for {mt['decider_phrase']} to review. Every figure is calculated by a "
        f"script and every explanation cites its source. Nothing has been sent, posted or changed.") if x))
    rows = [{"step": f"{i}. {s}", "did": mt["step_details"][i - 1], "result": mt["step_results"][i - 1]}
            for i, s in enumerate(mt["steps"], start=1)]
    _w_table(doc, _norm_cols([{"key": "step", "label": "Step", "width": 16, "bold": True},
                              {"key": "did", "label": "What Cowork did", "width": 40},
                              {"key": "result", "label": "Result", "width": 18}], []), rows, m)
    if mt["people_steps"]:
        p = _w_tight(doc.add_paragraph(), 8, 3)
        _w_run(p, "What people did", bold=True)
        _w_list(doc, mt["people_steps"])
    if m["checks"]:
        p = _w_tight(doc.add_paragraph(), 8, 3)
        p.paragraph_format.keep_with_next = True
        _w_run(p, f"The checks: {cc['Pass']} passed, {cc['Warning']} need a look and {cc['Fail']} failed", bold=True)
        if cc["Info"]:
            _w_run(p, f", and {cc['Info']} are for information", bold=True)
        _w_run(p, ".", bold=True)
        cols = _norm_cols([{"key": "id", "label": "ID", "width": 4}, {"key": "name", "label": "Check", "width": 24},
                           {"key": "result", "label": "Result", "type": "status", "width": 10},
                           {"key": "detail", "label": "What Cowork found", "width": 44}], [])
        _w_table(doc, cols, [dict(c, detail=c["detail"] + (f" [{', '.join(c['sources'])}]" if c["sources"] and not
                                                           cite_ids(c["detail"]) else "")) for c in m["checks"]], m)
    aside = [s for s in m["sources"] if not s["used"]]
    p = _w_tight(doc.add_paragraph(), 8, 3)
    _w_run(p, "What was set aside", bold=True)
    if aside:
        _w_list(doc, [f"{s['id']} {s['title']}: {s['note'] or 'not used'}." .replace("..", ".") for s in aside])
    else:
        _w_run(_w_tight(doc.add_paragraph(), 0, 6), "Nothing was set aside. Every source was used.", size=10)

    # ---------------------------------------------------------------- sources and approval
    if m["sources"]:
        doc.add_heading("Sources", level=1)
        cols = _norm_cols([{"key": "id", "label": "ID", "width": 4, "bold": True},
                           {"key": "title", "label": "Source", "width": 22},
                           {"key": "stands_for", "label": "What it stands for", "width": 22},
                           {"key": "file", "label": "File", "width": 32}], [])
        rows = [dict(s, title=s["title"] + ("" if s["used"] else " (set aside)")) for s in m["sources"]]
        _w_table(doc, cols, rows, m, size=9)
    doc.add_heading("Approval", level=1)
    _w_run(_w_tight(doc.add_paragraph(), 0, 6), f"This {mt['pack_lower']} is a draft until it is approved. Sign "
           "below to approve it.", size=10, color=SUBTLE)
    cols = _norm_cols([{"key": "role", "label": "Role", "width": 26, "bold": True},
                       {"key": "name", "label": "Name", "width": 28}, {"key": "date", "label": "Date", "width": 16},
                       {"key": "sig", "label": "Signature", "width": 26}], [])
    t = _w_table(doc, cols, [dict(a, sig="") for a in m["approval"]], m)
    for r in t.rows[1:]:
        r.height = Cm(1.0)
    for p in doc.paragraphs:
        if p.style.name.startswith("List"):
            p.paragraph_format.space_after = Pt(3)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    doc.save(path)
    _fix_zip(path, mt["as_of_date"])
    return path


# ============================================================================================ Office file hygiene
def _fix_zip(path, when=None, drop=(), edit=None):
    """Rewrite an Office file (a zip) with fixed entry timestamps, so that the same model gives the same bytes.
    drop: member names to leave out. edit: {member name: function(bytes) -> bytes, or None to leave it out}."""
    d = to_date(when) or dt.date(2026, 1, 1)
    stamp = (max(1980, d.year), d.month, d.day, 9, 0, 0)
    with open(path, "rb") as fh:
        src = zipfile.ZipFile(io.BytesIO(fh.read()))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for info in src.infolist():
            if info.filename in drop:
                continue
            data = src.read(info.filename)
            if edit and info.filename in edit:
                data = edit[info.filename](data)
                if data is None:
                    continue
            zi = zipfile.ZipInfo(info.filename, date_time=stamp)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            z.writestr(zi, data)
    with open(path, "wb") as fh:
        fh.write(out.getvalue())
    return path


def label_info(path):
    """Sensitivity label markers in a .docx, .xlsx or .pptx file: a list of plain findings (empty means none)."""
    out = []
    try:
        with zipfile.ZipFile(path) as z:
            names = z.namelist()
            if any(n.lower() == "docmetadata/labelinfo.xml" for n in names):
                out.append("docMetadata/LabelInfo.xml is present")
            if "docProps/custom.xml" in names:
                x = z.read("docProps/custom.xml").decode("utf-8", "replace")
                k = len(re.findall(r'name="MSIP_Label_', x))
                if k:
                    out.append(f"docProps/custom.xml holds {k} MSIP_Label properties")
    except (zipfile.BadZipFile, OSError) as exc:
        out.append(f"could not be opened as an Office file ({type(exc).__name__})")
    return out


def strip_labels(path, company=None, when=None):
    """Remove sensitivity labels from a .docx, .xlsx or .pptx file and set its author and last-modified-by.

    Removes docMetadata/LabelInfo.xml (with its relationship and content type) and every MSIP_Label custom
    property (custom.xml goes when nothing else is left in it), sets dc:creator and cp:lastModifiedBy to company
    (default 'Contoso sample data') and rewrites the zip with fixed timestamps (when: a date, default today).
    Returns {'path', 'removed': [...], 'author'}. A file that is not an Office zip is left alone."""
    author = _s(company) or "Contoso sample data"
    removed = []
    try:
        with zipfile.ZipFile(path) as z:
            names = set(z.namelist())
            custom = z.read("docProps/custom.xml").decode("utf-8") if "docProps/custom.xml" in names else None
    except (zipfile.BadZipFile, OSError):
        return {"path": str(path), "removed": [], "author": None}
    drop = {n for n in names if n.lower() == "docmetadata/labelinfo.xml"}
    removed += sorted(drop)
    drop_custom = False
    edit = {}
    if custom is not None:
        props = re.findall(r"<property\b.*?</property>|<property\b[^>]*/>", custom, flags=re.S)
        keep = [p for p in props if 'name="MSIP_Label_' not in p]
        if len(keep) != len(props):
            removed.append(f"{len(props) - len(keep)} MSIP_Label properties")
            if not keep:
                drop_custom = True
                drop.add("docProps/custom.xml")
            else:
                new = custom
                for p in props:
                    if p not in keep:
                        new = new.replace(p, "")
                edit["docProps/custom.xml"] = lambda b, s=new: s.encode("utf-8")

    def fix_rels(b):
        x = b.decode("utf-8")
        x = re.sub(r'<Relationship\b[^>]*Target="/?docMetadata/LabelInfo\.xml"[^>]*/>', "", x, flags=re.I)
        if drop_custom:
            x = re.sub(r'<Relationship\b[^>]*Target="/?docProps/custom\.xml"[^>]*/>', "", x)
        return x.encode("utf-8")

    def fix_types(b):
        x = b.decode("utf-8")
        x = re.sub(r'<Override\b[^>]*PartName="/docMetadata/LabelInfo\.xml"[^>]*/>', "", x, flags=re.I)
        if drop_custom:
            x = re.sub(r'<Override\b[^>]*PartName="/docProps/custom\.xml"[^>]*/>', "", x)
        return x.encode("utf-8")

    def fix_core(b):
        x = b.decode("utf-8")
        a = _html.escape(author, quote=False)
        for tag in ("dc:creator", "cp:lastModifiedBy"):
            if re.search(rf"<{tag}\b[^>]*/>", x):
                x = re.sub(rf"<{tag}\b[^>]*/>", f"<{tag}>{a}</{tag}>", x)
            elif re.search(rf"<{tag}\b", x):
                x = re.sub(rf"<{tag}\b([^>]*)>.*?</{tag}>", lambda mm, t=tag: f"<{t}{mm.group(1)}>{a}</{t}>", x,
                           flags=re.S)
            else:
                x = x.replace("</cp:coreProperties>", f"<{tag}>{a}</{tag}></cp:coreProperties>")
        return x.encode("utf-8")
    edit.update({"_rels/.rels": fix_rels, "[Content_Types].xml": fix_types, "docProps/core.xml": fix_core})
    _fix_zip(path, when or dt.date.today(), drop=drop, edit=edit)
    return {"path": str(path), "removed": removed, "author": author}


# ============================================================================================ web page
MS_LOGO = ('<svg width="22" height="22" viewBox="0 0 22 22" role="img" aria-label="Microsoft"><rect width="10" '
           'height="10" fill="#F25022"/><rect x="12" width="10" height="10" fill="#7FBA00"/><rect y="12" width="10" '
           'height="10" fill="#00A4EF"/><rect x="12" y="12" width="10" height="10" fill="#FFB900"/></svg>')
COWORK_MARK = ('<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><defs><linearGradient id="cwg" '
               'x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2B88D8"/><stop offset="1" '
               'stop-color="#8764B8"/></linearGradient></defs><rect width="26" height="26" rx="7" fill="url(#cwg)"/>'
               '<circle cx="10.2" cy="13" r="5.2" fill="none" stroke="#fff" stroke-width="2.2"/><circle cx="15.8" '
               'cy="13" r="5.2" fill="none" stroke="#fff" stroke-width="2.2" opacity=".85"/></svg>')
SHIELD = ('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
          'aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>')
_ICONS = {
    "send": '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
    "file": '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/>',
    "person": '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5"/>',
    "lock": '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
}


def _icon(name, size=22):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            f'{_ICONS.get(name, _ICONS["file"])}</svg>')


def _mix(c1, c2, t):
    """Mix two #RRGGBB colours (t=0 gives c1, t=1 gives c2)."""
    a, b = _hex(c1, ACCENT).lstrip("#"), _hex(c2, "#FFFFFF").lstrip("#")
    return "#" + "".join(f"{round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02X}" for i in (0, 2, 4))


PAGE_CSS = """
:root{color-scheme:light dark;--brand:@ACC@;--brand-d:@ACCD@;--ink:#0F1725;--ink2:#293E56;--sub:#41556F;--line:#D4E3ED;
--bg:#FFFFFF;--alt:#F1F8FC;--card:#FFFFFF;--tile:#DDEFFB;--tile-l:#CFE2F5;--th:#123D70;--head:rgba(246,250,254,.92);
--good:#107C10;--good-bg:#DFF6DD;--bad:#C50F1F;--bad-bg:#FDE7E9;--warn:#8A5300;--warn-bg:#FFF4CE;--neu:#4F5866;
--neu-bg:#EEF1F5;--you:#5B3DB0;--you-bg:#F1ECFB;--cw-bg:#E7F1FB;--h1:#C9E6FA;--h2:#DDEFFC;--h3:#EEF6FD;
--glow:rgba(205,212,246,.75);--shadow:0 1px 2px rgba(0,0,0,.04),0 8px 24px rgba(15,108,189,.07);--note:#F8FAFC}
@media (prefers-color-scheme:dark){:root{--brand:@ACCN@;--brand-d:#A9CFF3;--ink:#E8EAED;--ink2:#CDD3DA;
--sub:#A3ADB8;--line:#2E3640;--bg:#111418;--alt:#151A20;--card:#1B2128;--tile:#17283A;--tile-l:#26425E;--th:#24384D;
--head:rgba(17,20,24,.92);--good:#7DD87A;--good-bg:#173A1A;--bad:#FF9A9E;--bad-bg:#4A1A1E;--warn:#F2C661;
--warn-bg:#3A2F10;--neu:#C2CAD3;--neu-bg:#2A3038;--you:#CDBDF7;--you-bg:#2E2548;--cw-bg:#16304A;--h1:#0F2A40;
--h2:#132536;--h3:#151C24;--glow:rgba(80,70,160,.35);--shadow:0 1px 2px rgba(0,0,0,.3);--note:#161B21}}
*{box-sizing:border-box}
body{margin:0;font-family:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
color:var(--ink);background:var(--bg);font-size:16px;line-height:1.5}
a{color:var(--brand)}
.wrap{max-width:1160px;margin:0 auto;padding:0 28px}
header.top{position:sticky;top:0;z-index:5;background:var(--head);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;height:64px;gap:14px}
.brand{display:flex;align-items:center;gap:12px;font-weight:600;font-size:20px;color:var(--ink)}
.brand .div{width:1px;height:26px;background:var(--line)}
.pill{margin-left:auto;font-size:13px;color:var(--sub);background:var(--card);border:1px solid var(--line);
border-radius:999px;padding:6px 12px;display:flex;gap:8px;align-items:center}
.pill svg{color:var(--brand)}
.hero{background:radial-gradient(1200px 400px at 85% 0%,var(--glow),transparent 60%),
linear-gradient(180deg,var(--h1) 0%,var(--h2) 55%,var(--h3) 100%);padding:28px 0 46px;border-bottom:1px solid var(--line)}
.crumb{font-size:14px;color:var(--sub);margin-bottom:18px}.crumb b{color:var(--ink);font-weight:600}
.hero-grid{display:grid;grid-template-columns:1.2fr .95fr;gap:36px;align-items:start}
h1.eyebrow{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--brand);margin:0 0 6px;font-weight:700}
h2{font-family:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;font-size:30px;font-weight:600;margin:0 0 6px;
line-height:1.2}
h2.title{font-size:40px;line-height:1.12;margin:0 0 10px;letter-spacing:-.01em}
.lead{font-size:17px;color:var(--ink2);margin:0 0 18px}
.headline{font-size:20px;line-height:1.45;margin:0 0 18px;font-weight:600}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow)}
.result{padding:22px 24px}
.result .big{font-weight:700;line-height:1.05;color:var(--brand);overflow-wrap:anywhere}
.result .cap{font-size:16px;font-weight:600;margin:6px 0 2px}
.result .nt{font-size:14px;font-weight:600;margin:0 0 14px}
.mini{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mini div{background:var(--tile);border-radius:10px;padding:10px 12px;font-size:13.5px;color:var(--ink2)}
.mini div.wide{grid-column:span 2}
.mini b{display:block;font-size:21px;color:var(--ink);overflow-wrap:anywhere;line-height:1.2}
.mini i{display:block;font-style:normal;font-size:12.5px;font-weight:600;margin-top:2px}
.chip{display:inline-block;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:600;white-space:nowrap}
.c-good{background:var(--good-bg);color:var(--good)}.c-bad{background:var(--bad-bg);color:var(--bad)}
.c-warn{background:var(--warn-bg);color:var(--warn)}.c-neutral{background:var(--neu-bg);color:var(--neu)}
.good{color:var(--good)}.bad{color:var(--bad)}.warn{color:var(--warn)}.neutral{color:var(--sub)}
section{padding:46px 0;border-bottom:1px solid var(--line)}
section.alt{background:var(--alt)}
.sub{color:var(--sub);margin:0 0 24px;font-size:16.5px}
h3{font-size:18px;margin:0 0 8px;line-height:1.3}
.steps{display:grid;grid-template-columns:repeat(2,1fr);gap:16px}
.step{padding:18px 20px}
.step-h{display:flex;align-items:center;gap:12px;margin-bottom:8px}
.step-h h3{margin:0}
.n{width:30px;height:30px;border-radius:50%;background:var(--brand);color:#fff;font-weight:700;display:flex;
align-items:center;justify-content:center;font-size:15px;flex:none}
.who{display:inline-block;font-size:11.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;
border-radius:6px;padding:2px 8px;margin-bottom:8px}
.who.cw{background:var(--cw-bg);color:var(--brand-d)}.who.you{background:var(--you-bg);color:var(--you)}
.res{font-weight:700;color:var(--brand);margin:0 0 6px}
.step p{margin:0 0 6px;color:var(--ink2);font-size:15px}
.people{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:16px}
.people .card{padding:14px 16px;font-size:15px;color:var(--ink2)}
.people p{margin:0}
.checks-h{margin:30px 0 6px;font-size:19px}
.checks-h+.sub{margin-bottom:12px;font-size:15.5px}
table.checks td:first-child{white-space:nowrap;color:var(--sub);font-size:13.5px}
table.checks td:nth-child(3){white-space:nowrap}
.chart{padding:18px 18px 10px}
.cap2{color:var(--sub);font-size:14.5px;margin:10px 4px 0}
.cv{display:block;font-family:inherit}
.cv .tk{fill:var(--sub);font-size:12px}.cv .lb{fill:var(--ink);font-size:12.5px;font-weight:600}
.cv .at{fill:var(--sub);font-size:12.5px}.cv .gl{stroke:var(--line);stroke-width:1}.cv .zl{stroke:var(--sub)}
.cv .cn{stroke:#9AA5B1;stroke-dasharray:3 3}.cv .big{fill:var(--ink);font-size:24px;font-weight:700}
.cv .in{fill:#fff;font-size:12px;font-weight:700}.cv .sl{stroke:var(--card);stroke-width:2}
.tablecard{padding:6px 10px;overflow-x:auto}
table.items{width:100%;border-collapse:collapse;font-size:15px}
table.items th{text-align:left;font-size:12.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--sub);
padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:bottom}
table.items td{padding:11px 12px;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}
table.items tr:last-child td{border-bottom:none}
table.items .num{text-align:right;font-weight:700;white-space:nowrap}
table.items th.num{font-weight:600}
.cite{color:var(--sub);font-size:.8em;white-space:nowrap}
.src{color:var(--sub);font-size:13.5px}
.more{color:var(--sub);font-size:14px;margin:10px 2px 0}
.finds{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;margin-top:18px}
.find{padding:16px 18px}
.find h4{margin:8px 0 6px;font-size:16.5px;line-height:1.35}
.find p{margin:0 0 6px;font-size:14.5px;color:var(--ink2)}
.files{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.file{padding:18px}
.file .ic{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;
font-weight:700;font-size:15px;margin-bottom:10px}
.file h3{margin:0 0 2px;font-size:17px}.file .fn{font-size:13px;color:var(--sub);margin-bottom:10px;overflow-wrap:anywhere}
.file ul{margin:0;padding-left:18px;font-size:14.5px;color:var(--ink2)}
.file li{margin-bottom:4px}
.legend{display:grid;grid-template-columns:repeat(2,1fr);gap:10px 28px;margin-top:22px}
.legend div{display:flex;gap:14px;align-items:flex-start;font-size:15px}
.legend .k{flex:0 0 170px;font-weight:600}
.kpi{padding:22px 24px}
.kpi .name{font-size:22px;font-weight:700;margin:0 0 4px}
.kpi .mv{font-size:17px;color:var(--ink2);margin:0 0 16px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}
.stat{background:var(--tile);border:1px solid var(--tile-l);border-radius:12px;padding:12px 14px}
.stat .t{font-size:12px;letter-spacing:.06em;font-weight:700;color:var(--sub);text-transform:uppercase}
.stat .v{font-size:22px;font-weight:700;margin-top:2px;overflow-wrap:anywhere}
.kpi ul{margin:0 0 10px;padding-left:20px;color:var(--ink2);font-size:15px}
.fine{font-size:14px;color:var(--sub);margin:10px 0 0}
.charge{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}
.charge .card{display:flex;gap:14px;align-items:flex-start;padding:16px 18px}
.charge .ico{flex:none;width:40px;height:40px;border-radius:10px;background:var(--cw-bg);color:var(--brand);display:flex;
align-items:center;justify-content:center}
.charge h3{font-size:16.5px;margin:0 0 4px}.charge p{margin:0;font-size:15px;color:var(--ink2)}
.manager{display:grid;grid-template-columns:1.05fr .95fr;gap:18px}
.manager .card{padding:20px 22px}
.manager ul,.manager ol{padding-left:20px;margin:0 0 12px;color:var(--ink2)}
.manager li{margin-bottom:5px}
.note{background:var(--note);border:1px dashed var(--sub);border-radius:12px;padding:14px 16px;font-size:15px;
color:var(--ink2);white-space:pre-line}
.srcs{columns:2;column-gap:28px;font-size:14.5px}
.srcs div{break-inside:avoid;margin:0 0 10px}
.srcs b{color:var(--brand)}
footer{background:var(--alt);padding:22px 0;font-size:14px;color:var(--sub)}
footer .wrap{display:flex;gap:12px;align-items:center}
@media(max-width:900px){.hero-grid,.manager{grid-template-columns:1fr}.steps,.finds,.files,.people,.charge,.legend{
grid-template-columns:1fr}.srcs{columns:1}h2.title{font-size:32px}.legend .k{flex-basis:120px}}
@media print{header.top{position:static}section{break-inside:avoid}}
"""
# The parts of the page for page.how, page.check, an answer and a message: added only to a page that has them, so a page
# made from an older model stays as it was.
PAGE_CSS_HOW = """
.steps.how{grid-template-columns:1fr}
.how .step{padding:18px 22px}
dl.hw{display:grid;grid-template-columns:150px 1fr;gap:6px 16px;margin:10px 0 0;font-size:15px;color:var(--ink2)}
dl.hw dt{font-weight:700;color:var(--sub);font-size:13.5px;padding-top:1px}
dl.hw dd{margin:0}
dl.hw dd.lf{color:var(--you)}
.rd{display:inline-block;background:var(--tile);border-radius:6px;padding:1px 8px;margin:0 6px 4px 0;font-size:13.5px}
.rd b{color:var(--brand);margin-right:5px}
.tocheck{padding:16px 22px;border-left:6px solid var(--warn)}
.tocheck ol{margin:0;padding-left:22px;color:var(--ink2)}
.tocheck li{margin-bottom:6px}
.made{display:grid;gap:16px}
.made .card{padding:20px 24px}
.made h3{margin:0 0 10px}
.made p{margin:0 0 10px;color:var(--ink2)}
p.mh{font-size:14.5px;margin:0 0 4px}
p.mh b{display:inline-block;min-width:72px;color:var(--sub)}
.made .note{margin:12px 0 4px}
.result p{margin:6px 0 0;color:var(--ink2);font-size:15px}
.result p.src{font-size:13.5px}
@media(max-width:900px){dl.hw{grid-template-columns:1fr}}
"""


def _h_cited(text):
    """HTML for plain text with its [S1] citations as small grey tags."""
    E = _html.escape
    return "".join(f'<span class="cite">{E(p)}</span>' if c else E(p) for p, c in split_cites(text))


def _h_chip(status, tones=None):
    s = _s(status)
    return f'<span class="chip c-{status_tone(s, tones)}">{_html.escape(s)}</span>' if s else ""


def _h_cell(v, col, m, d):
    E = _html.escape
    t = col["type"]
    txt = _cell_text(v, col, m, d)
    if t == "status":
        return f"<td>{_h_chip(txt, m['meta']['status_tones'])}</td>"
    if t in ("int", "number", "money", "pct"):
        tone = _num_tone(v, col)
        return f'<td class="num{" " + tone if tone else ""}">{E(txt)}</td>'
    if t == "cite":
        return f'<td class="src">{E(txt)}</td>'
    if t == "link":
        url = _s(v.get("url")) if isinstance(v, dict) else _s(v)
        if re.match(r"^https?://", url):
            return f'<td><a href="{E(url)}">{E(txt)}</a></td>'
    return f"<td>{_h_cited(txt)}</td>"


def _file_notes(m):
    """What each file is for and what to look at first (page and result card)."""
    mt, o = m["meta"], m["outputs"]
    sheets = [m["register"]["sheet"]] + (["Findings"] if m["findings"] else []) + [s["name"] for s in m["sheets"]]
    secs = [s["heading"] for s in m["doc"]["sections"] if s["heading"]]
    deck = o["document_kind"] == "powerpoint"
    mg = o["message"]
    notes = {
        "workbook": ["Opens on a Summary sheet: key figures, the story, the main chart and the items for review.",
                     "Then " + _join_and(sheets[:5]) + ", with filters, totals and the sources.",
                     "Green means done or supported, amber needs a look and red needs action."],
        "document": (["Starts with the result, the key figures and the main chart.",
                      "Then one slide for each part of the story, the questions to expect and the sources.",
                      "Speaker notes carry the sources behind every slide."] if deck else
                     ["Starts with the result in brief, the key figures and the findings at a glance.",
                      ("Then " + _join_and(secs[:4]) + ".") if secs else "Then each finding with its evidence.",
                      "Ends with questions to expect, how the pack was prepared, the sources and an approval block."]),
        "message": ["An email draft. It opens in Outlook, not sent: add the address, check it and send it yourself.",
                    f"To {mg['to']}" + (f", with a copy to {_join_and(mg['cc'])}" if mg["cc"] else "") + ".",
                    f"Subject: {strip_cites(mg['subject'])}"],
        "page": ["This page: what Cowork did and what it found, on one page.",
                 "The KPI this work moves, as seen in comparable accounts.",
                 "A note you can copy and send to your manager."],
    }
    if not o["_legacy"]:
        notes["page"] = ["This page: how Cowork did the work, step by step, and what to check before you use it.",
                         "The KPI this work moves.", "A note you can copy and send to your manager."]
    for k, v in (m["page"].get("file_notes") or {}).items():
        if k in notes and isinstance(v, list) and v:
            notes[k] = [_s(x) for x in v if _s(x)]
    return notes


def _join_and(items):
    items = [_s(x) for x in items if _s(x)]
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def build_page(model, path):
    """Build the one-page 'What Cowork did' web page: one self-contained HTML file with inline CSS and SVG, no
    scripts and no external requests, light with a dark mode. Nine h2 sections in a fixed order (the demo film
    scrolls to them by index): 0 hero, 1 what Cowork did ("How it was done" when page.how is given), 2 the result
    in one picture, 3 items for review, 4 how to read the files, 5 the KPI this work moves, 6 you stay in charge,
    7 a note for your manager, 8 sources. With outputs.make, section 2 holds the answer and the message when the
    run makes them, section 3 is left out when there is nothing to review, and section 4 lists only the files made."""
    m = _prep(model)
    mt, pg = m["meta"], m["page"]
    E = _html.escape
    tones = mt["status_tones"]
    acc = mt["accent"]
    o = m["outputs"]
    new, how, chk = not o["_legacy"], pg["how"], pg["check"]
    book, lead = _made(m, "workbook"), _lead(m)
    css = ((PAGE_CSS + (PAGE_CSS_HOW if new or how or chk else "")).replace("@ACC@", acc)
           .replace("@ACCD@", _mix(acc, "#000000", 0.28)).replace("@ACCN@", _mix(acc, "#FFFFFF", 0.38)))
    if acc.upper() != _BASE["ACCENT"].upper():
        rgb = ",".join(str(int(acc[i:i + 2], 16)) for i in (1, 3, 5))
        for old, t in (("#DDEFFB", 0.9), ("#CFE2F5", 0.8), ("#F1F8FC", 0.965), ("#E7F1FB", 0.9), ("#C9E6FA", 0.78),
                       ("#DDEFFC", 0.86), ("#EEF6FD", 0.93)):
            css = css.replace(old + ";", _mix(acc, "#FFFFFF", t) + ";")
        css = css.replace("rgba(15,108,189,", f"rgba({rgb},")
    n_src = sum(1 for s in m["sources"] if s["used"])
    files = m["outputs"]["files"]
    h = [f'<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" '
         f'content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">'
         f'<title>{E("What Cowork did: " + " - ".join(x for x in (mt["pack_title"], mt["company"], mt["period"]) if x))}'
         f'</title><style>{css}</style></head><body>']
    h.append(f'<header class="top"><div class="wrap"><span class="brand">{MS_LOGO}<span class="div"></span>'
             f'{COWORK_MARK}<span>Cowork</span></span><span class="pill">{SHIELD}Prepared in your Microsoft 365 '
             f'tenant · {E(mt["run_date"])}</span></div></header><main>')

    # 0 hero
    crumb = " › ".join(E(x) for x in (mt["industry"], mt["persona"]) if x)
    h.append(f'<section class="hero"><div class="wrap"><div class="crumb">{crumb}{" › " if crumb else ""}'
             f'<b>{E(mt["scenario_title"])}</b></div><div class="hero-grid"><div>'
             f'<h1 class="eyebrow">What Cowork did</h1>'
             f'<h2 class="title">{E(_s(pg.get("title")) or "Cowork prepared the " + mt["pack_lower"])}</h2>'
             f'<p class="lead">{E(" · ".join(x for x in (mt["company"], mt["period"], mt["basis"]) if x))}</p>')
    if m["headline"]:
        h.append(f'<p class="headline">{_h_cited(m["headline"])}</p>')
    by_whom = {"message": "Sent", "answer": "Decided"}.get(lead, "Approved") if new else "Approved"
    h.append(f'<p>{_h_chip(mt["status"], {mt["status"]: "warn"})} <span class="src">{by_whom} by '
             f'{E(mt["decider_phrase"])}, not by Cowork. Nothing has been sent.</span></p></div>')
    tiles = m["kpis"][:5]
    if tiles:
        t0 = tiles[0]
        size = 60 if len(t0["value"]) <= 7 else (48 if len(t0["value"]) <= 10 else (38 if len(t0["value"]) <= 14
                                                                                     else 30))
        h.append(f'<div class="card result"><div class="big" style="font-size:{size}px">{E(t0["value"])}</div>'
                 f'<div class="cap">{E(t0["label"])}</div><p class="nt {t0["tone"]}">{E(t0["note"])}</p>')
        if len(tiles) > 1:
            h.append('<div class="mini">')
            rest = tiles[1:]
            for k, t in enumerate(rest):
                wide = " wide" if (k == len(rest) - 1 and len(rest) % 2 == 1) else ""
                h.append(f'<div class="{wide.strip()}"><b>{E(t["value"])}</b>{E(t["label"])}'
                         f'<i class="{t["tone"]}">{E(t["note"])}</i></div>')
            h.append('</div>')
        h.append('</div>')
    elif new and lead in ("answer", "message"):
        a, mg = o["answer"], o["message"]
        if lead == "answer":
            h.append(f'<div class="card result"><div class="cap">{E(a["title"])}</div>'
                     + "".join(f"<p>{_h_cited(p)}</p>" for p in a["text"][:1]) + '</div>')
        else:
            h.append(f'<div class="card result"><div class="cap">{E(o["message_label"])} to {E(mg["to"])}</div>'
                     + (f'<p class="src">Subject: {E(strip_cites(mg["subject"]))}</p>' if mg["subject"] else "")
                     + "".join(f"<p>{E(strip_cites(p))}</p>" for p in mg["body"][:2]) + '</div>')
    h.append('</div></div></section>')

    # 1 what Cowork did, or how it was done
    n_steps = len(how) if how else len(mt["steps"])
    intro = ("{n} steps, each with what Cowork read, what it found, what it did and why, and what it left to you. "
             "People made every decision." if how else
             "{n} steps by Cowork, each with what it did and what came of it. People made every decision.")
    h.append(f'<section class="alt"><div class="wrap"><h2>{"How it was done" if how else "What Cowork did"}</h2>'
             f'<p class="sub">{E(_s(pg.get("steps_intro")) or " ".join(x for x in (_source_sentence(mt), intro.format(n=_count_word(n_steps))) if x))}'
             f'</p><div class="steps{" how" if how else ""}">')
    src = _src_by_id(m)
    if how:
        for i, x in enumerate(how, start=1):
            res = mt["step_results"][i - 1] if i <= len(mt["steps"]) else ""
            read = "".join(f'<span class="rd"><b>{E(k)}</b>{E(src[k]["title"])}</span>' for k in x["read"] if k in src)
            rows = [("What it read", read, ""), ("What it found", _h_cited(x["found"]), ""),
                    ("What it did", _h_cited(x["did"]), ""), ("What it left to you", _h_cited(x["left"]), ' class="lf"')]
            h.append(f'<div class="card step"><div class="step-h"><span class="n">{i}</span><h3>{E(x["step"])}</h3>'
                     f'</div><span class="who cw">Cowork</span>' + (f'<p class="res">{E(res)}</p>' if res else "")
                     + '<dl class="hw">' + "".join(f"<dt>{a}</dt><dd{c}>{b}</dd>" for a, b, c in rows if b)
                     + '</dl></div>')
    else:
        for i, step in enumerate(mt["steps"], start=1):
            res, det = mt["step_results"][i - 1], mt["step_details"][i - 1]
            h.append(f'<div class="card step"><div class="step-h"><span class="n">{i}</span><h3>{E(step)}</h3></div>'
                     f'<span class="who cw">Cowork</span>' + (f'<p class="res">{E(res)}</p>' if res else "")
                     + (f"<p>{_h_cited(det)}</p>" if det else "") + '</div>')
    h.append('</div>')
    if mt["people_steps"]:
        h.append('<div class="people">' + "".join(f'<div class="card"><span class="who you">People</span><p>{E(p)}</p>'
                                                  f'</div>' for p in mt["people_steps"]) + '</div>')
    if chk:
        h.append('<h3 class="checks-h">Check before you use it</h3><p class="sub">Cowork did the work. Look at these '
                 'yourself before you use what it made.</p><div class="card tocheck"><ol>'
                 + "".join(f"<li>{_h_cited(x)}</li>" for x in chk) + '</ol></div>')
    if m["checks"]:
        h.append(f'<h3 class="checks-h">The checks Cowork ran</h3><p class="sub">{E(_checks_summary(m))} Each check '
                 'is listed with what Cowork found.' + (' The workbook has the same list on its Checks sheet.'
                                                         if book else '') + '</p>'
                 '<div class="card tablecard"><table class="items checks"><thead><tr><th>ID</th><th>Check</th>'
                 '<th>Result</th><th>What Cowork found</th></tr></thead><tbody>')
        for c in m["checks"]:
            word = CHECK_ROW.get(c["result"], CHECK_ROW["Info"])[2]
            h.append(f'<tr><td>{E(c["id"])}</td><td><b>{E(strip_cites(c["name"]))}</b></td>'
                     f'<td>{_h_chip(word, {word: status_tone(c["result"])})}</td><td>{_h_cited(c["detail"])}</td></tr>')
        h.append('</tbody></table></div>')
    h.append('</div></section>')

    # 2 the result in one picture, or the answer and the message
    ch = _chart(m, pg["chart"]) or _chart(m, "main") or (m["charts"][0] if m["charts"] else None)
    drawn = bool(ch and ch["series"] and ch["categories"])
    shown = [k for k in o["make"] if k in ("answer", "message")] if new else []
    if shown:
        mg = o["message"]
        email_ = mg["channel"] == "email"
        title = ("The answer" if shown[0] == "answer" else
                 "The email, ready to check" if email_ else "The Teams message, ready to copy")
        sub = ("What Cowork found, with its sources. It is also in the chat." if shown[0] == "answer" else
               "Cowork drafted it and has not sent it. Check it and send it yourself." if email_ else
               "Cowork drafted it and has not posted it. Check it and post it yourself.")
        h.append(f'<section><div class="wrap"><h2>{title}</h2><p class="sub">{sub}</p><div class="made">')
        for k in shown:
            if k == "answer":
                h.append(f'<div class="card answer"><h3>{E(o["answer"]["title"])}</h3>'
                         + "".join(f"<p>{_h_cited(p)}</p>" for p in o["answer"]["text"]) + '</div>')
            else:
                heads = [("To", mg["to"]), ("Cc", ", ".join(mg["cc"])), ("Subject", strip_cites(mg["subject"]))]
                hint = (f"Open {o['files']['message']} in Outlook: it opens as a draft, not sent. Add the address, "
                        "check it and send it yourself." if email_ else
                        "Copy it into Teams, check it and post it yourself. Cowork has not posted it.")
                text = "\n\n".join(strip_cites(p) for p in mg["body"]).strip()
                h.append(f'<div class="card msg"><h3>{E(o["message_label"])}</h3>'
                         + "".join(f'<p class="mh"><b>{a}</b>{E(b)}</p>' for a, b in heads if b)
                         + f'<div class="note">{E(text)}</div><p class="fine">{E(hint)}</p></div>')
        h.append('</div>')
        if drawn:
            h.append(f'<h3 class="checks-h">{E(ch["title"])}</h3><div class="card chart">{chart_svg(ch, m)}</div>'
                     + (f'<p class="cap2">{_h_cited(ch["note"])}</p>' if ch["note"] else ""))
        h.append('</div></section>')
    else:
        h.append('<section><div class="wrap"><h2>The result in one picture</h2>')
        if drawn:
            h.append(f'<p class="sub">{E(ch["title"])}</p><div class="card chart">{chart_svg(ch, m)}</div>'
                     + (f'<p class="cap2">{_h_cited(ch["note"])}</p>' if ch["note"] else ""))
        else:
            h.append(f'<p class="sub">{_h_cited(" ".join(m["summary"]) or m["headline"])}</p>')
        h.append('</div></section>')

    # 3 items for review (all of them when no workbook holds the rest)
    reg = m["register"]
    cols = [c for k in reg["summary_columns"] for c in reg["columns"] if c["key"] == k]
    rows = reg["rows"][:max(1, reg["summary_rows"])] if book else reg["rows"]
    finds = m["findings"][:8] if book else m["findings"]
    if not new or (cols and rows) or finds:
        h.append(f'<section class="alt"><div class="wrap"><h2>Items for review</h2><p class="sub">'
                 f'{_h_cited(reg["intro"] or reg["title"])}</p>')
    if (not new or (cols and rows) or finds) and cols and rows:
        decs = {c["key"]: _decimals(c, reg["rows"], mt["unit"]) for c in cols}
        h.append('<div class="card tablecard"><table class="items"><thead><tr>' + "".join(
            f'<th{" class=num" if c["type"] in ("int", "number", "money", "pct") else ""}>{E(c["label"])}</th>'
            for c in cols) + '</tr></thead><tbody>')
        for r in rows:
            cells = [_h_cell(_row_value(r, c), c, m, decs[c["key"]]) for c in cols]
            if cols[0]["type"] == "text":
                cells[0] = cells[0].replace("<td>", "<td><b>", 1).replace("</td>", "</b></td>", 1)
            h.append("<tr>" + "".join(cells) + "</tr>")
        h.append('</tbody></table></div>')
        if len(reg["rows"]) > len(rows):
            h.append(f'<p class="more">{plural(len(reg["rows"]) - len(rows), "more row")} in the workbook, on the '
                     f'{E(reg["sheet"])} sheet.</p>')
    if finds:
        h.append('<div class="finds">')
        for f in finds:
            chips = _h_chip(f["status"], tones) + (" " + _h_chip(f"{f['severity']} severity",
                                                                 {f"{f['severity']} severity":
                                                                  status_tone(f["severity"], tones)})
                                                    if f["severity"] else "")
            body = (f'<p>{_h_cited(f["what"])}</p>' if f["what"] else "") + (
                f'<p><b>What to do.</b> {_h_cited(f["action"])}</p>' if f["action"] else "")
            who = " · ".join(x for x in (f"Owner: {f['owner']}" if f["owner"] else "",
                                         f"Confirm with {f['confirm_with']}" if f["confirm_with"] else "") if x)
            h.append(f'<div class="card find">{chips}<h4>{E(f["id"])} {E(f["title"])}</h4>{body}'
                     + (f'<p class="src">{E(who)}</p>' if who else "") + '</div>')
        h.append('</div>')
        if len(m["findings"]) > len(finds):
            h.append(f'<p class="more">{plural(len(m["findings"]) - 8, "more finding")} in the workbook.</p>')
    if not new and not (cols and rows) and not m["findings"]:
        h.append('<p>There are no items for review in this run.</p>')
    if not new or (cols and rows) or finds:
        h.append('</div></section>')

    # 4 how to read the files
    notes = _file_notes(m)
    deck = m["outputs"]["document_kind"] == "powerpoint"
    look = {"workbook": ("#107C41", "X", o["workbook_label"]),
            "document": ("#C43E1C" if deck else "#185ABD", "P" if deck else "W", o["document_label"]),
            "message": ("#0078D4", "@", o["message_label"]), "page": (acc, "&lt;/&gt;", "This page")}
    fdesc = [look[k] + (files[k], notes[k]) for k in files]
    if new:
        first = next((k for k in files if k != "page"), "")
        open_first = {"workbook": " Open the workbook first: it starts on a Summary sheet.",
                      "document": " Open the deck first." if deck else " Open the document first.",
                      "message": " Open the email draft first: it opens in Outlook, not sent."}.get(first, "")
        if len(files) == 1:
            intro = ("One file in your Cowork output folder: this page." + (
                " The answer is above and in the chat." if _made(m, "answer") else "") + (
                " The Teams message is above, ready to copy." if _made(m, "message") and not _email(m) else ""))
        else:
            intro = f"{_count_word(len(files))} files in your Cowork output folder.{open_first}"
    else:
        intro = "Three files in your Cowork output folder. Open the workbook first: it starts on a Summary sheet."
    h.append(f'<section><div class="wrap"><h2>How to read the files</h2><p class="sub">{E(intro)}</p>'
             '<div class="files">')
    for col, ic, ttl, fn, bullets in fdesc:
        h.append(f'<div class="card file"><div class="ic" style="background:{col}">{ic}</div><h3>{E(ttl)}</h3>'
                 f'<div class="fn">{E(fn)}</div><ul>' + "".join(f"<li>{E(b)}</li>" for b in bullets) + '</ul></div>')
    h.append('</div><div class="legend">')
    leg = [(_h_chip("Supported"), "Green means done, supported or within the rule."),
           (_h_chip("Needs decision"), "Amber means it needs a look or a decision."),
           (_h_chip("Gap"), "Red means something is missing, late or in conflict."),
           ('<span class="cite">[S1], [S2]</span>', "Source numbers. Every file Cowork read is listed at the end.")]
    for line in pg["how_to_read"]:
        term, _sep, rest = line.partition(": ")
        leg.append((E(term), E(_cap(rest))) if rest else ("", E(line)))
    for k, v in leg:
        h.append(f'<div><span class="k">{k}</span><span>{v}</span></div>')
    h.append('</div></div></section>')

    # 5 the KPI this work moves
    kp = mt["kpi"]
    h.append('<section class="alt"><div class="wrap"><h2>The KPI this work moves</h2><p class="sub">'
             + E(_s(kp.get("intro")) or 'Figures from comparable accounts that use Cowork for this work. They show '
                 'what similar teams saw and are not a promise for yours.') + '</p><div class="card kpi">')
    h.append(f'<p class="name">{E(_s(kp.get("label")) or "Not stated")}</p>')
    if _s(kp.get("movement")):
        h.append(f'<p class="mv">{E(_s(kp.get("movement_label")) or "Movement seen in comparable accounts")}: '
                 f'<b>{E(_s(kp.get("movement")))}</b></p>')
    stats = [(lab, _s(kp.get(k))) for lab, k in ((_s(kp.get("benefit_label")) or "Value in comparable accounts",
                                                   "benefit"), ("Cost", "cost"), ("Payback", "payback"))
             if _s(kp.get(k))]
    if stats:
        h.append('<div class="stats">' + "".join(f'<div class="stat"><div class="t">{E(a)}</div><div class="v">'
                                                 f'{E(b)}</div></div>' for a, b in stats) + '</div>')
    basis = [_s(x) for x in _as_list(kp.get("basis")) if _s(x)]
    if basis:
        h.append('<h3>How the value is worked out</h3><ul>' + "".join(f"<li>{E(b)}</li>" for b in basis) + '</ul>')
    also = [a for a in _as_list(kp.get("also")) if isinstance(a, dict) and _s(a.get("name"))]
    if also:
        h.append('<h3>Other measures that moved</h3><ul>' + "".join(
            f'<li>{E(_s(a.get("name")))}' + (f': {E(_s(a.get("move")))}' if _s(a.get("move")) else "") + '</li>'
            for a in also) + '</ul>')
    h.append('<p class="fine">' + E(_s(kp.get("fine")) or 'Time saved is reported as time, never as money. The '
                                      'figures are as given in the scenario library for comparable accounts.')
             + '</p></div></div></section>')

    # 6 you stay in charge
    dp = mt["decider_phrase"]
    if new and _made(m, "message"):
        more = f" and {plural(len(m['drafts']), 'other message')}" if m["drafts"] else ""
        sent = (f"Cowork drafted {'the email' if _email(m) else 'the Teams message'}{more} for {dp} to check and "
                "send. It sent nothing and posted nothing.")
    else:
        sent = ("Cowork drafted " + plural(len(m["drafts"]), "message") + " for you to check and send yourself. It "
                "sent none of them and posted nothing.") if m["drafts"] else "Cowork did not send, post or submit anything."
    if new and lead == "message":
        person = (_cap(_does(dp, "sends it", "send it")),
                  f"The {mt['pack_lower']} stays a draft until {_does(dp, 'checks and sends it', 'check and send it')}.")
    elif new and lead == "answer":
        person = (_cap(_does(dp, "decides", "decide")),
                  f"Cowork found the facts and cited them. {_cap(_does(dp, 'decides', 'decide'))} what happens next.")
    else:
        person = (_cap(_does(dp, "approves", "approve")),
                  f"The {mt['pack_lower']} stays a draft until {_does(dp, 'approves', 'approve')} it.")
    charge = [("send", "Nothing was sent", sent),
              ("file", "Your files were not changed", f"Cowork only read the {plural(len(m['sources']), 'source')}. "
                                                       "It changed none of them and moved nothing."),
              ("person",) + person,
              ("lock", "Your data stayed in your tenant", "Cowork worked inside your Microsoft 365 tenant with your "
                                                          "permissions and read only what you chose or confirmed.")]
    h.append('<section><div class="wrap"><h2>You stay in charge</h2><p class="sub">What Cowork did not do, and who '
             'decides.</p><div class="charge">')
    for ic, ttl, txt in charge:
        h.append(f'<div class="card"><div class="ico">{_icon(ic)}</div><div><h3>{E(ttl)}</h3><p>{E(txt)}</p></div>'
                 f'</div>')
    h.append('</div></div></section>')

    # 7 a note for your manager
    note = pg["manager_note"] or (f"Cowork prepared our {mt['pack_lower']} for {mt['company']} in one run. It read "
                                  f"{plural(n_src, 'source')}, ran {plural(len(m['checks']), 'check')} and listed "
                                  f"{plural(len(m['findings']), 'finding')} for review, each with its source. "
                                  "Everything stayed in our Microsoft 365 tenant and nothing was sent. I would like "
                                  "enough Cowork capacity to run this every time the work comes round.")
    shows = [f"Cowork read {plural(n_src, 'source')} and ran {plural(len(m['checks']), 'check')} before it drafted "
             "anything."]
    if m["findings"]:
        by = {}
        for f in m["findings"]:
            by[status_tone(f["status"], tones)] = by.get(status_tone(f["status"], tones), 0) + 1
        shows.append(f"It listed {plural(len(m['findings']), 'finding')} for review: "
                     + _join_and([f"{by[k]} {w}" for k, w in (("bad", "that need action"),
                                                               ("warn", "that need a look or a decision"),
                                                               ("good", "that are done or supported"),
                                                               ("neutral", "for information")) if by.get(k)]) + ".")
    shows.append("Every figure is calculated by a script and every explanation cites its source.")
    shows.append(f"{_cap(mt['decider_phrase'])} stayed in charge. Nothing was sent, posted or changed.")
    h.append('<section class="alt"><div class="wrap"><h2>A note for your manager</h2><p class="sub">What this run '
             'shows, and a short note you can copy.</p><div class="manager"><div class="card"><h3>What this run '
             'shows</h3><ul>' + "".join(f"<li>{E(x)}</li>" for x in shows) + '</ul>')
    if pg["next_steps"]:
        h.append('<h3>Next steps</h3><ol>' + "".join(f"<li>{_h_cited(x)}</li>" for x in pg["next_steps"]) + '</ol>')
    h.append(f'</div><div class="card"><h3>A note you can send</h3><div class="note">{E(strip_cites(note))}</div>'
             f'<p class="fine">Edit it before you send it. Cowork has not sent it.</p></div></div></div></section>')

    # 8 sources
    h.append('<section><div class="wrap"><h2>Sources</h2><p class="sub">Every explanation cites one or more of these. '
             'Cowork only read them and did not change them.</p><div class="srcs">')
    for s in m["sources"]:
        line2 = " · ".join(x for x in (s["stands_for"], s["file"]) if x)
        h.append(f'<div><b>{E(s["id"])}</b> {E(s["title"])}'
                 + ("" if s["used"] else " " + _h_chip("Set aside", {"Set aside": "neutral"}))
                 + (f'<br><span class="src">{E(line2)}</span>' if line2 else "")
                 + (f'<br><span class="src">{E(s["note"])}</span>' if s["note"] else "") + '</div>')
    if not m["sources"]:
        h.append('<div>No sources are listed for this run.</div>')
    h.append('</div>')
    # Without a workbook, the run record is kept on the page.
    rr = None if book else next((s for s in m["sheets"] if norm(s["name"]) == "run record" and s["rows"]), None)
    if rr:
        decs = {c["key"]: _decimals(c, rr["rows"], mt["unit"]) for c in rr["columns"]}
        h.append(f'<h3 class="checks-h">{E(rr["title"])}</h3>' + (f'<p class="sub">{_h_cited(rr["intro"])}</p>'
                                                                   if rr["intro"] else "")
                 + '<div class="card tablecard"><table class="items"><thead><tr>' + "".join(
                     f'<th{" class=num" if c["type"] in ("int", "number", "money", "pct") else ""}>{E(c["label"])}</th>'
                     for c in rr["columns"]) + '</tr></thead><tbody>'
                 + "".join("<tr>" + "".join(_h_cell(_row_value(r, c), c, m, decs[c["key"]]) for c in rr["columns"])
                           + "</tr>" for r in rr["rows"]) + '</tbody></table></div>')
    h.append('</div></section></main>')
    h.append(f'<footer><div class="wrap">{MS_LOGO}<span>Made with Copilot Cowork on {E(mt["run_date"])}. Figures '
             f'come from the sources listed above. {E(mt["status"])}.</span></div></footer></body></html>')
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("".join(h))
    return path


# ============================================================================================ Adaptive Cards
PRIVACY_LINE = ("Everything stays in your Microsoft 365 tenant. I work with your permissions, read only what you "
                "choose or confirm, and nothing is moved, shared or sent.")
AC_TEXT = {"good": "Good", "warn": "Warning", "bad": "Attention", "neutral": "Default"}
AC_BADGE = {"good": "Good", "warn": "Warning", "bad": "Attention", "neutral": "Informative"}
DEFAULT_STEP_ICONS = ["DocumentSearch", "TaskListLtr", "DocumentEdit", "QuestionCircle"]
FILE_BADGES = {"excel": ("Excel", "Good"), "word": ("Word", "Accent"), "powerpoint": ("PowerPoint", "Warning"),
               "html": ("Web page", "Informative"), "pdf": ("PDF", "Attention"), "email": ("Email", "Accent"),
               "teams": ("Teams", "Accent"), "answer": ("Answer", "Good")}


def _tb(text, **kw):
    """An Adaptive Card TextBlock that always wraps."""
    d = {"type": "TextBlock", "text": _s(text), "wrap": True}
    d.update(kw)
    return d


def _icon_row(icon, colour, text, spacing="Small", **kw):
    return {"type": "ColumnSet", "spacing": spacing, "columns": [
        {"type": "Column", "width": "auto", "items": [{"type": "Icon", "name": icon, "size": "xSmall",
                                                       "color": colour}]},
        {"type": "Column", "width": "stretch", "items": [_tb(text, size="Small", **kw)]}]}


CARD_CHECKS = 20
CHECK_ROW = {"Fail": ("ErrorCircle", "Attention", "Failed"), "Warning": ("Warning", "Warning", "Needs a look"),
             "Pass": ("CheckmarkCircle", "Good", "Passed"), "Info": ("Info", "Accent", "For information")}


def _checks_summary(m):
    """'7 of 15 checks passed, 6 failed and 2 need a look.' for the card, the page and the film."""
    cc = _check_counts(m)
    n = len(m["checks"])
    rest = [f"{cc['Fail']} failed" if cc["Fail"] else "",
            f"{cc['Warning']} {'needs' if cc['Warning'] == 1 else 'need'} a look" if cc["Warning"] else "",
            f"{cc['Info']} {'is' if cc['Info'] == 1 else 'are'} for information" if cc["Info"] else ""]
    rest = [x for x in rest if x]
    if cc["Pass"] == n:
        return f"All {plural(n, 'check')} passed." if n != 1 else "The 1 check passed."
    return _join_and([f"{cc['Pass']} of {plural(n, 'check')} passed"] + rest) + "."


def result_card(model):
    """The result card shown in the chat at the end of a run (Adaptive Card 1.6 as a dict): the title, a subtle
    line with company, period, unit and basis, up to three KPI tiles, the answer and the message when the run makes
    them, the first thing to check (page.check), the items for review, what the checks found, the files made (the
    workbook first when there is one) and a closing line that nothing was sent and who decides."""
    m = _prep(model)
    mt, tones, o = m["meta"], m["meta"]["status_tones"], m["outputs"]
    new, lead, book, dp = not o["_legacy"], _lead(m), _made(m, "workbook"), m["meta"]["decider_phrase"]
    a, mg = o["answer"], o["message"]
    email_ = mg["channel"] == "email"
    title = f"Your {mt['pack_lower']} is ready for review"
    if new and lead == "answer":
        title = a["title"] or f"Your {mt['pack_lower']} is ready"
    elif new and lead == "message":
        title = f"Your {mt['pack_lower']} is ready to check and {'send' if email_ else 'post'}"
    body = [_tb(title, size="Large", weight="Bolder"),
            _tb(" · ".join(x for x in (mt["company"], mt["period"], mt["unit_label"], mt["basis"]) if x),
                isSubtle=True, spacing="None")]
    tiles = m["kpis"][:3]
    if tiles:
        cols = []
        for t in tiles:
            items = [_tb(t["label"] or " ", size="Small", isSubtle=True),
                     {"type": "RichTextBlock", "spacing": "Small", "inlines": [
                         {"type": "TextRun", "text": t["value"] or " ", "size": "Large", "weight": "Bolder"}]}]
            if t["note"]:
                items.append(_tb(t["note"], size="Small", spacing="Small", color=AC_TEXT[t["tone"]],
                                 weight="Bolder" if t["tone"] != "neutral" else "Default"))
            cols.append({"type": "Column", "width": "stretch", "showBorder": True, "roundedCorners": True,
                         "items": items})
        body.append({"type": "ColumnSet", "spacing": "Medium", "columns": cols})
    for k in [x for x in o["make"] if x in ("answer", "message")] if new else []:
        if k == "answer" and a["text"]:
            if not (lead == "answer" and a["title"]):
                body.append(_tb(a["title"] or "The answer", weight="Bolder", spacing="Large"))
            body.append(_tb(strip_cites(a["text"][0]), spacing="Medium" if lead == "answer" else "Small"))
            seen = _answer_sources(m, a["text"][0])
            if seen:
                body.append(_tb("Sources: " + _join_and(seen) + ".", size="Small", isSubtle=True, spacing="Small"))
            if len(a["text"]) > 1:
                body.append(_tb("The full answer is on the What Cowork did page.", size="Small", isSubtle=True,
                                spacing="None"))
        elif k == "message" and mg["body"]:
            body.append(_tb("The email" if email_ else "The Teams message", weight="Bolder", spacing="Large"))
            facts = [{"title": t, "value": v} for t, v in (("To", mg["to"]), ("Cc", ", ".join(mg["cc"])),
                                                           ("Subject", strip_cites(mg["subject"]))) if v]
            if facts:
                body.append({"type": "FactSet", "spacing": "Small", "facts": facts})
            shown, size = [], 0
            for p in mg["body"]:
                if email_ and shown and (len(shown) >= 3 or size >= 350):
                    break
                shown.append(strip_cites(p))
                size += len(p)
            for p in shown:
                body.append(_tb(p, size="Small", spacing="Small"))
            hint = (f"Open {o['files']['message']} in Outlook: it opens as a draft, not sent. Add the address, check "
                    "it and send it yourself." if email_ else
                    "Copy it into Teams, check it and post it yourself. It is also on the What Cowork did page.")
            if email_ and len(shown) < len(mg["body"]):
                hint = "The rest is in the draft. " + hint
            body.append(_tb(hint, size="Small", isSubtle=True, spacing="Small"))
    chk = m["page"]["check"]
    if chk:
        body.append(_icon_row("TaskListLtr", "Warning", f"Check first: {strip_cites(chk[0])}", spacing="Large",
                              weight="Bolder"))
        if len(chk) > 1:
            body.append(_tb(f"{_cap(plural(len(chk) - 1, 'more thing'))} to check {'is' if len(chk) == 2 else 'are'} "
                            "on the What Cowork did page.", size="Small", isSubtle=True, spacing="Small"))
    items = [(f["title"], f["status"]) for f in m["findings"]]
    if not items:
        reg = m["register"]
        first = next((c for c in reg["columns"] if c["type"] == "text"), None)
        stc = next((c for c in reg["columns"] if c["type"] == "status"), None)
        if first:
            items = [(_s(r.get(first["key"])), _s(r.get(stc["key"])) if stc else "") for r in reg["rows"]]
    if items:
        body.append(_tb("Items for review", weight="Bolder", spacing="Large"))
        rows = []
        for k, (title, st) in enumerate(items[:6]):
            cells = [{"type": "TableCell", "items": [_tb(strip_cites(title) or " ", size="Small",
                                                         weight="Bolder" if k == 0 else "Default")]},
                     {"type": "TableCell", "items": [{"type": "Badge", "text": st or " ",
                                                      "style": AC_BADGE[status_tone(st, tones)],
                                                      "appearance": "Tint"}] if st else []}]
            rows.append({"type": "TableRow", "cells": cells})
        body.append({"type": "Table", "showGridLines": False, "firstRowAsHeaders": False, "spacing": "Small",
                     "verticalCellContentAlignment": "Center", "columns": [{"width": 4}, {"width": "auto"}],
                     "rows": rows})
        if len(items) > 6:
            where = "in the workbook" if book else "on the What Cowork did page"
            body.append(_tb(f"{plural(len(items) - 6, 'more item')} {where}.", size="Small", isSubtle=True,
                            spacing="Small"))
    if m["checks"] or any(not s["used"] for s in m["sources"]):
        body.append(_tb("What the checks found", weight="Bolder", spacing="Large"))
        cc = _check_counts(m)
        if m["checks"]:
            body.append(_tb(_checks_summary(m), size="Small", spacing="Small"))
            ordered = ([c for c in m["checks"] if c["result"] == "Fail"] +
                       [c for c in m["checks"] if c["result"] == "Warning"] +
                       [c for c in m["checks"] if c["result"] == "Pass"] +
                       [c for c in m["checks"] if c["result"] not in ("Fail", "Warning", "Pass")])
            for c in ordered[:CARD_CHECKS]:
                icon, colour, word = CHECK_ROW.get(c["result"], CHECK_ROW["Info"])
                body.append(_icon_row(icon, colour, f"{word}: {strip_cites(c['name'])}",
                                      weight="Bolder" if c["result"] in ("Fail", "Warning") else "Default"))
            more = len(ordered) - CARD_CHECKS
            where = "the Checks sheet of the workbook" if book else "the What Cowork did page"
            tail = f"What Cowork found for each check, with its sources, is on {where}."
            if more > 0:
                tail = f"{_cap(plural(more, 'more check'))} and what Cowork found for each one are on {where}."
            body.append(_tb(tail, size="Small", isSubtle=True, spacing="Small"))
        for s in [s for s in m["sources"] if not s["used"]][:2]:
            why = re.sub(r"^(set aside|not used)\s*[:.,-]\s*", "", s["note"], flags=re.I).strip()
            body.append(_icon_row("Info", "Accent", f"Not used: {s['title']}." + (
                f" {_cap(why).rstrip('.')}." if why else "")))
    files = m["outputs"]["files"]
    notes = _file_notes(m)
    deck = m["outputs"]["document_kind"] == "powerpoint"
    look = {"workbook": ("Excel", "Good", "Open the workbook first: it starts on a Summary sheet with the key "
                                          "figures, the story and the items for review."),
            "document": ("PowerPoint" if deck else "Word", "Warning" if deck else "Accent", notes["document"][0]),
            "message": ("Email", "Accent", "Opens in Outlook as a draft, not sent. Add the address, check it and "
                                           "send it yourself."),
            "page": ("Web page", "Informative", "What Cowork did, on one page. Share it with your manager.")}
    if new and _made(m, "workbook") and o["make"].index("workbook") > 0:
        look["workbook"] = ("Excel", "Good", "Starts on a Summary sheet with the key figures, the story and the items "
                                             "for review.")
    if new:
        look["page"] = ("Web page", "Informative", "How Cowork did the work, step by step, and what to check. Share "
                                                   "it with your manager.")
    body.append(_tb("Your files" if len(files) > 1 else "Your file", weight="Bolder", spacing="Large"))
    for tag, style, name, how in [look[k][:2] + (files[k], look[k][2]) for k in files]:
        body.append({"type": "ColumnSet", "spacing": "Small", "separator": True, "columns": [
            {"type": "Column", "width": "auto", "items": [{"type": "Badge", "text": tag, "style": style,
                                                           "appearance": "Tint"}]},
            {"type": "Column", "width": "stretch", "items": [_tb(name, weight="Bolder", size="Small"),
                                                             _tb(how, size="Small", isSubtle=True, spacing="None")]}]})
    if new and lead == "message":
        verb = ("checks it and sends it", "check it and send it") if email_ else ("checks it and posts it",
                                                                                 "check it and post it")
        close = (f"{mt['status']}. Cowork has not {'sent' if email_ else 'posted'} it: {_does(dp, *verb)}. Nothing "
                 f"was {'posted' if email_ else 'sent'} or changed, and your source files were not changed.")
    elif new and lead == "answer":
        close = (f"{mt['status']}. {_cap(_does(dp, 'decides', 'decide'))} what happens next. Nothing was sent, posted "
                 "or changed, and your source files were not changed.")
    else:
        close = (f"{mt['status']}. {_cap(_does(dp, 'approves', 'approve'))} it. Nothing was sent, posted or changed, "
                 "and your source files were not changed.")
    body.append({"type": "ColumnSet", "spacing": "Large", "columns": [
        {"type": "Column", "width": "auto", "items": [{"type": "Icon", "name": "Person", "size": "xSmall",
                                                       "color": "Accent"}]},
        {"type": "Column", "width": "stretch", "items": [_tb(close, size="Small", isSubtle=True)]}]})
    return {"type": "AdaptiveCard", "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
            "version": "1.6", "body": body}


def _welcome_spec(spec):
    """Accept a welcome spec, a PACK MODEL (its 'welcome' key and meta) or both merged."""
    spec = dict(spec or {})
    if isinstance(spec.get("meta"), dict):
        m = _prep(spec)
        mt = m["meta"]
        w = dict(spec.get("welcome") or {})
        w.setdefault("title", mt["scenario_title"])
        w.setdefault("pack", mt["pack_lower"])
        w.setdefault("decider", mt["decider"])
        w.setdefault("sample", f"Made-up data for {mt['company']}" + (f", {mt['period']}" if mt["period"] else ""))
        if not w.get("steps"):
            w["steps"] = [{"name": s, "text": d} for s, d in zip(mt["steps"], mt["step_details"])]
        if not w.get("outputs"):
            o = m["outputs"]
            if o["_legacy"]:
                w["outputs"] = [{"kind": "excel", "name": o["workbook_label"], "text": "Opens on a Summary sheet"},
                                {"kind": o["document_kind"], "name": o["document_label"],
                                 "text": "Findings with sources and an approval block"},
                                {"kind": "html", "name": "What Cowork did",
                                 "text": "One page to share with your manager"}]
            else:
                email_ = o["message"]["channel"] == "email"
                made = {"answer": {"kind": "answer", "name": o["answer"]["title"] or "The answer",
                                   "text": "In the chat, with its sources"},
                        "message": {"kind": "email" if email_ else "teams", "name": o["message_label"],
                                    "text": "Opens in Outlook, ready to check and send" if email_ else
                                    "Ready to copy into Teams"},
                        "workbook": {"kind": "excel", "name": o["workbook_label"], "text": "Opens on a Summary sheet"},
                        "document": {"kind": "word", "name": o["document_label"],
                                     "text": "Findings with sources and an approval block"},
                        "deck": {"kind": "powerpoint", "name": o["document_label"],
                                 "text": "Starts with the result and the key figures"}}
                w["outputs"] = [made[k] for k in o["make"]] + [{"kind": "html", "name": "What Cowork did",
                                                                 "text": "How it was done, on one page"}]
        return w
    return spec


def welcome_card(spec):
    """The welcome card (Adaptive Card 1.6 as a dict) shown before Cowork starts.

    spec keys: title (the scenario's plain title), intro (one welcoming sentence), steps (two to six dicts with name,
    icon (a Fluent icon name) and text), outputs (up to four dicts with kind 'answer', 'email', 'teams', 'word',
    'powerpoint', 'excel' or 'html', name and text), decider ('You' or a role), pack (the deliverable in lower
    case), never (what Cowork never does, after 'I never'), start (the last line, default 'How would you like to
    start?'). A whole PACK MODEL also works: its 'welcome' key is used and anything missing comes from meta and
    outputs. The last TextBlock has id 'start' so a skill can replace its text."""
    w = _welcome_spec(spec)
    title = _s(w.get("title")) or "I will prepare your pack"
    pack = _s(w.get("pack")) or "pack"
    intro = _s(w.get("intro")) or (f"Here is what will happen. I will read the information you choose, check it and "
                                   f"draft the {pack} with a source for every point. You review and approve it.")
    body = [_tb(title, size="Large", weight="Bolder"), _tb(intro, spacing="Small"),
            _tb("What I will do", weight="Bolder", spacing="Large")]
    steps = [s if isinstance(s, dict) else {"name": _s(s)} for s in _as_list(w.get("steps"))][:6] or [
        {"name": s} for s in DEFAULT_STEPS]
    for k, st in enumerate(steps):
        icon = _s(st.get("icon")) or DEFAULT_STEP_ICONS[k % len(DEFAULT_STEP_ICONS)]
        body.append({"type": "ColumnSet", "spacing": "Small", "columns": [
            {"type": "Column", "width": "auto", "verticalContentAlignment": "Center", "items": [
                {"type": "Icon", "name": icon, "size": "Small", "color": "Accent"}]},
            {"type": "Column", "width": "stretch", "items": [_tb(_s(st.get("name")), weight="Bolder")] + (
                [_tb(_s(st.get("text")), size="Small", isSubtle=True, spacing="None")] if _s(st.get("text")) else [])}]})
    outs = [o for o in _as_list(w.get("outputs")) if isinstance(o, dict)][:4]
    if outs:
        body.append(_tb("What you will get", weight="Bolder", spacing="Large"))
        cols = []
        for o in outs:
            tag, style = FILE_BADGES.get(_s(o.get("kind")).lower(), ("File", "Default"))
            cols.append({"type": "Column", "width": "stretch", "showBorder": True, "roundedCorners": True, "items": [
                {"type": "Badge", "text": tag, "style": style, "appearance": "Tint"},
                _tb(_s(o.get("name")), weight="Bolder", spacing="Small"),
                _tb(_s(o.get("text")), size="Small", isSubtle=True, spacing="None")]})
        body.append({"type": "ColumnSet", "spacing": "Small", "columns": cols})
    decider = _s(w.get("decider")) or "You"
    who = "you approve" if decider.lower() in ("you", "the user") else f"{_role_phrase(decider)} approves"
    never = _s(w.get("never")) or "send messages, post anything or change your files"
    body.append({"type": "ColumnSet", "spacing": "Large", "separator": True, "columns": [
        {"type": "Column", "width": "auto", "items": [{"type": "Icon", "name": "Person", "size": "xSmall",
                                                       "color": "Accent"}]},
        {"type": "Column", "width": "stretch", "items": [_tb(
            f"You stay in charge. You choose the information and {who} the {pack}. Nothing is sent: I never "
            f"{never.rstrip('.')}.", size="Small")]}]})
    body.append(_icon_row("ShieldCheckmark", "Good", PRIVACY_LINE))
    body.append(_tb(_s(w.get("start")) or "How would you like to start?", weight="Bolder", spacing="Large",
                    id="start"))
    return {"type": "AdaptiveCard", "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
            "version": "1.6", "body": body}


def question_options(spec):
    """The question Cowork asks before it starts, used by SKILL.md (AskUserQuestion) and the demo film:
    {'header', 'text', 'options': [three {'label', 'description'}], 'selected': 0, 'note'}.
    spec keys (or a PACK MODEL with a 'welcome' key): sample (what the sample files are, for example 'Made-up data
    for Contoso Harbour Hotel, week 46 of 2026'), search (what a search of Microsoft 365 looks for)."""
    w = _welcome_spec(spec)
    sample = _s(w.get("sample")) or "Made-up data for a Contoso company"
    search = _s(w.get("search")) or "the files, emails and messages this work needs"
    return {"header": _s(w.get("question_header")) or "Information",
            "text": _s(w.get("question")) or "Which information should I use?",
            "options": [
                {"label": "Use the sample files",
                 "description": f"{sample.rstrip('.')}. Your own files are not touched."},
                {"label": "Use files I choose",
                 "description": "Attach files or a folder, or name a SharePoint or OneDrive folder."},
                {"label": "Search my Microsoft 365",
                 "description": f"I look for {search.rstrip('.')}, and show you what I find before I use it."}],
            "selected": 0, "note": PRIVACY_LINE}


def check_card(card):
    """Problems in an Adaptive Card dict (empty means fine): version 1.6, known element types only, every
    TextBlock wraps, and the JSON is serialisable."""
    probs = []
    allowed = {"TextBlock", "RichTextBlock", "TextRun", "ColumnSet", "Column", "Container", "FactSet", "Image",
               "Table", "TableRow", "TableCell", "Icon", "Badge", "ProgressBar", "ActionSet"}
    if not isinstance(card, dict) or card.get("type") != "AdaptiveCard":
        return ["the card is not an AdaptiveCard object"]
    if card.get("version") != "1.6":
        probs.append(f"version is {card.get('version')!r}, not '1.6'")
    if not isinstance(card.get("body"), list) or not card["body"]:
        probs.append("the card has no body")

    def walk(e, where):
        if isinstance(e, dict):
            t = e.get("type")
            if t and t not in allowed:
                probs.append(f"{where}: element type {t} is not used in Copilot cards")
            if t == "TextBlock":
                if e.get("wrap") is not True:
                    probs.append(f"{where}: TextBlock without wrap true")
                if not _s(e.get("text")):
                    probs.append(f"{where}: empty TextBlock")
            if t == "Image" and str(e.get("url", "")).startswith("data:") and len(str(e.get("url"))) > 40000:
                probs.append(f"{where}: Image data URI is larger than 40 KB")
            for k, v in e.items():
                walk(v, f"{where}.{k}")
        elif isinstance(e, list):
            for i, x in enumerate(e):
                walk(x, f"{where}[{i}]")
    walk(card.get("body"), "body")
    try:
        json.dumps(card)
    except (TypeError, ValueError) as exc:
        probs.append(f"not serialisable as JSON ({exc})")
    return probs


# ============================================================================================ email draft
def _mail_name(s):
    """A role as an email header holds it: as it is in plain ASCII, quoted when it has a comma, else RFC 2047
    encoded, so a role in any language stays one recipient."""
    from email.header import Header
    s = re.sub(r"\s+", " ", _s(s))
    if not s.isascii():
        return Header(s, "utf-8").encode()
    return '"' + s.replace('"', "'") + '"' if re.search(r"[,;:<>@]", s) else s


def build_message(model, path):
    """Build the email draft of outputs.message (channel 'email') as an .eml file that Outlook opens as an unsent
    draft (the X-Unsent header), ready for the person to check, address and send. It has no From, Date or
    Message-ID: Outlook adds them when the person sends it, so the same model gives the same bytes. To and Cc hold
    the roles the model names. Citations are left out, because the people who read the email do not have the
    sources."""
    from email import charset
    from email.message import Message
    m = _prep(model)
    mg = m["outputs"]["message"]
    msg = Message(policy=email.policy.compat32.clone(linesep="\r\n"))
    msg["X-Unsent"] = "1"
    if mg["to"]:
        msg["To"] = _mail_name(mg["to"])
    if mg["cc"]:
        msg["Cc"] = ", ".join(_mail_name(x) for x in mg["cc"])
    msg["Subject"] = strip_cites(mg["subject"]) or m["meta"]["pack_title"]
    cs = charset.Charset("utf-8")
    cs.body_encoding = charset.QP
    msg.set_payload("\n\n".join(strip_cites(p) for p in mg["body"]).strip() + "\n", cs)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(msg.as_bytes())
    return path


# ============================================================================================ build_all
def build_all(model, out_dir, card_path=None, welcome_path=None, strip=True):
    """Build every output into out_dir and return what was made.

    Runs check_model and builds the outputs in outputs.make (without it, the workbook and the Word document, or the
    PowerPoint deck when outputs.document_kind is 'powerpoint'): the workbook, the document or deck, and the email
    draft (.eml) of an email message. An answer and a Teams message build no file: the result card and the page
    show them. The web page and the result card are always built. Strips sensitivity labels and sets the author on
    the Office files. card_path (optional) saves the result card JSON there, and welcome_path the welcome card. Keep
    both outside out_dir, which should hold only the files to publish. Returns {'workbook', 'document', 'message',
    'page' (full paths, None for a file not made), 'built' (the full paths, in order), 'files' (their file names),
    'make' (the outputs made), 'card' (the result card dict), 'card_path', 'welcome_path', 'problems' (from
    check_model)}."""
    m = _prep(model)
    problems = check_model(model)
    os.makedirs(out_dir, exist_ok=True)
    f = m["outputs"]["files"]
    paths = {k: os.path.join(out_dir, v) for k, v in f.items()}
    if "workbook" in paths:
        build_workbook(m, paths["workbook"])
    if "document" in paths:
        if m["outputs"]["document_kind"] == "powerpoint":
            build_deck(m, paths["document"])
        else:
            build_document(m, paths["document"])
    if "message" in paths:
        build_message(m, paths["message"])
    build_page(m, paths["page"])
    if strip:
        for k in ("workbook", "document"):
            if k in paths:
                strip_labels(paths[k], m["meta"]["company"], m["meta"]["as_of_date"])
    card = result_card(m)
    if card_path:
        save_json(card_path, card)
    if welcome_path:
        save_json(welcome_path, welcome_card(model))
    return dict({"workbook": None, "document": None, "message": None}, **paths, built=list(paths.values()),
                files=list(f.values()), make=list(m["outputs"]["make"]), card=card, card_path=card_path,
                welcome_path=welcome_path, problems=problems)


# ============================================================================================ PowerPoint deck
P_W, P_H, P_M = 13.333, 7.5, 0.6          # slide width, height and side margin in inches


def _p_rgb(h):
    from pptx.dml.color import RGBColor
    return RGBColor.from_string(_hex(h, INK).lstrip("#"))


def _p_fit(text, width_in, height_in, size_max, size_min=10, bold=False, spacing=1.18):
    """The largest font size (points) at which text fits a box of width_in by height_in inches."""
    size = size_max
    while size > size_min:
        if _px_lines(text, width_in * 96 - 14, size, bold) * size * spacing / 72 <= height_in:
            return size
        size -= 1
    return size_min


def _p_fit_paras(paras, width_in, height_in, size_max, size_min=10):
    """The largest font size at which a list of paragraphs (as passed to _p_text) fits the box, counting the
    wrapped lines of each paragraph and the space before it."""
    items = [(p, {}) if isinstance(p, str) else p for p in paras]
    for size in range(int(size_max), int(size_min) - 1, -1):
        h = 0.0
        for txt, o in items:
            sz = o.get("size", size)
            n = _px_lines(("•  " if o.get("bullet") else "") + strip_cites(txt), width_in * 96 - 14, sz,
                          o.get("bold", False))
            h += n * sz * 1.2 / 72 + o.get("space", 0) / 72
        if h <= height_in:
            return size
    return int(size_min)


def _p_text(slide, x, y, w, h, paras, size=16, color=INK, bold=False, align=None, anchor="top", wrap=True):
    """A text box. paras: a string or a list of strings or (text, {bold, color, size, bullet, space}) tuples.
    Citations are taken out of slide text (the notes carry them)."""
    from pptx.util import Inches, Pt
    from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = wrap
    tf.margin_left = tf.margin_right = Inches(0.04)
    tf.margin_top = tf.margin_bottom = Inches(0.02)
    tf.vertical_anchor = {"top": MSO_ANCHOR.TOP, "middle": MSO_ANCHOR.MIDDLE, "bottom": MSO_ANCHOR.BOTTOM}[anchor]
    items = paras if isinstance(paras, list) else [paras]
    for k, it in enumerate(items):
        txt, o = (it, {}) if isinstance(it, str) else it
        p = tf.paragraphs[0] if k == 0 else tf.add_paragraph()
        if align == "center":
            p.alignment = PP_ALIGN.CENTER
        elif align == "right":
            p.alignment = PP_ALIGN.RIGHT
        if o.get("space"):
            p.space_before = Pt(o["space"])
        r = p.add_run()
        r.text = ("•  " if o.get("bullet") else "") + strip_cites(txt)
        f = r.font
        f.name = W_FONT
        f.size = Pt(o.get("size", size))
        f.bold = o.get("bold", bold)
        f.italic = o.get("italic", False)
        f.color.rgb = _p_rgb(o.get("color", color))
    return tb


def _p_box(slide, x, y, w, h, fill, line=None, radius=True):
    from pptx.util import Inches, Pt
    from pptx.enum.shapes import MSO_SHAPE
    shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE, Inches(x), Inches(y),
                                 Inches(w), Inches(h))
    if radius:
        shp.adjustments[0] = 0.08
    shp.fill.solid()
    shp.fill.fore_color.rgb = _p_rgb(fill)
    if line:
        shp.line.color.rgb = _p_rgb(line)
        shp.line.width = Pt(0.75)
    else:
        shp.line.fill.background()
    shp.shadow.inherit = False
    shp.text_frame.text = ""
    return shp


def _p_slide(prs, m, title, kicker=None, notes=None):
    """A blank slide with the accent bar, a kicker line, the title, the footer and the speaker notes."""
    mt = m["meta"]
    s = prs.slides.add_slide(prs.slide_layouts[6])
    _p_box(s, 0, 0, P_W, 0.09, mt["accent"], radius=False)
    _p_text(s, P_M, 0.32, P_W - 2 * P_M, 0.3, (kicker or f"{mt['company']}  ·  {mt['period']}").upper(), size=11,
            color=mt["accent"], bold=True)
    _p_text(s, P_M, 0.6, P_W - 2 * P_M, 0.85, title, size=_p_fit(title, P_W - 2 * P_M, 0.85, 28, 18, True),
            bold=True, anchor="top")
    _p_text(s, P_M, P_H - 0.42, 8.5, 0.3, f"{mt['status']}. Not approved. Nothing has been sent.  ·  "
            f"{mt['pack_title']}", size=9, color=SUBTLE)
    _p_text(s, P_W - P_M - 1.0, P_H - 0.42, 1.0, 0.3, str(len(prs.slides._sldIdLst)), size=9, color=SUBTLE,
            align="right")
    if notes:
        s.notes_slide.notes_text_frame.text = "\n".join(x for x in _as_list(notes) if _s(x))
    return s


def _p_chart(slide, ch, m, x, y, w, h):
    """A native PowerPoint chart (waterfall as a stacked column with an invisible base)."""
    from pptx.chart.data import CategoryChartData
    from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
    from pptx.util import Inches, Pt
    t, cats, ser = ch["type"], ch["categories"], ch["series"]
    if not cats or not ser:
        return None
    d = _chart_decimals(ch)
    nf = ("0" + ("." + "0" * d if d else "") + "%") if ch["format"] == "pct" else ("#,##0" + ("." + "0" * d if d
                                                                                              else ""))
    cd = CategoryChartData()
    bars = _waterfall(ch) if t == "waterfall" else None
    if bars and any(b[1] < 0 for b in bars):
        t, bars = "column", None
    if bars:
        fv, sfv = _chart_fmt(ch), _chart_fmt(ch, signed=True)
        cd.categories = ["\n".join(_wrap(c, 14, 3)) + "\n" + (fv(v) if k == "total" else sfv(v))
                         for c, _l, _h, k, v in bars]
    else:
        cd.categories = ["\n".join(_wrap(c, 14 if t != "bar" else 40, 3)) for c in cats]
    if bars:
        cd.add_series("Base", [lo if k != "total" else 0 for _c, lo, _h, k, _v in bars])
        cd.add_series("Increase", [hi - lo if k == "up" else 0 for _c, lo, hi, k, _v in bars])
        cd.add_series("Decrease", [hi - lo if k == "down" else 0 for _c, lo, hi, k, _v in bars])
        cd.add_series("Total", [hi if k == "total" else 0 for _c, _l, hi, k, _v in bars])
    else:
        for sr in ser:
            cd.add_series(sr["name"], [v if v is not None else None for v in sr["values"]])
    kind = {"column": XL_CHART_TYPE.COLUMN_CLUSTERED, "stacked_column": XL_CHART_TYPE.COLUMN_STACKED,
            "bar": XL_CHART_TYPE.BAR_CLUSTERED, "stacked_bar": XL_CHART_TYPE.BAR_STACKED,
            "line": XL_CHART_TYPE.LINE_MARKERS, "doughnut": XL_CHART_TYPE.DOUGHNUT,
            "waterfall": XL_CHART_TYPE.COLUMN_STACKED}[t]
    gf = slide.shapes.add_chart(kind, Inches(x), Inches(y), Inches(w), Inches(h), cd)
    c = gf.chart
    c.font.name, c.font.size = W_FONT, Pt(12)
    c.font.color.rgb = _p_rgb(SUBTLE)
    c.has_title = False
    plot = c.plots[0]
    cols = _series_colours(ch)
    if t == "doughnut":
        s0 = plot.series[0]
        for k in range(len(cats)):
            pt = s0.points[k]
            pt.format.fill.solid()
            pt.format.fill.fore_color.rgb = _p_rgb(PALETTE[k % len(PALETTE)])
        plot.has_data_labels = True
        dl = plot.data_labels
        dl.show_percentage, dl.show_value, dl.number_format, dl.number_format_is_linked = True, False, "0%", False
        dl.font.size, dl.font.bold = Pt(12), True
        dl.font.color.rgb = _p_rgb("#FFFFFF")
        c.has_legend = True
        c.legend.position, c.legend.include_in_layout = XL_LEGEND_POSITION.RIGHT, False
        c.legend.font.size = Pt(13)
        return gf
    if bars:
        up, down = (TONES["good"][0], TONES["bad"][0]) if ch["increase_is_good"] else (TONES["bad"][0],
                                                                                      TONES["good"][0])
        plot.gap_width = 55
        plot.overlap = 100
        for sr, col in zip(plot.series, [None, up, down, TOTAL]):
            if col is None:
                sr.format.fill.background()
                sr.format.line.fill.background()
                continue
            sr.format.fill.solid()
            sr.format.fill.fore_color.rgb = _p_rgb(col)
        c.has_legend = True
        c.legend.position, c.legend.include_in_layout = XL_LEGEND_POSITION.TOP, False
        c.legend.font.size = Pt(12)
        try:
            from pptx.oxml.ns import qn
            leg = c.legend._element
            le = leg.makeelement(qn("c:legendEntry"), {})
            idx = le.makeelement(qn("c:idx"), {"val": "0"})
            dele = le.makeelement(qn("c:delete"), {"val": "1"})
            le.append(idx)
            le.append(dele)
            leg.insert(1, le)
        except Exception:  # noqa: BLE001 - the legend then also lists the invisible base, which is harmless
            pass
    else:
        labels = (t in ("column", "bar") and len(ser) <= 2 and len(cats) <= 14) or (t == "line" and len(ser) == 1
                                                                                     and len(cats) <= 12)
        for sr, col in zip(plot.series, cols):
            if t == "line":
                sr.format.line.color.rgb = _p_rgb(col)
                sr.format.line.width = Pt(2.5)
                sr.smooth = False
                sr.marker.format.fill.solid()
                sr.marker.format.fill.fore_color.rgb = _p_rgb(col)
                sr.marker.format.line.color.rgb = _p_rgb(col)
            else:
                sr.format.fill.solid()
                sr.format.fill.fore_color.rgb = _p_rgb(col)
            if labels:
                sr.data_labels.show_value = True
                sr.data_labels.number_format, sr.data_labels.number_format_is_linked = nf, False
                sr.data_labels.font.size = Pt(11)
                sr.data_labels.font.color.rgb = _p_rgb(INK)
                sr.data_labels.position = XL_LABEL_POSITION.ABOVE if t == "line" else XL_LABEL_POSITION.OUTSIDE_END
        if t not in ("line",):
            plot.gap_width = 70 if len(ser) > 1 else 55
        c.has_legend = len(ser) > 1
        if c.has_legend:
            c.legend.position, c.legend.include_in_layout = XL_LEGEND_POSITION.TOP, False
            c.legend.font.size = Pt(12)
    va, ca = c.value_axis, c.category_axis
    va.has_major_gridlines = True
    va.major_gridlines.format.line.color.rgb = _p_rgb("#E5E9F0")
    va.format.line.fill.background()
    va.tick_labels.number_format, va.tick_labels.number_format_is_linked = nf, False
    va.tick_labels.font.size = Pt(11)
    ca.tick_labels.font.size = Pt(11)
    ca.tick_labels.font.color.rgb = _p_rgb(INK)
    ca.format.line.color.rgb = _p_rgb("#C8D1DC")
    if bars:
        amin = _waterfall_axis_min(bars)
        if amin > 0:
            va.minimum_scale = amin
    if t in ("bar", "stacked_bar"):
        ca.reverse_order = True
    if ch["y_title"]:
        va.has_title = True
        va.axis_title.text_frame.text = ch["y_title"]
        f = va.axis_title.text_frame.paragraphs[0].runs[0].font
        f.size, f.bold = Pt(11), False
        f.color.rgb = _p_rgb(SUBTLE)
    if ch["x_title"]:
        ca.has_title = True
        ca.axis_title.text_frame.text = ch["x_title"]
        f = ca.axis_title.text_frame.paragraphs[0].runs[0].font
        f.size, f.bold = Pt(11), False
        f.color.rgb = _p_rgb(SUBTLE)
    return gf


def _p_table(slide, cols, rows, m, x, y, w, size=12, max_h=4.9):
    """A native table with the dark header row and status cells in colour."""
    from pptx.util import Inches, Pt
    unit = m["meta"]["unit"]
    n = len(rows) + 1
    shp = slide.shapes.add_table(n, len(cols), Inches(x), Inches(y), Inches(w), Inches(min(max_h, 0.42 * n)))
    tb = shp.table
    tot = sum(c["width"] for c in cols) or 1
    for i, c in enumerate(cols):
        tb.columns[i].width = Inches(w * c["width"] / tot)
    decs = {c["key"]: _decimals(c, rows, unit) for c in cols}

    def put(cell, text, bold=False, color=INK, fill=None, align=None, sz=size):
        from pptx.enum.text import PP_ALIGN
        cell.text = strip_cites(text)
        cell.margin_left = cell.margin_right = Inches(0.08)
        cell.margin_top = cell.margin_bottom = Inches(0.04)
        p = cell.text_frame.paragraphs[0]
        if align:
            p.alignment = PP_ALIGN.RIGHT if align == "right" else PP_ALIGN.CENTER
        for r in p.runs:
            r.font.size, r.font.bold, r.font.name = Pt(sz), bold, W_FONT
            r.font.color.rgb = _p_rgb(color)
        cell.fill.solid()
        cell.fill.fore_color.rgb = _p_rgb(fill or "#FFFFFF")
    for i, c in enumerate(cols):
        put(tb.cell(0, i), c["label"], True, "#FFFFFF", HEAD,
            "right" if c["type"] in ("int", "number", "money", "pct") else None, size - 1)
    for k, row in enumerate(rows, start=1):
        for i, c in enumerate(cols):
            v = _row_value(row, c)
            txt = _cell_text(v, c, m, decs[c["key"]])
            if c["type"] == "status":
                fg, bg = TONES[status_tone(v, m["meta"]["status_tones"])]
                put(tb.cell(k, i), txt, True, fg, bg if txt else None, "center", size - 1)
            elif c["type"] in ("int", "number", "money", "pct"):
                tone = _num_tone(v, c)
                put(tb.cell(k, i), txt, bool(tone), TONES[tone][0] if tone else INK, BAND if k % 2 == 0 else None,
                    "right")
            else:
                put(tb.cell(k, i), txt, bool(c.get("bold")), SUBTLE if c["type"] == "cite" else INK,
                    BAND if k % 2 == 0 else None)
    return shp


def build_deck(model, path):
    """Build the PowerPoint deck (16:9) for scenarios whose main output is a presentation: title, the result, key
    figures, the main chart (native), findings, one slide per document section, questions, next steps and sources.
    Speaker notes carry the full text with its citations."""
    import pptx
    from pptx.util import Inches
    m = _prep(model)
    mt, acc = m["meta"], m["meta"]["accent"]
    prs = pptx.Presentation()
    prs.slide_width, prs.slide_height = Inches(P_W), Inches(P_H)
    src = _src_by_id(m)

    def src_note(text):
        ids = cite_ids(text)
        return [f"Sources: " + "; ".join(f"{i} {src[i]['title']}" for i in ids if i in src)] if ids else []
    # 1 title: the work, then the result and up to three key figures, so the first slide says why it matters
    s = prs.slides.add_slide(prs.slide_layouts[6])
    _p_box(s, 0, 0, P_W, P_H, TILE, radius=False)
    _p_box(s, 0, 0, 0.28, P_H, acc, radius=False)
    tiles0 = m["kpis"][:3]
    hero = bool(tiles0 or m["headline"])
    _p_text(s, 1.0, 0.75 if hero else 1.25, 11, 0.4, " › ".join(x for x in (mt["industry"], mt["persona"]) if x).upper(),
            size=12, color=acc, bold=True)
    if not hero:
        _p_text(s, 1.0, 1.75, 11.2, 1.7, m["doc"]["title"], size=_p_fit(m["doc"]["title"], 11.2, 1.7, 44, 28, True),
                bold=True)
        _p_text(s, 1.0, 3.5, 11, 0.9, [m["doc"]["subtitle"], (mt["basis"], {"size": 16, "color": SUBTLE})], size=20)
        y_pill, y_line = 4.65, 5.3
    else:
        _p_text(s, 1.0, 1.15, 11.4, 1.05, m["doc"]["title"], size=_p_fit(m["doc"]["title"], 11.4, 1.05, 36, 24, True),
                bold=True)
        _p_text(s, 1.0, 2.2, 11.4, 0.4, " · ".join(x for x in (m["doc"]["subtitle"], mt["basis"]) if x), size=15,
                color=SUBTLE)
        y = 2.8
        if m["headline"]:
            hl = strip_cites(m["headline"])
            _p_text(s, 1.0, y, 11.4, 0.85, hl, size=_p_fit(hl, 11.4, 0.85, 20, 13, True), bold=True)
            y += 1.0
        if tiles0:
            n, gap = len(tiles0), 0.3
            w = (11.4 - gap * (n - 1)) / n
            th = 1.75
            vs = max(18, min(40, min(int(10 * (w - 0.55) * 96 / max(1.0, _text_px(t["value"], 10, True)))
                                     for t in tiles0)))
            for k, t in enumerate(tiles0):
                x = 1.0 + k * (w + gap)
                fg = TONES[t["tone"]][0]
                _p_box(s, x, y, w, th, "#FFFFFF", TILE_EDGE)
                _p_box(s, x, y, 0.1, th, acc if t["tone"] == "neutral" else fg, radius=False)
                _p_text(s, x + 0.3, y + 0.16, w - 0.45, 0.4, t["label"].upper(),
                        size=_p_fit(t["label"].upper(), w - 0.45, 0.4, 12, 9, True), color=SUBTLE, bold=True)
                _p_text(s, x + 0.3, y + 0.52, w - 0.45, 0.72, t["value"], size=vs, bold=True,
                        color=INK if t["tone"] == "neutral" else fg)
                if t["note"]:
                    _p_text(s, x + 0.3, y + 1.24, w - 0.45, 0.45, t["note"],
                            size=_p_fit(t["note"], w - 0.45, 0.45, 12, 9), color=SUBTLE)
            y += th + 0.3
        y_pill, y_line = max(y, 5.55), max(y, 5.55) + 0.02
    pill = _p_box(s, 1.0, y_pill, 2.5, 0.42, TONES["warn"][1])
    pill.text_frame.text = mt["status"]
    for r in pill.text_frame.paragraphs[0].runs:
        from pptx.util import Pt
        r.font.size, r.font.bold, r.font.name = Pt(13), True, W_FONT
        r.font.color.rgb = _p_rgb(TONES["warn"][0])
    _p_text(s, 3.75 if hero else 1.0, y_line if hero else y_line, 8.6 if hero else 11, 0.9,
            f"Prepared with Microsoft 365 Copilot Cowork on {mt['run_date']}"
            + (f" for {mt['preparer']}" if mt["preparer"] else "") + f". Not approved until "
            f"{_does(mt['decider_phrase'], 'signs', 'sign')} it off. Nothing has been sent.",
            size=12 if hero else 13, color=SUBTLE)
    s.notes_slide.notes_text_frame.text = _what_this_is(m)
    # 2 the result
    if m["headline"] or m["summary"]:
        s = _p_slide(prs, m, "The result", notes=[m["headline"]] + m["summary"] + src_note(
            " ".join([m["headline"]] + m["summary"])))
        hl = strip_cites(m["headline"])
        hs = _p_fit(hl, P_W - 2 * P_M - 0.5, 1.6, 26, 18, True)
        _p_box(s, P_M, 1.6, P_W - 2 * P_M, 1.9, SOFT)
        _p_box(s, P_M, 1.6, 0.09, 1.9, acc, radius=False)
        _p_text(s, P_M + 0.3, 1.75, P_W - 2 * P_M - 0.5, 1.6, hl, size=hs, bold=True, anchor="middle")
        body = " ".join(strip_cites(x) for x in m["summary"])
        sp = [(strip_cites(x), {"bullet": True, "space": 6}) for x in m["summary"]]
        _p_text(s, P_M, 3.8, P_W - 2 * P_M, 2.75, sp, size=_p_fit_paras(sp, P_W - 2 * P_M, 2.6, 18, 11))
    # 3 key figures
    tiles = m["kpis"][:5]
    if tiles:
        s = _p_slide(prs, m, "Key figures", notes=[f"{t['label']}: {t['value']}. {t['note']}" for t in tiles])
        n = len(tiles)
        gap = 0.25
        w = (P_W - 2 * P_M - gap * (n - 1)) / n
        vs = max(16, min(44, min(int(10 * (w - 0.55) * 96 / max(1.0, _text_px(t["value"], 10, True)))
                                 for t in tiles)))
        y0, th = 2.2, 2.9
        for k, t in enumerate(tiles):
            x = P_M + k * (w + gap)
            fg = TONES[t["tone"]][0]
            _p_box(s, x, y0, w, th, TILE, TILE_EDGE)
            _p_box(s, x, y0, 0.1, th, acc if t["tone"] == "neutral" else fg, radius=False)
            _p_text(s, x + 0.3, y0 + 0.25, w - 0.45, 0.75, t["label"].upper(),
                    size=_p_fit(t["label"].upper(), w - 0.45, 0.75, 13, 10, True), color=SUBTLE, bold=True)
            _p_text(s, x + 0.3, y0 + 1.0, w - 0.45, 0.9, t["value"], size=vs, bold=True, anchor="middle")
            _p_text(s, x + 0.3, y0 + 1.95, w - 0.45, 0.85, t["note"],
                    size=_p_fit(t["note"], w - 0.45, 0.85, 14, 10, t["tone"] != "neutral"),
                    bold=t["tone"] != "neutral", color=fg if t["tone"] != "neutral" else SUBTLE)
    # 4 the main chart
    ch = _chart(m, m["page"]["chart"]) or _chart(m, "main") or (m["charts"][0] if m["charts"] else None)
    if ch and ch["series"] and ch["categories"]:
        s = _p_slide(prs, m, ch["title"] or "The result in one picture", notes=[ch["note"]])
        _p_chart(s, ch, m, P_M, 1.55, P_W - 2 * P_M, 4.95)
        amin = _waterfall_axis_min(_waterfall(ch)) if ch["type"] == "waterfall" else 0
        cap = " ".join(x for x in (ch["note"], f"The axis starts at {_chart_fmt(ch)(amin)}." if amin > 0 else "")
                       if x)
        if cap:
            _p_text(s, P_M, 6.55, P_W - 2 * P_M, 0.4, cap, size=12, color=SUBTLE)
    # 5 findings
    if m["findings"]:
        fl = m["findings"][:6]
        cols = _norm_cols([{"key": "id", "label": "ID", "width": 5, "bold": True},
                           {"key": "title", "label": "Finding", "width": 40},
                           {"key": "status", "label": "Status", "type": "status", "width": 16},
                           {"key": "action", "label": "What to do", "width": 38},
                           {"key": "owner", "label": "Owner", "width": 20}], [])
        s = _p_slide(prs, m, "What needs a decision", notes=[f"{f['id']} {f['title']}. {f['what']} {f['action']}"
                                                              for f in m["findings"]])
        long_ = max(len(f["title"]) + len(f["action"]) for f in fl)
        _p_table(s, cols, fl, m, P_M, 1.55, P_W - 2 * P_M, size=12 if long_ < 160 and len(fl) <= 5 else 11)
        if len(m["findings"]) > 6:
            where = "in the workbook" if _made(m, "workbook") else "in the speaker notes"
            _p_text(s, P_M, 6.55, 8, 0.4, f"{plural(len(m['findings']) - 6, 'more finding')} {where}.",
                    size=12, color=SUBTLE)
    # one slide per section
    for sec in m["doc"]["sections"]:
        texts = sec["paragraphs"] + sec["bullets"] + ([sec["callout"]["text"]] if sec["callout"] else [])
        s = _p_slide(prs, m, sec["heading"] or mt["pack_title"], notes=texts + src_note(" ".join(texts)))
        c2 = _chart(m, sec["chart"]) if sec["chart"] else None
        has_side = bool(c2 and c2["series"] and c2["categories"]) or bool(sec["table"] and sec["table"]["rows"])
        tw = (P_W - 2 * P_M) * (0.42 if has_side else 1.0)
        paras = [(strip_cites(p), {"space": 6}) for p in sec["paragraphs"][:3]] + [
            (strip_cites(b), {"bullet": True, "space": 4}) for b in sec["bullets"][:6]]
        if sec["callout"]:
            paras.append((strip_cites(sec["callout"]["text"]), {"bold": True, "space": 8,
                                                                 "color": TONES[sec["callout"]["tone"]][0]
                                                                 if sec["callout"]["tone"] != "neutral" else acc}))
        if paras:
            _p_text(s, P_M, 1.6, tw, 5.0, paras, size=_p_fit_paras(paras, tw, 4.85, 18, 10))
        x2, w2 = P_M + tw + 0.35, P_W - 2 * P_M - tw - 0.35
        if not paras:
            x2, w2 = P_M, P_W - 2 * P_M
        if c2 and c2["series"] and c2["categories"]:
            _p_chart(s, c2, m, x2, 1.6, w2, 4.9)
        elif sec["table"] and sec["table"]["rows"]:
            tcols = [c for c in sec["table"]["columns"] if c["type"] != "cite"][:5]
            _p_table(s, tcols, sec["table"]["rows"][:9], m, x2, 1.6, w2, size=11)
    # questions
    if m["questions"]:
        qs = m["questions"][:5]
        s = _p_slide(prs, m, "Questions to expect", notes=[f"{q['q']} {q['answer']}" for q in m["questions"]])
        paras = []
        for q in qs:
            paras += [(strip_cites(q["q"]), {"bold": True, "space": 10}), (strip_cites(q["answer"]), {"color": SUBTLE})]
        _p_text(s, P_M, 1.55, P_W - 2 * P_M, 5.2, paras, size=_p_fit_paras(paras, P_W - 2 * P_M, 5.05, 16, 10))
    # next steps
    steps = m["page"]["next_steps"] or [f"{o['item']} ({o['owner']}, {nice_date(o['due'], short=True)})"
                                        for o in m["open_items"][:6]]
    if steps or m["open_items"]:
        s = _p_slide(prs, m, "Next steps", notes=steps)
        paras = [(strip_cites(x), {"bullet": True, "space": 8}) for x in steps[:6]]
        paras.append((f"{_cap(_does(mt['decider_phrase'], 'approves', 'approve'))} the {mt['pack_lower']}. Cowork "
                       "has sent nothing.", {"bold": True, "color": acc, "space": 16}))
        _p_text(s, P_M, 1.6, P_W - 2 * P_M, 5.0, paras, size=_p_fit_paras(paras, P_W - 2 * P_M, 4.85, 18, 11))
    # sources
    if m["sources"]:
        s = _p_slide(prs, m, "Sources Cowork read", notes=[f"{x['id']} {x['title']}: {x['file']}"
                                                            for x in m["sources"]])
        half = (len(m["sources"]) + 1) // 2
        for k, part in enumerate((m["sources"][:half], m["sources"][half:])):
            paras = []
            for x in part:
                paras += [(f"{x['id']}  {x['title']}" + ("" if x["used"] else " (set aside)"), {"bold": True,
                                                                                               "space": 8}),
                          (" · ".join(y for y in (x["stands_for"], x["file"]) if y), {"color": SUBTLE, "size": 11})]
            if paras:
                _p_text(s, P_M + k * 6.2, 1.55, 5.9, 5.2, paras, size=_p_fit_paras(paras, 5.9, 5.05, 13, 9))
    cp = prs.core_properties
    when = dt.datetime.combine(mt["as_of_date"], dt.time(9, 0))
    cp.author = cp.last_modified_by = mt["company"]
    cp.title = f"{mt['pack_title']}, {mt['period']}".strip(", ")
    cp.subject, cp.category = mt["scenario_title"], mt["status"]
    cp.created = cp.modified = cp.last_printed = when
    cp.revision = 1
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    prs.save(path)
    _fix_zip(path, mt["as_of_date"])
    return path


# ============================================================================================ command line
def _main(argv=None):
    import argparse
    ap = argparse.ArgumentParser(prog="cwkit.py", description="The Cowork output kit.")
    sub = ap.add_subparsers(dest="cmd")
    b = sub.add_parser("build", help="build the outputs of a PACK MODEL JSON file, the page and the result card")
    b.add_argument("model")
    b.add_argument("out")
    b.add_argument("--card", help="where to save the result card JSON")
    b.add_argument("--welcome", help="where to save the welcome card JSON")
    c = sub.add_parser("check", help="list the problems in a PACK MODEL JSON file")
    c.add_argument("model")
    r = sub.add_parser("read", help="show what the readers find in a file")
    r.add_argument("file")
    s = sub.add_parser("strip", help="remove sensitivity labels from Office files")
    s.add_argument("files", nargs="+")
    s.add_argument("--company", default=None)
    sub.add_parser("version")
    a = ap.parse_args(argv)
    if a.cmd == "build":
        res = build_all(load_json(a.model), a.out, a.card, a.welcome)
        for p in res["problems"]:
            print(p)
        for p in res["built"]:
            print(p)
        return 1 if any(p.startswith("Error") for p in res["problems"]) else 0
    if a.cmd == "check":
        probs = check_model(load_json(a.model))
        print("\n".join(probs) if probs else "No problems found.")
        return 1 if any(p.startswith("Error") for p in probs) else 0
    if a.cmd == "read":
        res = read_any(a.file)
        if res["tables"] and isinstance(res["tables"][0], dict) and "header_row" in res["tables"][0]:
            for t in res["tables"]:
                print(f"Sheet {t['sheet']}: header on row {t['header_row']}, {len(t['rows'])} rows, columns: "
                      f"{', '.join(t['header'])}")
        else:
            t = res["text"] or {}
            print(f"{res['name']}: {res['kind']}, {len(t.get('paragraphs', []))} paragraphs, "
                  f"{len(t.get('tables', []))} tables" + (f", error: {res['error']}" if res["error"] else ""))
            print((t.get("text") or "")[:1500])
        return 0
    if a.cmd == "strip":
        for f in a.files:
            print(strip_labels(f, a.company))
        return 0
    if a.cmd == "version":
        print(f"cwkit {KIT_VERSION} ({SCHEMA}), workbook engine: {'xlsxwriter' if xlsxwriter else 'openpyxl'}")
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(_main())

# --- END OF MODULE ---
