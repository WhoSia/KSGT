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

