#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Unit tests for tools/ksgt_prose_audit.py — the unified stratum-aware audit gate (stdlib unittest only)."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import nikl_prose_baseline as npb  # noqa: E402
import ksgt_prose_audit as audit  # noqa: E402

NEW_FIXTURE = ROOT / "tests" / "fixtures" / "prose_audit_strata_counterexamples_20261231.json"
OLD_FIXTURE = ROOT / "tests" / "fixtures" / "prose_rhythm_counterexamples_20261231.json"
TOOL = ROOT / "tools" / "ksgt_prose_audit.py"
INVENTORY = ("written_diverse_human_control", "written_polished_ending_wall",
             "written_polished_block_sorted", "written_polished_alternating")


def _strata():
    return npb.load_strata()


def _fixtures(path=NEW_FIXTURE):
    doc = npb.load_json(path)
    return doc, {f["id"]: f for f in doc["fixtures"]}


def _text(fid):
    return _fixtures()[1][fid]["text"]


def _audit(fid, stratum="written"):
    return audit.audit_text(_text(fid), stratum, _strata())


def _old_text(fid):
    return {f["id"]: f["text"] for f in npb.load_json(OLD_FIXTURE)["fixtures"]}[fid]


def _has_score_key(obj):
    if isinstance(obj, dict):
        return "score" in obj or any(_has_score_key(v) for v in obj.values())
    if isinstance(obj, list):
        return any(_has_score_key(v) for v in obj)
    return False


class GateLogicTests(unittest.TestCase):
    def test_classify_maps_every_status_pair_to_one_review_cell(self):
        cases = {("PASS", "PASS"): "PASS_BOTH", ("FAIL", "PASS"): "MARGINAL_ONLY",
                 ("WARN", "PASS"): "MARGINAL_ONLY", ("PASS", "FAIL"): "DISCOURSE_ONLY",
                 ("PASS", "WARN"): "DISCOURSE_ONLY", ("WARN", "WARN"): "BOTH_FLAGGED",
                 ("FAIL", "WARN"): "BOTH_FLAGGED", ("NOT_APPLICABLE", "PASS"): "NOT_APPLICABLE",
                 ("PASS", "NOT_APPLICABLE"): "NOT_APPLICABLE"}
        for (m, d), expected in cases.items():
            with self.subTest(pair=(m, d)):
                self.assertEqual(audit.classify(m, d), expected)

    def test_combined_status_precedence(self):
        self.assertEqual(audit.combined_status("FAIL", "PASS"), "FAIL")
        self.assertEqual(audit.combined_status("PASS", "WARN"), "WARN")
        self.assertEqual(audit.combined_status("WARN", "FAIL"), "FAIL")
        self.assertEqual(audit.combined_status("PASS", "PASS"), "PASS")
        self.assertEqual(audit.combined_status("NOT_APPLICABLE", "FAIL"), "NOT_APPLICABLE")

    def test_resolve_baseline_global_stratum_and_no_match(self):
        base, info = audit.resolve_baseline("global")
        self.assertEqual(base["baseline_id"], "nikl_gz_prose_20261231")
        self.assertEqual((info["group"], info["key"]), ("global", "global"))
        base, info = audit.resolve_baseline("written", _strata())
        self.assertEqual(info["matched"], "by_genre:written")
        self.assertEqual((info["documents"], info["sentences"]), (20101, 40294422))
        self.assertEqual(base["baseline_id"], "nikl_gz_prose_strata_20261231:by_genre:written")
        with self.assertRaises(ValueError) as ctx:
            audit.resolve_baseline("spoken", _strata())
        self.assertIn("NO_STRATUM_MATCH", str(ctx.exception))

    def test_audit_document_has_two_layers_and_no_composite_score(self):
        doc = _audit("written_diverse_human_control")
        for key in ("schema", "baseline", "marginal_status", "discourse_status", "combined_status",
                    "classification", "marginal", "discourse", "stratum_caveats", "evidence_labels"):
            self.assertIn(key, doc)
        self.assertEqual(doc["schema"], audit.AUDIT_SCHEMA)
        self.assertIs(doc["no_composite_score"], True)
        self.assertFalse(_has_score_key(doc))

    def test_too_short_text_is_not_applicable(self):
        doc = audit.audit_text("짧다. 둘째다. 셋째다.", "written", _strata())
        self.assertEqual((doc["marginal_status"], doc["discourse_status"]), ("NOT_APPLICABLE", "NOT_APPLICABLE"))
        self.assertEqual(doc["classification"], "NOT_APPLICABLE")


class WrittenStratumTests(unittest.TestCase):
    def test_written_positive_control_passes_both_layers_without_over_correction(self):
        doc = _audit("written_diverse_human_control")
        self.assertEqual(doc["n_sentences"], 26)
        self.assertEqual((doc["marginal_status"], doc["discourse_status"]), ("PASS", "PASS"))
        self.assertEqual((doc["combined_status"], doc["classification"]), ("PASS", "PASS_BOTH"))
        self.assertEqual((doc["marginal_flag_codes"], doc["discourse_flag_codes"]), ([], []))

    def test_ending_wall_counterexample_is_discourse_only(self):
        doc = _audit("written_polished_ending_wall")
        self.assertEqual(doc["marginal_status"], "PASS")
        self.assertEqual(doc["discourse_status"], "FAIL")
        self.assertEqual(doc["classification"], "DISCOURSE_ONLY")
        self.assertEqual(doc["discourse_flag_codes"], ["FLATTENING_ENDING_WALL_WINDOW_STRONG_LOW"])
        runs = doc["discourse"]["ending_runs"]
        self.assertEqual(runs["windowed_entropy_min_bits"], 0.0)
        self.assertGreaterEqual(runs["longest_da_run"], 10)
        self.assertLess(abs(doc["discourse"]["band_transition"]["z"]), audit.pdd.TRANSITION_Z)

    def test_block_sorted_counterexample_is_discourse_only_transition(self):
        doc = _audit("written_polished_block_sorted")
        self.assertEqual((doc["marginal_status"], doc["classification"]), ("PASS", "DISCOURSE_ONLY"))
        self.assertEqual(doc["discourse_flag_codes"], ["FLATTENING_BAND_TRANSITION_CLUSTERED"])
        self.assertGreaterEqual(doc["discourse"]["band_transition"]["z"], audit.pdd.TRANSITION_Z_STRONG)
        self.assertEqual(doc["discourse"]["ending_runs"]["flag"], None)

    def test_alternating_counterexample_is_discourse_only_overcorrection(self):
        doc = _audit("written_polished_alternating")
        self.assertEqual((doc["marginal_status"], doc["classification"]), ("PASS", "DISCOURSE_ONLY"))
        self.assertEqual(doc["discourse_flag_codes"], ["OVER_CORRECTION_BAND_TRANSITION_ALTERNATING"])
        self.assertLessEqual(doc["discourse"]["band_transition"]["z"], -audit.pdd.TRANSITION_Z_STRONG)

    def test_order_only_inventory_shares_identical_marginal_axes(self):
        docs = [_audit(fid) for fid in INVENTORY]
        axes = [{k: v["draft"] for k, v in doc["marginal"]["axes"].items()} for doc in docs]
        for other in axes[1:]:
            self.assertEqual(other, axes[0])
        self.assertEqual([doc["marginal_status"] for doc in docs], ["PASS"] * 4)
        self.assertEqual([doc["classification"] for doc in docs],
                         ["PASS_BOTH", "DISCOURSE_ONLY", "DISCOURSE_ONLY", "DISCOURSE_ONLY"])
        self.assertEqual(len({doc["discourse"]["band_transition"]["macro_sequence"] for doc in docs}), 4)

    def test_newspaper_control_passes_newspaper_and_fails_written(self):
        self.assertEqual(_audit("newspaper_style_control", "newspaper")["classification"], "PASS_BOTH")
        doc = _audit("newspaper_style_control", "written")
        self.assertEqual(doc["classification"], "BOTH_FLAGGED")
        self.assertEqual(doc["combined_status"], "FAIL")
        self.assertEqual(doc["n_sentences"], 25)

    def test_spoken_dialogue_gap_control_documents_the_missing_stratum(self):
        doc = _audit("spoken_dialogue_gap_control", "written")
        self.assertEqual(doc["classification"], "BOTH_FLAGGED")
        self.assertIn("OVER_CORRECTION_LE8_SHARE_STRONG_HIGH", doc["marginal_flag_codes"])
        with self.assertRaises(ValueError):
            audit.resolve_baseline("spoken", _strata())

    def test_recorded_fixture_statuses_recompute_under_written(self):
        _doc, fixtures = _fixtures()
        for fid, fixture in fixtures.items():
            with self.subTest(fixture=fid):
                self.assertIs(fixture["synthetic_only"], True)
                doc = _audit(fid)
                self.assertEqual(doc["marginal_status"], fixture["recorded_written_marginal_status"])
                self.assertEqual(doc["discourse_status"], fixture["recorded_written_discourse_status"])
                self.assertEqual(doc["combined_status"], fixture["recorded_written_combined_status"])
                self.assertEqual(doc["classification"], fixture["recorded_written_classification"])
                self.assertEqual(doc["marginal_flag_codes"], fixture["recorded_written_marginal_flags"])
                self.assertEqual(doc["discourse_flag_codes"], fixture["recorded_written_discourse_flags"])
        news = fixtures["newspaper_style_control"]
        self.assertEqual(_audit("newspaper_style_control", "newspaper")["classification"],
                         news["recorded_newspaper_classification"])
        old = {f["id"]: f for f in npb.load_json(OLD_FIXTURE)["fixtures"]}
        self.assertEqual(audit.audit_text(old["flat_ai_like"]["text"], "written", _strata())["classification"],
                         "BOTH_FLAGGED")
        self.assertEqual(audit.audit_text(old["natural_mixed"]["text"], "global", _strata())["classification"],
                         "PASS_BOTH")


class SensitivityTests(unittest.TestCase):
    def _all_drafts(self):
        old = {f["id"]: f["text"] for f in npb.load_json(OLD_FIXTURE)["fixtures"]}
        new = {f["id"]: f["text"] for f in npb.load_json(NEW_FIXTURE)["fixtures"]}
        old.update(new)
        return old

    def _suite(self):
        return {fid: audit.audit_sensitivity(text, _strata()) for fid, text in self._all_drafts().items()}

    def test_sensitivity_covers_global_plus_eleven_strata(self):
        doc = audit.audit_sensitivity(_text("written_diverse_human_control"), _strata())
        self.assertEqual(doc["schema"], audit.SENSITIVITY_SCHEMA)
        self.assertEqual(len(doc["rows"]), 12)
        self.assertEqual(doc["rows"][0]["stratum"], "global")
        self.assertEqual(len(doc["groups"]["by_genre"]["strata"]), 2)
        self.assertEqual(len(doc["groups"]["by_format"]["strata"]), 2)
        self.assertEqual(len(doc["groups"]["by_edition_year"]["strata"]), 7)
        self.assertEqual(doc["format_confound"]["baseline_axis_ratio_json_over_csv"]["le16_share"], 1.942)

    def test_sensitivity_written_control_flips_between_the_two_genre_strata(self):
        doc = audit.audit_sensitivity(_text("written_diverse_human_control"), _strata())
        genre = doc["groups"]["by_genre"]
        self.assertEqual(genre["classifications"], {"newspaper": "BOTH_FLAGGED", "written": "PASS_BOTH"})
        self.assertIs(genre["all_agree"], False)
        by_label = {row["stratum"]: row for row in doc["rows"]}
        self.assertEqual(by_label["global"]["classification"], "BOTH_FLAGGED")
        self.assertIn("OVER_CORRECTION_LE8_SHARE_STRONG_HIGH", by_label["global"]["marginal_flags"])
        self.assertEqual(by_label["by_genre:written"]["classification"], "PASS_BOTH")
        self.assertEqual(doc["genre_split"]["baseline_axis_ratio_newspaper_over_written"]["ending_entropy_bits"], 0.4425)

    def test_format_confound_block_reports_csv_json_split(self):
        block = audit.audit_sensitivity(_old_text("natural_mixed"), _strata())["format_confound"]
        self.assertEqual(block["a"]["classification"], "BOTH_FLAGGED")
        self.assertEqual(block["b"]["classification"], "DISCOURSE_ONLY")
        self.assertIs(block["classification_differs"], True)
        self.assertIs(block["marginal_status_differs"], True)
        self.assertIs(block["discourse_status_differs"], False)
        ratios = block["baseline_axis_ratio_json_over_csv"]
        self.assertEqual((ratios["cv_chars"], ratios["le16_share"], ratios["ending_entropy_bits"], ratios["da_share"]),
                         (0.7763, 1.942, 0.8635, 1.0793))

    def test_format_split_changes_flag_sets_for_every_draft_and_verdicts_for_four(self):
        suite = self._suite()
        positives = ["written_diverse_human_control", "newspaper_style_control"]
        summary = audit.confound_summary(suite, positives)
        self.assertEqual(summary["n_drafts"], 12)
        pair = summary["csv_vs_json"]
        self.assertEqual(pair["n_classification_differs"], 4)
        self.assertEqual(pair["classification_differs_ids"],
                         ["block_sorted_clone", "da_wall_block", "marginal_matched_metronome", "natural_mixed"])
        self.assertEqual(pair["n_marginal_status_differs"], 4)
        self.assertEqual(pair["n_discourse_status_differs"], 1)
        self.assertEqual(pair["n_marginal_flag_set_differs"], 12)
        self.assertEqual((pair["positive_fp_rate_a"], pair["positive_fp_rate_b"]), (1.0, 1.0))
        self.assertEqual(sorted(pair["positive_controls_flagged_a"]), sorted(positives))
        self.assertEqual(sorted(pair["positive_controls_flagged_b"]), sorted(positives))

    def test_genre_split_and_per_stratum_false_positive_rates(self):
        suite = self._suite()
        positives = ["written_diverse_human_control", "newspaper_style_control"]
        summary = audit.confound_summary(suite, positives)
        genre = summary["written_vs_newspaper"]
        self.assertEqual((genre["n_classification_differs"], genre["n_marginal_status_differs"],
                          genre["n_marginal_flag_set_differs"]), (6, 10, 12))
        self.assertEqual(genre["positive_controls_flagged_a"], ["newspaper_style_control"])
        self.assertEqual(genre["positive_controls_flagged_b"], ["written_diverse_human_control"])
        self.assertEqual(genre["positive_fp_rate_a"], 0.5)
        by = summary["by_stratum"]
        self.assertEqual(by["global"]["n_flagged"], 11)
        self.assertEqual(by["global"]["positive_fp_rate"], 1.0)
        self.assertEqual(by["by_genre:written"]["positive_controls_flagged"], ["newspaper_style_control"])
        self.assertEqual(by["by_genre:newspaper"]["positive_controls_flagged"], ["written_diverse_human_control"])
        self.assertEqual(by["by_format:csv"]["positive_fp_rate"], 1.0)

    def test_confound_summary_requires_a_document(self):
        with self.assertRaises(ValueError):
            audit.confound_summary({})


class SpokenDomainGuardTests(unittest.TestCase):
    CODE = "OUT_OF_DOMAIN_SPOKEN_BASELINE_MISSING"

    def test_declared_spoken_input_cannot_select_any_written_baseline(self):
        text = _text("spoken_dialogue_gap_control")
        for domain in ("spoken", "dialogue"):
            for stratum in ["written", "newspaper", "global"] + npb.list_strata(_strata()):
                with self.subTest(domain=domain, stratum=stratum):
                    with self.assertRaisesRegex(ValueError, self.CODE):
                        audit.audit_text(text, stratum, _strata(), input_domain=domain)
            with self.assertRaisesRegex(ValueError, self.CODE):
                audit.audit_sensitivity(text, _strata(), input_domain=domain)

    def test_direct_resolver_and_low_level_comparisons_fail_closed(self):
        base, _ = audit.resolve_baseline("written", _strata())
        text = _text("spoken_dialogue_gap_control")
        for label in ("spoken", "dialogue", "by_genre:spoken", "by_genre:dialogue"):
            with self.subTest(label=label):
                with self.assertRaisesRegex(ValueError, self.CODE):
                    audit.resolve_baseline(label, _strata())
        with self.assertRaisesRegex(ValueError, self.CODE):
            npb.prose_rhythm_delta(npb.measure_text(text), base, input_domain="spoken")
        with self.assertRaisesRegex(ValueError, self.CODE):
            audit.pdd.discourse_diagnostics(audit.pdd.sentence_records(text), base, input_domain="dialogue")

    def test_explicit_written_and_legacy_undeclared_keep_two_layers(self):
        text = _text("written_diverse_human_control")
        for domain in ("written", None):
            doc = audit.audit_text(text, input_domain=domain)
            self.assertEqual(doc["classification"], "PASS_BOTH")
            self.assertEqual(doc["input_domain_status"], "DECLARED" if domain else "UNDECLARED_NOT_INFERRED")
            self.assertIs(doc["no_composite_score"], True)
            self.assertFalse(_has_score_key(doc))
        with self.assertRaisesRegex(ValueError, "INVALID_INPUT_DOMAIN"):
            audit.audit_text(text, input_domain="unknown")

    def test_all_three_clis_block_domain_before_writing_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "dialogue.txt"
            path.write_text(_text("spoken_dialogue_gap_control"), encoding="utf-8")
            out = Path(tmp) / "audit.json"
            for name in ("nikl_prose_baseline.py", "prose_discourse_diagnostics.py", "ksgt_prose_audit.py"):
                for selection in (["--stratum", "written", "--input-domain", "spoken"],
                                  ["--stratum", "by_genre:dialogue"]):
                    cmd = [sys.executable, str(ROOT / "tools" / name), "--text", str(path), "--out", str(out)]
                    proc = subprocess.run(cmd + selection, capture_output=True, text=True)
                    self.assertEqual(proc.returncode, 2, proc.stderr)
                    self.assertIn(self.CODE, proc.stderr)
                    self.assertFalse(out.exists())
            for selection in (["--stratum", "global", "--input-domain", "dialogue"],
                              ["--stratum", "spoken"]):
                proc = subprocess.run([sys.executable, str(TOOL), "--text", str(path),
                                       "--sensitivity", "--out", str(out)] + selection,
                                      capture_output=True, text=True)
                self.assertEqual(proc.returncode, 2, proc.stderr)
                self.assertIn(self.CODE, proc.stderr)
                self.assertFalse(out.exists())


class CliTests(unittest.TestCase):
    def _write(self, tmp, fid="written_diverse_human_control"):
        path = Path(tmp) / "draft.txt"
        path.write_text(_text(fid), encoding="utf-8")
        return path

    def test_cli_default_stratum_is_written_and_returns_pass_both(self):
        with tempfile.TemporaryDirectory() as tmp:
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(self._write(tmp))],
                                  capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        doc = json.loads(proc.stdout)
        self.assertEqual(doc["baseline"]["matched"], "by_genre:written")
        self.assertEqual(doc["classification"], "PASS_BOTH")

    def test_cli_global_stratum_flag(self):
        with tempfile.TemporaryDirectory() as tmp:
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(self._write(tmp)),
                                   "--stratum", "global"], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        doc = json.loads(proc.stdout)
        self.assertEqual(doc["baseline"]["matched"], "global")
        self.assertEqual(doc["classification"], "BOTH_FLAGGED")

    def test_cli_sensitivity_emits_twelve_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(self._write(tmp)),
                                   "--sensitivity"], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        doc = json.loads(proc.stdout)
        self.assertEqual(doc["schema"], audit.SENSITIVITY_SCHEMA)
        self.assertEqual(len(doc["rows"]), 12)
        self.assertIn("format_confound", doc)

    def test_cli_unknown_stratum_exits_two(self):
        with tempfile.TemporaryDirectory() as tmp:
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(self._write(tmp)),
                                   "--stratum", "spoken"], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("NO_STRATUM_MATCH", proc.stderr)

    def test_cli_out_writes_the_json_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "audit.json"
            proc = subprocess.run([sys.executable, str(TOOL), "--text", str(self._write(tmp)), "--out", str(out)],
                                  capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertEqual(proc.stdout, "")
            self.assertEqual(json.loads(out.read_text(encoding="utf-8"))["classification"], "PASS_BOTH")


if __name__ == "__main__":
    unittest.main()
