#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Unit tests for tools/prose_discourse_diagnostics.py (stdlib unittest only)."""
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

BASELINE_PATH = ROOT / "data" / "baselines" / "nikl_gz_prose_20261231.json"
FIXTURE_PATH = ROOT / "tests" / "fixtures" / "prose_rhythm_counterexamples_20261231.json"
TOOL = ROOT / "tools" / "prose_discourse_diagnostics.py"


def _baseline():
    return npb.load_json(BASELINE_PATH)


def _fixtures():
    doc = npb.load_json(FIXTURE_PATH)
    return {f["id"]: f for f in doc["fixtures"]}


def _text(fixture_id):
    return _fixtures()[fixture_id]["text"]


def _run(fixture_id):
    """Return (old six-axis delta, new discourse diagnostics) for one synthetic fixture."""
    text, base = _text(fixture_id), _baseline()
    old = npb.prose_rhythm_delta(npb.measure_text(text), base)
    new = pdd.discourse_diagnostics(pdd.sentence_records(text), base)
    return old, new


def _records(eojeol_counts, endings=None, quoted=None, question=None):
    """Minimal synthetic records for unit tests that need exact sequences."""
    n = len(eojeol_counts)
    endings = endings or ["DA"] * n
    return [{"chars": eojeol * 4, "eojeol": eojeol, "ending": endings[i],
             "quoted": bool(quoted and quoted[i]), "question": bool(question and question[i])}
            for i, eojeol in enumerate(eojeol_counts)]


class RecordAndBucketTests(unittest.TestCase):
    def test_eojeol_bucket_boundaries_match_receipt_labels(self):
        pairs = [(1, "0-4"), (4, "0-4"), (5, "5-8"), (8, "5-8"), (9, "9-16"), (16, "9-16"),
                 (17, "17-24"), (24, "17-24"), (25, "25-32"), (32, "25-32"), (33, "33-48"),
                 (48, "33-48"), (49, "49+"), (120, "49+")]
        for eojeol, label in pairs:
            with self.subTest(eojeol=eojeol):
                self.assertEqual(pdd.eojeol_bucket(eojeol), label)

    def test_macro_band_boundaries(self):
        self.assertEqual([pdd.macro_band(k) for k in (1, 8, 9, 16, 17, 40)], ["S", "S", "M", "M", "L", "L"])

    def test_sentence_records_flags_quoted_and_question(self):
        records = pdd.sentence_records("“정말 그럴까?” 그는 웃었다. 비가 내렸다.")
        self.assertEqual([r["ending"] for r in records], ["KKA", "DA", "DA"])
        self.assertEqual([r["quoted"] for r in records], [True, False, False])
        self.assertEqual([r["question"] for r in records], [True, False, False])
        self.assertEqual([r["eojeol"] for r in records], [2, 2, 2])

    def test_sentence_records_mirror_measure_text_counts(self):
        text = _text("natural_mixed")
        metrics = npb.measure_text(text)
        records = pdd.sentence_records(text)
        self.assertEqual(len(records), metrics["n_sentences"])
        self.assertEqual(sum(r["chars"] for r in records), metrics["n_chars"])
        self.assertEqual(sum(r["eojeol"] for r in records), metrics["n_eojeol"])
        self.assertEqual(sum(1 for r in records if r["eojeol"] <= 8) / len(records), metrics["le8_share"])

    def test_markdown_mask_removes_heading_and_list_lines(self):
        text = "# 제목\n\n- 항목 하나\n\n그는 갔다. 비가 왔다.\n"
        self.assertEqual(len(pdd.sentence_records(text)), 2)
        self.assertEqual(len(pdd.sentence_records(text, mask_markdown=False)), 4)

    def test_baseline_bucket_shares_and_macro_shares_come_from_receipt_counts(self):
        base = _baseline()
        shares = pdd.baseline_bucket_shares(base)
        self.assertEqual(list(shares), list(pdd.BUCKET_LABELS))
        self.assertAlmostEqual(sum(shares.values()), 1.0, places=4)
        macro = pdd.baseline_macro_shares(base)
        self.assertEqual(macro, {"S": 0.25799, "M": 0.3285, "L": 0.41351})
        self.assertAlmostEqual(sum(macro.values()), 1.0, places=5)
        self.assertEqual(macro["S"], round(shares["0-4"] + shares["5-8"], 5))


class HistogramDeltaTests(unittest.TestCase):
    def test_band_histogram_counts_sum_to_sentence_total(self):
        records = pdd.sentence_records(_text("natural_mixed"))
        hist = pdd.band_histogram(records)
        self.assertEqual(sum(b["count"] for b in hist["buckets"]), 20)
        self.assertEqual(sum(m["count"] for m in hist["macro_bands"].values()), 20)
        self.assertEqual([hist["macro_bands"][b]["share"] for b in ("S", "M", "L")], [0.25, 0.35, 0.4])

    def test_natural_fixture_macro_bands_are_in_range_with_no_direction(self):
        hist = pdd.histogram_delta(pdd.band_histogram(pdd.sentence_records(_text("natural_mixed"))), _baseline())
        for row in hist["macro_bands"]:
            self.assertEqual(row["band_class"], "IN_RANGE", row["band"])
            self.assertEqual(row["direction"], "NONE", row["band"])
        self.assertEqual(hist["flags"], [])

    def test_flat_fixture_flags_short_band_strong_low(self):
        hist = pdd.histogram_delta(pdd.band_histogram(pdd.sentence_records(_text("flat_ai_like"))), _baseline())
        by_band = {row["band"]: row for row in hist["macro_bands"]}
        self.assertEqual((by_band["S"]["share"], by_band["S"]["band_class"]), (0.0, "STRONG_LOW"))
        self.assertEqual(by_band["S"]["direction"], "FLATTENING")
        self.assertEqual(by_band["L"]["band_class"], "IN_RANGE")
        codes = [f["code"] for f in hist["flags"]]
        self.assertIn("FLATTENING_BAND_HISTOGRAM_S_STRONG_LOW", codes)

    def test_staccato_fixture_flags_short_band_strong_high(self):
        hist = pdd.histogram_delta(pdd.band_histogram(pdd.sentence_records(_text("overcorrected_staccato"))), _baseline())
        by_band = {row["band"]: row for row in hist["macro_bands"]}
        self.assertEqual(by_band["S"]["band_class"], "STRONG_HIGH")
        self.assertEqual(by_band["S"]["direction"], "OVER_CORRECTION")
        flag = [f for f in hist["flags"] if f["code"] == "OVER_CORRECTION_BAND_HISTOGRAM_S_STRONG_HIGH"][0]
        self.assertEqual(flag["severity"], "STRONG")
        self.assertEqual(flag["axis"], "band_histogram_s")

    def test_mid_band_and_seven_buckets_never_carry_direction_or_flags(self):
        for fixture_id in ("flat_ai_like", "overcorrected_staccato", "natural_mixed"):
            hist = pdd.histogram_delta(pdd.band_histogram(pdd.sentence_records(_text(fixture_id))), _baseline())
            mid = [row for row in hist["macro_bands"] if row["band"] == "M"][0]
            self.assertEqual(mid["direction"], "NONE", fixture_id)
            for bucket in hist["buckets"]:
                self.assertNotIn("direction", bucket)
            self.assertTrue(all(not f["code"].startswith(("FLATTENING_BAND_HISTOGRAM_M", "OVER_CORRECTION_BAND_HISTOGRAM_M"))
                                for f in hist["flags"]))


