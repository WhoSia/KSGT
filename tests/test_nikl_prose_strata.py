#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Tests for the NIKL v3 stratum baseline artifact, builder and --stratum selection (stdlib unittest only)."""
from __future__ import annotations

import json
import math
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import nikl_prose_baseline as npb  # noqa: E402
import prose_discourse_diagnostics as pdd  # noqa: E402

ARTIFACT = ROOT / "data" / "baselines" / "nikl_gz_prose_strata_20261231.json"
GLOBAL = ROOT / "data" / "baselines" / "nikl_gz_prose_20261231.json"
TOOL = ROOT / "tools" / "nikl_prose_baseline.py"
DIAG_TOOL = ROOT / "tools" / "prose_discourse_diagnostics.py"
SOURCE_SHA256 = "b37473d0055f50eb4849400c3918325edfe740c9f1ea77a4c9d94df0f577e851"


def _artifact():
    return npb.load_strata(ARTIFACT)


def _draft_from_axes(axes):
    return {"n_sentences": 40, "n_eojeol": 1200, "n_chars": 6000, "le8_count": 10, "le16_count": 23,
            "le8_share": axes["le8_share"], "le16_share": axes["le16_share"], "da_share": axes["da_share"],
            "ending_entropy_bits": axes["ending_entropy_bits"],
            "sentence_length_chars": {"cv": axes["cv_chars"]},
            "sentence_length_eojeol": {"cv": axes["cv_eojeol"]}}


def _syn_block(docs, sentences, short, mid, long_, end_counts, eojeol, chars, cv):
    share = {k: round(c / sentences, 5) for k, c in end_counts.items() if c}
    ent = round(-sum(c / sentences * math.log2(c / sentences) for c in end_counts.values() if c), 5)
    fa = {"sentence_length_cv_chars": cv, "sentence_length_cv_eojeol": cv,
          "short_sentence_share_le8_eojeol": round(short / sentences, 5),
          "short_sentence_share_le16_eojeol": round((short + mid) / sentences, 5),
          "ending_entropy_bits": ent, "da_share": round(end_counts.get("DA", 0) / sentences, 5)}
    eb = [["0-4", short, round(short / sentences, 5)], ["5-8", 0, 0.0], ["9-16", mid, round(mid / sentences, 5)],
          ["17-24", long_, round(long_ / sentences, 5)], ["25-32", 0, 0.0], ["33-48", 0, 0.0], ["49+", 0, 0.0]]
    return {"archive_count": 1, "documents": docs, "sentences": sentences, "eojeol": eojeol, "chars": chars,
            "sentence_length_chars": {"n": sentences, "cv": cv, "buckets": [{"label": "1-9", "count": sentences, "share": 1.0}]},
            "sentence_length_eojeol": {"n": sentences, "cv": cv, "buckets": [{"label": l, "count": c, "share": s} for l, c, s in eb]},
            "sentence_endings": {"counts": {k: v for k, v in end_counts.items() if v}, "share": share,
                                 "entropy_bits": ent, "da_share": fa["da_share"]},
            "flattening_axes": fa}


def _synthetic_receipt():
    alpha = _syn_block(10, 10, 4, 3, 3, {"DA": 5, "YO": 5}, 100, 900, 0.5)
    beta = _syn_block(20, 20, 6, 6, 8, {"DA": 15, "YO": 5}, 200, 2100, 0.6)
    totals = {"documents": 30, "sentences": 30, "eojeol": 300, "chars": 3000, "encoding_errors": 0,
              "json_errors": 0, "csv_errors": 0, "schema_errors": 0}
    whole = _syn_block(30, 30, 10, 9, 11, {"DA": 20, "YO": 10}, 300, 3000, 0.55)
    return {"schema": npb.SCAN_SCHEMA, "scanner_version": "v3", "complete": True, "host": "TEST",
            "generated_at_utc": "2026-12-31T00:00:00Z", "elapsed_sec": 1.0, "totals": totals,
            "sentence_length_chars": whole["sentence_length_chars"],
            "sentence_length_eojeol": whole["sentence_length_eojeol"],
            "sentence_endings": whole["sentence_endings"], "archives": [],
            "flattening_axes": {"sentence_length_cv_chars": {"cv": 0.55, "thresholds": {}, "status_if_scored_r928": "PASS"},
                                "sentence_length_cv_eojeol": {"cv": 0.55, "thresholds": {}, "status_if_scored_r928": "PASS"},
                                "short_sentence_share_le8_eojeol": whole["flattening_axes"]["short_sentence_share_le8_eojeol"],
                                "short_sentence_share_le16_eojeol": whole["flattening_axes"]["short_sentence_share_le16_eojeol"],
                                "ending_entropy_bits": whole["sentence_endings"]["entropy_bits"],
                                "da_share": whole["sentence_endings"]["da_share"]},
            "strata": {"definitions": {"genre": "g", "format": "f", "edition_year": "y", "pooling": "p"},
                       "by_genre": {"alpha": alpha, "beta": beta}, "by_format": {"json": whole}, "by_edition_year": {"2024": whole}}}


class ArtifactIntegrityTests(unittest.TestCase):
    def test_source_receipt_metadata_and_schema(self):
        doc = _artifact()
        src = doc["source"]["scan_receipt"]
        self.assertEqual(doc["schema"], npb.STRATA_SCHEMA)
        self.assertEqual(doc["baseline_id"], "nikl_gz_prose_strata_20261231")
        self.assertEqual((src["file"], src["bytes"], src["sha256"]),
                         ("KSGT_NIKL_GZ_PROSE_SCAN_20261231T063203Z.json", 60015, SOURCE_SHA256))
        self.assertEqual((src["schema"], src["generated_at_utc"], src["host"], src["scanner_version"], src["elapsed_sec"]),
                         (npb.SCAN_SCHEMA, "2026-12-31T06:32:03Z", "BOOK-DCFR8U3IME", "v3", 3781.2))
        self.assertIs(doc["source"]["raw_text_included"], False)

    def test_accounting_keeps_occurrence_and_canonical_separate(self):
        acc = _artifact()["accounting"]
        self.assertEqual(acc["level_of_rhythm_metrics"], "occurrences")
        self.assertIs(acc["strata_pool_occurrences"], True)
        self.assertEqual(acc["occurrences"], {"documents": 15889340, "sentences": 265083122,
                                              "eojeol": 4685845266, "chars": 20519681256})
        self.assertEqual(acc["canonical"]["documents"], 9018434)
        self.assertEqual(acc["canonical"]["canonical_sentence_metrics"], "NOT_MEASURED")

    def test_strata_sum_to_totals_and_shares_sum_to_one(self):
        doc, acc = _artifact(), _artifact()["accounting"]["occurrences"]
        self.assertEqual(list(doc["strata"]), ["by_genre", "by_format", "by_edition_year"])
        for group, rows in doc["strata"].items():
            with self.subTest(group=group):
                self.assertIs(doc["verification"]["strata_sum_to_totals"][group], True)
                for field in ("documents", "sentences", "eojeol", "chars"):
                    self.assertEqual(sum(r[field] for r in rows.values()), acc[field], field)
                self.assertAlmostEqual(sum(r["sentence_share"] for r in rows.values()), 1.0, places=4)
        self.assertEqual((len(doc["strata"]["by_genre"]), len(doc["strata"]["by_format"]),
                          len(doc["strata"]["by_edition_year"])), (2, 2, 7))

    def test_every_stratum_axes_recompute_from_counts(self):
        for group, rows in _artifact()["strata"].items():
            for key, row in rows.items():
                with self.subTest(stratum="%s/%s" % (group, key)):
                    share = row["ending_share"]
                    n = row["sentences"]
                    ent = -sum(p * math.log2(p) for p in share.values() if p > 0)
                    self.assertAlmostEqual(row["axes"]["ending_entropy_bits"], ent, places=3)
                    self.assertAlmostEqual(row["axes"]["da_share"], share["DA"], places=5)
                    self.assertAlmostEqual(sum(share.values()), 1.0, places=4)
                    bm = {label: count for label, count, _s in row["eojeol_buckets"]}
                    self.assertEqual(sum(bm.values()), n)
                    self.assertAlmostEqual(row["axes"]["le8_share"], (bm["0-4"] + bm["5-8"]) / n, places=4)
                    self.assertAlmostEqual(row["axes"]["le16_share"], (bm["0-4"] + bm["5-8"] + bm["9-16"]) / n, places=4)

    def test_key_stratum_numbers_and_verification_block(self):
        strata = _artifact()["strata"]
        written, newspaper = strata["by_genre"]["written"], strata["by_genre"]["newspaper"]
        self.assertEqual(written["axes"], {"cv_chars": 1.3084, "cv_eojeol": 1.2874, "le8_share": 0.44596,
                                           "le16_share": 0.73535, "ending_entropy_bits": 1.88983, "da_share": 0.57819})
        self.assertEqual(newspaper["axes"], {"cv_chars": 0.7356, "cv_eojeol": 0.7356, "le8_share": 0.2243,
                                             "le16_share": 0.55981, "ending_entropy_bits": 0.8363, "da_share": 0.85175})
        self.assertEqual((written["archives"], written["documents"], written["sentences"]), (2, 20101, 40294422))
        self.assertEqual(strata["by_format"]["csv"]["axes"]["le16_share"], 0.3536)
        self.assertEqual(strata["by_format"]["json"]["axes"]["le16_share"], 0.68668)
        self.assertEqual(strata["by_edition_year"]["2025"]["axes"]["cv_chars"], 0.5398)
        ver = _artifact()["verification"]
        self.assertEqual((ver["mismatches"], ver["entropy_recomputed_max_abs_delta"]), (0, 0.0))

    def test_caveats_name_the_duplicate_and_format_confounds(self):
        caveats = " ".join(_artifact()["caveats"])
        self.assertIn("Occurrence-level only", caveats)
        self.assertIn("confounded with sentence segmentation", caveats)
        self.assertIn("confounded with format", caveats)
        self.assertIn("NO_STRATUM_MATCH", caveats)
        self.assertIn("NOT_MEASURED", caveats)


