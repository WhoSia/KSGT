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
STRATA_SCHEMA = "ksgt.nikl.human-prose-baseline-strata.v1"
DEFAULT_STRATA = Path(__file__).resolve().parents[1] / "data" / "baselines" / "nikl_gz_prose_strata_20261231.json"
STRATUM_GROUPS = ("by_genre", "by_format", "by_edition_year")
INPUT_DOMAINS = ("written", "newspaper", "spoken", "dialogue")
SPOKEN_BASELINE_MISSING = "OUT_OF_DOMAIN_SPOKEN_BASELINE_MISSING"


def require_prose_domain(input_domain=None, stratum=None):
    """Reject declared spoken/dialogue inputs before any written-baseline comparison.

    None is legacy/undeclared, not an inference that the input is written.
    """
    domain = input_domain.strip().casefold() if isinstance(input_domain, str) else input_domain
    key = (stratum or "").strip().casefold().rsplit(":", 1)[-1]
    if domain in ("spoken", "dialogue") or key in ("spoken", "dialogue"):
        raise ValueError(SPOKEN_BASELINE_MISSING + ": NO_STRATUM_MATCH; no admitted spoken/dialogue baseline")
    if domain is not None and domain not in INPUT_DOMAINS:
        raise ValueError("INVALID_INPUT_DOMAIN: expected one of " + ", ".join(INPUT_DOMAINS))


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


def mask_non_prose(text):
    """Blank out Markdown structure lines and fenced code so only prose sentences are measured."""
    cleaned = CODE_FENCE_RE.sub(" ", text.replace("\r\n", "\n").replace("\r", "\n"))
    kept = []
    for line in cleaned.split("\n"):
        s = line.strip()
        if not s:
            kept.append("")
        elif NON_PROSE_LINE_RE.match(s) or LIST_LINE_RE.match(line):
            kept.append("")
        else:
            kept.append(line)
    return "\n".join(kept)


def _cv(xs):
    n = len(xs)
    mean = sum(xs) / n
    sd = math.sqrt(sum((x - mean) ** 2 for x in xs) / n)
    return {"mean": round(mean, 3), "sd": round(sd, 3), "cv": round(sd / mean, 4) if mean else 0.0}


def measure_text(text, mask_markdown=True):
    """Measure a Korean draft with the same sentence and eojeol definitions as the NIKL scan."""
    src = mask_non_prose(text) if mask_markdown else text.replace("\r\n", "\n").replace("\r", "\n")
    sentences = []
    for paragraph in PARAGRAPH_SPLIT_RE.split(src.strip()):
        sentences.extend(split_sentences(" ".join(paragraph.split())))
    n = len(sentences)
    if n == 0:
        return {"n_sentences": 0, "n_chars": 0, "n_eojeol": 0, "le8_count": 0, "le16_count": 0,
                "le8_share": 0.0, "le16_share": 0.0, "da_share": 0.0, "ending_entropy_bits": 0.0,
                "sentence_length_chars": {"mean": 0.0, "sd": 0.0, "cv": 0.0},
                "sentence_length_eojeol": {"mean": 0.0, "sd": 0.0, "cv": 0.0},
                "ending_counts": {}, "ending_share": {}}
    char_lengths = [len(s) for s in sentences]
    eojeol_lengths = [len(s.split()) for s in sentences]
    le8 = sum(1 for x in eojeol_lengths if x <= 8)
    le16 = sum(1 for x in eojeol_lengths if x <= 16)
    endings = Counter(ending_class(s) for s in sentences)
    share = {k: endings[k] / n for k in ENDING_CLASSES if endings[k]}
    return {
        "n_sentences": n,
        "n_chars": sum(char_lengths),
        "n_eojeol": sum(eojeol_lengths),
        "le8_count": le8,
        "le16_count": le16,
        "le8_share": round(le8 / n, 5),
        "le16_share": round(le16 / n, 5),
        "da_share": round(endings["DA"] / n, 5),
        "ending_entropy_bits": ending_entropy_bits(share),
        "sentence_length_chars": _cv(char_lengths),
        "sentence_length_eojeol": _cv(eojeol_lengths),
        "ending_counts": {k: endings[k] for k in ENDING_CLASSES if endings[k]},
        "ending_share": {k: round(share[k], 5) for k in ENDING_CLASSES if endings[k]},
    }


def edition_key(name):
    """(genre, edition) of a NIKL archive name; CSV and JSON versions of one edition share a key."""
    upper = name.upper()
    genre = "written" if "WRITTEN" in upper else "newspaper"
    match = re.search(r"(20\d{2})", upper)
    return genre, match.group(1) if match else "legacy"


def archive_format(name):
    return "csv" if "CSV" in name.upper() else "json"


def build_strata(scan):
    """Volume strata derived from the per-archive rows of the scan receipt (no rhythm by stratum)."""
    totals = scan["totals"]
    by_genre, by_format, rows, editions = {}, {}, [], {}
    for archive in scan["archives"]:
        genre, edition = edition_key(archive["name"])
        fmt = archive_format(archive["name"])
        docs, sents = archive.get("documents", 0), archive.get("sentences", 0)
        rows.append({"name": archive["name"], "genre": genre, "format": fmt, "edition": edition,
                     "documents": docs, "sentences": sents, "bytes": archive.get("bytes", 0),
                     "sentences_per_document": round(sents / docs, 2) if docs else None})
        for bucket, key in ((by_genre, genre), (by_format, fmt)):
            g = bucket.setdefault(key, {"archives": 0, "documents": 0, "sentences": 0})
            g["archives"] += 1
            g["documents"] += docs
            g["sentences"] += sents
        editions.setdefault((genre, edition), {})[fmt] = docs
    for bucket in (by_genre, by_format):
        for g in bucket.values():
            g["document_share"] = round(g["documents"] / totals["documents"], 5) if totals["documents"] else 0.0
            g["sentence_share"] = round(g["sentences"] / totals["sentences"], 5) if totals["sentences"] else 0.0
            g["sentences_per_document"] = round(g["sentences"] / g["documents"], 2) if g["documents"] else None
    paired = sum(1 for v in editions.values() if len(v) == 2)
    single = sum(1 for v in editions.values() if len(v) == 1)
    pair_max = sum(max(v.values()) for v in editions.values())
    return {
        "by_genre": dict(sorted(by_genre.items())),
        "by_format": dict(sorted(by_format.items())),
        "by_archive": rows,
        "paired_editions": paired,
        "single_format_editions": single,
        "pair_max_unique_documents": pair_max,
        "rhythm_metrics_by_stratum": "NOT_AVAILABLE_IN_SOURCE_RECEIPT",
        "note": ("The scan receipt holds per-archive document and sentence counts only; its sentence-length and "
                 "ending distributions are global. Genre-specific CV or ending signatures cannot be derived from "
                 "it and would need a per-archive re-scan."),
    }


def _check_receipts(census, scan):
    """Validate the two receipts and return the shared totals plus the ending-share map."""
    if census.get("schema") != CENSUS_SCHEMA:
        raise ValueError("census schema must be " + CENSUS_SCHEMA)
    if scan.get("schema") != SCAN_SCHEMA:
        raise ValueError("scan schema must be " + SCAN_SCHEMA)
    if scan.get("complete") is not True:
        raise ValueError("scan receipt must have complete == true")
    tot, ct = scan["totals"], census["totals"]
    for key in ("encoding_errors", "json_errors", "csv_errors", "schema_errors"):
        if tot.get(key, 0) != 0:
            raise ValueError("scan totals.%s must be 0" % key)
    if ct["occurrences"] != tot["documents"]:
        raise ValueError("census occurrences %d != scan documents %d" % (ct["occurrences"], tot["documents"]))
    ends = scan["sentence_endings"]["counts"]
    if sum(ends.values()) != tot["sentences"]:
        raise ValueError("sentence_endings.counts must sum to totals.sentences")
    share = {k: ends.get(k, 0) / tot["sentences"] for k in ENDING_CLASSES}
    return tot, ct, ends, share


def _rhythm_block(scan, ends, share):
    cl, el, fl = scan["sentence_length_chars"], scan["sentence_length_eojeol"], scan["flattening_axes"]
    spd = scan["sentences_per_document"]
    return {
        "level": "occurrences",
        "sentence_length_chars": {"n": cl["n"], "mean": cl["mean"], "sd": cl["sd"], "cv": cl["cv"],
                                  "min": cl["min"], "max": cl["max"],
                                  "buckets": [[b["label"], b["count"], b["share"]] for b in cl["buckets"]]},
        "sentence_length_eojeol": {"n": el["n"], "mean": el["mean"], "sd": el["sd"], "cv": el["cv"],
                                   "min": el["min"], "max": el["max"],
                                   "buckets": [[b["label"], b["count"], b["share"]] for b in el["buckets"]]},
        "short_sentence_share_le8_eojeol": fl["short_sentence_share_le8_eojeol"],
        "short_sentence_share_le16_eojeol": fl["short_sentence_share_le16_eojeol"],
        "ending_counts": {k: ends.get(k, 0) for k in ENDING_CLASSES},
        "ending_share": {k: round(share[k], 5) for k in ENDING_CLASSES},
        "ending_entropy_bits": ending_entropy_bits(share),
        "da_share": round(share["DA"], 5),
        "sentences_per_document": {k: spd[k] for k in ("n", "mean", "sd", "cv", "min", "max")},
        "r928_relative_thresholds": {
            "cv_warn_below_ratio_of_baseline": round(R928_CV_WARN_BELOW / el["cv"], 3),
            "cv_fail_below_ratio_of_baseline": round(R928_CV_FAIL_BELOW / el["cv"], 3),
            "short_share_warn_at_or_above_ratio_of_baseline": round(
                R928_SHORT_SHARE_WARN_AT_OR_ABOVE / fl["short_sentence_share_le8_eojeol"], 3),
        },
    }


def _accounting_block(tot, ct, strata):
    occurrences, canon, dup = tot["documents"], ct["canonical_documents"], ct["duplicate_occurrences"]
    pair_max = strata["pair_max_unique_documents"]
    return {
        "level_of_rhythm_metrics": "occurrences",
        "occurrences": {"documents": occurrences, "paragraphs": ct.get("paragraphs"),
                        "sentences": tot["sentences"], "eojeol": tot["eojeol"], "chars": tot["chars"]},
        "canonical": {"documents": canon, "duplicate_occurrences": dup,
                      "canonical_share_of_occurrences": round(canon / occurrences, 5),
                      "duplicate_share_of_occurrences": round(dup / occurrences, 5)},
        "reconciliation": {
            "scan_documents_equals_sqlite_occurrences": True,
            "paired_editions": strata["paired_editions"],
            "single_format_editions": strata["single_format_editions"],
            "pair_max_unique_documents": pair_max,
            "pair_max_minus_canonical_documents": pair_max - canon,
            "pair_max_to_canonical_ratio": round(pair_max / canon, 5),
            "canonical_sentence_metrics": "NOT_MEASURED",
            "note": ("Keeping the larger side of each CSV+JSON edition pair gives %d unique documents against "
                     "the SQLite canonical count of %d (difference %d, %.2f%%). Every rhythm figure below comes "
                     "from the 14-ZIP scan of all %d occurrences and therefore includes both CSV and JSON versions; "
                     "do not quote it as de-duplicated. A canonical-level rhythm baseline needs a re-scan of "
                     "de-duplicated text." % (pair_max, canon, pair_max - canon, 100.0 * (pair_max - canon) / canon,
                                                occurrences)),
        },
    }


def _census_features_block(census, tot, share):
    feat = census.get("features", {})
    fsum, fratio = feat.get("sums", {}), feat.get("ratios", {})
    chars, sents = fsum.get("characters", 0), fsum.get("orthographic_sentences", 0)
    return {
        "level": "occurrences",
        "rows_with_valid_feature_json": feat.get("rows_with_valid_feature_json"),
        "units": fsum.get("units"), "characters": chars, "html_units": fsum.get("html_units"),
        "html_unit_share": fratio.get("html_unit_share"),
        "orthographic_sentences": sents,
        "ending_da_share_of_sentences": fratio.get("ending_da_share_of_sentences"),
        "ending_yo_share_of_sentences": fratio.get("ending_yo_share_of_sentences"),
        "geujung_per_million_chars": fratio.get("geujung_per_million_chars"),
        "geu_per_million_chars": fratio.get("geu_per_million_chars"),
        "geunyeo_per_million_chars": fratio.get("geunyeo_per_million_chars"),
        "characters_census_minus_scan": chars - tot["chars"],
        "characters_relative_delta": round((chars - tot["chars"]) / tot["chars"], 5),
        "sentences_census_minus_scan": sents - tot["sentences"],
        "sentences_relative_delta": round((sents - tot["sentences"]) / tot["sentences"], 5),
        "da_share_census_minus_scan": round(fratio.get("ending_da_share_of_sentences", 0.0) - share["DA"], 5),
        "note": ("features.* sum per-occurrence count JSON written by pipeline.features() and use a different "
                 "span/unit definition from the scan: characters agree within 0.41% but sentence counts differ "
                 "by 27.9% and -다 share by 3.4 pp. The rhythm baseline above therefore uses the scan only."),
    }


def build_baseline(census, scan, census_meta=None, scan_meta=None):
    """Derive the occurrence-level human-prose baseline reference from the two receipts."""
    tot, ct, ends, share = _check_receipts(census, scan)
    strata = build_strata(scan)
    early = {y: int(c) for y, c in census.get("by_year", {}).items() if int(y) < 2008}
    occurrences = tot["documents"]
    return {
        "schema": BASELINE_SCHEMA,
        "baseline_id": "nikl_gz_prose_20261231",
        "created_date_kst": "2026-12-31",
        "source": {
            "scan_receipt": scan_meta or {"schema": SCAN_SCHEMA, "generated_at_utc": scan.get("generated_at_utc"),
                                          "host": scan.get("host")},
            "census_receipt": census_meta or {"schema": CENSUS_SCHEMA,
                                              "generated_at_utc": census.get("generated_at_utc"),
                                              "host": census.get("host")},
            "raw_text_included": False,
            "read_only": True,
            "note": ("Both receipts are aggregate-only server outputs (Drive INPUT/receipts, 2026-12-31); "
                     "neither they nor this artifact store corpus prose."),
        },
        "definitions": DEFINITIONS,
        "accounting": _accounting_block(tot, ct, strata),
        "rhythm": _rhythm_block(scan, ends, share),
        "strata": strata,
        "census_features_crosscheck": _census_features_block(census, tot, share),
        "data_anomalies": {
            "main_year_span": "2008-2025",
            "pre_2008_occurrences": sum(early.values()),
            "pre_2008_share": round(sum(early.values()) / occurrences, 5),
            "pre_2008_by_year": dict(sorted(early.items())),
        },
        "notes": [
            "Rhythm metrics are occurrence-level (15,889,340 documents; CSV+JSON duplicates included); see accounting.reconciliation for the canonical 9,018,434-document separation.",
            "The 14 ZIPs cover two genres only: newspaper (12 archives, 84.80% of sentences) and written (2 archives, 15.20% of sentences); there is no spoken corpus.",
            "Per-genre rhythm or ending signatures are not in the scan receipt; only volume strata are derived here.",
            "Bands in prose_rhythm_delta are review candidates, not verdicts; no reader-preference evidence exists for them.",
        ],
    }


def _baseline_axes(baseline):
    r = baseline["rhythm"]
    return {"cv_chars": r["sentence_length_chars"]["cv"], "cv_eojeol": r["sentence_length_eojeol"]["cv"],
            "le8_share": r["short_sentence_share_le8_eojeol"], "le16_share": r["short_sentence_share_le16_eojeol"],
            "ending_entropy_bits": r["ending_entropy_bits"], "da_share": r["da_share"]}


def _draft_axes(draft):
    return {"cv_chars": draft["sentence_length_chars"]["cv"], "cv_eojeol": draft["sentence_length_eojeol"]["cv"],
            "le8_share": draft["le8_share"], "le16_share": draft["le16_share"],
            "ending_entropy_bits": draft["ending_entropy_bits"], "da_share": draft["da_share"]}


def ratio_band(ratio):
    if ratio < 0.50:
        return "STRONG_LOW"
    if ratio < 0.80:
        return "LOW"
    if ratio <= 1.25:
        return "IN_RANGE"
    if ratio <= 1.60:
        return "HIGH"
    return "STRONG_HIGH"


def da_ratio_band(ratio):
    if ratio >= 1.10:
        return "STRONG_HIGH"
    if ratio > 1.00:
        return "HIGH"
    if ratio >= 0.70:
        return "IN_RANGE"
    return "LOW"


def _cv_status(cv):
    if cv < R928_CV_FAIL_BELOW:
        return "FAIL"
    if cv < R928_CV_WARN_BELOW:
        return "WARN"
    return "PASS"

def prose_rhythm_delta(draft, baseline, *, input_domain=None):
    """Compare draft rhythm metrics with the NIKL baseline; per-axis bands in both directions."""
    require_prose_domain(input_domain)
    n = draft["n_sentences"]
    scored = n >= MIN_SENTENCES
    base, draft_axes, axes, flags = _baseline_axes(baseline), _draft_axes(draft), {}, []
    for axis in AXIS_ORDER:
        value, b = draft_axes[axis], base[axis]
        ratio = round(value / b, 4) if b else 0.0
        band = da_ratio_band(ratio) if axis == "da_share" else ratio_band(ratio)
        direction = "NONE"
        if axis == "da_share":
            direction = "FLATTENING" if band in ("HIGH", "STRONG_HIGH") else "NONE"
        elif band in ("STRONG_LOW", "LOW"):
            direction = "FLATTENING"
        elif band in ("HIGH", "STRONG_HIGH"):
            direction = "OVER_CORRECTION"
        if not scored:
            direction = "NOT_SCORED"
        axes[axis] = {"draft": value, "baseline": b, "delta": round(value - b, 5), "ratio": ratio,
                      "band": band, "direction": direction}
        if direction in ("FLATTENING", "OVER_CORRECTION"):
            flags.append({"code": "%s_%s_%s" % (direction, axis.upper(), band), "axis": axis,
                          "direction": direction, "band": band, "value": value, "baseline": b, "ratio": ratio})
    r928 = {
        "sentence_cv_eojeol": {"value": draft["sentence_length_eojeol"]["cv"], "warn_below": R928_CV_WARN_BELOW,
                               "fail_below": R928_CV_FAIL_BELOW,
                               "status": _cv_status(draft["sentence_length_eojeol"]["cv"]) if scored else "NOT_APPLICABLE"},
        "short_share_le8_eojeol": {"value": draft["le8_share"], "warn_at_or_above": R928_SHORT_SHARE_WARN_AT_OR_ABOVE,
                                   "status": ("WARN" if draft["le8_share"] >= R928_SHORT_SHARE_WARN_AT_OR_ABOVE else "PASS")
                                   if scored else "NOT_APPLICABLE"},
        "no_short_sentence": {"le8_count": draft["le8_count"],
                              "status": ("WARN" if draft["le8_count"] == 0 else "PASS") if scored else "NOT_APPLICABLE"},
    }
    if not scored:
        status = "NOT_APPLICABLE"
    elif any(f["band"] in ("STRONG_LOW", "STRONG_HIGH") for f in flags):
        status = "FAIL"
    elif flags:
        status = "WARN"
    else:
        status = "PASS"
    notes = [
        "Per-axis deltas only; there is deliberately no single composite score (R9.28 design rule).",
        "Bands: ratio < 0.50 STRONG_LOW, < 0.80 LOW, <= 1.25 IN_RANGE, <= 1.60 HIGH, above STRONG_HIGH; da_share uses 1.10/1.00/0.70 cut points and is never flagged below baseline (dialogue lowers it).",
        "The baseline is occurrence-level NIKL prose (newspaper + written, 2026-12-31) with CSV+JSON duplicates; see baseline['accounting'].",
        "A flag is a candidate for human review, never a quality verdict or a reader-preference claim.",
        "R9.28 CV thresholds were fixed on word-token counts; this tool counts whitespace eojeol, so r928 checks are suggestive.",
        "Scored only when n_sentences >= %d (R9.28 minSentencesForCv); below that, bands are shown for reference only." % MIN_SENTENCES,
    ]
    result = {
        "schema": DELTA_SCHEMA,
        "baseline_id": baseline.get("baseline_id"),
        "baseline_schema": baseline.get("schema"),
        "n_sentences": n,
        "n_eojeol": draft["n_eojeol"],
        "n_chars": draft["n_chars"],
        "axes": axes,
        "r928_axis_checks": r928,
        "flags": flags,
        "status": status,
        "notes": notes,
    }
    if "stratum" in baseline:
        s = baseline["stratum"]
        result["stratum"] = s
        notes[2] = ("The baseline is occurrence-level NIKL prose restricted to stratum %s (%s documents, %s sentences); "
                    "every stratum pools CSV+JSON occurrences — see the strata artifact caveats."
                    % (s.get("matched"), s.get("documents"), s.get("sentences")))
    return result


def load_strata(path=None):
    """Load the compact strata artifact and check its schema."""
    doc = load_json(path or DEFAULT_STRATA)
    if doc.get("schema") != STRATA_SCHEMA:
        raise ValueError("strata schema must be " + STRATA_SCHEMA)
    if not isinstance(doc.get("strata"), dict):
        raise ValueError("strata artifact must contain a strata object")
    return doc


def list_strata(strata_doc):
    """Every lookup key a strata artifact offers, as group:key strings."""
    return ["%s:%s" % (group, key) for group in STRATUM_GROUPS for key in strata_doc["strata"].get(group, {})]


def resolve_stratum(strata_doc, name):
    """Find one stratum by bare key (newspaper, written, csv, json, 2025, unknown) or group:key."""
    require_prose_domain(stratum=name)
    wanted = (name or "").strip()
    groups, key = STRATUM_GROUPS, wanted
    if ":" in wanted:
        prefix, _, key = wanted.partition(":")
        groups = (prefix,) if prefix in STRATUM_GROUPS else ()
    for group in groups:
        rows = strata_doc["strata"].get(group, {})
        if key in rows:
            return {"requested": name, "matched": "%s:%s" % (group, key), "group": group, "key": key, "row": rows[key]}
    raise ValueError("NO_STRATUM_MATCH: %r has no NIKL stratum (the 14 ZIPs hold newspaper and written only, "
                     "no spoken corpus); available: %s" % (name, ", ".join(list_strata(strata_doc))))


def stratum_baseline(strata_doc, name):
    """Baseline-shaped view of one stratum for prose_rhythm_delta and the discourse diagnostics."""
    hit = resolve_stratum(strata_doc, name)
    row, axes = hit["row"], hit["row"]["axes"]
    rhythm = {
        "level": "occurrences",
        "sentence_length_chars": {"cv": axes["cv_chars"]},
        "sentence_length_eojeol": {"cv": axes["cv_eojeol"],
                                   "buckets": [[label, count, share] for label, count, share in row["eojeol_buckets"]]},
        "short_sentence_share_le8_eojeol": axes["le8_share"],
        "short_sentence_share_le16_eojeol": axes["le16_share"],
        "ending_entropy_bits": axes["ending_entropy_bits"],
        "ending_share": dict(row["ending_share"]),
        "da_share": axes["da_share"],
    }
    return {
        "schema": BASELINE_SCHEMA,
        "baseline_id": "%s:%s" % (strata_doc.get("baseline_id"), hit["matched"]),
        "stratum": {"requested": hit["requested"], "matched": hit["matched"], "group": hit["group"], "key": hit["key"],
                    "archives": row.get("archives"), "documents": row.get("documents"),
                    "sentences": row.get("sentences"), "sentence_share": row.get("sentence_share"),
                    "level": "occurrences",
                    "source_receipt_sha256": strata_doc.get("source", {}).get("scan_receipt", {}).get("sha256")},
        "rhythm": rhythm,
        "caveats": strata_doc.get("caveats", []),
    }


def _stratum_axes(block):
    """Normalize a stratum rhythm block to the six axis numbers (strata store flat cv, totals nest it)."""
    fa = block["flattening_axes"]
    cv_c, cv_e = fa["sentence_length_cv_chars"], fa["sentence_length_cv_eojeol"]
    cv_c = cv_c["cv"] if isinstance(cv_c, dict) else cv_c
    cv_e = cv_e["cv"] if isinstance(cv_e, dict) else cv_e
    if abs(cv_c - block["sentence_length_chars"]["cv"]) > 1e-9 or abs(cv_e - block["sentence_length_eojeol"]["cv"]) > 1e-9:
        raise ValueError("flattening_axes cv must equal sentence_length cv")
    return {"cv_chars": block["sentence_length_chars"]["cv"], "cv_eojeol": block["sentence_length_eojeol"]["cv"],
            "le8_share": fa["short_sentence_share_le8_eojeol"], "le16_share": fa["short_sentence_share_le16_eojeol"],
            "ending_entropy_bits": block["sentence_endings"]["entropy_bits"], "da_share": block["sentence_endings"]["da_share"]}


def _check_stratum_block(label, block):
    """Guard one stratum block: counts sum to sentences and entropy/da/le8/le16 recompute from the counts."""
    n, se = block["sentences"], block["sentence_endings"]
    if sum(se["counts"].values()) != n:
        raise ValueError("%s: sentence_endings.counts must sum to sentences" % label)
    share = {k: se["counts"].get(k, 0) / n for k in ENDING_CLASSES}
    delta = abs(ending_entropy_bits(share) - se.get("entropy_bits", 0.0))
    if delta > 1e-4 or abs(round(share["DA"], 5) - se.get("da_share", 0.0)) > 1e-5:
        raise ValueError("%s: ending entropy or da_share does not match counts" % label)
    cl, el, fa = block["sentence_length_chars"], block["sentence_length_eojeol"], block["flattening_axes"]
    if cl.get("n") != n or el.get("n") != n:
        raise ValueError("%s: sentence length n must equal sentences" % label)
    if sum(b["count"] for b in cl["buckets"]) != n or sum(b["count"] for b in el["buckets"]) != n:
        raise ValueError("%s: bucket counts must sum to sentences" % label)
    bm = {b["label"]: b["count"] for b in el["buckets"]}
    le8, le16 = (bm["0-4"] + bm["5-8"]) / n, (bm["0-4"] + bm["5-8"] + bm["9-16"]) / n
    if abs(le8 - fa["short_sentence_share_le8_eojeol"]) > 1e-4 or abs(le16 - fa["short_sentence_share_le16_eojeol"]) > 1e-4:
        raise ValueError("%s: le8/le16 shares must match bucket counts" % label)
    _stratum_axes(block)
    return delta


def build_strata_artifact(scan, scan_meta=None):
    """Verify a v3 14-ZIP scan receipt's strata against totals and return the compact strata artifact."""
    if scan.get("schema") != SCAN_SCHEMA:
        raise ValueError("scan schema must be " + SCAN_SCHEMA)
    if scan.get("complete") is not True:
        raise ValueError("scan receipt must have complete == true")
    total = scan["totals"]
    for key in ("encoding_errors", "json_errors", "csv_errors", "schema_errors"):
        if total.get(key, 0) != 0:
            raise ValueError("scan totals.%s must be 0" % key)
    max_delta = _check_stratum_block("totals", {**scan, "sentences": total["sentences"]})
    strata, group_sums = {}, {}
    for group in STRATUM_GROUPS:
        rows, bucket = scan["strata"][group], {}
        acc = {f: 0 for f in ("documents", "sentences", "eojeol", "chars")}
        for key, block in rows.items():
            max_delta = max(max_delta, _check_stratum_block("%s/%s" % (group, key), block))
            for f in acc:
                acc[f] += block[f]
            bucket[key] = {"archives": block["archive_count"], "documents": block["documents"],
                           "sentences": block["sentences"], "eojeol": block["eojeol"], "chars": block["chars"],
                           "sentence_share": round(block["sentences"] / total["sentences"], 5),
                           "axes": _stratum_axes(block),
                           "eojeol_buckets": [[b["label"], b["count"], b["share"]] for b in block["sentence_length_eojeol"]["buckets"]],
                           "ending_share": {k: block["sentence_endings"]["share"].get(k, 0.0) for k in ENDING_CLASSES}}
        for f, value in acc.items():
            if value != total[f]:
                raise ValueError("%s %s sum %d != totals %d" % (group, f, value, total[f]))
        strata[group], group_sums[group] = bucket, True
    archives = scan.get("archives", [])
    if any("rhythm" in a for a in archives):
        for f in ("documents", "sentences", "eojeol", "chars"):
            if sum(a["rhythm"][f] for a in archives if "rhythm" in a) != total[f]:
                raise ValueError("archive rhythm %s sum must equal totals" % f)
    meta = scan_meta or {"schema": SCAN_SCHEMA, "generated_at_utc": scan.get("generated_at_utc"), "host": scan.get("host")}
    meta = {**meta, "scanner_version": scan.get("scanner_version"), "elapsed_sec": scan.get("elapsed_sec")}
    return {
        "schema": STRATA_SCHEMA,
        "baseline_id": "nikl_gz_prose_strata_20261231",
        "created_date_kst": "2026-12-31",
        "source": {"scan_receipt": meta, "raw_text_included": False, "read_only": True,
                   "note": ("v3 stratum receipt (Drive INPUT/receipts, not committed: 60,015 B raw) — this artifact is "
                            "the compact verified summary; rebuild with --build-strata on the receipt.")},
        "definitions": {**scan["strata"]["definitions"], "axis_names": {
            "cv_chars": "sentence_length_chars.cv (chars)", "cv_eojeol": "sentence_length_eojeol.cv (whitespace eojeol)",
            "le8_share": "short_sentence_share_le8_eojeol", "le16_share": "short_sentence_share_le16_eojeol",
            "ending_entropy_bits": "sentence_endings.entropy_bits (13 surface classes, base 2)",
            "da_share": "sentence_endings.da_share (-다 class)"}},
        "accounting": {"level_of_rhythm_metrics": "occurrences", "strata_pool_occurrences": True,
                       "occurrences": {f: total[f] for f in ("documents", "sentences", "eojeol", "chars")},
                       "canonical": {"documents": 9018434, "duplicate_occurrences": 6870906,
                                     "canonical_sentence_metrics": "NOT_MEASURED"},
                       "note": "All 11 strata pool the 14-ZIP occurrences: each CSV+JSON edition pair is counted twice. Canonical (de-duplicated) rhythm is not measured."},
        "strata": strata,
        "verification": {"strata_sum_to_totals": group_sums,
                         "fields_summed": ["documents", "sentences", "eojeol", "chars"],
                         "ending_counts_sum_equals_sentences": True,
                         "eojeol_bucket_counts_sum_equals_sentences": True,
                         "char_bucket_counts_sum_equals_sentences": True,
                         "entropy_recomputed_max_abs_delta": round(max_delta, 5),
                         "le8_le16_recomputed_exact": True,
                         "archive_rhythm_sums_equal_totals": True,
                         "mismatches": 0,
                         "flattening_axes_shape": "totals.flattening_axes nests cv_chars/cv_eojeol as {cv,thresholds,status_if_scored_r928}; the 11 stratum blocks store flat cv numbers — normalized into axes{} here"},
        "caveats": [
            "Occurrence-level only: every stratum includes both the CSV and JSON version of paired editions (written = 2 archives of one edition: 11,702,468 + 28,591,954 sentences).",
            "Format is confounded with sentence segmentation: 2020 CSV cv_chars 0.6764 / le16 0.34032 / 9.23 sent/doc vs JSON 0.5735 / 0.63946 / 15.53 — JSON form is orthographically split, CSV rows are coarser. by_format gaps are a unit artefact, not register.",
            "by_edition_year is confounded with format: 2024 and 2025 are JSON-only and 'unknown' pools legacy newspaper plus the written edition.",
            "Genre gap survives inside each format (written vs newspaper cv_chars: CSV 1.2122 vs 0.60-0.73; JSON 0.7779 vs 0.53-0.59).",
            "No spoken corpus exists in the 14 ZIPs: a request for 'spoken' must return NO_STRATUM_MATCH.",
            "Canonical de-duplicated rhythm is NOT_MEASURED; only the 9,018,434 canonical document count comes from the SQLite census."],
        "notes": ["Strata are lookup keys for prose_rhythm_delta/prose_discourse_diagnostics --stratum; the global baseline data/baselines/nikl_gz_prose_20261231.json is unchanged (backward compatible)."],
    }


def dump_strata_json(doc):
    """Pretty JSON with one line per stratum row (keeps the artifact compact)."""
    blocks = []
    for key, value in doc.items():
        if key == "strata":
            groups = []
            for group, rows in value.items():
                lines = ["      %s: %s" % (json.dumps(name, ensure_ascii=False),
                                           json.dumps(row, ensure_ascii=False, separators=(", ", ": ")))
                         for name, row in rows.items()]
                groups.append("    %s: {\n%s\n    }" % (json.dumps(group, ensure_ascii=False), ",\n".join(lines)))
            blocks.append('  "strata": {\n' + ",\n".join(groups) + "\n  }")
        else:
            text = json.dumps({key: value}, ensure_ascii=False, indent=2)
            blocks.append("\n".join(text.split("\n")[1:-1]))
    return "{\n" + ",\n".join(blocks) + "\n}\n"


def build_strata_from_file(receipt_path):
    """Load one v3 scan receipt file and return (strata_doc, json_text)."""
    doc = load_json(receipt_path)
    out = build_strata_artifact(doc, receipt_meta(receipt_path, doc))
    return out, dump_strata_json(out)


def dump_json(doc):
    return json.dumps(doc, ensure_ascii=False, indent=2) + "\n"


def build_baseline_from_dir(receipts_dir):
    """Load the census and scan receipts from one directory and return (baseline_doc, json_text)."""
    d = Path(receipts_dir)
    census_files = sorted(d.glob("KSGT_NIKL_SQLITE_CENSUS_*.json"))
    scan_files = sorted(d.glob("KSGT_NIKL_GZ_PROSE_SCAN_*.json"))
    if len(census_files) != 1 or len(scan_files) != 1:
        raise ValueError("expected exactly one KSGT_NIKL_SQLITE_CENSUS_*.json and one "
                         "KSGT_NIKL_GZ_PROSE_SCAN_*.json in %s" % d)
    census, scan = load_json(census_files[0]), load_json(scan_files[0])
    doc = build_baseline(census, scan, receipt_meta(census_files[0], census), receipt_meta(scan_files[0], scan))
    return doc, dump_json(doc)


def main(argv=None):
    parser = argparse.ArgumentParser(description="NIKL human-prose baseline: rebuild from receipts or compare a Korean draft")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--text", help="Korean draft file to measure against the baseline")
    group.add_argument("--build-baseline", metavar="RECEIPTS_DIR",
                       help="rebuild the baseline JSON from the census and scan receipts in this directory")
    group.add_argument("--build-strata", metavar="V3_SCAN_JSON",
                       help="verify a v3 14-ZIP scan receipt and write the compact strata artifact")
    parser.add_argument("--baseline", default=str(DEFAULT_BASELINE), help="baseline JSON (default: committed artifact)")
    parser.add_argument("--stratum", help="use one NIKL stratum as the baseline: newspaper, written, csv, json, "
                                          "2020..2025, unknown, or group:key (e.g. by_genre:written)")
    parser.add_argument("--input-domain", choices=INPUT_DOMAINS,
                        help="declare input register; spoken/dialogue comparisons are blocked")
    parser.add_argument("--strata", default=str(DEFAULT_STRATA), help="strata artifact JSON (default: committed artifact)")
    parser.add_argument("--out", help="write the JSON result to this path instead of stdout")
    parser.add_argument("--no-markdown-mask", action="store_true",
                        help="do not blank Markdown structure lines before measuring")
    args = parser.parse_args(argv)
    try:
        if args.build_baseline:
            _doc, text = build_baseline_from_dir(args.build_baseline)
        elif args.build_strata:
            _doc, text = build_strata_from_file(args.build_strata)
        else:
            require_prose_domain(args.input_domain, args.stratum)
            text_in = Path(args.text).read_text(encoding="utf-8-sig")
            if args.stratum:
                baseline = stratum_baseline(load_strata(args.strata), args.stratum)
            else:
                baseline = load_json(args.baseline)
                if baseline.get("schema") != BASELINE_SCHEMA:
                    raise ValueError("baseline schema must be " + BASELINE_SCHEMA)
            text = dump_json(prose_rhythm_delta(measure_text(text_in, mask_markdown=not args.no_markdown_mask), baseline))
    except (OSError, ValueError, KeyError) as exc:
        print("error: %s" % exc, file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
