#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Read-only census of a KSGT NIKL corpus SQLite database (stdlib only).

Opens the database through a SQLite URI with ``mode=ro`` (no write statement,
no ATTACH, PRAGMA query_only=ON) and writes ONE summary receipt
``KSGT_NIKL_SQLITE_CENSUS_<UTC>.json`` (schema ``ksgt.nikl.sqlite-census.v1``,
<= 1,000,000 bytes) into ``--out``.

Only counts and numeric feature sums leave the database.  No prose is
selected: ``strict``/``flat`` identity hashes, ``metadata`` and ``doc_id`` are
not read out, and no corpus sentence is written to the receipt.

Schema (infrastructure/personal_server_corpus/pipeline.py init_db): members,
occurrences(member, ordinal, doc_id, file_id, strict, flat, year, format,
feature, metadata), shards(member, kind, path, bytes, sha256),
canonical(strict, first_member, ordinal, paragraphs).  Every table/column is
introspected first, so an absent table or column is reported as null instead
of failing the scan.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import socket
import sqlite3
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

SCHEMA = "ksgt.nikl.sqlite-census.v1"
KST = timezone(timedelta(hours=9))
MAX_OUTPUT_BYTES = 1_000_000
FEATURE_KEYS = ("units", "characters", "html_units", "geujung", "geu", "geunyeo",
                "orthographic_sentences", "ending_yo", "ending_da")


def _ident(name: str) -> str:
    return '"' + str(name).replace('"', '""') + '"'


def connect_readonly(db: Path, immutable: bool = False) -> sqlite3.Connection:
    """Open ``db`` with a mode=ro URI. Never opens a writable connection."""
    uri = db.resolve().as_uri() + "?mode=ro"
    if immutable:
        uri += "&immutable=1"
    con = sqlite3.connect(uri, uri=True)
    con.execute("PRAGMA query_only = ON")
    return con


def _scalar(con: sqlite3.Connection, sql: str):
    row = con.execute(sql).fetchone()
    return None if row is None else row[0]


def _int_or_none(v):
    return None if v is None else int(v)


def _ratio(num, den, digits=6):
    if num is None or den in (None, 0):
        return None
    return round(float(num) / float(den), digits)


def _out_of_time(deadline: float) -> bool:
    return deadline > 0 and time.monotonic() > deadline


def _tables_and_columns(con: sqlite3.Connection):
    tables = [r[0] for r in con.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    columns = {}
    for t in tables:
        columns[t] = [r[1] for r in con.execute(f"PRAGMA table_info({_ident(t)})")]
    return tables, columns


def _grouped(con, table, col, limit=80):
    rows = con.execute(
        f"SELECT COALESCE({_ident(col)},'UNKNOWN'), COUNT(*) FROM {_ident(table)} "
        f"GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ?", (limit,)).fetchall()
    return {str(r[0]): int(r[1]) for r in rows}


def measure(con: sqlite3.Connection, deadline: float, notes: list):
    """Return the census dict (without timestamps/privacy/notes)."""
    tables, columns = _tables_and_columns(con)
    row_counts = {t: int(_scalar(con, f"SELECT COUNT(*) FROM {_ident(t)}")) for t in tables}
    out = {"tables": row_counts, "complete": True, "skipped": [], "by_year": None, "by_format": None,
           "shards_by_kind": None, "members_by_format": None, "features": None}
    occ = "occurrences" if "occurrences" in tables else None
    occ_cols = columns.get("occurrences", [])

    # ── totals ────────────────────────────────────────────────────────────────
    occ_n = row_counts.get("occurrences")
    can_n = row_counts.get("canonical")
    paragraphs = None
    if "canonical" in tables and "paragraphs" in columns.get("canonical", []):
        paragraphs = _int_or_none(_scalar(con, "SELECT SUM(paragraphs) FROM canonical"))
    duplicates = None
    if occ_n is not None and can_n is not None:
        duplicates = int(occ_n) - int(can_n)
    out["totals"] = {
        "occurrences": occ_n,
        "canonical_documents": can_n,
        "duplicate_occurrences": duplicates,
        "paragraphs": paragraphs,
        "members": row_counts.get("members"),
        "shards": row_counts.get("shards"),
    }

    # ── cheap header facts ────────────────────────────────────────────────────
    header = {}
    for key, pragma in (("page_size", "page_size"), ("page_count", "page_count"),
                        ("encoding", "encoding"), ("journal_mode", "journal_mode"),
                        ("schema_version", "schema_version")):
        try:
            header[key] = _scalar(con, f"PRAGMA {pragma}")
        except sqlite3.Error as exc:  # pragma: no cover - depends on SQLite build
            header[key] = None
            notes.append(f"PRAGMA {pragma} failed: {exc}")
    out["header"] = header

    # ── breakdowns (skippable when the time budget is spent) ─────────────────
    def optional(name, fn):
        if _out_of_time(deadline):
            out["complete"] = False
            out["skipped"].append(name)
            out[name] = None
            return
        out[name] = fn()

    if occ:
        optional("by_year", lambda: _grouped(con, "occurrences", "year") if "year" in occ_cols else None)
        optional("by_format", lambda: _grouped(con, "occurrences", "format") if "format" in occ_cols else None)
    if "shards" in tables and "kind" in columns.get("shards", []):
        optional("shards_by_kind", lambda: {
            str(k): {"shards": int(n), "bytes": int(b or 0)}
            for k, n, b in con.execute(
                "SELECT kind, COUNT(*), SUM(bytes) FROM shards GROUP BY 1 ORDER BY 2 DESC, 1")})
    if "members" in tables and "format" in columns.get("members", []):
        optional("members_by_format", lambda: {
            str(f): {"members": int(n), "bytes": int(b or 0)}
            for f, n, b in con.execute(
                "SELECT COALESCE(format,'UNKNOWN'), COUNT(*), SUM(bytes) FROM members GROUP BY 1 ORDER BY 2 DESC, 1")})

    # ── feature sums (one pass; JSON1 only; null-safe) ───────────────────────
    def feature_pass():
        if not (occ and "feature" in occ_cols):
            return {"status": "unavailable", "reason": "occurrences.feature column not present"}
        select = ["COUNT(*)", "SUM(CASE WHEN json_valid(feature) THEN 1 ELSE 0 END)"]
        for k in FEATURE_KEYS:
            select.append(f"SUM(CASE WHEN json_valid(feature) THEN json_extract(feature,'$.{k}') ELSE 0 END)")
        row = con.execute("SELECT " + ", ".join(select) + " FROM occurrences").fetchone()
        sums = {k: (int(v) if v is not None else None) for k, v in zip(FEATURE_KEYS, row[2:])}
        units = sums.get("units")
        chars = sums.get("characters")
        sents = sums.get("orthographic_sentences")
        return {
            "status": "ok",
            "rows": int(row[0]),
            "rows_with_valid_feature_json": int(row[1] or 0),
            "sums": sums,
            "ratios": {
                "characters_per_unit": _ratio(chars, units),
                "orthographic_sentences_per_unit": _ratio(sents, units),
                "html_unit_share": _ratio(sums.get("html_units"), units),
                "ending_yo_share_of_sentences": _ratio(sums.get("ending_yo"), sents),
                "ending_da_share_of_sentences": _ratio(sums.get("ending_da"), sents),
                "geujung_per_million_chars": _ratio(None if sums.get("geujung") is None else sums["geujung"] * 1_000_000, chars, 4),
                "geu_per_million_chars": _ratio(None if sums.get("geu") is None else sums["geu"] * 1_000_000, chars, 4),
                "geunyeo_per_million_chars": _ratio(None if sums.get("geunyeo") is None else sums["geunyeo"] * 1_000_000, chars, 4),
            },
        }

    def feature_optional():
        try:
            return feature_pass()
        except sqlite3.Error as exc:
            return {"status": "unavailable", "reason": f"sqlite error: {exc}"}

    optional("features", feature_optional)
    return out


def build_document(db: Path, con: sqlite3.Connection, host: str, used_immutable: bool,
                   start: float, deadline: float, st_before: os.stat_result, notes: list):
    now = datetime.now(timezone.utc)
    census = measure(con, deadline, notes)
    try:
        con.close()
    except sqlite3.Error:
        pass
    st_after = os.stat(db)
    wal, shm = Path(str(db) + "-wal"), Path(str(db) + "-shm")
    elapsed = round(time.monotonic() - start, 1)
    script_sha = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    return {
        "schema": SCHEMA,
        "generated_at_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "generated_at_kst": now.astimezone(KST).strftime("%Y-%m-%dT%H:%M:%S+09:00"),
        "host": host or socket.gethostname(),
        "python": platform.python_version(),
        "sqlite_version": sqlite3.sqlite_version,
        "script_sha256": script_sha,
        "elapsed_sec": elapsed,
        "complete": census["complete"],
        "skipped_sections": census["skipped"],
        "source": {
            "db_path": str(db),
            "db_bytes": int(st_before.st_size),
            "db_mtime_ns": int(st_before.st_mtime_ns),
            "file_unchanged": (st_before.st_size == st_after.st_size
                               and st_before.st_mtime_ns == st_after.st_mtime_ns),
            "sidecar": {"wal_exists": wal.exists(), "shm_exists": shm.exists()},
        },
        "read_only": {"uri_params": "mode=ro" + ("&immutable=1" if used_immutable else ""),
                      "query_only": True, "write_statements": 0, "attach_used": False},
        "tables": census["tables"],
        "totals": census["totals"],
        "header": census["header"],
        "by_year": census["by_year"],
        "by_format": census["by_format"],
        "shards_by_kind": census["shards_by_kind"],
        "members_by_format": census["members_by_format"],
        "features": census["features"],
        "privacy": {"raw_text_included": False, "corpus_prose_included": False,
                    "prose_columns_selected": False, "identity_hashes_exported": False},
        "notes": notes + [
            "Read-only census: the database was opened with a SQLite mode=ro URI and PRAGMA query_only=ON; no write statement was issued.",
            "Only counts and numeric feature sums are exported; no sentence or document text is read out.",
            "features.* come from occurrences.feature (per-record count JSON written by pipeline.py features()); ratios are derived here, not stored.",
        ],
    }


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="KSGT NIKL corpus SQLite read-only census")
    ap.add_argument("--db", required=True, help=r"path to corpus.sqlite, e.g. C:\KSGT_SERVER\70_RUNS\corpus_sprint_20261011_main\corpus.sqlite")
    ap.add_argument("--out", required=True, help="directory for the receipt JSON (e.g. C:\\Users\\<user>\\Desktop\\INPUT\\receipts)")
    ap.add_argument("--host", default="", help="host label (default: socket.gethostname())")
    ap.add_argument("--time-budget-sec", type=int, default=0, help="stop optional sections after this many seconds (0 = no limit)")
    ap.add_argument("--immutable", action="store_true", help="add immutable=1 to the mode=ro URI (no WAL sidecar files)")
    args = ap.parse_args(argv)

    db = Path(args.db)
    if not db.is_file():
        print(f"DB_NOT_FOUND {db}", file=sys.stderr)
        return 2
    out_dir = Path(args.out)
    if not out_dir.is_dir():
        print(f"OUT_DIR_NOT_FOUND {out_dir}", file=sys.stderr)
        return 2
    start = time.monotonic()
    deadline = start + args.time_budget_sec if args.time_budget_sec > 0 else 0.0
    notes = []
    st_before = os.stat(db)
    used_immutable = args.immutable
    try:
        con = connect_readonly(db, immutable=used_immutable)
        con.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
    except sqlite3.Error as exc:
        if used_immutable:
            print(f"DB_OPEN_FAILED {db}: {exc}", file=sys.stderr)
            return 2
        used_immutable = True
        notes.append(f"mode=ro open failed ({exc}); retried with immutable=1")
        try:
            con = connect_readonly(db, immutable=True)
            con.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
        except sqlite3.Error as exc2:
            print(f"DB_OPEN_FAILED {db}: {exc2}", file=sys.stderr)
            return 2

    doc = build_document(db, con, args.host, used_immutable, start, deadline, st_before, notes)
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    if len(text.encode("utf-8")) > MAX_OUTPUT_BYTES:
        doc["notes"] = doc["notes"][:2]
        doc["trimmed_for_size_limit"] = True
        text = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    if len(text.encode("utf-8")) > MAX_OUTPUT_BYTES:
        print("OUTPUT_TOO_LARGE after trim", file=sys.stderr)
        return 3
    stamp = doc["generated_at_utc"].replace("-", "").replace(":", "")
    out_path = out_dir / f"KSGT_NIKL_SQLITE_CENSUS_{stamp}.json"
    out_path.write_text(text, encoding="utf-8")
    print(f"CENSUS_OK {out_path} bytes={out_path.stat().st_size} occurrences={doc['totals']['occurrences']} "
          f"canonical={doc['totals']['canonical_documents']} complete={doc['complete']} elapsed_s={doc['elapsed_sec']}",
          flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
