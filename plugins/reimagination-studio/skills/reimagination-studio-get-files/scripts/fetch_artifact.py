#!/usr/bin/env python3
"""Bring a Reimagination Studio file into the workspace and check it.

Usage:
  python3 fetch_artifact.py --sha256 <sha256> --bytes <bytes> --out <path>
      [--parts "<parts_arg>"] [--artifact-id <artifact_id>] [--look-in <folder or file> ...] [--url <download_url>]

Copilot Cowork's sandbox cannot reach Reimagination Studio, so the Studio's files arrive inside the connector's answers, in parts
(get_artifact with part 1, then 2 and so on, one at a time). Cowork's agent keeps a file a connector returns only when it knows the
kind (a ZIP, an Office file, a PDF), and has not always kept even those whole, so since contract 2.10.0 each part comes as a small ZIP
holding it, and since 2.11.1 Cowork receives every file that way, a small one as one part, unless it asks for the file whole
(inline: true); this script opens those ZIPs, and still reads a part, or a whole file, that came as it is. Cowork saves what each answer carries as a file of its
own, where its agent keeps what tools return: in Cowork that is the session's tool-results folder under the agent's state
(CLAUDE_CONFIG_DIR, /workspace/.persist/.agent-state), beside the session's own folders (/workspace/.active: input, output,
working). This script looks there first, then in the working folders and the rest of the workspace, so it needs no path from the
conversation. It joins the parts in order and writes the file only when the whole matches its SHA-256. A part is known by its SHA-256
(from --parts: the parts_arg of get_artifact's answer, or its parts list) and, when a figure was copied wrongly or --parts was left
out, by its size, the whole file's SHA-256 deciding. A part kept as base64 text, alone or inside a tool result saved whole as text
(JSON), is read too. Where the Studio can be reached, the link is tried last.

It ends with one of:
  SAVED <path> <bytes> ...           the file is ready; the next line says how to publish it
  PARTS MISSING: <n>,<n> of <total>  (exit 3) which parts to ask get_artifact for again, one at a time
  DOWNLOAD BLOCKED: <reason>         (exit 2) the file could not be put together from here
Each failed run is counted beside --out and every message says which attempt it was: after the third, stop and tell the user.
Standard library only.
"""
import argparse
import base64
import binascii
import hashlib
import io
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile

MAX_BYTES = 1024 * 1024 * 1024
# The size of every part but the last: the Studio's inline limit (get_studio_status limits.inline_max_mb, 2 MB) less the 1 KB each
# part leaves for the ZIP it comes in (contract 2.10.0).
PART_BYTES = 2 * 1024 * 1024 - 1024
ATTEMPTS = 3
HOME = os.path.expanduser("~")
# Cowork's sandbox: the session's folders are the working directory (/workspace/.active), and its agent, built on the Claude Agent
# SDK, keeps what tools return under its state folder, CLAUDE_CONFIG_DIR (/workspace/.persist/.agent-state), in
# projects/<working directory>/<session>/tool-results; elsewhere the SDK uses ~/.claude. Those first, then the working folders and
# the places other hosts use, then the whole workspace. The search stops at the first group where the file comes together. Tests
# name another workspace folder with FETCH_ARTIFACT_WORKSPACE.
WORKSPACE = os.environ.get("FETCH_ARTIFACT_WORKSPACE") or "/workspace"
AGENT_STATE = [p for p in (os.environ.get("CLAUDE_CONFIG_DIR", "").strip(), os.path.join(WORKSPACE, ".persist"),
                           os.path.join(HOME, ".claude", "projects")) if p]
GROUPS = [
    AGENT_STATE,
    [".", "working", ".mcp-results", "/tmp/outputs", "/mnt/data", "/mnt/user-data"],
    [WORKSPACE, "/tmp", HOME],
]
# Tests replace the places searched with their own (os.pathsep-separated).
if os.environ.get("FETCH_ARTIFACT_ROOTS"):
    GROUPS = [os.environ["FETCH_ARTIFACT_ROOTS"].split(os.pathsep)]
SKIP = {"node_modules", ".git", "__pycache__", "proc", "sys", "dev", "site-packages", ".npm", ".cache"}
SEARCH_FILES = 200000
SEARCH_SECONDS = 90
SEARCH_DEPTH = 10
# Parts known only by their size are tried in different orders, the whole file's SHA-256 deciding: at most this many steps.
ORDER_STEPS = 2500
NEWEST = 8
LOOSE_MAX = 64 * 1024 * 1024
PART_NAME = re.compile(r"\.part(\d+)of(\d+)", re.IGNORECASE)
# Text files that may hold a part as base64 among other text, such as a tool result saved whole as JSON: read at most this much.
TEXT_SUFFIXES = {"", ".json", ".jsonl", ".txt", ".log", ".out", ".md", ".b64", ".base64"}
TEXT_FILES = 400
TEXT_BYTES = 512 * 1024 * 1024
# A part (or a whole file Cowork would not keep as it is) inside a ZIP of its own: the ZIP is a little larger than what it holds.
# Archives of a size that could hold one are opened, at most this many, and only entries of a size that is wanted are read.
ZIP_MAGIC = b"PK\x03\x04"
# An Office file that a sensitivity label has protected is an OLE compound file: its bytes can never match the Studio's SHA-256.
OLE_MAGIC = bytes.fromhex("D0CF11E0A1B11AE1")
OFFICE_SUFFIXES = {".pptx", ".docx", ".xlsx"}
ZIP_SLACK = 64 * 1024
ZIP_FILES = 2000
ZIP_ENTRIES = 8
ZIP_READ = 1024 * 1024 * 1024
# A ZIP held as base64 text starts with these characters (the base64 of its first bytes).
ZIP_B64 = b"UEsDB"


def b64_size(n):
    return 4 * ((n + 2) // 3)


def named(path):
    """The part a saved file is named for ("deck.pptx.part2of5"), or 0."""
    m = PART_NAME.search(os.path.basename(path))
    return int(m.group(1)) if m else 0


def slot(entry):
    """The part a found file is named for: by the name of the entry when it came inside a ZIP, else by the file's own name."""
    where = entry[1]
    if isinstance(where, tuple) and where and where[0] in ("zip", "zipb64"):
        return named(where[-1])
    return named(entry[0])


def zip_entries(raw, sizes):
    """The entries of a small ZIP (bytes) whose size is wanted, as (name, bytes); [] when it is not one."""
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            infos = [i for i in zf.infolist() if not i.is_dir()]
            if not infos or len(infos) > ZIP_ENTRIES:
                return []
            return [(i.filename, zf.read(i.filename)) for i in infos if i.file_size in sizes]
    except (zipfile.BadZipFile, zipfile.LargeZipFile, OSError, ValueError, EOFError, NotImplementedError, KeyError, RuntimeError):
        return []


def decoded(raw):
    """The bytes held by base64 text (a host may save a part that way), or None."""
    try:
        return base64.b64decode(b"".join(raw.split()), validate=True)
    except (ValueError, binascii.Error):
        return None


class Finder:
    """The files on this machine whose size could make them the file or one of its parts, found once and read when needed."""

    def __init__(self, sizes, out, loose):
        self.plain = set(s for s in sizes if s)
        self.text = {}
        for s in self.plain:
            for extra in (0, 1, 2):
                self.text[b64_size(s) + extra] = s
        # The length of each part as base64, to find it inside a larger text file.
        self.runs = {b64_size(s): s for s in self.plain}
        self.run_min = min(self.runs) if self.runs else 0
        self.run_re = re.compile(rb"[A-Za-z0-9+/]{%d,}={0,2}" % max(16, self.run_min - 2)) if self.runs else None
        self.loose = loose
        self.files = {}
        self.loose_files = []
        self.pending = []
        self.text_seen = set()
        self.text_files = 0
        self.text_read = 0
        # ZIPs of a size that could hold a part or the file, opened when the files saved as they came have not made it.
        self.zip_min = min(self.plain) + 22 if self.plain else 0
        self.zip_max = max(self.plain) + ZIP_SLACK if self.plain else 0
        self.zips = []
        self.zip_seen = set()
        self.zip_files = 0
        self.zip_read = 0
        self.cache = {}
        self.count = 0
        self.walked = set()
        self.looked = []
        # Office files the agent saved from tool results that are protected (a sensitivity label): the reason a whole file never matches.
        self.protected = []
        self.target = os.path.abspath(out)
        self.deadline = time.monotonic() + SEARCH_SECONDS

    def done(self):
        return self.count > SEARCH_FILES or time.monotonic() > self.deadline

    def add(self, path):
        self.count += 1
        try:
            if os.path.islink(path) or not os.path.isfile(path) or os.path.abspath(path) == self.target:
                return
            st = os.stat(path)
        except OSError:
            return
        entry = (os.path.abspath(path), False, st.st_mtime)
        if (len(self.protected) < 5 and "tool-results" in entry[0] and os.path.splitext(path)[1].lower() in OFFICE_SUFFIXES
                and time.time() - st.st_mtime < 86400):
            try:
                with open(path, "rb") as fh:
                    if fh.read(8) == OLE_MAGIC:
                        self.protected.append(entry[0])
            except OSError:
                pass
        if st.st_size in self.plain and entry not in self.files.get(st.st_size, []):
            self.files.setdefault(st.st_size, []).append(entry)
        raw = self.text.get(st.st_size)
        if raw is not None:
            as_text = (entry[0], True, st.st_mtime)
            if as_text not in self.files.get(raw, []):
                self.files.setdefault(raw, []).append(as_text)
        elif (self.run_re is not None and self.run_min < st.st_size <= LOOSE_MAX and entry[0] not in self.text_seen
              and os.path.splitext(path)[1].lower() in TEXT_SUFFIXES):
            self.text_seen.add(entry[0])
            self.pending.append(entry)
        if self.zip_min <= st.st_size <= self.zip_max and entry[0] not in self.zip_seen:
            self.zip_seen.add(entry[0])
            self.zips.append(entry)
        if self.loose and st.st_size <= LOOSE_MAX:
            self.loose_files.append(entry)

    def found(self, path, where, mtime, data):
        """A part or the file, found inside a ZIP or text: kept from now, as one more candidate of its size."""
        entry = (path, where, mtime)
        if entry in self.files.get(len(data), []):
            return False
        self.cache[(path, where)] = data
        self.files.setdefault(len(data), []).append(entry)
        return True

    def scan_zips(self):
        """Open the ZIPs found so far that could hold a part or the file (each part comes as one): True when one did."""
        found = False
        # Files named .zip first, the newest first: where Cowork saves what a connector sent as a ZIP.
        self.zips.sort(key=lambda e: (0 if e[0].lower().endswith(".zip") else 1, -e[2]))
        while self.zips and self.zip_files < ZIP_FILES and self.zip_read < ZIP_READ and not self.done():
            path, _, mtime = self.zips.pop(0)
            try:
                with open(path, "rb") as fh:
                    if fh.read(4) != ZIP_MAGIC:
                        continue
                    fh.seek(0)
                    raw = fh.read()
            except OSError:
                continue
            self.zip_files += 1
            self.zip_read += len(raw)
            for name, data in zip_entries(raw, self.plain):
                found = self.found(path, ("zip", name), mtime, data) or found
        return found

    def scan_text(self):
        """Find parts held as base64 inside the text files found so far (a tool result saved whole as JSON): True when one was."""
        found = False
        while self.pending and self.text_files < TEXT_FILES and self.text_read < TEXT_BYTES and not self.done():
            path, _, mtime = self.pending.pop(0)
            self.text_files += 1
            try:
                with open(path, "rb") as fh:
                    raw = fh.read()
            except OSError:
                continue
            self.text_read += len(raw)
            for m in self.run_re.finditer(raw.replace(b"\\/", b"/")):
                size = self.runs.get(m.end() - m.start())
                if size is None:
                    # A part inside a ZIP of its own, held as base64 text.
                    if m.group(0).startswith(ZIP_B64) and b64_size(self.zip_min) <= m.end() - m.start() <= b64_size(self.zip_max) + 2:
                        try:
                            held = base64.b64decode(m.group(0), validate=True)
                        except (ValueError, binascii.Error):
                            continue
                        for name, data in zip_entries(held, self.plain):
                            found = self.found(path, ("zipb64", m.start(), name), mtime, data) or found
                    continue
                try:
                    data = base64.b64decode(m.group(0), validate=True)
                except (ValueError, binascii.Error):
                    continue
                if len(data) != size:
                    continue
                entry = (path, ("run", m.start()), mtime)
                self.cache[(entry[0], entry[1])] = data
                self.files.setdefault(size, []).append(entry)
                found = True
        return found

    def walk(self, roots):
        for root in roots:
            if self.done():
                return
            if os.path.isfile(root):
                self.add(root)
                continue
            if not os.path.isdir(root):
                continue
            self.looked.append(root)
            base = os.path.abspath(root).rstrip(os.sep).count(os.sep)
            for folder, dirs, files in os.walk(root):
                real = os.path.realpath(folder)
                if real in self.walked:
                    dirs[:] = []
                    continue
                self.walked.add(real)
                if os.path.abspath(folder).count(os.sep) - base >= SEARCH_DEPTH:
                    dirs[:] = []
                dirs[:] = [d for d in dirs if d not in SKIP]
                for name in files:
                    self.add(os.path.join(folder, name))
                    if self.done():
                        return

    def read(self, entry):
        key = (entry[0], entry[1])
        if key not in self.cache:
            data = None
            # A part found inside a ZIP or a text file is kept from when it was found; anything else is read now.
            if not isinstance(entry[1], tuple):
                try:
                    with open(entry[0], "rb") as fh:
                        raw = fh.read()
                    data = decoded(raw) if entry[1] else raw
                except OSError:
                    data = None
            self.cache[key] = data
        return self.cache[key]

    def sha(self, entry):
        data = self.read(entry)
        return None if data is None else hashlib.sha256(data).hexdigest()


def find_whole(finder, sha, size):
    """The whole file, when it came whole or was saved once already: (bytes, where) or None."""
    pool = finder.files.get(size, []) if size else []
    for entry in pool:
        data = finder.read(entry)
        if data is not None and hashlib.sha256(data).hexdigest() == sha:
            return data, entry[0]
    if not size:
        for entry in finder.loose_files:
            h = hashlib.sha256()
            try:
                with open(entry[0], "rb") as fh:
                    for chunk in iter(lambda: fh.read(1 << 20), b""):
                        h.update(chunk)
            except OSError:
                continue
            if h.hexdigest() == sha:
                data = finder.read(entry)
                if data is not None:
                    return data, entry[0]
    return None


def join_parts(finder, layout, sha):
    """The parts in order: each by its SHA-256 where it matches, the rest by size. Returns (bytes, entries, missing slots)."""
    n = len(layout)
    chosen = [None] * n
    used = set()
    for i, (part_sha, size) in enumerate(layout):
        if not part_sha:
            continue
        for entry in finder.files.get(size, []):
            if (entry[0], entry[1]) not in used and finder.sha(entry) == part_sha:
                chosen[i] = entry
                used.add((entry[0], entry[1]))
                break
    known = {part_sha for part_sha, _ in layout if part_sha}
    open_by_size = {}
    for i in range(n):
        if chosen[i] is None:
            open_by_size[layout[i][1]] = open_by_size.get(layout[i][1], 0) + 1
    options = {}
    for i in range(n):
        if chosen[i] is not None:
            continue
        size = layout[i][1]
        pool = [e for e in finder.files.get(size, []) if (e[0], e[1]) not in used and finder.sha(e) not in known]
        # The newest files of that size are this file's parts (an earlier file's are older): those first, in the order they were
        # saved, the one named for this part ahead; then the older ones, newest first.
        pool = sorted(pool, key=lambda e: -e[2])[:NEWEST]
        batch = open_by_size[size]
        recent = sorted(pool[:batch], key=lambda e, slot_no=i + 1: (0 if slot(e) == slot_no else 1, e[2]))
        options[i] = recent + pool[batch:]
    missing = [i + 1 for i in range(n) if chosen[i] is None and not options[i]]
    if missing:
        return None, None, missing
    steps = {"n": 0}

    def order(i, h, taken):
        if i == n:
            return [] if h.hexdigest() == sha else None
        picks = [chosen[i]] if chosen[i] is not None else [e for e in options[i] if (e[0], e[1]) not in taken]
        for entry in picks:
            steps["n"] += 1
            if steps["n"] > ORDER_STEPS:
                return None
            data = finder.read(entry)
            if data is None or len(data) != layout[i][1]:
                continue
            nh = h.copy()
            nh.update(data)
            rest = order(i + 1, nh, taken | {(entry[0], entry[1])})
            if rest is not None:
                return [entry] + rest
        return None

    entries = order(0, hashlib.sha256(), frozenset(used))
    if entries is None:
        return None, None, []
    return b"".join(finder.read(e) for e in entries), entries, []


def write_checked(data, sha, out):
    """Write the file only if it matches its SHA-256, through a temporary file beside it."""
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError("the joined file does not match its SHA-256")
    folder = os.path.dirname(os.path.abspath(out)) or "."
    os.makedirs(folder, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=folder, suffix=".part")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
        os.replace(tmp, out)
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass
    return len(data)


def download(url, sha):
    request = urllib.request.Request(url, headers={"User-Agent": "reimagination-studio-plugin/2.7.2"})
    h = hashlib.sha256()
    chunks = []
    total = 0
    with urllib.request.urlopen(request, timeout=20) as response:
        while True:
            chunk = response.read(1 << 20)
            if not chunk:
                break
            total += len(chunk)
            if total > MAX_BYTES:
                raise ValueError("the file is larger than 1 GB")
            h.update(chunk)
            chunks.append(chunk)
    if h.hexdigest() != sha:
        raise ValueError("the downloaded file does not match its SHA-256; ask the Studio for a fresh link and try again")
    return b"".join(chunks)


def hex64(value):
    v = (value or "").strip().lower()
    return v if len(v) == 64 and all(c in "0123456789abcdef" for c in v) else None


def parse_parts(text, total, part_bytes):
    """The parts as (sha256 or None, bytes), in order, from parts_arg ("<sha256>:<bytes>,...") or the parts list (JSON)."""
    text = (text or "").strip()
    items = []
    if text.startswith("[") or text.startswith("{"):
        try:
            data = json.loads(text)
        except ValueError:
            sys.exit("FETCH ERROR: --parts is not valid JSON; pass parts_arg from get_artifact's answer as it is")
        if isinstance(data, dict):
            data = data.get("parts", [])
        if isinstance(data, list) and all(isinstance(p, dict) for p in data):
            data = sorted(data, key=lambda p: p.get("part", 0) or 0)
            items = [(hex64(str(p.get("sha256", ""))), int(p.get("bytes", 0) or 0)) for p in data]
        elif isinstance(data, list):
            text = ",".join(str(p) for p in data)
    if not items:
        for item in text.replace(";", ",").split(","):
            item = item.strip()
            if not item:
                continue
            sha, _, size = item.partition(":")
            try:
                n = int(size.strip()) if size.strip() else 0
            except ValueError:
                n = 0
            items.append((hex64(sha), n))
    # A size that was left out is the Studio's: the part size, and what remains for the last.
    if items and total:
        for i, (sha, n) in enumerate(items):
            if not n:
                items[i] = (sha, part_bytes if i < len(items) - 1 else max(0, total - part_bytes * (len(items) - 1)))
    return items


def inferred(total, part_bytes):
    """The parts a file of this size comes in, when --parts was left out."""
    if not total or total <= part_bytes:
        return []
    count = -(-total // part_bytes)
    return [(None, part_bytes)] * (count - 1) + [(None, total - part_bytes * (count - 1))]


def attempt(out, sha, reset=False):
    """Which attempt this is, counted in a small file beside --out (removed once the file is saved)."""
    path = os.path.join(os.path.dirname(os.path.abspath(out)) or ".", f".fetch-{sha[:12]}.json")
    if reset:
        try:
            os.remove(path)
        except OSError:
            pass
        return 0
    n = 0
    try:
        with open(path, encoding="utf-8") as fh:
            n = int(json.load(fh).get("attempts", 0))
    except (OSError, ValueError, AttributeError):
        n = 0
    n += 1
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"attempts": n, "at": time.strftime("%Y-%m-%dT%H:%M:%S")}, fh)
    except OSError:
        pass
    return n


def saved(out, size, how):
    print(f"SAVED {out} {size} ({how})")
    print(f'NEXT: publish it with CopyArtifact(surface="output", source="{out}", destination="{os.path.basename(out)}"), '
          "then check it with Glob in output/.")


def main():
    ap = argparse.ArgumentParser(description="Bring a Reimagination Studio file into the workspace and check it.")
    ap.add_argument("--sha256", required=True, help="the file's sha256, from get_artifact")
    ap.add_argument("--out", required=True, help="where to write the file")
    ap.add_argument("--bytes", type=int, default=0, help="the file's size, from get_artifact")
    ap.add_argument("--parts", default="", help="parts_arg from get_artifact's answer (<sha256>:<bytes>,...), or its parts list")
    ap.add_argument("--artifact-id", default="", help="the artifact_id, to say exactly what to ask for again")
    ap.add_argument("--part-bytes", type=int, default=PART_BYTES, help="the size of every part but the last (the Studio's inline limit)")
    ap.add_argument("--url", default="", help="download_url from get_artifact, tried last, where the Studio can be reached")
    ap.add_argument("--look-in", action="append", default=[], help="a file or folder to look in first, such as one Cowork named outside the workspace")
    a = ap.parse_args()
    try:
        sys.stdout.reconfigure(errors="replace")
    except (AttributeError, ValueError):
        pass
    sha = hex64(a.sha256)
    if not sha:
        sys.exit("FETCH ERROR: --sha256 must be the 64 hexadecimal characters of the artifact's sha256 from get_artifact")
    if a.url and not a.url.lower().startswith("https://"):
        sys.exit("FETCH ERROR: the link must start with https://")
    out = a.out
    part_bytes = max(1024, a.part_bytes)

    if os.path.isfile(out) and (not a.bytes or os.path.getsize(out) == a.bytes):
        with open(out, "rb") as fh:
            if hashlib.sha256(fh.read()).hexdigest() == sha:
                attempt(out, sha, reset=True)
                saved(out, os.path.getsize(out), "already here")
                return

    layout = parse_parts(a.parts, a.bytes, part_bytes) if a.parts.strip() else []
    guessed = not layout
    if guessed:
        layout = inferred(a.bytes, part_bytes)
    sizes = {a.bytes} | {size for _, size in layout}
    finder = Finder(sizes, out, loose=not a.bytes)
    missing = []
    for group in [a.look_in] + GROUPS:
        finder.walk(group)
        # Files saved as they came first; then parts inside the ZIPs they come in (contract 2.10.0); then parts held as base64 inside
        # the text files found so far.
        for scan in (None, finder.scan_zips, finder.scan_text):
            if scan is not None and not scan():
                continue
            whole = find_whole(finder, sha, a.bytes)
            if whole:
                size = write_checked(whole[0], sha, out)
                attempt(out, sha, reset=True)
                saved(out, size, f"from {whole[1]}")
                return
            if layout:
                data, entries, missing = join_parts(finder, layout, sha)
                if data is not None:
                    size = write_checked(data, sha, out)
                    attempt(out, sha, reset=True)
                    saved(out, size, f"joined from {len(entries)} parts in {os.path.dirname(entries[0][0]) or '.'}")
                    return
        if finder.done():
            break

    reason = "the file and its parts are not on this machine"
    if layout and not missing:
        reason = "every part's size is here, but no order of them makes the file; ask for the parts again"
    if a.url:
        try:
            data = download(a.url, sha)
            size = write_checked(data, sha, out)
            attempt(out, sha, reset=True)
            saved(out, size, "downloaded")
            return
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404, 410):
                reason += "; the download link has expired"
        except (urllib.error.URLError, TimeoutError, OSError, ValueError):
            pass

    n = attempt(out, sha)
    looked = ", ".join(finder.looked) or "nowhere"
    print(f"Looked in {looked} ({finder.count} files).")
    if finder.protected:
        print("Cowork saved a protected copy of an Office file it was sent (a sensitivity label changes its bytes, so it can never match): "
              + ", ".join(finder.protected[:3]) + ". Ask for the file in parts (get_artifact with inline: false): ZIP parts are kept as they are.")
    ask = f'artifact_id "{a.artifact_id}"' if a.artifact_id else "the file's artifact_id"
    total = len(layout)
    if a.artifact_id.startswith("lib_") and out.lower().endswith(".zip"):
        if n >= ATTEMPTS:
            print(f"DOWNLOAD BLOCKED: {os.path.basename(out)} was not verified. This was attempt {n} of {ATTEMPTS}: stop here. "
                  "Report the missing library file and offer its download in browse_cowork_scenarios. Do not recreate it.")
            sys.exit(2)
        if n == 1 and not guessed and total == 1:
            print(f"DOWNLOAD BLOCKED: no verified copy of the library ZIP. Attempt {n} of {ATTEMPTS}. "
                  f"Call get_artifact once with {ask} and inline: true, no part. Run this command again "
                  "without --parts, keeping the original --sha256 and --bytes.")
            sys.exit(2)
    if n >= ATTEMPTS:
        print(f"DOWNLOAD BLOCKED: {reason}. This was attempt {n} of {ATTEMPTS}: stop here. Tell the user in one line that "
              f"{os.path.basename(out)} could not be brought into Cowork, and why, and that asking Cowork again later "
              "(\"get me the deck for <organisation>\") tries once more. Do not send them to Reimagination Studio to download it instead, "
              "and do not try another way (a download link, the user's PC): the parts are the way.")
        sys.exit(2)
    if guessed:
        # The file was expected whole (no --parts): the ZIP parts are the way that works in Cowork.
        print(f"DOWNLOAD BLOCKED: {reason}. Attempt {n} of {ATTEMPTS}. Call get_artifact with {ask} and inline: false: the file then comes "
              "in parts, each a ZIP holding it. Ask for part 1 and each next part, one at a time, waiting for each answer; then run this "
              "command again with --parts set to the parts_arg of that answer.")
        sys.exit(2)
    if missing:
        calls = ", then ".join(f"part {p}" for p in missing)
        print(f"PARTS MISSING: {','.join(str(p) for p in missing)} of {total}. Attempt {n} of {ATTEMPTS}. Call get_artifact with {ask} "
              f"for {calls}, one at a time, waiting for each answer; then run this same command again.")
        sys.exit(3)
    every = f"the first answer and then every part, one at a time (part 1 to {total})" if total else "the file"
    print(f"DOWNLOAD BLOCKED: {reason}. Attempt {n} of {ATTEMPTS}. Call get_artifact with {ask} again for {every}, then run this "
          "command again with the figures from the new answer (--parts set to its parts_arg); if Cowork named a folder it saved them "
          "in outside the workspace, add --look-in with that folder.")
    sys.exit(2)


if __name__ == "__main__":
    main()
