#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Unit tests for tools/nikl_prose_baseline.py (stdlib unittest only)."""
from __future__ import annotations

import hashlib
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

RECEIPTS = ROOT / "data" / "baselines" / "receipts"
BASELINE_PATH = ROOT / "data" / "baselines" / "nikl_gz_prose_20261231.json"
CENSUS_FILE = "KSGT_NIKL_SQLITE_CENSUS_20261231T025322Z.json"
SCAN_FILE = "KSGT_NIKL_GZ_PROSE_SCAN_20261231T030805Z.json"
TOOL = ROOT / "tools" / "nikl_prose_baseline.py"


def _baseline():
    return npb.load_json(BASELINE_PATH)


def _draft(**overrides):
    """Synthetic draft metrics sitting exactly on the NIKL baseline (ratio 1.0) unless overridden."""
    r = _baseline()["rhythm"]
    draft = {
        "n_sentences": 40, "n_eojeol": 1200, "n_chars": 6000, "le8_count": 10, "le16_count": 23,
        "le8_share": r["short_sentence_share_le8_eojeol"],
        "le16_share": r["short_sentence_share_le16_eojeol"],
        "da_share": r["da_share"],
        "ending_entropy_bits": r["ending_entropy_bits"],
        "sentence_length_chars": {"cv": r["sentence_length_chars"]["cv"]},
        "sentence_length_eojeol": {"cv": r["sentence_length_eojeol"]["cv"]},
    }
    draft.update(overrides)
    return draft


class EndingRuleTests(unittest.TestCase):
    def test_ending_classes_match_scanner_rules(self):
        cases = [("그는 갔다.", "DA"), ("합니다.", "NIDA"), ("해요.", "YO"), ("일까?", "KKA"),
                 ("먹자.", "JA"), ("가네.", "NE_GUN"), ("먹지.", "JI"), ("오냐?", "NYA"),
                 ("먹어.", "EO_A"), ("가라.", "RA"), ("먹고.", "GO"), ("집.", "OTHER"), ("먹음.", "EUM_M")]
        for sentence, expected in cases:
            with self.subTest(sentence=sentence):
                self.assertEqual(npb.ending_class(sentence), expected)

    def test_ending_punctuation_and_quotes_are_stripped(self):
        self.assertEqual(npb.ending_class('그는 "갔다."'), "DA")
        self.assertEqual(npb.ending_class("정말일까?!"), "KKA")
        self.assertEqual(npb.ending_class("..."), "OTHER")

    def test_split_sentences_is_orthographic(self):
        self.assertEqual(npb.split_sentences("첫 문장이다. 둘째 문장이다! 셋째일까? \"갔다.\""),
                         ["첫 문장이다.", "둘째 문장이다!", "셋째일까?", "\"갔다.\""])
        self.assertEqual(npb.split_sentences("농도가 3.5배다."), ["농도가 3.5배다."])

    def test_ending_entropy_and_zero(self):
        self.assertEqual(npb.ending_entropy_bits({"DA": 0.75, "YO": 0.25}), 0.81128)
        zero = npb.ending_entropy_bits({"DA": 1.0})
        self.assertEqual(zero, 0.0)
        self.assertEqual(math.copysign(1.0, zero), 1.0)

class MeasureTextTests(unittest.TestCase):
    def test_mask_non_prose_blanks_markdown_structure(self):
        text = "# 제목\n\n- 항목 하나\n\n그는 갔다. 비가 왔다.\n\n| a | b |\n```\n코드\n```\n인용이다.\n"
        masked = npb.mask_non_prose(text)
        for token in ("제목", "항목", "코드", "| a |"):
            self.assertNotIn(token, masked)
        self.assertIn("그는 갔다.", masked)
        self.assertEqual(npb.measure_text(text)["n_sentences"], 3)
        self.assertGreater(npb.measure_text(text, mask_markdown=False)["n_sentences"], 3)

    def test_measure_text_counts_lengths_shares_and_entropy(self):
        eojeol_counts = (4, 8, 9, 16, 17)
        sentences = [" ".join(["어절"] * (k - 1) + ["갔다."]) for k in eojeol_counts]
        metrics = npb.measure_text(" ".join(sentences))
        eo = [len(s.split()) for s in sentences]
        chars = [len(s) for s in sentences]
        mean_eo, sd_eo = sum(eo) / 5, math.sqrt(sum((x - sum(eo) / 5) ** 2 for x in eo) / 5)
        mean_ch, sd_ch = sum(chars) / 5, math.sqrt(sum((x - sum(chars) / 5) ** 2 for x in chars) / 5)
        self.assertEqual(metrics["n_sentences"], 5)
        self.assertEqual(metrics["n_eojeol"], sum(eo))
        self.assertEqual(metrics["n_chars"], sum(chars))
        self.assertEqual((metrics["le8_count"], metrics["le8_share"], metrics["le16_share"]), (2, 0.4, 0.8))
        self.assertEqual(metrics["sentence_length_eojeol"]["cv"], round(sd_eo / mean_eo, 4))
        self.assertEqual(metrics["sentence_length_chars"]["cv"], round(sd_ch / mean_ch, 4))
        self.assertEqual(metrics["da_share"], 1.0)
        self.assertEqual(metrics["ending_entropy_bits"], 0.0)

    def test_measure_text_mixed_endings(self):
        metrics = npb.measure_text("그가 갔다. 그녀가 갔다. 비가 왔다. 정말 그래요?")
        self.assertEqual(metrics["ending_counts"], {"DA": 3, "YO": 1})
        self.assertEqual(metrics["da_share"], 0.75)
        self.assertEqual(metrics["ending_entropy_bits"], 0.81128)

    def test_measure_text_empty_text(self):
        metrics = npb.measure_text("   \n\n  ")
        self.assertEqual(metrics["n_sentences"], 0)
        self.assertEqual(metrics["le8_share"], 0.0)

