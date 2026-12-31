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


