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


class BandTransitionTests(unittest.TestCase):
    def test_transition_counts_and_sequence(self):
        records = _records([3, 20, 10, 30, 5])
        trans = pdd.band_transition(records)
        self.assertEqual(trans["macro_sequence"], "SLMLS")
        self.assertEqual(trans["n_pairs"], 4)
        self.assertEqual(trans["transition_counts"]["S"]["L"], 1)
        self.assertEqual(trans["transition_counts"]["L"]["M"], 1)
        self.assertEqual(trans["transition_counts"]["M"]["L"], 1)
        self.assertEqual(trans["transition_counts"]["L"]["S"], 1)
        self.assertEqual(trans["same_band_observed_share"], 0.0)
        self.assertEqual(trans["same_band_expected_share"], 0.36)

    def test_z_matches_hand_computed_value_on_short_sequence(self):
        # SSMLMLML: counts S=2, M=3, L=3, one repeat (S-S); q=0.34375, r=0.12109375, E=2.40625
        trans = pdd.band_transition(_records([5, 6, 12, 20, 12, 20, 12, 20]))
        expected_z = (1 - 7 * 0.34375) / (7 * 0.34375 * 0.65625 + 2 * 6 * (0.12109375 - 0.34375 ** 2)) ** 0.5
        self.assertEqual(trans["macro_sequence"], "SSMLMLML")
        self.assertEqual(trans["z"], round(expected_z, 4))
        self.assertLess(trans["z"], 0.0)

    def test_repeat_ratio_and_observed_share_agree_with_matrix(self):
        trans = pdd.band_transition(_records([5, 12, 20, 20, 12, 20]))
        self.assertEqual(trans["macro_sequence"], "SMLLML")
        self.assertEqual(trans["same_band_observed_share"], 0.2)
        self.assertAlmostEqual(trans["repeat_ratio"],
                               trans["same_band_observed_share"] / trans["same_band_expected_share"], places=3)

    def test_fewer_than_eight_sentences_has_no_z_or_flag(self):
        trans = pdd.band_transition(_records([5, 20, 5, 20, 5, 20, 5]))
        self.assertIsNone(trans["z"])
        self.assertIsNone(trans["flag"])
        self.assertEqual(trans["direction"], "NONE")

    def test_single_band_sequence_has_no_z(self):
        trans = pdd.band_transition(_records([5] * 12))
        self.assertIsNone(trans["z"])
        self.assertEqual(trans["same_band_expected_share"], 1.0)
        self.assertIsNone(trans["flag"])

    def test_warn_band_between_two_and_three_sigma(self):
        clustered = pdd.band_transition(_records([5] * 8 + [12] * 4))
        self.assertEqual(clustered["macro_sequence"], "SSSSSSSSMMMM")
        self.assertEqual(clustered["z"], 2.1706)
        self.assertEqual(clustered["flag"]["code"], "FLATTENING_BAND_TRANSITION_CLUSTERED")
        self.assertEqual(clustered["flag"]["severity"], "WARN")
        alternating = pdd.band_transition(_records([5, 5, 5, 12, 5, 12, 5, 12, 5, 12, 5, 12]))
        self.assertEqual(alternating["z"], -2.1513)
        self.assertEqual(alternating["flag"]["code"], "OVER_CORRECTION_BAND_TRANSITION_ALTERNATING")
        self.assertEqual(alternating["flag"]["severity"], "WARN")

    def test_metronome_fixture_flags_alternation_strong(self):
        _old, new = _run("marginal_matched_metronome")
        trans = new["band_transition"]
        self.assertEqual(trans["z"], -3.4286)
        self.assertEqual(trans["direction"], "OVER_CORRECTION")
        self.assertEqual(trans["flag"]["severity"], "STRONG")
        self.assertIn("OVER_CORRECTION_BAND_TRANSITION_ALTERNATING", [f["code"] for f in new["flags"]])

    def test_block_sorted_clone_flags_cluster_strong(self):
        _old, new = _run("block_sorted_clone")
        trans = new["band_transition"]
        self.assertEqual(trans["z"], 4.969)
        self.assertEqual(trans["direction"], "FLATTENING")
        self.assertEqual(trans["flag"]["severity"], "STRONG")
        self.assertIn("FLATTENING_BAND_TRANSITION_CLUSTERED", [f["code"] for f in new["flags"]])


class EndingWallAndDialogueTests(unittest.TestCase):
    def test_longest_da_run_counts_consecutive_da_sentences(self):
        records = _records([10] * 8, endings=["DA", "DA", "YO", "DA", "DA", "DA", "DA", "NIDA"])
        runs = pdd.ending_runs(records)
        self.assertEqual(runs["longest_da_run"], 4)
        self.assertEqual(runs["longest_da_run_share"], 0.5)
        self.assertIsNone(runs["windowed_entropy_min_bits"])
        self.assertIsNone(runs["flag"])

    def test_window_entropy_all_da_is_zero_and_strong_flag(self):
        records = _records([10] * 10, endings=["DA"] * 10)
        runs = pdd.ending_runs(records)
        self.assertEqual(runs["n_windows"], 1)
        self.assertEqual(runs["windowed_entropy_min_bits"], 0.0)
        self.assertEqual(runs["flag"]["code"], "FLATTENING_ENDING_WALL_WINDOW_STRONG_LOW")
        self.assertEqual(runs["flag"]["severity"], "STRONG")

    def test_window_with_nine_da_and_one_yo_is_low_warn(self):
        records = _records([10] * 10, endings=["DA"] * 9 + ["YO"])
        runs = pdd.ending_runs(records)
        expected = -0.9 * math.log2(0.9) - 0.1 * math.log2(0.1)
        self.assertEqual(runs["windowed_entropy_min_bits"], round(expected, 5))
        self.assertEqual(runs["flag"]["code"], "FLATTENING_ENDING_WALL_WINDOW_LOW")
        self.assertEqual(runs["flag"]["severity"], "WARN")

    def test_sliding_windows_use_both_ends_of_a_text(self):
        endings = ["YO", "NIDA"] * 5 + ["DA"] * 10 + ["YO", "NIDA"] * 5
        runs = pdd.ending_runs(_records([10] * 20, endings=endings))
        self.assertEqual(runs["n_windows"], 11)
        self.assertEqual(runs["windowed_entropy_min_bits"], 0.0)
        self.assertEqual(runs["longest_da_run"], 10)

    def test_da_wall_fixture_flags_wall_strong(self):
        _old, new = _run("da_wall_block")
        runs = new["ending_runs"]
        self.assertEqual(runs["longest_da_run"], 18)
        self.assertEqual(runs["windowed_entropy_min_bits"], 0.0)
        self.assertIn("FLATTENING_ENDING_WALL_WINDOW_STRONG_LOW", [f["code"] for f in new["flags"]])

    def test_natural_fixture_has_no_wall(self):
        _old, new = _run("natural_mixed")
        self.assertEqual(new["ending_runs"]["longest_da_run"], 3)
        self.assertEqual(new["ending_runs"]["windowed_entropy_min_bits"], 0.72193)
        self.assertIsNone(new["ending_runs"]["flag"])

    def test_dialogue_split_on_natural_fixture(self):
        _old, new = _run("natural_mixed")
        split = new["dialogue_split"]
        self.assertEqual(split["quoted_sentence_share"], 0.25)
        self.assertEqual((split["n_quoted"], split["n_narration"]), (5, 15))
        self.assertEqual(split["dialogue_ending_entropy_bits"], 1.52193)
        self.assertEqual(split["narration_ending_entropy_bits"], 0.0)
        self.assertEqual((split["dialogue_da_share"], split["narration_da_share"]), (0.0, 1.0))
        self.assertEqual(split["baseline_status"], "NOT_AVAILABLE_IN_SOURCE_RECEIPT")
        self.assertFalse(any("DIALOGUE" in f["code"] for f in new["flags"]))

    def test_question_surface_is_descriptive_and_never_flags(self):
        _old, natural = _run("natural_mixed")
        q = natural["question_surface"]
        self.assertEqual(q["question_sentence_share"], 0.05)
        self.assertEqual(q["baseline_kka_nya_share"], 0.0065)
        self.assertEqual(q["ratio_to_baseline"], 7.6923)
        self.assertEqual(q["direction"], "NONE")
        _old, staccato = _run("overcorrected_staccato")
        self.assertEqual(staccato["question_surface"]["question_sentence_share"], 0.125)
        self.assertFalse(any("QUESTION" in f["code"] for f in staccato["flags"]))


class GlobalDaRunTests(unittest.TestCase):
    def test_existing_fixture_runs_are_not_a_substitute_for_other_axes(self):
        expected = {
            "natural_mixed": (3, 3, 9, 19, "PASS"),
            "block_sorted_clone": (7, 7, 11, 19, "FAIL"),
            "marginal_matched_metronome": (6, 6, 14, 23, "FAIL"),
            "da_wall_block": (18, 18, 17, 23, "FAIL"),
            "overcorrected_staccato": (2, 2, 3, 15, "FAIL"),
        }
        for fid, (maximum, p95, pairs, denominator, status) in expected.items():
            with self.subTest(fixture=fid):
                _old, doc = _run(fid)
                run = doc["ending_runs"]
                self.assertEqual((run["longest_da_run"], run["p95_da_run"],
                                  run["n_da_consecutive_pairs"], run["n_adjacent_pairs"]),
                                 (maximum, p95, pairs, denominator))
                self.assertAlmostEqual(run["da_consecutive_pair_share"], pairs / denominator, places=5)
                self.assertEqual(doc["status"], status)

    def test_real_wall_stays_one_run_when_reflowed_into_six_paragraphs(self):
        original = _text("da_wall_block")
        sentences = npb.split_sentences(original)
        reflow = "\n\n".join(" ".join(sentences[i:i+4]) for i in range(0, 24, 4))
        records = pdd.sentence_records(reflow)
        self.assertEqual(len(records), 24)
        run = pdd.ending_runs(records)
        self.assertEqual((run["longest_da_run"], run["p95_da_run"]), (18, 18))
        self.assertEqual((run["n_paragraph_boundary_pairs"], run["n_cross_paragraph_da_pairs"]), (5, 4))
        self.assertEqual(run["n_da_consecutive_pairs"], 17)
        self.assertEqual(run["flag"]["code"], "FLATTENING_ENDING_WALL_WINDOW_STRONG_LOW")

    def test_p95_nearest_rank_includes_singletons_and_keeps_tail(self):
        ends = ["DA", "YO"] * 19 + ["DA"] * 8
        run = pdd.ending_runs(_records([10] * len(ends), ends))
        self.assertEqual((run["n_da_runs"], run["p95_da_run"], run["longest_da_run"]), (20, 1, 8))
        self.assertEqual(run["n_da_consecutive_pairs"], 7)
        self.assertIsNone(run["n_cross_paragraph_da_pairs"])

    def test_empty_singleton_and_no_da_denominators(self):
        for ends, p95, share in [([], None, None), (["DA"], 1, None),
                                 (["YO"], None, None), (["YO", "NIDA"], None, 0.0)]:
            with self.subTest(ends=ends):
                run = pdd.ending_runs(_records([1] * len(ends), ends))
                self.assertEqual((run["p95_da_run"], run["da_consecutive_pair_share"]), (p95, share))
                self.assertEqual(run["n_da_consecutive_pairs"], 0)

    def test_human_public_domain_excerpt_is_not_a_calibrated_wall_verdict(self):
        # Hyun Jin-geon, 동정 (1926), public domain, Wikisource oldid=123486.
        # Small contiguous excerpt; original paragraph break and spelling retained.
        text = ("나는 타고 배겼다.\n\n올리갈 적에는 무사하였다. "
                "그러나, 그 학교의 방문을 마치고 돌아올 때에 는 무사치 않았다 .")
        run = pdd.ending_runs(pdd.sentence_records(text))
        self.assertEqual((run["longest_da_run"], run["p95_da_run"]), (3, 3))
        self.assertEqual(run["n_cross_paragraph_da_pairs"], 1)
        self.assertEqual(run["da_consecutive_pair_share"], 1.0)
        self.assertIsNone(run["flag"])

    def test_aesthetic_overcorrection_cannot_buy_a_good_verdict_with_zero_da(self):
        text = ("빛이여. 물빛이여! 바람은 어디로? 온통 은빛. 어찌 그럴까? "
                "한 줌의 적막. 달빛뿐. 그리운가? 아아, 별이여! 저 멀리. "
                "흩어지는 꽃잎. 꿈일까?")
        doc = pdd.discourse_diagnostics(pdd.sentence_records(text), _baseline())
        run = doc["ending_runs"]
        self.assertEqual((run["longest_da_run"], run["p95_da_run"]), (0, None))
        self.assertEqual(run["da_consecutive_pair_share"], 0.0)
        self.assertIn("OVER_CORRECTION_BAND_HISTOGRAM_S_STRONG_HIGH",
                      [f["code"] for f in doc["flags"]])
        self.assertEqual(doc["status"], "FAIL")


class FixtureCounterexampleTests(unittest.TestCase):
    IDS = {"natural_mixed", "block_sorted_clone", "marginal_matched_metronome", "da_wall_block",
           "flat_ai_like", "overcorrected_staccato"}

    def test_fixture_file_is_complete_and_labeled_synthetic(self):
        doc = npb.load_json(FIXTURE_PATH)
        self.assertEqual({f["id"] for f in doc["fixtures"]}, self.IDS)
        self.assertEqual(doc["fixture_count"], 6)
        self.assertIn("SYNTHETIC TEST FIXTURE", doc["provenance"])
        self.assertTrue(all(f["synthetic_only"] is True for f in doc["fixtures"]))
        self.assertEqual(doc["baseline_id"], _baseline()["baseline_id"])

    def test_old_six_axis_diagnostic_is_permutation_invariant(self):
        old_nat, new_nat = _run("natural_mixed")
        old_blk, new_blk = _run("block_sorted_clone")
        self.assertEqual(old_nat["status"], "PASS")
        self.assertEqual(old_blk["status"], "PASS")
        self.assertEqual(old_nat["axes"], old_blk["axes"])
        self.assertEqual((new_nat["status"], new_nat["flags"]), ("PASS", []))
        self.assertEqual(new_blk["status"], "FAIL")

    def test_metronome_passes_old_and_fails_new(self):
        old, new = _run("marginal_matched_metronome")
        self.assertEqual((old["status"], old["flags"]), ("PASS", []))
        self.assertEqual(new["status"], "FAIL")
        self.assertEqual([f["code"] for f in new["flags"]], ["OVER_CORRECTION_BAND_TRANSITION_ALTERNATING"])

    def test_da_wall_passes_old_and_fails_new(self):
        old, new = _run("da_wall_block")
        self.assertEqual((old["status"], old["flags"]), ("PASS", []))
        self.assertEqual(new["status"], "FAIL")
        self.assertEqual([f["code"] for f in new["flags"]], ["FLATTENING_ENDING_WALL_WINDOW_STRONG_LOW"])

    def test_flat_fixture_is_flagged_by_both_diagnostics(self):
        old, new = _run("flat_ai_like")
        self.assertEqual(old["status"], "FAIL")
        self.assertIn("FLATTENING_CV_EOJEOL_STRONG_LOW", [f["code"] for f in old["flags"]])
        self.assertIn("FLATTENING_LE8_SHARE_STRONG_LOW", [f["code"] for f in old["flags"]])
        self.assertEqual(old["r928_axis_checks"]["sentence_cv_eojeol"]["status"], "WARN")
        self.assertEqual(new["status"], "FAIL")
        self.assertIn("FLATTENING_BAND_HISTOGRAM_S_STRONG_LOW", [f["code"] for f in new["flags"]])

    def test_staccato_fixture_is_flagged_by_both_diagnostics(self):
        old, new = _run("overcorrected_staccato")
        self.assertEqual(old["status"], "FAIL")
        flags = [f["code"] for f in old["flags"]]
        self.assertIn("OVER_CORRECTION_LE8_SHARE_STRONG_HIGH", flags)
        self.assertIn("OVER_CORRECTION_ENDING_ENTROPY_BITS_STRONG_HIGH", flags)
        self.assertEqual(new["status"], "FAIL")
        new_flags = [f["code"] for f in new["flags"]]
        self.assertIn("OVER_CORRECTION_BAND_HISTOGRAM_S_STRONG_HIGH", new_flags)
        self.assertIn("OVER_CORRECTION_BAND_TRANSITION_ALTERNATING", new_flags)

    def test_recorded_fixture_statuses_match_computed_statuses(self):
        for fixture_id in self.IDS:
            old, new = _run(fixture_id)
            fixture = _fixtures()[fixture_id]
            with self.subTest(fixture=fixture_id):
                self.assertEqual(fixture["recorded_old_six_axis_status"], old["status"])
                self.assertEqual(fixture["recorded_new_diagnostics_status"], new["status"])

    def test_status_rollup_warn_and_not_applicable_and_no_composite_score(self):
        base = _baseline()
        records = _records([5, 6, 10, 11, 12, 13, 20, 21, 22, 23, 24, 25, 26],
                           endings=["DA", "YO", "DA", "NIDA", "DA", "EO_A", "DA", "YO",
                                    "DA", "NIDA", "DA", "YO", "DA"])
        doc = pdd.discourse_diagnostics(records, base)
        self.assertEqual(doc["status"], "WARN")
        self.assertTrue(doc["flags"])
        self.assertTrue(all(f["severity"] == "WARN" for f in doc["flags"]))
        tiny = pdd.discourse_diagnostics(_records([5, 20, 5, 20]), base)
        self.assertEqual((tiny["status"], tiny["flags"]), ("NOT_APPLICABLE", []))
        self.assertEqual([k for k in tiny if "score" in k.lower()], [])
        self.assertNotIn('"score"', npb.dump_json(doc).lower())
        self.assertEqual(doc["evidence_labels"]["baseline_shares"].split()[0], "FACT")


class CliTests(unittest.TestCase):
    def test_cli_text_returns_diagnostics_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            draft = Path(tmp) / "draft.txt"
            draft.write_text(_text("natural_mixed"), encoding="utf-8")
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(draft)],
                                  capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        self.assertEqual(result["schema"], pdd.DIAGNOSTICS_SCHEMA)
        self.assertEqual((result["n_sentences"], result["status"]), (20, "PASS"))
        self.assertNotIn("prose_rhythm_delta", result)

    def test_cli_with_rhythm_includes_the_six_axis_delta(self):
        with tempfile.TemporaryDirectory() as tmp:
            draft = Path(tmp) / "draft.txt"
            out = Path(tmp) / "out.json"
            draft.write_text(_text("marginal_matched_metronome"), encoding="utf-8")
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(draft), "--with-rhythm", "--out", str(out)],
                                  capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertEqual(proc.stdout, "")
            result = json.loads(out.read_text(encoding="utf-8"))
        self.assertEqual(result["prose_rhythm_delta"]["schema"], npb.DELTA_SCHEMA)
        self.assertEqual(result["prose_rhythm_delta"]["status"], "PASS")
        self.assertEqual(result["status"], "FAIL")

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
            draft.write_text(_text("natural_mixed"), encoding="utf-8")
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(draft), "--baseline", str(bad)],
                                  capture_output=True, text=True)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("baseline schema", proc.stderr)


if __name__ == "__main__":
    unittest.main()
