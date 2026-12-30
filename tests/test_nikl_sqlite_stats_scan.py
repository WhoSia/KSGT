#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Unit tests for tools/nikl_sqlite_stats_scan.py (stdlib unittest only).

Every fixture database here is synthetic: rows are invented to exercise the
scanner and are never presented as NIKL corpus counts.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parents[1] / "tools"
sys.path.insert(0, str(TOOLS))
import nikl_sqlite_stats_scan as scan  # noqa: E402
import validate_server_receipt as vsr  # noqa: E402

FULL_DDL = """
CREATE TABLE members(key TEXT PRIMARY KEY, archive TEXT, name TEXT, format TEXT, bytes INTEGER,
                     declared INTEGER, complete INTEGER, documents INTEGER, sha256 TEXT);
CREATE TABLE occurrences(member TEXT, ordinal INTEGER, doc_id TEXT, file_id TEXT, strict TEXT,
                         flat TEXT, year TEXT, format TEXT, feature TEXT, metadata TEXT,
                         PRIMARY KEY(member, ordinal));
CREATE TABLE shards(member TEXT, kind TEXT, path TEXT, bytes INTEGER, sha256 TEXT,
                    PRIMARY KEY(member, kind));
CREATE TABLE canonical(strict TEXT PRIMARY KEY, first_member TEXT, ordinal INTEGER, paragraphs INTEGER);
"""


def feature(units, characters, html_units, geujung, geu, geunyeo, sentences, yo, da):
    return json.dumps({"units": units, "characters": characters, "html_units": html_units,
                       "geujung": geujung, "geu": geu, "geunyeo": geunyeo,
                       "orthographic_sentences": sentences, "ending_yo": yo, "ending_da": da})


def make_full_db(path: Path, wal: bool = False) -> None:
    """Synthetic three-occurrence database with the pipeline.py schema."""
    con = sqlite3.connect(path)
    if wal:
        con.execute("PRAGMA journal_mode=WAL")
    con.executescript(FULL_DDL)
    con.executemany("INSERT INTO members(key, archive, name, format, bytes) VALUES (?,?,?,?,?)",
                    [("m1", "A.zip", "A_2020_JSON.zip", "json", 1000), ("m2", "B.zip", "B_2021_CSV.zip", "csv", 500)])
    feats = [feature(2, 100, 0, 1, 5, 0, 4, 2, 1),
             feature(3, 200, 1, 0, 5, 0, 5, 2, 2),
             feature(4, 300, 0, 2, 5, 0, 6, 2, 3)]
    con.executemany(
        "INSERT INTO occurrences(member, ordinal, doc_id, file_id, strict, flat, year, format, feature, metadata)"
        " VALUES (?,?,?,?,?,?,?,?,?,?)",
        [("m1", 1, "docA", "f1", "s1", "h1", "2020", "json", feats[0], "{}"),
         ("m1", 2, "docB", "f2", "s2", "h2", "2021", "csv", feats[1], "{}"),
         ("m2", 1, "docA", "f1", "s1", "h1", "2020", "json", feats[2], "{}")])
    con.executemany("INSERT INTO canonical(strict, first_member, ordinal, paragraphs) VALUES (?,?,?,?)",
                    [("s1", "m1", 1, 4), ("s2", "m2", 1, 6)])
    con.executemany("INSERT INTO shards(member, kind, path, bytes) VALUES (?,?,?,?)",
                    [("m1", "paragraphs", "p1", 100), ("m1", "documents", "d1", 50), ("m2", "paragraphs", "p2", 70)])
    con.commit()
    con.close()


def make_minimal_db(path: Path) -> None:
    """Synthetic occurrences table without feature/year/paragraphs columns."""
    con = sqlite3.connect(path)
    con.executescript("CREATE TABLE occurrences(member TEXT, ordinal INTEGER);"
                      "INSERT INTO occurrences VALUES ('m',1),('m',2);")
    con.commit()
    con.close()


def only(path: Path, prefix: str):
    return sorted(p for p in path.glob(prefix + "*.json"))


class CensusTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.out = self.dir / "receipts"
        self.out.mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def _run(self, db, *extra):
        rc = scan.main(["--db", str(db), "--out", str(self.out), "--host", "SYNTHETIC_HOST", *extra])
        return rc

    def test_full_synthetic_db_census(self):
        db = self.dir / "corpus.sqlite"
        make_full_db(db, wal=True)
        self.assertEqual(self._run(db), 0)
        files = only(self.out, "KSGT_NIKL_SQLITE_CENSUS_")
        self.assertEqual(len(files), 1)
        doc = json.loads(files[0].read_text(encoding="utf-8"))
        stamp = doc["generated_at_utc"].replace("-", "").replace(":", "")
        self.assertEqual(files[0].name, f"KSGT_NIKL_SQLITE_CENSUS_{stamp}.json")
        self.assertEqual(doc["schema"], "ksgt.nikl.sqlite-census.v1")
        self.assertEqual(doc["host"], "SYNTHETIC_HOST")
        self.assertTrue(doc["complete"])
        self.assertEqual(doc["totals"], {"occurrences": 3, "canonical_documents": 2, "duplicate_occurrences": 1,
                                         "paragraphs": 10, "members": 2, "shards": 3})
        self.assertEqual(doc["by_year"], {"2020": 2, "2021": 1})
        self.assertEqual(doc["by_format"], {"json": 2, "csv": 1})
        self.assertEqual(doc["shards_by_kind"]["paragraphs"], {"shards": 2, "bytes": 170})
        self.assertEqual(doc["members_by_format"]["json"], {"members": 1, "bytes": 1000})
        self.assertEqual(doc["tables"]["occurrences"], 3)

    def test_feature_sums_and_ratios(self):
        db = self.dir / "corpus.sqlite"
        make_full_db(db)
        self.assertEqual(self._run(db), 0)
        doc = json.loads(only(self.out, "KSGT_NIKL_SQLITE_CENSUS_")[0].read_text(encoding="utf-8"))
        feats = doc["features"]
        self.assertEqual(feats["status"], "ok")
        self.assertEqual(feats["rows_with_valid_feature_json"], 3)
        self.assertEqual(feats["sums"], {"units": 9, "characters": 600, "html_units": 1, "geujung": 3, "geu": 15,
                                         "geunyeo": 0, "orthographic_sentences": 15, "ending_yo": 6, "ending_da": 6})
        ratios = feats["ratios"]
        self.assertEqual(ratios["characters_per_unit"], 66.666667)
        self.assertEqual(ratios["orthographic_sentences_per_unit"], 1.666667)
        self.assertEqual(ratios["html_unit_share"], 0.111111)
        self.assertEqual(ratios["ending_yo_share_of_sentences"], 0.4)
        self.assertEqual(ratios["ending_da_share_of_sentences"], 0.4)
        self.assertEqual(ratios["geujung_per_million_chars"], 5000.0)
        self.assertEqual(ratios["geu_per_million_chars"], 25000.0)
        self.assertEqual(ratios["geunyeo_per_million_chars"], 0.0)

    def test_database_bytes_unchanged_and_read_only_marked(self):
        db = self.dir / "corpus.sqlite"
        make_full_db(db)
        before = hashlib.sha256(db.read_bytes()).hexdigest()
        self.assertEqual(self._run(db), 0)
        after = hashlib.sha256(db.read_bytes()).hexdigest()
        self.assertEqual(before, after)
        doc = json.loads(only(self.out, "KSGT_NIKL_SQLITE_CENSUS_")[0].read_text(encoding="utf-8"))
        self.assertTrue(doc["source"]["file_unchanged"])
        self.assertEqual(doc["source"]["db_bytes"], db.stat().st_size)
        self.assertEqual(doc["read_only"]["uri_params"], "mode=ro")
        self.assertTrue(doc["read_only"]["query_only"])
        self.assertEqual(doc["read_only"]["write_statements"], 0)
        self.assertFalse(doc["privacy"]["raw_text_included"])
        self.assertFalse(doc["privacy"]["corpus_prose_included"])
        self.assertFalse(doc["privacy"]["prose_columns_selected"])

    def test_immutable_flag_is_recorded(self):
        db = self.dir / "corpus.sqlite"
        make_full_db(db)
        self.assertEqual(self._run(db, "--immutable"), 0)
        doc = json.loads(only(self.out, "KSGT_NIKL_SQLITE_CENSUS_")[0].read_text(encoding="utf-8"))
        self.assertEqual(doc["read_only"]["uri_params"], "mode=ro&immutable=1")

    def test_missing_columns_are_null_not_failure(self):
        db = self.dir / "minimal.sqlite"
        make_minimal_db(db)
        self.assertEqual(self._run(db), 0)
        doc = json.loads(only(self.out, "KSGT_NIKL_SQLITE_CENSUS_")[0].read_text(encoding="utf-8"))
        self.assertEqual(doc["totals"]["occurrences"], 2)
        self.assertIsNone(doc["totals"]["canonical_documents"])
        self.assertIsNone(doc["totals"]["paragraphs"])
        self.assertIsNone(doc["by_year"])
        self.assertEqual(doc["features"]["status"], "unavailable")
        self.assertIsNone(doc["shards_by_kind"])
        self.assertIsNone(doc["members_by_format"])

    def test_time_budget_marks_optional_sections_skipped(self):
        db = self.dir / "corpus.sqlite"
        make_full_db(db)
        con = scan.connect_readonly(db)
        notes = []
        census = scan.measure(con, 1e-9, notes)  # deadline already in the past
        con.close()
        self.assertFalse(census["complete"])
        self.assertIn("by_year", census["skipped"])
        self.assertIn("features", census["skipped"])
        self.assertIsNone(census["features"])
        self.assertEqual(census["totals"]["occurrences"], 3)  # totals are never skipped
        self.assertEqual(notes, [])

    def test_missing_db_returns_2(self):
        self.assertEqual(self._run(self.dir / "absent.sqlite"), 2)
        self.assertEqual(only(self.out, "KSGT_NIKL_SQLITE_CENSUS_"), [])

    def test_output_is_small_and_utf8_no_bom(self):
        db = self.dir / "corpus.sqlite"
        make_full_db(db)
        self.assertEqual(self._run(db), 0)
        raw = only(self.out, "KSGT_NIKL_SQLITE_CENSUS_")[0].read_bytes()
        self.assertFalse(raw.startswith(b"\xef\xbb\xbf"))
        self.assertLess(len(raw), 100_000)
        json.loads(raw.decode("utf-8"))

    def test_receipt_passes_the_server_receipt_validator(self):
        db = self.dir / "corpus.sqlite"
        make_full_db(db)
        self.assertEqual(self._run(db), 0)
        res = vsr.validate_file(only(self.out, "KSGT_NIKL_SQLITE_CENSUS_")[0])
        self.assertTrue(res["ok"], res["errors"])
        self.assertEqual(res["kind"], "nikl_sqlite_census")


if __name__ == "__main__":
    unittest.main()
