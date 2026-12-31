#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Unit tests for tools/validate_server_receipt.py (stdlib unittest only)."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parents[1] / "tools"
sys.path.insert(0, str(TOOLS))
import validate_server_receipt as vsr  # noqa: E402

TS = "20261230T103028Z"
ISO = "2026-12-30T10:30:28Z"


def server_receipt():
    return {
        "schema": "server-receipt/v3",
        "generated_at": TS,
        "host_spec": {
            "hostname": "BOOK-DCFR8U3IME",
            "user_profile": "C:\\Users\\<user>",
            "cpu": "Intel(R) Core(TM) Ultra 5 125H",
            "logical_cores": 18,
            "ram_total_gb": 15.59,
            "ram_free_gb": 7.98,
            "c_free_gb": 117.86,
        },
        "inventory": {"status": "ok", "output_file": "receipts\\KSGT_LIGHT_INVENTORY_x.txt", "line_count": 29},
        "dir_map": {"status": "ok", "output_file": "receipts\\SERVER_DIR_MAP_x.txt", "line_count": 372},
        "ollama_suite": {
            "installed": True,
            "version": "ollama version is 0.40.26",
            "env_guards": {"OLLAMA_NUM_PARALLEL": "1", "OLLAMA_MAX_LOADED_MODELS": "1", "OLLAMA_CONTEXT_LENGTH": "8192"},
            "env_guard_ok": True,
            "installed_models": ["qwen3.5:4b", "qwen3.5:9b", "gemma4:12b"],
            "target_status": {"qwen3.5:4b": True, "qwen3.5:9b": True, "gemma4:12b": True, "exaone3.5:7.8b": False},
            "missing_pull_cmds": ["ollama pull exaone3.5:7.8b"],
        },
        "queue_jobs": [],
    }


def ollama_bench():
    return {
        "ts": TS,
        "host": "BOOK-DCFR8U3IME",
        "user_profile": "C:\\Users\\<user>",
        "ollama_env": {"num_parallel": "1", "ctx": "8192", "max_loaded": "1"},
        "models": [
            {"model": "qwen3.5:4b", "ok": True, "eval_count": 180, "tok_per_sec": 9.06, "sample": ""},
            {"model": "qwen3.5:9b", "ok": True, "eval_count": 180, "tok_per_sec": 3.6, "sample": "x" * 100},
            {"model": "gemma4:12b", "ok": False, "error": "timeout"},
        ],
        "r6_repo": {"branch": "personal-server-corpus-sprint-20261011", "head": "51067a7ad321c222c2e1accbda909f6e50c03289", "dirty": 0},
    }


def slop_eval():
    items = []
    expected_rows = []
    for i in range(12):
        label = "SLOP" if i < 6 else "HUMAN"
        items.append({"id": f"item_{i + 1:02d}", "label": label, "text": f"한국어 테스트 문장 {i + 1}."})
        expected_rows.append(
            {
                "order": i,
                "item_id": f"item_{i + 1:02d}",
                "expected": label,
                "predicted": label,
                "correct": True,
                "confidence": 0.9,
                "parse_ok": True,
                "parse_method": "json",
                "fallback_used": None,
                "eval_count": 20,
                "tok_per_sec": 10.0,
                "wall_sec": 2.0,
                "reason": "mock",
                "error": None,
            }
        )

    def model_eval():
        return {
            "ok": True,
            "installed": True,
            "error": None,
            "metrics": {
                "n_items": 12,
                "n_parsed": 12,
                "parse_reliability": 1.0,
                "n_correct": 12,
                "accuracy": 1.0,
                "n_slop": 6,
                "slop_recall": 1.0,
                "n_human": 6,
                "human_specificity": 1.0,
                "false_positive_rate": 0.0,
                "false_negative_rate": 0.0,
                "n_errors": 0,
                "n_fallback_thinking": 0,
                "mean_wall_sec": 2.0,
                "median_wall_sec": 2.0,
                "total_wall_sec": 24.0,
                "mean_tok_per_sec": 10.0,
                "median_tok_per_sec": 10.0,
            },
            "items": [dict(r) for r in expected_rows],
        }

    return {
        "schema": "ksgt.ollama-slop-eval/v1",
        "generated_at": TS,
        "host": "BOOK-DCFR8U3IME",
        "ollama": {
            "base_url": "http://127.0.0.1:11434",
            "reachable": True,
            "installed_models": ["qwen3.5:4b", "qwen3.5:9b"],
            "env_guards": {"OLLAMA_NUM_PARALLEL": "1", "OLLAMA_MAX_LOADED_MODELS": "1", "OLLAMA_CONTEXT_LENGTH": "8192"},
            "request": {"num_ctx": 8192, "num_predict": 256, "temperature": 0.0, "think": False, "format": "json", "call_timeout_s": 90},
        },
        "models_requested": ["qwen3.5:4b", "qwen3.5:9b"],
        "models_excluded": [{"model": "gemma4:12b", "reason": "180s timeout on 16GB RAM"}],
        "dataset": {"name": "x", "n_items": 12, "n_slop": 6, "n_human": 6, "blind_order_seed": 1, "bundled_items": items},
        "evaluation": {"qwen3.5:4b": model_eval(), "qwen3.5:9b": model_eval()},
        "summary": {"best_accuracy_model": "qwen3.5:4b", "ranking": [{"model": "qwen3.5:4b", "accuracy": 1.0}]},
        "privacy": {"corpus_files_read": False, "raw_corpus_text_included": False, "pii_included": False},
        "notes": ["x"],
    }


def inbox_zip_audit():
    z = {
        "name": "NIKL_WRITTEN_v1.2_JSON.zip",
        "relpath": "C:\\KSGT_SERVER\\10_INBOX\\nikl_legacy_14zip\\NIKL_WRITTEN_v1.2_JSON.zip",
        "bytes": 1_000_000,
        "status": "ok",
        "entries": 10,
        "dir_entries": 2,
        "file_entries": 8,
        "uncompressed_bytes": 3_000_000,
        "compression_ratio": 3.0,
        "top_extensions": [{"ext": ".json", "entries": 8}],
        "crc_duplicate_entries_within_zip": 0,
        "crc_duplicate_groups_within_zip": 0,
        "corpus_basename_overlap": 1,
        "corpus_stem_overlap": 2,
        "overlap_sample": ["x.json"],
        "content_signature_sha1": "a" * 40,
    }
    return {
        "schema": "ksgt.inbox.zip-audit/v1",
        "generated_at": TS,
        "host": "BOOK-DCFR8U3IME",
        "roots": {"inbox": "C:\\KSGT_SERVER\\10_INBOX", "corpus": "C:\\KSGT_SERVER\\40_CORPUS", "runs": "C:\\KSGT_SERVER\\70_RUNS"},
        "inbox": {"exists": True, "zip_count": 1, "zip_total_bytes": 1_000_000, "zip_total_gb": 0.001, "other_files_in_inbox_root": 0, "zips": [z]},
        "cross_zip": {"crc_duplicate_groups": 0, "crc_duplicate_entries": 0, "duplicate_signature_groups": 0, "duplicate_signature_groups_detail": [], "crc_duplicate_sample": []},
        "corpus_listing": {"exists": True, "files": 35706, "dirs": 10, "bytes": 1, "basename_set_size": 3, "stem_set_size": 3, "zip_entry_basename_overlap_total": 1, "zip_entry_stem_overlap_total": 2},
        "runs": {
            "root": "C:\\KSGT_SERVER\\70_RUNS",
            "exists": True,
            "total_files": 1572,
            "total_bytes": 4_000_000,
            "folder_count": 2,
            "top_level_folders": [{"name": "corpus_ingest", "files": 100, "bytes": 4_000_000, "gb": 0.004, "oldest_utc": "2026-10-11T00:00:00Z", "newest_utc": "2026-10-11T01:00:00Z"}],
            "largest_files": [{"relpath": "corpus_ingest/a.bin", "bytes": 1000, "mtime_utc": "2026-10-11T00:00:00Z"}],
            "oldest_folder_by_newest_mtime": "corpus_ingest",
            "newest_folder_by_newest_mtime": "corpus_ingest",
        },
        "privacy": {"file_contents_read": False, "central_directory_only": True, "raw_text_included": False, "filenames_only": True},
        "notes": ["x"],
    }


def nikl_stats_scan():
    return {
        "schema": "ksgt.nikl.stats-scan.v1",
        "generated_at_utc": ISO,
        "generated_at_kst": "2026-12-30T19:30:28+09:00",
        "host": "BOOK-DCFR8U3IME",
        "python": "3.14.5",
        "script_sha256": None,
        "elapsed_sec": 1.0,
        "source": {
            "root": "C:\\KSGT_SERVER\\40_CORPUS",
            "inventory": {"files_total": 35706},
            "scanned": {"subdir": "paragraphs", "shards_on_disk": 32001, "shards_scanned": 4, "bytes_scanned": 1, "limited_by_max_shards": False, "lines_total": 80},
        },
        "totals": {"paragraphs": 80, "sentences": 400, "tokens": 1260, "chars": 3000, "unique_documents": 4, "json_errors": 0, "empty_form": 0, "paragraphs_without_sentence": 0},
        "sentence_length_tokens": {"cv": 0.5},
        "paragraph_length_tokens": {"cv": 0.4},
        "ending_types": {"counts": {}},
        "closing_functions": {"counts": {}},
        "connectives_sentence_initial": {"counts": {}},
        "cliche": {"pattern_count": 31, "hits_total": 0, "top": []},
        "flattening_axes": {},
        "by_run": {},
        "privacy": {"raw_text_included": False, "corpus_prose_included": False, "contains_credentials": False, "pii_scrubbed": True},
        "notes": ["x"],
    }


def nikl_sqlite_census():
    return {
        "schema": "ksgt.nikl.sqlite-census.v1",
        "generated_at_utc": ISO,
        "generated_at_kst": "2026-12-30T19:30:28+09:00",
        "host": "BOOK-DCFR8U3IME",
        "python": "3.14.5",
        "sqlite_version": "3.46.1",
        "script_sha256": "a" * 64,
        "elapsed_sec": 1.0,
        "complete": True,
        "skipped_sections": [],
        "source": {
            "db_path": "C:\\KSGT_SERVER\\70_RUNS\\corpus_sprint_20261011_main\\corpus.sqlite",
            "db_bytes": 19_316_224_000,
            "db_mtime_ns": 1,
            "file_unchanged": True,
            "sidecar": {"wal_exists": False, "shm_exists": False},
        },
        "read_only": {"uri_params": "mode=ro", "query_only": True, "write_statements": 0, "attach_used": False},
        "tables": {"occurrences": 3},
        "totals": {"occurrences": 3, "canonical_documents": 2, "duplicate_occurrences": 1,
                   "paragraphs": 10, "members": 2, "shards": 3},
        "header": {"page_size": 4096},
        "by_year": {"2020": 2},
        "by_format": {"json": 2},
        "shards_by_kind": {},
        "members_by_format": {},
        "features": {"status": "ok"},
        "privacy": {"raw_text_included": False, "corpus_prose_included": False,
                    "prose_columns_selected": False, "identity_hashes_exported": False},
        "notes": ["x"],
    }


def nikl_gz_prose_scan():
    return {
        "schema": "ksgt.nikl.gz-prose-scan.v1",
        "generated_at_utc": ISO,
        "host": "BOOK-DCFR8U3IME",
        "complete": True,
        "inputs": {"files_found": 1, "files_selected": 1, "files_scanned": 1, "files_not_scanned": []},
        "totals": {"documents": 4, "sentences": 10, "eojeol": 50, "chars": 300, "json_paragraphs": 8,
                   "csv_sentence_rows": 0, "empty_forms": 0, "encoding_errors": 0, "json_errors": 0,
                   "csv_errors": 0, "schema_errors": 0},
        "sentence_length_chars": {"n": 10, "mean": 30.0, "sd": 10.0, "cv": 0.3333, "buckets": []},
        "sentence_length_eojeol": {"n": 10, "mean": 5.0, "sd": 2.0, "cv": 0.4, "buckets": []},
        "sentence_endings": {"definitions": {"DA": "-다"}, "counts": {"DA": 10}, "share": {"DA": 1.0}},
        "flattening_axes": {"sentence_length_cv_chars": {"cv": 0.3333},
                            "sentence_length_cv_eojeol": {"cv": 0.4},
                            "short_sentence_share_le8_eojeol": 0.6,
                            "short_sentence_share_le16_eojeol": 1.0},
        "archives": [{"name": "NIKL_WRITTEN_v1.2_JSON.zip", "documents": 4, "sentences": 10}],
        "read_only": {"mode": "rb", "writes_to_inbox": 0, "extracted_files": 0, "renames": 0, "deletes": 0,
                      "inputs_unchanged": True},
        "privacy": {"raw_text_included": False, "corpus_prose_included": False, "samples_included": False},
    }


MAKERS = {
    "SERVER_RECEIPT_": ("server_receipt", server_receipt),
    "KSGT_OLLAMA_BENCH_": ("ollama_bench", ollama_bench),
    "KSGT_OLLAMA_SLOP_EVAL_": ("ollama_slop_eval", slop_eval),
    "KSGT_INBOX_ZIP_AUDIT_": ("inbox_zip_audit", inbox_zip_audit),
    "KSGT_NIKL_STATS_SCAN_": ("nikl_stats_scan", nikl_stats_scan),
    "KSGT_NIKL_SQLITE_CENSUS_": ("nikl_sqlite_census", nikl_sqlite_census),
    "KSGT_NIKL_GZ_PROSE_SCAN_": ("nikl_gz_prose_scan", nikl_gz_prose_scan),
}


class ValidSamplesTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def _write(self, prefix, doc, ts=TS):
        p = self.dir / f"{prefix}{ts}.json"
        p.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
        return p

    def test_all_families_validate(self):
        for prefix, (kind, maker) in MAKERS.items():
            with self.subTest(kind=kind):
                p = self._write(prefix, maker())
                res = vsr.validate_file(p)
                self.assertTrue(res["ok"], res["errors"])
                self.assertEqual(res["kind"], kind)

    def test_classify_filename(self):
        self.assertEqual(vsr.classify_filename("SERVER_RECEIPT_20261230T103028Z.json"), "server_receipt")
        self.assertIsNone(vsr.classify_filename("random.json"))
        self.assertIsNone(vsr.classify_filename("SERVER_RECEIPT_x.txt"))

    def test_utf8_bom_accepted(self):
        # Windows PowerShell 5.1 Set-Content -Encoding UTF8 writes a BOM.
        for prefix, (_, maker) in MAKERS.items():
            p = self.dir / f"{prefix}{TS}.json"
            p.write_bytes(b"\xef\xbb\xbf" + json.dumps(maker(), ensure_ascii=False).encode("utf-8"))
            res = vsr.validate_file(p)
            self.assertTrue(res["ok"], f"{prefix}: {res['errors']}")

    def test_cli_json_summary_exit_zero(self):
        for prefix, (_, maker) in MAKERS.items():
            self._write(prefix, maker())
        rc = vsr.main(["--json", str(self.dir)])
        self.assertEqual(rc, 0)

    def test_validate_document_matches_file(self):
        doc = slop_eval()
        self.assertEqual(vsr.validate_document("ollama_slop_eval", doc, filename=f"KSGT_OLLAMA_SLOP_EVAL_{TS}.json"), [])

    def test_real_drive_receipt_shape(self):
        # Minimal shape of the real 20261230T103028Z server receipt (BOM, Windows paths).
        doc = server_receipt()
        doc["host_spec"]["user_profile"] = "C:\\Users\\<redacted>"
        doc["inventory"]["output_file"] = "C:\\Users\\<redacted>\\Desktop\\INPUT\\receipts\\KSGT_LIGHT_INVENTORY_20261230T103028Z.txt"
        doc["ollama_suite"]["installed_models"] = [
            "gemma4:12b    6114515d63c1    8.0 GB    2 hours ago    ",
            "qwen3.5:9b    56671c2ab938    6.6 GB    2 hours ago    ",
        ]
        p = self.dir / f"SERVER_RECEIPT_{TS}.json"
        p.write_bytes(b"\xef\xbb\xbf" + json.dumps(doc, ensure_ascii=False).encode("utf-8"))
        res = vsr.validate_file(p)
        self.assertTrue(res["ok"], res["errors"])


class InvalidSamplesTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def _check(self, kind, doc, needle, prefix="X"):
        errs = vsr.validate_document(kind, doc, filename=f"{prefix}_{TS}.json")
        self.assertTrue(any(needle in e for e in errs), f"expected {needle!r} in {errs}")

    def test_filename_timestamp_mismatch(self):
        doc = slop_eval()
        errs = vsr.validate_document("ollama_slop_eval", doc, filename="KSGT_OLLAMA_SLOP_EVAL_20260101T000000Z.json")
        self.assertTrue(any("filename timestamp" in e for e in errs), errs)

    def test_server_receipt_wrong_schema(self):
        doc = server_receipt()
        doc["schema"] = "server-receipt/v2"
        self._check("server_receipt", doc, "schema must be")

    def test_server_receipt_bad_host_spec(self):
        doc = server_receipt()
        doc["host_spec"]["logical_cores"] = 0
        self._check("server_receipt", doc, "logical_cores")

    def test_ollama_bench_ok_without_tok_per_sec(self):
        doc = ollama_bench()
        del doc["models"][0]["tok_per_sec"]
        self._check("ollama_bench", doc, "tok_per_sec")

    def test_slop_eval_rejects_gemma_in_requested(self):
        doc = slop_eval()
        doc["models_requested"].append("gemma4:12b")
        self._check("ollama_slop_eval", doc, "gemma4:12b must never be benchmarked")

    def test_slop_eval_accuracy_out_of_range(self):
        doc = slop_eval()
        doc["evaluation"]["qwen3.5:4b"]["metrics"]["accuracy"] = 1.2
        self._check("ollama_slop_eval", doc, "accuracy must be within 0..1")

    def test_slop_eval_parse_ok_requires_prediction(self):
        doc = slop_eval()
        doc["evaluation"]["qwen3.5:4b"]["items"][0]["predicted"] = None
        self._check("ollama_slop_eval", doc, "parse_ok=true requires a predicted label")

    def test_slop_eval_item_count_mismatch(self):
        doc = slop_eval()
        doc["evaluation"]["qwen3.5:9b"]["items"].pop()
        self._check("ollama_slop_eval", doc, "items length must equal dataset.n_items")

    def test_inbox_zip_count_mismatch(self):
        doc = inbox_zip_audit()
        doc["inbox"]["zip_count"] = 3
        self._check("inbox_zip_audit", doc, "zip_count must equal")

    def test_inbox_zip_entries_mismatch(self):
        doc = inbox_zip_audit()
        doc["inbox"]["zips"][0]["entries"] = 99
        self._check("inbox_zip_audit", doc, "entries must equal file_entries + dir_entries")

    def test_inbox_privacy_must_be_central_directory_only(self):
        doc = inbox_zip_audit()
        doc["privacy"]["central_directory_only"] = False
        self._check("inbox_zip_audit", doc, "central_directory_only must be true")

    def test_real_nikl_gz_prose_scan_receipt_validates(self):
        receipts = Path(__file__).resolve().parents[1] / "data" / "baselines" / "receipts"
        for name in ("KSGT_NIKL_GZ_PROSE_SCAN_20261231T030805Z.json",
                     "KSGT_NIKL_SQLITE_CENSUS_20261231T025322Z.json"):
            with self.subTest(name=name):
                res = vsr.validate_file(receipts / name)
                self.assertTrue(res["ok"], res["errors"])

    def test_nikl_stats_scan_requires_privacy_false(self):
        doc = nikl_stats_scan()
        doc["privacy"]["raw_text_included"] = True
        self._check("nikl_stats_scan", doc, "raw_text_included must be false")

    def test_nikl_stats_scan_shards_scanned_le_on_disk(self):
        doc = nikl_stats_scan()
        doc["source"]["scanned"]["shards_scanned"] = 40000
        self._check("nikl_stats_scan", doc, "shards_scanned must not exceed")

    def test_nikl_sqlite_census_requires_file_unchanged(self):
        doc = nikl_sqlite_census()
        doc["source"]["file_unchanged"] = False
        self._check("nikl_sqlite_census", doc, "file_unchanged must be true")

    def test_nikl_sqlite_census_requires_mode_ro(self):
        doc = nikl_sqlite_census()
        doc["read_only"]["uri_params"] = "mode=rw"
        self._check("nikl_sqlite_census", doc, "must start with 'mode=ro'")

    def test_nikl_gz_prose_scan_complete_requires_documents(self):
        doc = nikl_gz_prose_scan()
        doc["totals"]["documents"] = 0
        self._check("nikl_gz_prose_scan", doc, "complete=true requires totals.documents > 0")

    def test_nikl_gz_prose_scan_ending_counts_must_sum(self):
        doc = nikl_gz_prose_scan()
        doc["sentence_endings"]["counts"]["DA"] = 9
        self._check("nikl_gz_prose_scan", doc, "counts must sum to totals.sentences")

    def test_nikl_gz_prose_scan_length_n_matches_sentences(self):
        doc = nikl_gz_prose_scan()
        doc["sentence_length_eojeol"]["n"] = 11
        self._check("nikl_gz_prose_scan", doc, ".n must equal totals.sentences")

    def test_nikl_gz_prose_scan_requires_read_only_zero_writes(self):
        doc = nikl_gz_prose_scan()
        doc["read_only"]["writes_to_inbox"] = 1
        self._check("nikl_gz_prose_scan", doc, "writes_to_inbox must be 0")
        doc = nikl_gz_prose_scan()
        doc["read_only"]["inputs_unchanged"] = False
        self._check("nikl_gz_prose_scan", doc, "inputs_unchanged must be true")

    def test_nikl_gz_prose_scan_requires_privacy_false(self):
        doc = nikl_gz_prose_scan()
        doc["privacy"]["corpus_prose_included"] = True
        self._check("nikl_gz_prose_scan", doc, "corpus_prose_included must be false")

    def test_nikl_gz_prose_scan_files_scanned_le_selected(self):
        doc = nikl_gz_prose_scan()
        doc["inputs"]["files_scanned"] = 2
        self._check("nikl_gz_prose_scan", doc, "files_scanned must not exceed")

    def test_nikl_gz_prose_scan_requires_archives(self):
        doc = nikl_gz_prose_scan()
        doc["archives"] = []
        self._check("nikl_gz_prose_scan", doc, "archives must be a non-empty list")

    def test_nan_rejected_by_loader(self):
        p = self.dir / f"KSGT_OLLAMA_BENCH_{TS}.json"
        p.write_text('{"ts":"%s","host":"h","ollama_env":{},"models":[{"model":"m","ok":true,"tok_per_sec":NaN}],"r6_repo":null}' % TS, encoding="utf-8")
        res = vsr.validate_file(p)
        self.assertFalse(res["ok"])
        self.assertTrue(any("non-finite" in e or "invalid JSON" in e for e in res["errors"]), res["errors"])

    def test_oversized_file_rejected(self):
        p = self.dir / f"KSGT_OLLAMA_BENCH_{TS}.json"
        p.write_text(json.dumps(ollama_bench()), encoding="utf-8")
        res = vsr.validate_file(p, max_bytes=10)
        self.assertFalse(res["ok"])
        self.assertTrue(any("exceeds" in e for e in res["errors"]), res["errors"])

    def test_unknown_filename_rejected(self):
        p = self.dir / "mystery.json"
        p.write_text("{}", encoding="utf-8")
        res = vsr.validate_file(p)
        self.assertFalse(res["ok"])
        self.assertTrue(any("unrecognized" in e for e in res["errors"]), res["errors"])

    def test_cli_returns_one_on_failure(self):
        doc = slop_eval()
        doc["models_requested"].append("gemma4:12b")
        p = self.dir / f"KSGT_OLLAMA_SLOP_EVAL_{TS}.json"
        p.write_text(json.dumps(doc), encoding="utf-8")
        rc = vsr.main(["--json", str(p)])
        self.assertEqual(rc, 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
