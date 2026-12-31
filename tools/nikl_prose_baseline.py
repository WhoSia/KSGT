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

SENT_END_RE = re.compile(r'[.!?。！？]+(?:[”’"\'])?(?=\s|$)')
TRAIL_PUNCT_RE = re.compile(r'[\s.!?。！？…,~"\'”’)\]）】」』》]+$')
TOKEN_RE = re.compile(r"[가-힣A-Za-z0-9]+")
CODE_FENCE_RE = re.compile(r"```[\s\S]*?```")
NON_PROSE_LINE_RE = re.compile(r"^(?:#{1,6}\s|\||>\s?|\$\$|---$|\*\*\*$|___$)")
LIST_LINE_RE = re.compile(r"^\s*(?:[-*+]\s+|\d+[.)]\s+)")
PARAGRAPH_SPLIT_RE = re.compile(r"\n\s*\n+")

DEFINITIONS = {
    "sentence_unit": "orthographic split on [.!?。！？]+ with an optional closing quote, lookahead whitespace or end (same rule as nikl_gz_prose_scan_v2.py)",
    "sentence_length_chars": "len(stripped sentence) including punctuation",
    "sentence_length_eojeol": "whitespace-separated tokens: len(sentence.split())",
    "cv": "population standard deviation divided by mean over sentence lengths",
    "short_sentence_share_le8_eojeol": "share of sentences with <= 8 eojeol",
    "short_sentence_share_le16_eojeol": "share of sentences with <= 16 eojeol",
    "ending_class": "suffix of the last [가-힣A-Za-z0-9] token after trailing punctuation is stripped (13 surface classes, not a morphological analysis)",
    "ending_entropy_bits": "Shannon entropy base 2 over the 13 ending classes (0 when every sentence shares one class)",
    "da_share": "share of sentences whose ending class is DA (-다)",
}


def load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def receipt_meta(path, doc):
    raw = Path(path).read_bytes()
    return {"file": Path(path).name, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
            "schema": doc.get("schema"), "generated_at_utc": doc.get("generated_at_utc"), "host": doc.get("host")}


def split_sentences(text):
    """Orthographic sentence split; a proxy (pipeline.spans rule), not a gold label."""
    bounds, last = [], 0
    for match in SENT_END_RE.finditer(text):
        bounds.append((last, match.end()))
        last = match.end()
    if last < len(text):
        bounds.append((last, len(text)))
    return [text[a:b].strip() for a, b in bounds if text[a:b].strip()]


def ending_class(sentence):
    core = TRAIL_PUNCT_RE.sub("", sentence.strip())
    tokens = TOKEN_RE.findall(core)
    if not tokens:
        return "OTHER"
    token = tokens[-1]
    if token.endswith("니다"):
        return "NIDA"
    if token.endswith(("요", "죠")):
        return "YO"
    if token.endswith("까"):
        return "KKA"
    if token.endswith("다"):
        return "DA"
    if token.endswith(("음", "ㅁ")):
        return "EUM_M"
    if token.endswith(("네", "군", "구나", "구먼")):
        return "NE_GUN"
    if token.endswith("지"):
        return "JI"
    if token.endswith("자"):
        return "JA"
    if token.endswith("냐"):
        return "NYA"
    if token.endswith(("어", "아", "여", "해")):
        return "EO_A"
    if token.endswith("라"):
        return "RA"
    if token.endswith("고"):
        return "GO"
    return "OTHER"


def ending_entropy_bits(share):
    """Shannon entropy (bits) of an ending-class share mapping; zero-probability classes are skipped."""
    entropy = -sum(p * math.log2(p) for p in share.values() if p > 0)
    return round(entropy, 5) if entropy else 0.0
