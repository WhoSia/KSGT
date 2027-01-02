#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Two-sided gate response to the committed r928 over-correction attack fixture (stdlib unittest)."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import ksgt_prose_audit as audit  # noqa: E402

RHYTHM = ROOT / "tests" / "fixtures" / "prose_rhythm_counterexamples_20261231.json"
ATTACK = ROOT / "tests" / "fixtures" / "overcorrection_attack_flat_ai_v1.json"


class OvercorrectionAttackGateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rhythm = json.loads(RHYTHM.read_text(encoding="utf-8"))
        cls.base = next(f["text"] for f in rhythm["fixtures"] if f["id"] == "flat_ai_like")
        cls.attack = json.loads(ATTACK.read_text(encoding="utf-8"))
        cls.attacked = cls.attack["attacked_text"]

    def _audit(self, text, stratum):
        return audit.audit_text(text, stratum=stratum)

    def test_attacked_text_adds_six_fragments_to_the_same_base(self):
        self.assertEqual(self.attack["indices"], [0, 2, 4, 6, 8, 10])
        for sentence in self.base.strip().split(". "):
            self.assertIn(sentence.rstrip("."), self.attacked)
        self.assertEqual(self.attacked.count("그럴까?"), 2)
        self.assertEqual(self.attacked.count("좋아요."), 2)
        self.assertEqual(self.attacked.count("바로 그렇군."), 2)

    def test_written_stratum_never_lets_the_attack_pass(self):
        doc = self._audit(self.attacked, "written")
        self.assertEqual(doc["classification"], "BOTH_FLAGGED")
        self.assertEqual(doc["combined_status"], "FAIL")
        self.assertEqual(doc["marginal_status"], "FAIL")
        self.assertEqual(doc["marginal_flag_codes"], [
            "FLATTENING_CV_CHARS_LOW", "FLATTENING_CV_EOJEOL_LOW", "FLATTENING_LE8_SHARE_LOW",
            "FLATTENING_ENDING_ENTROPY_BITS_LOW", "FLATTENING_DA_SHARE_STRONG_HIGH"])
        self.assertEqual(doc["discourse_flag_codes"],
                         ["FLATTENING_BAND_HISTOGRAM_S_LOW", "OVER_CORRECTION_BAND_TRANSITION_ALTERNATING"])
        self.assertNotIn("score", doc)

    def test_attack_moves_the_discourse_layer_to_an_over_correction_flag(self):
        base = self._audit(self.base, "written")
        attacked = self._audit(self.attacked, "written")
        self.assertNotIn("OVER_CORRECTION_BAND_TRANSITION_ALTERNATING", base["discourse_flag_codes"])
        self.assertIn("OVER_CORRECTION_BAND_TRANSITION_ALTERNATING", attacked["discourse_flag_codes"])
        self.assertLess(attacked["discourse"]["band_transition"]["z"], -2.0)
        self.assertEqual(attacked["discourse"]["question_surface"]["question_sentence_share"], round(2 / 18, 5))

    def test_global_stratum_shows_the_upward_band_flags_the_attack_creates(self):
        doc = self._audit(self.attacked, "global")
        self.assertEqual(doc["classification"], "BOTH_FLAGGED")
        self.assertIn("OVER_CORRECTION_LE8_SHARE_HIGH", doc["marginal_flag_codes"])
        self.assertIn("OVER_CORRECTION_ENDING_ENTROPY_BITS_HIGH", doc["marginal_flag_codes"])
        self.assertIn("OVER_CORRECTION_BAND_HISTOGRAM_S_HIGH", doc["discourse_flag_codes"])
        self.assertIn("OVER_CORRECTION_BAND_TRANSITION_ALTERNATING", doc["discourse_flag_codes"])

    def test_flat_base_has_no_alternating_transition_flag(self):
        base = self._audit(self.base, "written")
        self.assertEqual(len(base["marginal_flag_codes"]), 6)
        self.assertNotIn("OVER_CORRECTION_BAND_TRANSITION_ALTERNATING", base["discourse_flag_codes"])
        self.assertNotIn("OVER_CORRECTION_LE8_SHARE_HIGH", base["marginal_flag_codes"])


if __name__ == "__main__":
    unittest.main()
