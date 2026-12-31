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

