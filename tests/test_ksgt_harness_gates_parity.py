#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Parity tests: the gates spec in docs/harness/spec must equal the constants the audit tools use.

docs/harness/10_MAINTENANCE.md makes spec/*.json the machine canon; a canon number that drifts
from tools/nikl_prose_baseline.py or tools/ksgt_prose_audit.py is a silent lie (stdlib unittest only).
"""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import nikl_prose_baseline as npb  # noqa: E402
import ksgt_prose_audit as audit  # noqa: E402

GATES = json.loads((ROOT / "docs" / "harness" / "spec" / "ksgt_harness_gates.v1.json").read_text(encoding="utf-8"))


def _strata():
    return npb.load_strata()


class GatesSpecParityTests(unittest.TestCase):
    def test_axis_baseline_numbers_equal_the_committed_baseline(self):
        rhythm = npb.load_json(npb.DEFAULT_BASELINE)["rhythm"]
        axes = {"cv_chars": rhythm["sentence_length_chars"]["cv"],
                "cv_eojeol": rhythm["sentence_length_eojeol"]["cv"],
                "le8_share": rhythm["short_sentence_share_le8_eojeol"],
                "le16_share": rhythm["short_sentence_share_le16_eojeol"],
                "ending_entropy_bits": rhythm["ending_entropy_bits"],
                "da_share": rhythm["da_share"]}
        self.assertEqual(GATES["axes"], axes)

    def test_ratio_band_cut_points_match_the_tool(self):
        labelled = [b for b in GATES["bands"] if "upper_lt" in b or "upper_le" in b]
        for i, band in enumerate(labelled):
            cut = band.get("upper_lt", band.get("upper_le"))
            at_cut = labelled[i + 1]["label"] if "upper_lt" in band else band["label"]
            self.assertEqual(npb.ratio_band(cut - 1e-9), band["label"])
            self.assertEqual(npb.ratio_band(cut), at_cut)

    def test_da_cuts_match_da_ratio_band(self):
        cuts = GATES["da_cuts"]
        self.assertEqual(npb.da_ratio_band(cuts["low"] - 0.01), "LOW")
        self.assertEqual(npb.da_ratio_band(cuts["low"]), "IN_RANGE")
        self.assertEqual(npb.da_ratio_band(cuts["high"]), "IN_RANGE")
        self.assertEqual(npb.da_ratio_band(cuts["high"] + 0.01), "HIGH")
        self.assertEqual(npb.da_ratio_band(cuts["strong_high"] - 0.01), "HIGH")
        self.assertEqual(npb.da_ratio_band(cuts["strong_high"]), "STRONG_HIGH")

    def test_floor_default_stratum_and_review_cells_match_the_tools(self):
        self.assertEqual(GATES["min_sentences"], npb.MIN_SENTENCES)
        self.assertEqual(GATES["default_stratum"], audit.DEFAULT_STRATUM)
        self.assertEqual(GATES["review_cells"], list(audit.CLASSIFICATIONS))

    def test_every_spec_stratum_resolves_and_the_unavailable_one_is_rejected(self):
        doc = _strata()
        bare = [s.split(":", 1)[1] for s in npb.list_strata(doc)]
        self.assertEqual(sorted(GATES["strata"]), sorted(["global"] + bare))
        for name in GATES["strata"]:
            if name != "global":
                self.assertEqual(npb.resolve_stratum(doc, name)["key"], name)
        for name in GATES["unavailable_strata"]:
            with self.assertRaises(ValueError):
                npb.resolve_stratum(doc, name)

    def test_genre_and_format_ratio_blocks_match_the_strata_artifact(self):
        doc = _strata()
        blocks = (("format_ratios_json_over_csv", "by_format", "csv", "json"),
                  ("genre_ratios_newspaper_over_written", "by_genre", "written", "newspaper"))
        for key, group, key_a, key_b in blocks:
            actual = audit._baseline_axis_ratio(doc, group, key_a, key_b)
            self.assertEqual(sorted(GATES[key]), sorted(actual))
            for axis, value in GATES[key].items():
                self.assertAlmostEqual(value, actual[axis], delta=0.0005, msg="%s %s" % (key, axis))


if __name__ == "__main__":
    unittest.main()
