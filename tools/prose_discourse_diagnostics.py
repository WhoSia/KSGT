#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Korean prose discourse diagnostics layered on the NIKL human-prose baseline (stdlib only).

``tools/nikl_prose_baseline.py`` compares six MARGINAL rhythm axes of a draft with the
occurrence-level NIKL baseline (2026-12-31).  Every one of those six numbers is invariant
under reordering the sentences of a text, so a draft whose sentence-length and ending
shares sit inside the bands can still be a rigid metronome or hide a ten-sentence -다 wall.
This module adds the order-sensitive layer, reusing the same sentence split, ending-class
rules, ratio bands and baseline artifact:

* ``band_histogram``   7 receipt buckets (display only) + 3 macro bands S 0-8 / M 9-16 /
                       L 17+ eojeol against the measured NIKL bucket shares; S and L carry
                       bidirectional direction, M is report-only.
* ``band_transition``  the S/M/L sequence, its 3x3 transition counts, and a z-score of the
                       same-band repeat count against an i.i.d. null built from the draft's
                       own macro-band shares (no NIKL transition matrix exists; order test).
* ``ending_runs``      global maximal -다 runs (max, p95, consecutive-pair share,
                       cross-paragraph pairs) and the minimum ending entropy over sliding
                       10-sentence windows (no NIKL run or windowed baseline).
* ``dialogue_split``   quoted vs narration ending entropy (surface quote-mark proxy; the
                       receipt has no quote stratification, so descriptive only).
* ``question_surface`` question-mark / KKA+NYA share against the measured NIKL share;
                       descriptive only, never flagged (dialogue raises it legitimately).

No single composite score is emitted (R9.28 design rule).  Every flag is a review
candidate, not a quality verdict.  Baseline numbers are FACT from the committed receipt;
draft measures are MEASURED; band thresholds and window cuts are REVIEW_CANDIDATE.

CLI:
  python3 tools/prose_discourse_diagnostics.py --text DRAFT.md [--with-rhythm] [--out PATH]
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path

import nikl_prose_baseline as npb

DIAGNOSTICS_SCHEMA = "ksgt.nikl.prose-discourse-diagnostics.v1"
BUCKET_LABELS = ("0-4", "5-8", "9-16", "17-24", "25-32", "33-48", "49+")
MACRO_BANDS = ("S", "M", "L")
MACRO_BAND_LABELS = {"S": "0-8", "M": "9-16", "L": "17+"}
BAND_TRANSITION_MIN_SENTENCES = 8
TRANSITION_Z = 2.0
TRANSITION_Z_STRONG = 3.0
ENDING_WALL_WINDOW = 10
ENDING_WALL_WINDOW_BITS = 0.50
ENDING_WALL_STRONG_BITS = 0.25
QUOTED_RE = re.compile(r'[“”"「」『』]')
QUESTION_END_RE = re.compile(r'[?？]["”’\']?$')
QUESTION_ENDING_CLASSES = ("KKA", "NYA")


def eojeol_bucket(eojeol):
    """Receipt bucket label for a whitespace-eojeol sentence length."""
    if eojeol <= 4:
        return "0-4"
    if eojeol <= 8:
        return "5-8"
    if eojeol <= 16:
        return "9-16"
    if eojeol <= 24:
        return "17-24"
    if eojeol <= 32:
        return "25-32"
    if eojeol <= 48:
        return "33-48"
    return "49+"


def macro_band(eojeol):
    """Macro band used by the transition test: S <= 8, M 9-16, L 17+ eojeol."""
    if eojeol <= 8:
        return "S"
    if eojeol <= 16:
        return "M"
    return "L"


def sentence_records(text, mask_markdown=True):
    """Per-sentence records with the same split and ending rules as measure_text (no text kept)."""
    src = npb.mask_non_prose(text) if mask_markdown else text.replace("\r\n", "\n").replace("\r", "\n")
    records = []
    for paragraph_index, paragraph in enumerate(npb.PARAGRAPH_SPLIT_RE.split(src.strip())):
        for sentence in npb.split_sentences(" ".join(paragraph.split())):
            stripped = sentence.strip()
            if not stripped:
                continue
            ending = npb.ending_class(stripped)
            records.append({
                "chars": len(stripped),
                "eojeol": len(stripped.split()),
                "ending": ending,
                "paragraph_index": paragraph_index,
                "quoted": bool(QUOTED_RE.search(stripped)),
                "question": ending in QUESTION_ENDING_CLASSES or bool(QUESTION_END_RE.search(stripped)),
            })
    return records


def band_histogram(records):
    """Seven receipt buckets plus the three macro bands as counts and shares."""
    n = len(records)
    counts = {label: 0 for label in BUCKET_LABELS}
    macro_counts = {band: 0 for band in MACRO_BANDS}
    for record in records:
        counts[eojeol_bucket(record["eojeol"])] += 1
        macro_counts[macro_band(record["eojeol"])] += 1
    return {
        "n_sentences": n,
        "buckets": [{"label": label, "count": counts[label], "share": round(counts[label] / n, 5) if n else 0.0}
                    for label in BUCKET_LABELS],
        "macro_bands": {band: {"label": MACRO_BAND_LABELS[band], "count": macro_counts[band],
                               "share": round(macro_counts[band] / n, 5) if n else 0.0}
                        for band in MACRO_BANDS},
    }


def baseline_bucket_shares(baseline):
    return {label: share for label, _count, share in baseline["rhythm"]["sentence_length_eojeol"]["buckets"]}


def baseline_macro_shares(baseline):
    """Macro band shares recomputed from the receipt bucket counts (S 0-8, M 9-16, L 17+)."""
    counts = {label: count for label, count, _share in baseline["rhythm"]["sentence_length_eojeol"]["buckets"]}
    total = sum(counts.values())
    return {
        "S": round((counts["0-4"] + counts["5-8"]) / total, 5),
        "M": round(counts["9-16"] / total, 5),
        "L": round(sum(counts[k] for k in ("17-24", "25-32", "33-48", "49+")) / total, 5),
    }


def histogram_delta(hist, baseline):
    """Compare the band histogram with the NIKL bucket shares; only macro S and L flag."""
    base_buckets = baseline_bucket_shares(baseline)
    buckets = []
    for row in hist["buckets"]:
        b = base_buckets[row["label"]]
        ratio = round(row["share"] / b, 4) if b and row["share"] else 0.0
        buckets.append({"label": row["label"], "count": row["count"], "share": row["share"],
                        "baseline_share": b, "ratio": ratio, "band": npb.ratio_band(ratio)})
    base_macro = baseline_macro_shares(baseline)
    macro, flags = [], []
    for band in MACRO_BANDS:
        row, b = hist["macro_bands"][band], base_macro[band]
        ratio = round(row["share"] / b, 4) if b else 0.0
        cls = npb.ratio_band(ratio)
        direction = "NONE"
        if band in ("S", "L") and row["count"]:
            if cls in ("STRONG_LOW", "LOW"):
                direction = "FLATTENING"
            elif cls in ("HIGH", "STRONG_HIGH"):
                direction = "OVER_CORRECTION"
        elif band in ("S", "L") and cls in ("STRONG_LOW", "LOW"):
            direction = "FLATTENING"
        macro.append({"band": band, "label": row["label"], "count": row["count"], "share": row["share"],
                      "baseline_share": b, "ratio": ratio, "band_class": cls, "direction": direction})
        if direction != "NONE":
            flags.append({"code": "%s_BAND_HISTOGRAM_%s_%s" % (direction, band, cls),
                          "axis": "band_histogram_%s" % band.lower(), "direction": direction, "band": cls,
                          "value": row["share"], "baseline": b, "ratio": ratio,
                          "severity": "STRONG" if cls in ("STRONG_LOW", "STRONG_HIGH") else "WARN"})
    return {"buckets": buckets, "macro_bands": macro, "flags": flags,
            "note": ("The seven receipt buckets are display-only. Flags come from the three macro bands "
                     "(S 0-8, M 9-16, L 17+ eojeol); only S and L carry direction (short-side and long-tail "
                     "deviations). M is report-only because a mid-band shift has no single direction.")}


def band_transition(records):
    """S/M/L sequence, transition counts and an i.i.d.-null z for same-band repeats (order only)."""
    bands = [macro_band(r["eojeol"]) for r in records]
    n = len(bands)
    counts = {b: bands.count(b) for b in MACRO_BANDS}
    matrix = {a: {b: 0 for b in MACRO_BANDS} for a in MACRO_BANDS}
    for a, b in zip(bands, bands[1:]):
        matrix[a][b] += 1
    n_pairs = max(n - 1, 0)
    repeat = sum(matrix[b][b] for b in MACRO_BANDS)
    observed = round(repeat / n_pairs, 5) if n_pairs else 0.0
    p = {b: counts[b] / n for b in MACRO_BANDS} if n else {b: 0.0 for b in MACRO_BANDS}
    q = sum(v * v for v in p.values())
    r = sum(v ** 3 for v in p.values())
    expected = round(q, 5)
    z = None
    if n >= BAND_TRANSITION_MIN_SENTENCES and n_pairs and 0.0 < q < 1.0:
        var = n_pairs * q * (1.0 - q) + 2.0 * (n - 2) * (r - q * q)
        if var > 0:
            z = round((repeat - n_pairs * q) / math.sqrt(var), 4)
    direction, flag = "NONE", None
    if z is not None and abs(z) >= TRANSITION_Z:
        if z >= TRANSITION_Z:
            direction, band_name = "FLATTENING", "CLUSTERED"
        else:
            direction, band_name = "OVER_CORRECTION", "ALTERNATING"
        flag = {"code": "%s_BAND_TRANSITION_%s" % (direction, band_name), "axis": "band_transition",
                "direction": direction, "band": band_name, "value": z, "threshold": TRANSITION_Z,
                "severity": "STRONG" if abs(z) >= TRANSITION_Z_STRONG else "WARN"}
    return {"macro_sequence": "".join(bands), "n_pairs": n_pairs, "transition_counts": matrix,
            "same_band_observed_share": observed, "same_band_expected_share": expected,
            "repeat_ratio": round(observed / expected, 4) if expected else None,
            "z": z, "direction": direction, "flag": flag,
            "note": ("z compares the observed same-band repeat count with an i.i.d. null built from the "
                     "draft's own macro-band shares (normal approximation). It tests sentence ORDER only; "
                     "no NIKL transition matrix exists. |z| >= 2 flags (>= 3 is STRONG).")}


def ending_runs(records):
    """Maximal DA runs across the document; blank lines never reset a run."""
    n = len(records)
    lengths = []
    cur = 0
    for record in records:
        if record["ending"] == "DA":
            cur += 1
        elif cur:
            lengths.append(cur)
            cur = 0
    if cur:
        lengths.append(cur)
    longest = max(lengths, default=0)
    # Nearest-rank p95 over positive maximal runs, including singletons.
    p95 = sorted(lengths)[(95 * len(lengths) + 99) // 100 - 1] if lengths else None
    pairs = max(n - 1, 0)
    da_pairs = sum(length - 1 for length in lengths)
    has_boundaries = all("paragraph_index" in r for r in records)
    boundaries = cross_da = None
    if has_boundaries:
        cross = [(a, b) for a, b in zip(records, records[1:])
                 if a["paragraph_index"] != b["paragraph_index"]]
        boundaries = len(cross)
        cross_da = sum(a["ending"] == b["ending"] == "DA" for a, b in cross)
    base = {
        "longest_da_run": longest,
        "longest_da_run_share": round(longest / n, 5) if n else 0.0,
        "n_da_runs": len(lengths),
        "p95_da_run": p95,
        "n_adjacent_pairs": pairs,
        "n_da_consecutive_pairs": da_pairs,
        "da_consecutive_pair_share": round(da_pairs / pairs, 5) if pairs else None,
        "n_paragraph_boundary_pairs": boundaries,
        "n_cross_paragraph_da_pairs": cross_da,
        "run_baseline_status": "NOT_AVAILABLE_IN_SOURCE_RECEIPT",
        "run_note": ("Document-global, not per paragraph; p95 nearest rank over maximal positive "
                     "DA runs, including singletons. Consecutive share = DA→DA / all adjacent pairs. "
                     "No run-only flags or calibrated threshold; null when denominator/run is absent "
                     "or paragraph metadata is missing."),
    }
    window = ENDING_WALL_WINDOW
    if n < window:
        return {**base, "window": window, "n_windows": 0, "windowed_entropy_min_bits": None,
                "windowed_entropy_mean_bits": None, "flag": None,
                "note": "ending-wall windows need at least %d sentences; only the DA run is reported" % window}
    entropies = []
    for start in range(0, n - window + 1):
        counts = {}
        for record in records[start:start + window]:
            counts[record["ending"]] = counts.get(record["ending"], 0) + 1
        entropies.append(npb.ending_entropy_bits({k: v / window for k, v in counts.items()}))
    low = round(min(entropies), 5)
    flag = None
    if low < ENDING_WALL_WINDOW_BITS:
        strong = low <= ENDING_WALL_STRONG_BITS
        flag = {"code": "FLATTENING_ENDING_WALL_WINDOW_%s" % ("STRONG_LOW" if strong else "LOW"),
                "axis": "ending_wall_window", "direction": "FLATTENING",
                "band": "STRONG_LOW" if strong else "LOW", "value": low,
                "threshold": ENDING_WALL_WINDOW_BITS, "severity": "STRONG" if strong else "WARN"}
    return {**base, "window": window, "n_windows": len(entropies),
            "windowed_entropy_min_bits": low,
            "windowed_entropy_mean_bits": round(sum(entropies) / len(entropies), 5),
            "threshold_bits": ENDING_WALL_WINDOW_BITS, "flag": flag,
            "note": ("A sliding %d-sentence window whose ending entropy falls below %.2f bits "
                     "(~0.48x the occurrence baseline 1.03925 bits) is a review candidate; <= %.2f bits "
                     "is STRONG. There is no NIKL windowed baseline."
                     % (window, ENDING_WALL_WINDOW_BITS, ENDING_WALL_STRONG_BITS))}


def _entropy_of(endings):
    n = len(endings)
    if not n:
        return None
    counts = {}
    for ending in endings:
        counts[ending] = counts.get(ending, 0) + 1
    return npb.ending_entropy_bits({k: v / n for k, v in counts.items()})


def dialogue_split(records):
    """Quoted vs narration ending entropy (quote-mark surface proxy, no baseline, no flags)."""
    quoted = [r["ending"] for r in records if r["quoted"]]
    narration = [r["ending"] for r in records if not r["quoted"]]
    n = len(records)
    return {
        "quoted_sentence_share": round(len(quoted) / n, 5) if n else 0.0,
        "n_quoted": len(quoted), "n_narration": len(narration),
        "dialogue_ending_entropy_bits": _entropy_of(quoted),
        "narration_ending_entropy_bits": _entropy_of(narration),
        "dialogue_da_share": round(quoted.count("DA") / len(quoted), 5) if quoted else None,
        "narration_da_share": round(narration.count("DA") / len(narration), 5) if narration else None,
        "baseline_status": "NOT_AVAILABLE_IN_SOURCE_RECEIPT",
        "note": ("Quoted sentences are a surface proxy for direct speech (quote marks only; free indirect "
                 "discourse is not detected). The NIKL receipt has no quote stratification, so this block "
                 "is descriptive and raises no flags."),
    }


def question_surface(records, baseline):
    """Question-mark / KKA+NYA share against the measured NIKL share; never flagged."""
    n = len(records)
    share = round(sum(1 for r in records if r["question"]) / n, 5) if n else 0.0
    ending_share = baseline["rhythm"]["ending_share"]
    base = round(ending_share.get("KKA", 0.0) + ending_share.get("NYA", 0.0), 5)
    return {"question_sentence_share": share,
            "question_ending_share_kka_nya": round(
                sum(1 for r in records if r["ending"] in QUESTION_ENDING_CLASSES) / n, 5) if n else 0.0,
            "baseline_kka_nya_share": base,
            "ratio_to_baseline": round(share / base, 4) if base else None,
            "direction": "NONE",
            "note": ("Surface question proxy only (KKA/NYA ending or a final question mark); it is not a "
                     "measure of an information gap. Dialogue legitimately raises it, so it never flags.")}


def discourse_diagnostics(records, baseline, *, input_domain=None):
    """Assemble the order-sensitive diagnostics document (no composite score)."""
    npb.require_prose_domain(input_domain)
    n = len(records)
    hist = histogram_delta(band_histogram(records), baseline)
    trans = band_transition(records)
    runs = ending_runs(records)
    dialogue = dialogue_split(records)
    questions = question_surface(records, baseline)
    flags = list(hist["flags"])
    if trans["flag"]:
        flags.append(trans["flag"])
    if runs["flag"]:
        flags.append(runs["flag"])
    if n < npb.MIN_SENTENCES:
        flags = []
        status = "NOT_APPLICABLE"
    elif any(f["severity"] == "STRONG" for f in flags):
        status = "FAIL"
    elif flags:
        status = "WARN"
    else:
        status = "PASS"
    return {
        "schema": DIAGNOSTICS_SCHEMA,
        "baseline_id": baseline.get("baseline_id"),
        "baseline_schema": baseline.get("schema"),
        "n_sentences": n,
        "n_chars": sum(r["chars"] for r in records),
        "n_eojeol": sum(r["eojeol"] for r in records),
        "band_histogram": hist,
        "band_transition": trans,
        "ending_runs": runs,
        "dialogue_split": dialogue,
        "question_surface": questions,
        "flags": flags,
        "status": status,
        "evidence_labels": {
            "baseline_shares": "FACT (NIKL occurrence-level 14-ZIP scan, 2026-12-31 receipt)",
            "draft_measures": "MEASURED (this draft, scanner-parity sentence and ending rules)",
            "band_thresholds": "REVIEW_CANDIDATE (fixed before results; no reader-rating calibration)",
            "dialogue_and_windowed": "UNVERIFIED_AGAINST_HUMAN (no NIKL baseline exists for these)",
        },
        "notes": [
            "Per-axis diagnostics only; no single composite score (R9.28 design rule).",
            "Bands reuse prose_rhythm_delta: ratio < 0.50 STRONG_LOW, < 0.80 LOW, <= 1.25 IN_RANGE, <= 1.60 HIGH, above STRONG_HIGH.",
            "M (9-16 eojeol) histogram row and the seven receipt buckets are report-only.",
            "Scored only when n_sentences >= %d; below that the flag list is emptied; transition z needs >= %d sentences and a non-degenerate marginal." % (npb.MIN_SENTENCES, BAND_TRANSITION_MIN_SENTENCES),
            "Every flag is a candidate for human review, never a quality verdict.",
        ],
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Korean prose discourse and sentence-order diagnostics on the NIKL baseline")
    parser.add_argument("--text", required=True, help="Korean draft file to measure")
    parser.add_argument("--baseline", default=str(npb.DEFAULT_BASELINE), help="baseline JSON (default: committed artifact)")
    parser.add_argument("--stratum", help="use one NIKL stratum as the baseline: newspaper, written, csv, json, "
                                          "2020..2025, unknown, or group:key (e.g. by_genre:written)")
    parser.add_argument("--input-domain", choices=npb.INPUT_DOMAINS,
                        help="declare input register; spoken/dialogue comparisons are blocked")
    parser.add_argument("--strata", default=str(npb.DEFAULT_STRATA), help="strata artifact JSON (default: committed artifact)")
    parser.add_argument("--out", help="write the JSON result to this path instead of stdout")
    parser.add_argument("--no-markdown-mask", action="store_true",
                        help="do not blank Markdown structure lines before measuring")
    parser.add_argument("--with-rhythm", action="store_true", help="also include prose_rhythm_delta")
    args = parser.parse_args(argv)
    try:
        npb.require_prose_domain(args.input_domain, args.stratum)
        text = Path(args.text).read_text(encoding="utf-8-sig")
        if args.stratum:
            baseline = npb.stratum_baseline(npb.load_strata(args.strata), args.stratum)
        else:
            baseline = npb.load_json(args.baseline)
            if baseline.get("schema") != npb.BASELINE_SCHEMA:
                raise ValueError("baseline schema must be " + npb.BASELINE_SCHEMA)
        records = sentence_records(text, mask_markdown=not args.no_markdown_mask)
        doc = discourse_diagnostics(records, baseline)
        if "stratum" in baseline:
            doc["stratum"] = baseline["stratum"]
            doc["notes"].append("Baseline restricted to stratum %s (%s documents, %s sentences, occurrence-level); "
                                "every stratum pools CSV+JSON occurrences — see the strata artifact caveats."
                                % (baseline["stratum"].get("matched"), baseline["stratum"].get("documents"),
                                   baseline["stratum"].get("sentences")))
        if args.with_rhythm:
            draft = npb.measure_text(text, mask_markdown=not args.no_markdown_mask)
            doc["prose_rhythm_delta"] = npb.prose_rhythm_delta(draft, baseline)
        out = npb.dump_json(doc)
    except (OSError, ValueError, KeyError) as exc:
        print("error: %s" % exc, file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(out, encoding="utf-8")
    else:
        sys.stdout.write(out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
