#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Validate KSGT server receipt JSON files produced by the Drive INPUT .bat launchers.

Supported receipt families (matched by file name prefix):
  SERVER_RECEIPT_*.json         schema server-receipt/v3
  KSGT_OLLAMA_BENCH_*.json      (no schema field; Ollama bench receipt)
  KSGT_OLLAMA_SLOP_EVAL_*.json  schema ksgt.ollama-slop-eval/v1
  KSGT_INBOX_ZIP_AUDIT_*.json   schema ksgt.inbox.zip-audit/v1
  KSGT_NIKL_STATS_SCAN_*.json   schema ksgt.nikl.stats-scan.v1
  KSGT_NIKL_SQLITE_CENSUS_*.json schema ksgt.nikl.sqlite-census.v1 (read-only SQLite census)
  KSGT_NIKL_GZ_PROSE_SCAN_*.json schema ksgt.nikl.gz-prose-scan.v1 (read-only 14-ZIP prose scan)

Every receipt is read-only, must be valid UTF-8 JSON (optional BOM accepted for
PowerShell 5.1 output) <= 1,000,000 bytes, must not contain non-finite numbers
(NaN/Infinity), and its embedded timestamp must match the UTC stamp in its file name. Exit 0 when every file is valid, 1 otherwise,
2 on usage / unreadable input.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path

MAX_BYTES = 1_000_000
TS_RE = re.compile(r"^\d{8}T\d{6}Z$")
ISO_UTC_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
FILENAME_TS_RE = re.compile(r"_(\d{8}T\d{6}Z)\.json$")

PREFIX_KIND = {
    "SERVER_RECEIPT_": "server_receipt",
    "KSGT_OLLAMA_BENCH_": "ollama_bench",
    "KSGT_OLLAMA_SLOP_EVAL_": "ollama_slop_eval",
    "KSGT_INBOX_ZIP_AUDIT_": "inbox_zip_audit",
    "KSGT_NIKL_STATS_SCAN_": "nikl_stats_scan",
    "KSGT_NIKL_SQLITE_CENSUS_": "nikl_sqlite_census",
    "KSGT_NIKL_GZ_PROSE_SCAN_": "nikl_gz_prose_scan",
}

SCHEMAS = {
    "server_receipt": "server-receipt/v3",
    "ollama_slop_eval": "ksgt.ollama-slop-eval/v1",
    "inbox_zip_audit": "ksgt.inbox.zip-audit/v1",
    "nikl_stats_scan": "ksgt.nikl.stats-scan.v1",
    "nikl_sqlite_census": "ksgt.nikl.sqlite-census.v1",
    "nikl_gz_prose_scan": "ksgt.nikl.gz-prose-scan.v1",
}


def classify_filename(name: str):
    for prefix, kind in PREFIX_KIND.items():
        if name.startswith(prefix) and name.endswith(".json"):
            return kind
    return None


def _is_num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _is_int(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _nonneg_int(v) -> bool:
    return _is_int(v) and v >= 0


def _nonneg_num(v) -> bool:
    return _is_num(v) and v >= 0


def _unit(v) -> bool:
    return _is_num(v) and 0.0 <= v <= 1.0


def _nonempty_str(v) -> bool:
    return isinstance(v, str) and bool(v.strip())


def _doc_stamp(kind: str, doc: dict):
    if kind == "ollama_bench":
        return doc.get("ts")
    if kind in ("nikl_stats_scan", "nikl_sqlite_census", "nikl_gz_prose_scan"):
        u = doc.get("generated_at_utc")
        if isinstance(u, str) and ISO_UTC_RE.match(u):
            return u.replace("-", "").replace(":", "")
        return None
    return doc.get("generated_at")


def _check_common(kind: str, doc, filename):
    errs = []
    if not isinstance(doc, dict):
        return ["document root must be a JSON object"]
    stamp = _doc_stamp(kind, doc)
    if kind in ("nikl_stats_scan", "nikl_sqlite_census", "nikl_gz_prose_scan"):
        if not isinstance(stamp, str) or not TS_RE.match(stamp):
            errs.append("generated_at_utc must be an ISO-8601 UTC timestamp")
    elif not (isinstance(stamp, str) and TS_RE.match(stamp)):
        errs.append(f"timestamp field missing or malformed ({'ts' if kind == 'ollama_bench' else 'generated_at'})")
    if filename:
        m = FILENAME_TS_RE.search(filename)
        if m and isinstance(stamp, str) and stamp != m.group(1):
            errs.append(f"filename timestamp {m.group(1)} != document timestamp {stamp}")
        if not m:
            errs.append("filename has no _YYYYMMDDTHHMMSSZ.json UTC stamp")
    return errs


def _validate_server_receipt(doc, errs):
    if doc.get("schema") != SCHEMAS["server_receipt"]:
        errs.append(f"schema must be {SCHEMAS['server_receipt']!r}")
    hs = doc.get("host_spec")
    if not isinstance(hs, dict):
        errs.append("host_spec must be an object")
    else:
        if not _nonempty_str(hs.get("hostname")):
            errs.append("host_spec.hostname must be a non-empty string")
        if not (_is_int(hs.get("logical_cores")) and hs["logical_cores"] > 0):
            errs.append("host_spec.logical_cores must be a positive integer")
        for k in ("ram_total_gb", "ram_free_gb", "c_free_gb"):
            if not _nonneg_num(hs.get(k)):
                errs.append(f"host_spec.{k} must be a non-negative number")
    for key in ("inventory", "dir_map"):
        sec = doc.get(key)
        if not isinstance(sec, dict):
            errs.append(f"{key} must be an object")
            continue
        if sec.get("status") not in ("ok", "error"):
            errs.append(f"{key}.status must be 'ok' or 'error'")
        if sec.get("status") == "ok":
            if not _nonempty_str(sec.get("output_file")):
                errs.append(f"{key}.output_file must be a non-empty string when status=ok")
            if not _nonneg_int(sec.get("line_count")):
                errs.append(f"{key}.line_count must be a non-negative integer when status=ok")
    osu = doc.get("ollama_suite")
    if not isinstance(osu, dict):
        errs.append("ollama_suite must be an object")
    else:
        for k in ("installed", "env_guard_ok"):
            if not isinstance(osu.get(k), bool):
                errs.append(f"ollama_suite.{k} must be a boolean")
        if not isinstance(osu.get("env_guards"), dict):
            errs.append("ollama_suite.env_guards must be an object")
        if not isinstance(osu.get("installed_models"), list):
            errs.append("ollama_suite.installed_models must be a list")
        ts = osu.get("target_status")
        if not isinstance(ts, dict) or not all(isinstance(v, bool) for v in ts.values()):
            errs.append("ollama_suite.target_status must be an object of booleans")
    if not isinstance(doc.get("queue_jobs"), list):
        errs.append("queue_jobs must be a list")


def _validate_ollama_bench(doc, errs):
    if not _nonempty_str(doc.get("host")):
        errs.append("host must be a non-empty string")
    if not isinstance(doc.get("ollama_env"), dict):
        errs.append("ollama_env must be an object")
    models = doc.get("models")
    if not isinstance(models, list) or not models:
        errs.append("models must be a non-empty list")
        models = []
    for i, m in enumerate(models):
        if not isinstance(m, dict):
            errs.append(f"models[{i}] must be an object")
            continue
        if not _nonempty_str(m.get("model")):
            errs.append(f"models[{i}].model must be a non-empty string")
        if not isinstance(m.get("ok"), bool):
            errs.append(f"models[{i}].ok must be a boolean")
        elif m["ok"]:
            if not _nonneg_num(m.get("tok_per_sec")):
                errs.append(f"models[{i}].tok_per_sec must be a non-negative number when ok=true")
            if not _nonneg_int(m.get("eval_count")):
                errs.append(f"models[{i}].eval_count must be a non-negative integer when ok=true")
            if not isinstance(m.get("sample"), str) or len(m["sample"]) > 600:
                errs.append(f"models[{i}].sample must be a string of <= 600 chars")
        else:
            if not _nonempty_str(m.get("error")):
                errs.append(f"models[{i}].error must be a non-empty string when ok=false")
    r6 = doc.get("r6_repo")
    if r6 is not None:
        if not isinstance(r6, dict):
            errs.append("r6_repo must be null or an object")
        else:
            if not isinstance(r6.get("branch"), str):
                errs.append("r6_repo.branch must be a string")
            head = r6.get("head")
            if not isinstance(head, str) or not re.match(r"^[0-9a-f]{0,40}$", head):
                errs.append("r6_repo.head must be a lowercase hex git SHA (<= 40 chars)")
            if not _nonneg_int(r6.get("dirty")):
                errs.append("r6_repo.dirty must be a non-negative integer")


def _validate_slop_eval(doc, errs):
    if doc.get("schema") != SCHEMAS["ollama_slop_eval"]:
        errs.append(f"schema must be {SCHEMAS['ollama_slop_eval']!r}")
    if not _nonempty_str(doc.get("host")):
        errs.append("host must be a non-empty string")
    ol = doc.get("ollama")
    if not isinstance(ol, dict):
        errs.append("ollama must be an object")
    else:
        if not _nonempty_str(ol.get("base_url")):
            errs.append("ollama.base_url must be a non-empty string")
        if not isinstance(ol.get("reachable"), bool):
            errs.append("ollama.reachable must be a boolean")
        if not isinstance(ol.get("installed_models"), list):
            errs.append("ollama.installed_models must be a list")
        req = ol.get("request")
        if not isinstance(req, dict):
            errs.append("ollama.request must be an object")
        else:
            if not _nonneg_int(req.get("num_ctx")):
                errs.append("ollama.request.num_ctx must be a non-negative integer")
            if not _nonneg_int(req.get("num_predict")):
                errs.append("ollama.request.num_predict must be a non-negative integer")
            if not _nonneg_num(req.get("call_timeout_s")):
                errs.append("ollama.request.call_timeout_s must be a non-negative number")
    requested = doc.get("models_requested")
    if not isinstance(requested, list) or not requested or not all(_nonempty_str(m) for m in requested):
        errs.append("models_requested must be a non-empty list of model names")
        requested = []
    if "gemma4:12b" in requested:
        errs.append("gemma4:12b must never be benchmarked (excluded: 180s timeout on 16GB RAM)")
    excluded = doc.get("models_excluded")
    if not isinstance(excluded, list) or not any(
        isinstance(x, dict) and x.get("model") == "gemma4:12b" and _nonempty_str(x.get("reason"))
        for x in excluded
    ):
        errs.append("models_excluded must document gemma4:12b with a reason")
    ds = doc.get("dataset")
    n_items = None
    if not isinstance(ds, dict):
        errs.append("dataset must be an object")
    else:
        n_items = ds.get("n_items")
        if not _nonneg_int(n_items) or n_items == 0:
            errs.append("dataset.n_items must be a positive integer")
            n_items = None
        if not (_nonneg_int(ds.get("n_slop")) and _nonneg_int(ds.get("n_human"))):
            errs.append("dataset.n_slop and dataset.n_human must be non-negative integers")
        elif n_items is not None and ds["n_slop"] + ds["n_human"] != n_items:
            errs.append("dataset.n_slop + dataset.n_human must equal dataset.n_items")
        bundled = ds.get("bundled_items")
        if bundled is not None:
            if not isinstance(bundled, list):
                errs.append("dataset.bundled_items must be a list")
            else:
                if n_items is not None and len(bundled) != n_items:
                    errs.append("dataset.bundled_items length must equal dataset.n_items")
                labels = [b.get("label") for b in bundled if isinstance(b, dict)]
                if any(l not in ("SLOP", "HUMAN") for l in labels):
                    errs.append("dataset.bundled_items labels must be SLOP or HUMAN")
                elif isinstance(ds.get("n_slop"), int) and labels.count("SLOP") != ds["n_slop"]:
                    errs.append("dataset.bundled_items SLOP count must equal dataset.n_slop")
    ev_all = doc.get("evaluation")
    if not isinstance(ev_all, dict):
        errs.append("evaluation must be an object")
        ev_all = {}
    for m in requested:
        ev = ev_all.get(m)
        if not isinstance(ev, dict):
            errs.append(f"evaluation[{m}] missing")
            continue
        if not isinstance(ev.get("ok"), bool):
            errs.append(f"evaluation[{m}].ok must be a boolean")
        if not isinstance(ev.get("installed"), bool):
            errs.append(f"evaluation[{m}].installed must be a boolean")
        if ev.get("ok") is True:
            met = ev.get("metrics")
            if not isinstance(met, dict):
                errs.append(f"evaluation[{m}].metrics must be an object when ok=true")
            else:
                if not _unit(met.get("accuracy")):
                    errs.append(f"evaluation[{m}].metrics.accuracy must be within 0..1")
                if not _unit(met.get("parse_reliability")):
                    errs.append(f"evaluation[{m}].metrics.parse_reliability must be within 0..1")
                for k in ("false_positive_rate", "false_negative_rate"):
                    if met.get(k) is not None and not _unit(met.get(k)):
                        errs.append(f"evaluation[{m}].metrics.{k} must be within 0..1 or null")
                if n_items is not None and met.get("n_items") != n_items:
                    errs.append(f"evaluation[{m}].metrics.n_items must equal dataset.n_items")
                if not _nonneg_int(met.get("n_parsed")) or (n_items is not None and met["n_parsed"] > n_items):
                    errs.append(f"evaluation[{m}].metrics.n_parsed must be within 0..n_items")
                if not _nonneg_int(met.get("n_errors")):
                    errs.append(f"evaluation[{m}].metrics.n_errors must be a non-negative integer")
                elif _nonneg_int(met.get("n_parsed")) and n_items is not None and met["n_parsed"] + met["n_errors"] > n_items:
                    errs.append(f"evaluation[{m}].metrics n_parsed + n_errors must not exceed n_items")
            items = ev.get("items")
            if not isinstance(items, list):
                errs.append(f"evaluation[{m}].items must be a list when ok=true")
            else:
                if n_items is not None and len(items) != n_items:
                    errs.append(f"evaluation[{m}].items length must equal dataset.n_items")
                for j, r in enumerate(items):
                    if not isinstance(r, dict):
                        errs.append(f"evaluation[{m}].items[{j}] must be an object")
                        continue
                    if r.get("expected") not in ("SLOP", "HUMAN"):
                        errs.append(f"evaluation[{m}].items[{j}].expected must be SLOP or HUMAN")
                    if r.get("predicted") not in ("SLOP", "HUMAN", None):
                        errs.append(f"evaluation[{m}].items[{j}].predicted must be SLOP, HUMAN or null")
                    if not isinstance(r.get("correct"), bool):
                        errs.append(f"evaluation[{m}].items[{j}].correct must be a boolean")
                    if not isinstance(r.get("parse_ok"), bool):
                        errs.append(f"evaluation[{m}].items[{j}].parse_ok must be a boolean")
                    if r.get("parse_ok") is True and r.get("predicted") is None:
                        errs.append(f"evaluation[{m}].items[{j}] parse_ok=true requires a predicted label")
                    if r.get("predicted") is None and r.get("correct") is True:
                        errs.append(f"evaluation[{m}].items[{j}] predicted null cannot be correct")
                    if not _nonneg_num(r.get("wall_sec")):
                        errs.append(f"evaluation[{m}].items[{j}].wall_sec must be a non-negative number")
        elif ev.get("ok") is False:
            if not _nonempty_str(ev.get("error")):
                errs.append(f"evaluation[{m}].error must be a non-empty string when ok=false")
    sm = doc.get("summary")
    if not isinstance(sm, dict):
        errs.append("summary must be an object")
    else:
        best = sm.get("best_accuracy_model")
        if best is not None and best not in requested:
            errs.append("summary.best_accuracy_model must be null or one of models_requested")
        if not isinstance(sm.get("ranking"), list):
            errs.append("summary.ranking must be a list")
    pv = doc.get("privacy")
    if not isinstance(pv, dict):
        errs.append("privacy must be an object")
    else:
        if pv.get("corpus_files_read") is not False:
            errs.append("privacy.corpus_files_read must be false (read-only, no corpus dependency)")
        if pv.get("raw_corpus_text_included") is not False:
            errs.append("privacy.raw_corpus_text_included must be false")


def _validate_inbox_zip_audit(doc, errs):
    if doc.get("schema") != SCHEMAS["inbox_zip_audit"]:
        errs.append(f"schema must be {SCHEMAS['inbox_zip_audit']!r}")
    if not _nonempty_str(doc.get("host")):
        errs.append("host must be a non-empty string")
    roots = doc.get("roots")
    if not isinstance(roots, dict) or not all(_nonempty_str(roots.get(k)) for k in ("inbox", "corpus", "runs")):
        errs.append("roots must contain non-empty inbox, corpus and runs path strings")
    inbox = doc.get("inbox")
    if not isinstance(inbox, dict):
        errs.append("inbox must be an object")
        inbox = {}
    zips = inbox.get("zips")
    if not isinstance(zips, list):
        errs.append("inbox.zips must be a list")
        zips = []
    if not isinstance(inbox.get("exists"), bool):
        errs.append("inbox.exists must be a boolean")
    if inbox.get("zip_count") != len(zips):
        errs.append("inbox.zip_count must equal len(inbox.zips)")
    if not _nonneg_int(inbox.get("zip_total_bytes")):
        errs.append("inbox.zip_total_bytes must be a non-negative integer")
    elif _is_int(inbox.get("zip_total_bytes")) and inbox["zip_total_bytes"] != sum(
        z.get("bytes", 0) for z in zips if isinstance(z, dict) and _nonneg_int(z.get("bytes"))
    ):
        errs.append("inbox.zip_total_bytes must equal the sum of zip bytes")
    if not _nonneg_num(inbox.get("zip_total_gb")):
        errs.append("inbox.zip_total_gb must be a non-negative number")
    for i, z in enumerate(zips):
        if not isinstance(z, dict):
            errs.append(f"inbox.zips[{i}] must be an object")
            continue
        if not _nonempty_str(z.get("name")):
            errs.append(f"inbox.zips[{i}].name must be a non-empty string")
        if not _nonneg_int(z.get("bytes")):
            errs.append(f"inbox.zips[{i}].bytes must be a non-negative integer")
        status = z.get("status")
        if status not in ("ok", "error"):
            errs.append(f"inbox.zips[{i}].status must be ok or error")
        elif status == "ok":
            for k in ("entries", "file_entries", "dir_entries", "uncompressed_bytes",
                      "crc_duplicate_groups_within_zip", "crc_duplicate_entries_within_zip",
                      "corpus_basename_overlap", "corpus_stem_overlap"):
                if not _nonneg_int(z.get(k)):
                    errs.append(f"inbox.zips[{i}].{k} must be a non-negative integer")
            if _is_int(z.get("entries")) and _is_int(z.get("file_entries")) and _is_int(z.get("dir_entries")):
                if z["entries"] != z["file_entries"] + z["dir_entries"]:
                    errs.append(f"inbox.zips[{i}].entries must equal file_entries + dir_entries")
            if not isinstance(z.get("top_extensions"), list):
                errs.append(f"inbox.zips[{i}].top_extensions must be a list")
        elif status == "error" and not _nonempty_str(z.get("error")):
            errs.append(f"inbox.zips[{i}].error must be a non-empty string when status=error")
    cz = doc.get("cross_zip")
    if not isinstance(cz, dict):
        errs.append("cross_zip must be an object")
    else:
        for k in ("crc_duplicate_groups", "crc_duplicate_entries", "duplicate_signature_groups"):
            if not _nonneg_int(cz.get(k)):
                errs.append(f"cross_zip.{k} must be a non-negative integer")
    cl = doc.get("corpus_listing")
    if not isinstance(cl, dict):
        errs.append("corpus_listing must be an object")
    else:
        if not isinstance(cl.get("exists"), bool):
            errs.append("corpus_listing.exists must be a boolean")
        for k in ("files", "dirs", "bytes"):
            if not _nonneg_int(cl.get(k)):
                errs.append(f"corpus_listing.{k} must be a non-negative integer")
    runs = doc.get("runs")
    if not isinstance(runs, dict):
        errs.append("runs must be an object")
    else:
        if not isinstance(runs.get("exists"), bool):
            errs.append("runs.exists must be a boolean")
        for k in ("total_files", "total_bytes"):
            if not _nonneg_int(runs.get(k)):
                errs.append(f"runs.{k} must be a non-negative integer")
        folders = runs.get("top_level_folders")
        if not isinstance(folders, list):
            errs.append("runs.top_level_folders must be a list")
        else:
            for i, f in enumerate(folders):
                if not isinstance(f, dict) or not _nonempty_str(f.get("name")):
                    errs.append(f"runs.top_level_folders[{i}].name must be a non-empty string")
                elif not (_nonneg_int(f.get("files")) and _nonneg_int(f.get("bytes")) and _nonneg_num(f.get("gb"))):
                    errs.append(f"runs.top_level_folders[{i}] has a bad files/bytes/gb value")
        if not isinstance(runs.get("largest_files"), list):
            errs.append("runs.largest_files must be a list")
    pv = doc.get("privacy")
    if not isinstance(pv, dict):
        errs.append("privacy must be an object")
    else:
        if pv.get("central_directory_only") is not True:
            errs.append("privacy.central_directory_only must be true")
        if pv.get("file_contents_read") is not False:
            errs.append("privacy.file_contents_read must be false")


def _validate_nikl_stats_scan(doc, errs):
    if doc.get("schema") != SCHEMAS["nikl_stats_scan"]:
        errs.append(f"schema must be {SCHEMAS['nikl_stats_scan']!r}")
    if not _nonempty_str(doc.get("host")):
        errs.append("host must be a non-empty string")
    src = doc.get("source")
    if not isinstance(src, dict):
        errs.append("source must be an object")
    else:
        if not _nonempty_str(src.get("root")):
            errs.append("source.root must be a non-empty string")
        if not isinstance(src.get("inventory"), dict):
            errs.append("source.inventory must be an object")
        scanned = src.get("scanned")
        if not isinstance(scanned, dict):
            errs.append("source.scanned must be an object")
        else:
            for k in ("shards_on_disk", "shards_scanned", "bytes_scanned", "lines_total"):
                if not _nonneg_int(scanned.get(k)):
                    errs.append(f"source.scanned.{k} must be a non-negative integer")
            if (_nonneg_int(scanned.get("shards_on_disk")) and _nonneg_int(scanned.get("shards_scanned"))
                    and scanned["shards_scanned"] > scanned["shards_on_disk"]):
                errs.append("source.scanned.shards_scanned must not exceed shards_on_disk")
    totals = doc.get("totals")
    if not isinstance(totals, dict):
        errs.append("totals must be an object")
    else:
        for k in ("paragraphs", "sentences", "tokens", "chars", "unique_documents", "json_errors"):
            if not _nonneg_int(totals.get(k)):
                errs.append(f"totals.{k} must be a non-negative integer")
    for k in ("sentence_length_tokens", "paragraph_length_tokens", "ending_types", "closing_functions",
              "connectives_sentence_initial", "flattening_axes", "by_run"):
        if not isinstance(doc.get(k), dict):
            errs.append(f"{k} must be an object")
    cl = doc.get("cliche")
    if not isinstance(cl, dict):
        errs.append("cliche must be an object")
    else:
        if not _nonneg_int(cl.get("pattern_count")):
            errs.append("cliche.pattern_count must be a non-negative integer")
        if not _nonneg_int(cl.get("hits_total")):
            errs.append("cliche.hits_total must be a non-negative integer")
        if not isinstance(cl.get("top"), list):
            errs.append("cliche.top must be a list")
    pv = doc.get("privacy")
    if not isinstance(pv, dict):
        errs.append("privacy must be an object")
    else:
        if pv.get("raw_text_included") is not False:
            errs.append("privacy.raw_text_included must be false")
        if pv.get("corpus_prose_included") is not False:
            errs.append("privacy.corpus_prose_included must be false")


def _validate_nikl_sqlite_census(doc, errs):
    if doc.get("schema") != SCHEMAS["nikl_sqlite_census"]:
        errs.append(f"schema must be {SCHEMAS['nikl_sqlite_census']!r}")
    if not _nonempty_str(doc.get("host")):
        errs.append("host must be a non-empty string")
    if not isinstance(doc.get("complete"), bool):
        errs.append("complete must be a boolean")
    src = doc.get("source")
    if not isinstance(src, dict):
        errs.append("source must be an object")
    else:
        if not _nonempty_str(src.get("db_path")):
            errs.append("source.db_path must be a non-empty string")
        if not _nonneg_int(src.get("db_bytes")):
            errs.append("source.db_bytes must be a non-negative integer")
        if src.get("file_unchanged") is not True:
            errs.append("source.file_unchanged must be true (the database file must not change)")
    ro = doc.get("read_only")
    if not isinstance(ro, dict):
        errs.append("read_only must be an object")
    else:
        uri = ro.get("uri_params")
        if not (isinstance(uri, str) and uri.startswith("mode=ro")):
            errs.append("read_only.uri_params must start with 'mode=ro'")
        if ro.get("query_only") is not True:
            errs.append("read_only.query_only must be true")
        if ro.get("write_statements") != 0:
            errs.append("read_only.write_statements must be 0")
        if ro.get("attach_used") is not False:
            errs.append("read_only.attach_used must be false")
    totals = doc.get("totals")
    if not isinstance(totals, dict):
        errs.append("totals must be an object")
    else:
        if not _nonneg_int(totals.get("occurrences")):
            errs.append("totals.occurrences must be a non-negative integer")
        for k in ("canonical_documents", "duplicate_occurrences", "paragraphs", "members", "shards"):
            v = totals.get(k)
            if v is not None and not _is_int(v):
                errs.append(f"totals.{k} must be an integer or null")
    for k in ("tables", "features", "privacy", "header"):
        if not isinstance(doc.get(k), dict):
            errs.append(f"{k} must be an object")
    pv = doc.get("privacy")
    if isinstance(pv, dict):
        for k in ("raw_text_included", "corpus_prose_included", "prose_columns_selected"):
            if pv.get(k) is not False:
                errs.append(f"privacy.{k} must be false")


def _validate_nikl_gz_prose_scan(doc, errs):
    if doc.get("schema") != SCHEMAS["nikl_gz_prose_scan"]:
        errs.append(f"schema must be {SCHEMAS['nikl_gz_prose_scan']!r}")
    if not _nonempty_str(doc.get("host")):
        errs.append("host must be a non-empty string")
    if not isinstance(doc.get("complete"), bool):
        errs.append("complete must be a boolean")
    totals = doc.get("totals")
    if not isinstance(totals, dict):
        errs.append("totals must be an object")
        totals = {}
    else:
        for k in ("documents", "sentences", "eojeol", "chars", "json_paragraphs", "csv_sentence_rows",
                  "encoding_errors", "json_errors", "csv_errors", "schema_errors"):
            if not _nonneg_int(totals.get(k)):
                errs.append(f"totals.{k} must be a non-negative integer")
        if doc.get("complete") is True and totals.get("documents") == 0:
            errs.append("complete=true requires totals.documents > 0")
    inputs = doc.get("inputs")
    if not isinstance(inputs, dict):
        errs.append("inputs must be an object")
    else:
        for k in ("files_found", "files_selected", "files_scanned"):
            if not _nonneg_int(inputs.get(k)):
                errs.append(f"inputs.{k} must be a non-negative integer")
        if (_nonneg_int(inputs.get("files_scanned")) and _nonneg_int(inputs.get("files_selected"))
                and inputs["files_scanned"] > inputs["files_selected"]):
            errs.append("inputs.files_scanned must not exceed inputs.files_selected")
    for key in ("sentence_length_chars", "sentence_length_eojeol"):
        sec = doc.get(key)
        if not isinstance(sec, dict):
            errs.append(f"{key} must be an object")
            continue
        if sec.get("n") != totals.get("sentences"):
            errs.append(f"{key}.n must equal totals.sentences")
        for k in ("mean", "sd", "cv"):
            if not _nonneg_num(sec.get(k)):
                errs.append(f"{key}.{k} must be a non-negative number")
        if not isinstance(sec.get("buckets"), list):
            errs.append(f"{key}.buckets must be a list")
    se = doc.get("sentence_endings")
    if not isinstance(se, dict):
        errs.append("sentence_endings must be an object")
    else:
        for k in ("definitions", "counts", "share"):
            if not isinstance(se.get(k), dict):
                errs.append(f"sentence_endings.{k} must be an object")
        counts, share = se.get("counts"), se.get("share")
        if isinstance(counts, dict) and _nonneg_int(totals.get("sentences")):
            if any(not _nonneg_int(v) for v in counts.values()):
                errs.append("sentence_endings.counts values must be non-negative integers")
            elif sum(counts.values()) != totals["sentences"]:
                errs.append("sentence_endings.counts must sum to totals.sentences")
        if isinstance(share, dict):
            for k, v in share.items():
                if not _unit(v):
                    errs.append(f"sentence_endings.share.{k} must be within 0..1")
    fa = doc.get("flattening_axes")
    if not isinstance(fa, dict):
        errs.append("flattening_axes must be an object")
    else:
        for k in ("short_sentence_share_le8_eojeol", "short_sentence_share_le16_eojeol"):
            if not _unit(fa.get(k)):
                errs.append(f"flattening_axes.{k} must be within 0..1")
        for k in ("sentence_length_cv_chars", "sentence_length_cv_eojeol"):
            sec = fa.get(k)
            if not isinstance(sec, dict) or not _nonneg_num(sec.get("cv")):
                errs.append(f"flattening_axes.{k}.cv must be a non-negative number")
    archives = doc.get("archives")
    if not isinstance(archives, list) or not archives:
        errs.append("archives must be a non-empty list")
    else:
        for i, a in enumerate(archives):
            if not isinstance(a, dict) or not _nonempty_str(a.get("name")):
                errs.append(f"archives[{i}].name must be a non-empty string")
            elif not (_nonneg_int(a.get("documents")) and _nonneg_int(a.get("sentences"))):
                errs.append(f"archives[{i}].documents and sentences must be non-negative integers")
    ro = doc.get("read_only")
    if not isinstance(ro, dict):
        errs.append("read_only must be an object")
    else:
        if ro.get("writes_to_inbox") != 0:
            errs.append("read_only.writes_to_inbox must be 0")
        if ro.get("extracted_files") != 0:
            errs.append("read_only.extracted_files must be 0")
        if ro.get("inputs_unchanged") is not True:
            errs.append("read_only.inputs_unchanged must be true")
    pv = doc.get("privacy")
    if not isinstance(pv, dict):
        errs.append("privacy must be an object")
    else:
        for k in ("raw_text_included", "corpus_prose_included", "samples_included"):
            if pv.get(k) is not False:
                errs.append(f"privacy.{k} must be false")


VALIDATORS = {
    "server_receipt": _validate_server_receipt,
    "ollama_bench": _validate_ollama_bench,
    "ollama_slop_eval": _validate_slop_eval,
    "inbox_zip_audit": _validate_inbox_zip_audit,
    "nikl_stats_scan": _validate_nikl_stats_scan,
    "nikl_sqlite_census": _validate_nikl_sqlite_census,
    "nikl_gz_prose_scan": _validate_nikl_gz_prose_scan,
}


def validate_document(kind: str, doc, filename: str | None = None):
    """Return a list of validation error strings (empty list = valid)."""
    if kind not in VALIDATORS:
        return [f"unknown receipt kind: {kind!r}"]
    errs = _check_common(kind, doc, filename)
    if not isinstance(doc, dict):
        return errs
    VALIDATORS[kind](doc, errs)
    return errs


def _reject_constant(token):
    raise ValueError(f"non-finite JSON number: {token}")


def load_receipt(path, max_bytes: int = MAX_BYTES):
    """Load a receipt JSON (filename prefix selects the validator). Returns (kind, doc, errors)."""
    p = Path(path)
    kind = classify_filename(p.name)
    if kind is None:
        return None, None, [f"unrecognized receipt file name: {p.name}"]
    try:
        size = p.stat().st_size
    except OSError as e:
        return kind, None, [f"cannot stat file: {e}"]
    if size > max_bytes:
        return kind, None, [f"file is {size} bytes, exceeds the {max_bytes}-byte receipt limit"]
    try:
        # Windows PowerShell 5.1 Set-Content -Encoding UTF8 writes a BOM; accept it.
        text = p.read_bytes().decode("utf-8-sig")
    except (OSError, UnicodeDecodeError) as e:
        return kind, None, [f"cannot read UTF-8: {e}"]
    try:
        doc = json.loads(text, parse_constant=_reject_constant)
    except ValueError as e:
        return kind, None, [f"invalid JSON: {e}"]
    return kind, doc, validate_document(kind, doc, filename=p.name)


def validate_file(path, max_bytes: int = MAX_BYTES):
    kind, _doc, errs = load_receipt(path, max_bytes=max_bytes)
    return {"path": str(path), "kind": kind, "ok": not errs, "errors": errs}


def _collect_paths(raw_paths):
    out = []
    for raw in raw_paths:
        p = Path(raw)
        if p.is_dir():
            out.extend(sorted(x for x in p.glob("*.json") if classify_filename(x.name)))
        else:
            out.append(p)
    return out


def main(argv=None):
    parser = argparse.ArgumentParser(description="Validate KSGT server receipt JSON files")
    parser.add_argument("paths", nargs="+", help="receipt JSON files or directories")
    parser.add_argument("--json", action="store_true", help="print a JSON summary")
    parser.add_argument("--max-bytes", type=int, default=MAX_BYTES)
    args = parser.parse_args(argv)

    files = _collect_paths(args.paths)
    if not files:
        print("no receipt JSON files found", file=sys.stderr)
        return 2
    results = [validate_file(f, max_bytes=args.max_bytes) for f in files]
    all_ok = all(r["ok"] for r in results)
    if args.json:
        print(json.dumps({"ok": all_ok, "checked": len(results), "results": results}, ensure_ascii=False))
    else:
        for r in results:
            if r["ok"]:
                print(f"OK   {r['path']} [{r['kind']}]")
            else:
                print(f"FAIL {r['path']} [{r['kind']}] -> " + "; ".join(r["errors"]))
        print(f"summary: checked={len(results)} ok={sum(1 for r in results if r['ok'])} fail={sum(1 for r in results if not r['ok'])}")
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
