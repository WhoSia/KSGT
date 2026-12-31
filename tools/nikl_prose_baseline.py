#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""NIKL human-prose baseline loader and prose rhythm delta diagnostic (stdlib only).

``data/baselines/nikl_gz_prose_20261231.json`` is derived from two read-only server
receipts (2026-12-31): a SQLite census (ksgt.nikl.sqlite-census.v1) and a full
14-ZIP prose scan (ksgt.nikl.gz-prose-scan.v1).  Every rhythm figure in it is
OCCURRENCE-level: 15,889,340 records that include both the CSV and the JSON version
of six NIKL editions.  The de-duplicated canonical document count from the census
is 9,018,434; canonical-level rhythm metrics are NOT measured here.

``measure_text`` mirrors the sentence split, eojeol count and ending-class rules of
the scanner that produced the receipt (nikl_gz_prose_scan_v2.py), so a draft's six
axes (CV chars, CV eojeol, <=8 eojeol share, <=16 eojeol share, ending entropy,
-da share) are directly comparable.  ``prose_rhythm_delta`` reports per-axis
deltas and bands in BOTH directions (flattening below the human baseline,
over-correction above it) and deliberately emits NO single composite score.

CLI:
  python3 tools/nikl_prose_baseline.py --text DRAFT.md [--baseline PATH] [--out PATH]
  python3 tools/nikl_prose_baseline.py --build-baseline RECEIPTS_DIR [--out PATH]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

BASELINE_SCHEMA = "ksgt.nikl.human-prose-baseline.v1"
DELTA_SCHEMA = "ksgt.nikl.prose-rhythm-delta.v1"
CENSUS_SCHEMA = "ksgt.nikl.sqlite-census.v1"
SCAN_SCHEMA = "ksgt.nikl.gz-prose-scan.v1"
DEFAULT_BASELINE = Path(__file__).resolve().parents[1] / "data" / "baselines" / "nikl_gz_prose_20261231.json"

ENDING_CLASSES = ("DA", "OTHER", "NIDA", "YO", "EO_A", "KKA", "RA", "JI", "JA", "GO", "NE_GUN", "NYA", "EUM_M")
AXIS_ORDER = ("cv_chars", "cv_eojeol", "le8_share", "le16_share", "ending_entropy_bits", "da_share")
MIN_SENTENCES = 5
R928_CV_WARN_BELOW = 0.35
R928_CV_FAIL_BELOW = 0.25
R928_SHORT_SHARE_WARN_AT_OR_ABOVE = 0.45
