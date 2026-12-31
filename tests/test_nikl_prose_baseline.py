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

class BaselineArtifactTests(unittest.TestCase):
    """The committed artifact must stay tied to the committed receipts and scan numbers."""

    def test_committed_receipts_match_recorded_sha256_and_bytes(self):
        base = _baseline()
        for key, name in (("scan_receipt", SCAN_FILE), ("census_receipt", CENSUS_FILE)):
            raw = (RECEIPTS / name).read_bytes()
            self.assertEqual(base["source"][key]["sha256"], hashlib.sha256(raw).hexdigest())
            self.assertEqual(base["source"][key]["bytes"], len(raw))
            self.assertEqual(base["source"][key]["file"], name)

    def test_occurrence_and_canonical_accounting_stay_separate(self):
        base = _baseline()
        acc = base["accounting"]
        self.assertEqual(acc["level_of_rhythm_metrics"], "occurrences")
        self.assertEqual(acc["occurrences"]["documents"], 15_889_340)
        self.assertEqual(acc["occurrences"]["sentences"], 265_083_122)
        self.assertEqual(acc["canonical"]["documents"], 9_018_434)
        self.assertEqual(acc["canonical"]["duplicate_occurrences"], 6_870_906)
        self.assertEqual(acc["canonical"]["duplicate_share_of_occurrences"], 0.43242)
        self.assertEqual(acc["canonical"]["canonical_share_of_occurrences"], 0.56758)
        self.assertEqual(acc["reconciliation"]["canonical_sentence_metrics"], "NOT_MEASURED")
        self.assertTrue(acc["reconciliation"]["scan_documents_equals_sqlite_occurrences"])
        self.assertEqual(base["rhythm"]["level"], "occurrences")

    def test_rhythm_numbers_match_source_scan_receipt(self):
        base, scan = _baseline(), npb.load_json(RECEIPTS / SCAN_FILE)
        r = base["rhythm"]
        self.assertEqual(r["sentence_length_chars"]["cv"], scan["sentence_length_chars"]["cv"])
        self.assertEqual(r["sentence_length_eojeol"]["cv"], scan["sentence_length_eojeol"]["cv"])
        self.assertEqual(r["short_sentence_share_le8_eojeol"], 0.25799)
        self.assertEqual(r["short_sentence_share_le16_eojeol"], 0.58649)
        counts = r["ending_counts"]
        self.assertEqual(sum(counts.values()), scan["totals"]["sentences"])
        self.assertEqual(r["da_share"], round(counts["DA"] / scan["totals"]["sentences"], 5))
        total = sum(counts.values())
        expected = -sum(c / total * math.log2(c / total) for c in counts.values() if c)
        self.assertAlmostEqual(r["ending_entropy_bits"], expected, places=5)
        self.assertEqual(list(r["ending_share"]), list(npb.ENDING_CLASSES))

    def test_genre_and_format_volume_strata(self):
        base, scan = _baseline(), npb.load_json(RECEIPTS / SCAN_FILE)
        strata, totals = base["strata"], scan["totals"]
        self.assertEqual(len(strata["by_archive"]), 14)
        for bucket in ("by_genre", "by_format"):
            self.assertEqual(sum(g["documents"] for g in strata[bucket].values()), totals["documents"])
            self.assertEqual(sum(g["sentences"] for g in strata[bucket].values()), totals["sentences"])
        self.assertEqual(strata["by_genre"]["written"]["sentence_share"], 0.15201)
        self.assertEqual(strata["by_genre"]["newspaper"]["archives"], 12)
        self.assertEqual(strata["by_format"]["csv"]["archives"], 6)
        self.assertEqual((strata["paired_editions"], strata["single_format_editions"]), (6, 2))
        self.assertEqual(strata["pair_max_unique_documents"], 9_031_599)
        self.assertEqual(strata["rhythm_metrics_by_stratum"], "NOT_AVAILABLE_IN_SOURCE_RECEIPT")
        for row in strata["by_archive"]:
            self.assertGreater(row["documents"], 0)
            self.assertGreater(row["sentences"], 0)

    def test_census_features_crosscheck_and_anomalies(self):
        base = _baseline()
        cc = base["census_features_crosscheck"]
        self.assertEqual(cc["characters_census_minus_scan"], 84_952_877)
        self.assertEqual(cc["characters_relative_delta"], 0.00414)
        self.assertEqual(cc["sentences_census_minus_scan"], 74_043_936)
        self.assertEqual(cc["sentences_relative_delta"], 0.27932)
        self.assertEqual(cc["da_share_census_minus_scan"], 0.03399)
        self.assertEqual(cc["html_unit_share"], 0.115219)
        an = base["data_anomalies"]
        self.assertEqual((an["main_year_span"], an["pre_2008_occurrences"]), ("2008-2025", 20_904))
        self.assertEqual(an["pre_2008_by_year"]["1902"], 2)
        self.assertIs(base["source"]["raw_text_included"], False)
        self.assertEqual(base["schema"], npb.BASELINE_SCHEMA)

    def test_r928_thresholds_expressed_as_baseline_ratios(self):
        r = _baseline()["rhythm"]
        rel = r["r928_relative_thresholds"]
        self.assertEqual(rel["cv_warn_below_ratio_of_baseline"], round(0.35 / r["sentence_length_eojeol"]["cv"], 3))
        self.assertEqual(rel["cv_fail_below_ratio_of_baseline"], round(0.25 / r["sentence_length_eojeol"]["cv"], 3))
        self.assertEqual(rel["short_share_warn_at_or_above_ratio_of_baseline"],
                         round(0.45 / r["short_sentence_share_le8_eojeol"], 3))

class BaselineBuilderTests(unittest.TestCase):
    def _receipts(self):
        return npb.load_json(RECEIPTS / CENSUS_FILE), npb.load_json(RECEIPTS / SCAN_FILE)

    def test_builder_reproduces_committed_baseline_byte_for_byte(self):
        _doc, text = npb.build_baseline_from_dir(RECEIPTS)
        self.assertEqual(text, BASELINE_PATH.read_text(encoding="utf-8"))

    def test_builder_missing_or_duplicate_receipts_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                npb.build_baseline_from_dir(tmp)
            (Path(tmp) / SCAN_FILE).write_text("{}", encoding="utf-8")
            with self.assertRaises(ValueError):
                npb.build_baseline_from_dir(tmp)

    def test_builder_rejects_incomplete_scan(self):
        census, scan = self._receipts()
        scan["complete"] = False
        with self.assertRaises(ValueError):
            npb.build_baseline(census, scan)

    def test_builder_rejects_wrong_schema(self):
        census, scan = self._receipts()
        scan["schema"] = "ksgt.nikl.other.v1"
        with self.assertRaises(ValueError):
            npb.build_baseline(census, scan)
        census, scan = self._receipts()
        census["schema"] = "ksgt.nikl.other.v1"
        with self.assertRaises(ValueError):
            npb.build_baseline(census, scan)

    def test_builder_rejects_occurrence_and_ending_sum_mismatch(self):
        census, scan = self._receipts()
        scan["totals"]["documents"] += 1
        with self.assertRaises(ValueError):
            npb.build_baseline(census, scan)
        census, scan = self._receipts()
        scan["sentence_endings"]["counts"]["DA"] += 1
        with self.assertRaises(ValueError):
            npb.build_baseline(census, scan)

    def test_builder_rejects_nonzero_error_counts(self):
        census, scan = self._receipts()
        scan["totals"]["json_errors"] = 1
        with self.assertRaises(ValueError):
            npb.build_baseline(census, scan)

class DeltaDiagnosticTests(unittest.TestCase):
    def setUp(self):
        self.base = _baseline()

    def test_baseline_against_itself_is_pass_in_range(self):
        result = npb.prose_rhythm_delta(_draft(), self.base)
        self.assertEqual(result["status"], "PASS")
        self.assertEqual(result["flags"], [])
        for axis in npb.AXIS_ORDER:
            self.assertEqual(result["axes"][axis]["band"], "IN_RANGE", axis)
            self.assertEqual(result["axes"][axis]["ratio"], 1.0, axis)
            self.assertEqual(result["axes"][axis]["delta"], 0.0, axis)

    def test_flattening_profile_flags_below_baseline(self):
        flat = _draft(le8_count=0, le8_share=0.0, le16_share=0.30, da_share=0.95, ending_entropy_bits=0.35,
                      sentence_length_chars={"cv": 0.19}, sentence_length_eojeol={"cv": 0.19})
        result = npb.prose_rhythm_delta(flat, self.base)
        codes = {f["code"] for f in result["flags"]}
        self.assertEqual(codes, {
            "FLATTENING_CV_CHARS_STRONG_LOW", "FLATTENING_CV_EOJEOL_STRONG_LOW", "FLATTENING_LE8_SHARE_STRONG_LOW",
            "FLATTENING_LE16_SHARE_LOW", "FLATTENING_ENDING_ENTROPY_BITS_STRONG_LOW", "FLATTENING_DA_SHARE_STRONG_HIGH"})
        self.assertEqual(result["status"], "FAIL")
        self.assertEqual({f["direction"] for f in result["flags"]}, {"FLATTENING"})
        self.assertEqual(result["r928_axis_checks"]["sentence_cv_eojeol"]["status"], "FAIL")
        self.assertEqual(result["r928_axis_checks"]["short_share_le8_eojeol"]["status"], "PASS")
        self.assertEqual(result["r928_axis_checks"]["no_short_sentence"]["status"], "WARN")

    def test_over_correction_profile_flags_above_baseline(self):
        choppy = _draft(le8_count=22, le8_share=0.55, le16_share=0.80, da_share=0.35, ending_entropy_bits=1.9,
                        sentence_length_chars={"cv": 1.5}, sentence_length_eojeol={"cv": 1.45})
        result = npb.prose_rhythm_delta(choppy, self.base)
        codes = {f["code"] for f in result["flags"]}
        self.assertEqual(codes, {
            "OVER_CORRECTION_CV_CHARS_STRONG_HIGH", "OVER_CORRECTION_CV_EOJEOL_STRONG_HIGH",
            "OVER_CORRECTION_LE8_SHARE_STRONG_HIGH", "OVER_CORRECTION_LE16_SHARE_HIGH",
            "OVER_CORRECTION_ENDING_ENTROPY_BITS_STRONG_HIGH"})
        self.assertEqual(result["status"], "FAIL")
        self.assertEqual(result["axes"]["da_share"]["band"], "LOW")
        self.assertEqual(result["axes"]["da_share"]["direction"], "NONE")
        self.assertEqual(result["r928_axis_checks"]["short_share_le8_eojeol"]["status"], "WARN")

    def test_uniform_short_sentences_flag_both_directions(self):
        text = " ".join(["어제 그는 집에 갔다."] * 8)
        result = npb.prose_rhythm_delta(npb.measure_text(text), self.base)
        directions = {f["direction"] for f in result["flags"]}
        self.assertEqual(directions, {"FLATTENING", "OVER_CORRECTION"})
        self.assertIn("FLATTENING_CV_EOJEOL_STRONG_LOW", {f["code"] for f in result["flags"]})
        self.assertIn("OVER_CORRECTION_LE8_SHARE_STRONG_HIGH", {f["code"] for f in result["flags"]})

    def test_low_da_share_dialogue_is_not_flagged(self):
        result = npb.prose_rhythm_delta(_draft(da_share=0.55), self.base)
        self.assertEqual(result["axes"]["da_share"]["band"], "LOW")
        self.assertEqual(result["axes"]["da_share"]["direction"], "NONE")
        self.assertEqual((result["flags"], result["status"]), ([], "PASS"))

    def test_band_edges(self):
        self.assertEqual(npb.ratio_band(0.4999), "STRONG_LOW")
        self.assertEqual(npb.ratio_band(0.50), "LOW")
        self.assertEqual(npb.ratio_band(0.80), "IN_RANGE")
        self.assertEqual(npb.ratio_band(1.25), "IN_RANGE")
        self.assertEqual(npb.ratio_band(1.2501), "HIGH")
        self.assertEqual(npb.ratio_band(1.60), "HIGH")
        self.assertEqual(npb.ratio_band(1.6001), "STRONG_HIGH")
        self.assertEqual(npb.da_ratio_band(0.6999), "LOW")
        self.assertEqual(npb.da_ratio_band(0.70), "IN_RANGE")
        self.assertEqual(npb.da_ratio_band(1.0), "IN_RANGE")
        self.assertEqual(npb.da_ratio_band(1.0001), "HIGH")
        self.assertEqual(npb.da_ratio_band(1.10), "STRONG_HIGH")

    def test_fewer_than_five_sentences_is_not_applicable(self):
        result = npb.prose_rhythm_delta(_draft(n_sentences=4), self.base)
        self.assertEqual(result["status"], "NOT_APPLICABLE")
        self.assertEqual(result["flags"], [])
        self.assertEqual({a["direction"] for a in result["axes"].values()}, {"NOT_SCORED"})
        self.assertEqual(result["r928_axis_checks"]["sentence_cv_eojeol"]["status"], "NOT_APPLICABLE")

    def test_result_has_no_composite_score_and_lists_every_axis(self):
        result = npb.prose_rhythm_delta(_draft(), self.base)
        self.assertEqual(list(result["axes"]), list(npb.AXIS_ORDER))
        self.assertEqual([k for k in result if "score" in k.lower()], [])
        self.assertEqual(result["schema"], npb.DELTA_SCHEMA)
        self.assertEqual(result["baseline_id"], self.base["baseline_id"])

class CliTests(unittest.TestCase):
    def test_cli_text_returns_delta_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            draft = Path(tmp) / "draft.txt"
            draft.write_text("그는 잠시 멈춰 섰다. 비가 내리고 있었다. 오래된 놀이터는 조용했다. "
                             "그녀가 문득 물었다. 그는 대답하지 않았다. 바람만 불었다.\n", encoding="utf-8")
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(draft)],
                                  capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        self.assertEqual(result["schema"], npb.DELTA_SCHEMA)
        self.assertEqual(result["n_sentences"], 6)

    def test_cli_build_baseline_matches_committed_artifact(self):
        proc = subprocess.run([sys.executable, str(TOOL), "--build-baseline", str(RECEIPTS)],
                              capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(proc.stdout, BASELINE_PATH.read_text(encoding="utf-8"))

    def test_cli_missing_text_file_returns_two(self):
        proc = subprocess.run([sys.executable, str(TOOL), "--text", str(ROOT / "no_such_draft.txt")],
                              capture_output=True, text=True)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("error:", proc.stderr)

    def test_cli_rejects_bad_baseline_schema(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "bad.json"
            bad.write_text('{"schema": "other"}', encoding="utf-8")
            draft = Path(tmp) / "draft.txt"
            draft.write_text("그는 갔다. 비가 왔다. 바람이 불었다. 그녀가 웃었다. 다시 걸었다. 집에 닿았다.\n",
                             encoding="utf-8")
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(draft), "--baseline", str(bad)],
                                  capture_output=True, text=True)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("baseline schema", proc.stderr)


if __name__ == "__main__":
    unittest.main()
