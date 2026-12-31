#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Unified stratum-aware marginal + discourse audit gate for Korean prose (stdlib only).

Two measured layers are reported side by side and NEVER collapsed into one score:

* ``marginal``  -- tools/nikl_prose_baseline.py::prose_rhythm_delta six axes
                   (CV chars, CV eojeol, <=8 share, <=16 share, ending entropy, -다 share)
                   against the chosen NIKL baseline: the global 14-ZIP baseline, or one
                   stratum of data/baselines/nikl_gz_prose_strata_20261231.json.
* ``discourse`` -- tools/prose_discourse_diagnostics.py::discourse_diagnostics:
                   macro band histogram, S/M/L transition z, -다 ending runs and sliding
                   window entropy, quote split, question surface.

Every draft lands in exactly one cell of a 2x2 review table::

    PASS_BOTH | MARGINAL_ONLY | DISCOURSE_ONLY | BOTH_FLAGGED   (+ NOT_APPLICABLE)

``DISCOURSE_ONLY`` is the case the order-sensitive layer exists for: the marginal six
axes sit inside the stratum bands, yet sentence ORDER gives the draft away (an ending
wall, clustered or alternating bands).  ``MARGINAL_ONLY`` is a stratum/register
mismatch (e.g. newspaper-flat prose read against the written baseline), not an
order failure.

The default stratum is ``written`` because the 14-ZIP scan is 84.8% newspaper
sentences: the global average over-corrects genuine written prose (Q245: a written-like
draft got five global OVER_CORRECTION flags and zero written flags).  ``global`` uses
the un-stratified baseline; ``--sensitivity`` runs global + all 11 strata and adds the
genre and CSV/JSON format-confound blocks.

CLI::

  python3 tools/ksgt_prose_audit.py --text DRAFT.md [--stratum written|global|...] [--out PATH]
  python3 tools/ksgt_prose_audit.py --text DRAFT.md --sensitivity [--out PATH]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import nikl_prose_baseline as npb
import prose_discourse_diagnostics as pdd

AUDIT_SCHEMA = "ksgt.prose.audit-gate.v1"
SENSITIVITY_SCHEMA = "ksgt.prose.audit-strata-sensitivity.v1"
SUITE_SCHEMA = "ksgt.prose.audit-format-confound-suite.v1"
DEFAULT_STRATUM = "written"
GLOBAL_LABEL = "global"
FLAGGED_STATUSES = ("WARN", "FAIL")
CLASSIFICATIONS = ("PASS_BOTH", "MARGINAL_ONLY", "DISCOURSE_ONLY", "BOTH_FLAGGED", "NOT_APPLICABLE")
GROUPS = npb.STRATUM_GROUPS


def load_global(path=None):
    """Load and schema-check the global occurrence-level NIKL baseline."""
    doc = npb.load_json(path or npb.DEFAULT_BASELINE)
    if doc.get("schema") != npb.BASELINE_SCHEMA:
        raise ValueError("baseline schema must be " + npb.BASELINE_SCHEMA)
    return doc


def resolve_baseline(stratum, strata_doc=None, global_path=None):
    """Return (baseline view, baseline info) for 'global' or one stratum name."""
    npb.require_prose_domain(stratum=stratum)
    wanted = stratum or DEFAULT_STRATUM
    if wanted == GLOBAL_LABEL:
        base = load_global(global_path)
        info = {"requested": GLOBAL_LABEL, "matched": GLOBAL_LABEL, "group": GLOBAL_LABEL,
                "key": GLOBAL_LABEL, "baseline_id": base.get("baseline_id"),
                "documents": None, "sentences": None, "level": "occurrences"}
        return base, info
    view = npb.stratum_baseline(strata_doc if strata_doc is not None else npb.load_strata(), wanted)
    s = view["stratum"]
    info = {"requested": s["requested"], "matched": s["matched"], "group": s["group"], "key": s["key"],
            "baseline_id": view["baseline_id"], "documents": s.get("documents"),
            "sentences": s.get("sentences"), "level": s.get("level", "occurrences")}
    return view, info


def classify(marginal_status, discourse_status):
    """2x2 review cell for one marginal status and one discourse status."""
    if "NOT_APPLICABLE" in (marginal_status, discourse_status):
        return "NOT_APPLICABLE"
    m, d = marginal_status in FLAGGED_STATUSES, discourse_status in FLAGGED_STATUSES
    if m and d:
        return "BOTH_FLAGGED"
    if m:
        return "MARGINAL_ONLY"
    if d:
        return "DISCOURSE_ONLY"
    return "PASS_BOTH"


def combined_status(marginal_status, discourse_status):
    """Categorical gate status across both layers: any FAIL -> FAIL, any WARN -> WARN."""
    if "NOT_APPLICABLE" in (marginal_status, discourse_status):
        return "NOT_APPLICABLE"
    if "FAIL" in (marginal_status, discourse_status):
        return "FAIL"
    if "WARN" in (marginal_status, discourse_status):
        return "WARN"
    return "PASS"


def flag_codes(doc):
    return [f["code"] for f in doc.get("flags", [])]


def _audit_measured(measure, records, base, info, stratum_caveats=None):
    """Assemble one audit document from already-measured draft numbers and a baseline."""
    marginal = npb.prose_rhythm_delta(measure, base)
    discourse = pdd.discourse_diagnostics(records, base)
    ms, ds = marginal["status"], discourse["status"]
    return {
        "schema": AUDIT_SCHEMA,
        "baseline": info,
        "n_sentences": discourse["n_sentences"],
        "n_eojeol": discourse["n_eojeol"],
        "n_chars": discourse["n_chars"],
        "marginal_status": ms,
        "discourse_status": ds,
        "combined_status": combined_status(ms, ds),
        "classification": classify(ms, ds),
        "marginal_flag_codes": flag_codes(marginal),
        "discourse_flag_codes": flag_codes(discourse),
        "marginal": marginal,
        "discourse": discourse,
        "stratum_caveats": list(stratum_caveats if stratum_caveats is not None else base.get("caveats", [])),
        "evidence_labels": {
            "baseline_numbers": "FACT (NIKL 14-ZIP occurrence-level scan, 2026-12-31 receipt)",
            "draft_measures": "MEASURED (this draft, scanner-parity sentence and ending rules)",
            "bands_and_windows": "REVIEW_CANDIDATE (fixed before results; no reader calibration)",
            "order_and_window_checks": "UNVERIFIED_AGAINST_HUMAN (no NIKL transition or windowed baseline)",
        },
        "no_composite_score": True,
        "notes": [
            "Per-layer verdicts only; there is deliberately no single composite score (R9.28 design rule).",
            "classification cells: PASS_BOTH / MARGINAL_ONLY / DISCOURSE_ONLY / BOTH_FLAGGED / NOT_APPLICABLE.",
            "DISCOURSE_ONLY means the six marginal axes sit inside the bands while sentence ORDER still flags; MARGINAL_ONLY means a band deviation without an order flag.",
            "Default stratum is written (the scan is 84.8% newspaper sentences); use --sensitivity to see how the same draft scores under other strata.",
        ],
    }


def audit_text(text, stratum=DEFAULT_STRATUM, strata_doc=None, global_path=None, mask_markdown=True, *, input_domain=None):
    """Run the unified gate on one text under one stratum (default: written)."""
    npb.require_prose_domain(input_domain, stratum)
    base, info = resolve_baseline(stratum, strata_doc, global_path)
    measure = npb.measure_text(text, mask_markdown=mask_markdown)
    records = pdd.sentence_records(text, mask_markdown=mask_markdown)
    doc = _audit_measured(measure, records, base, info)
    doc["input_domain"] = input_domain
    doc["input_domain_status"] = "DECLARED" if input_domain else "UNDECLARED_NOT_INFERRED"
    if info["group"] == GLOBAL_LABEL:
        doc["notes"].append("Baseline is the global occurrence-level NIKL baseline (newspaper + written pooled).")
    else:
        doc["notes"].append("Baseline is the %s stratum (%s documents, %s sentences, occurrence-level)."
                            % (info["matched"], info["documents"], info["sentences"]))
    return doc


def _sensitivity_row(label, doc):
    return {"stratum": label, "group": doc["baseline"]["group"], "key": doc["baseline"]["key"],
            "matched": doc["baseline"]["matched"], "marginal_status": doc["marginal_status"],
            "discourse_status": doc["discourse_status"], "combined_status": doc["combined_status"],
            "classification": doc["classification"], "marginal_flags": doc["marginal_flag_codes"],
            "discourse_flags": doc["discourse_flag_codes"]}


def _split_block(rows_by_label, label_a, label_b):
    a, b = rows_by_label[label_a], rows_by_label[label_b]
    ma, mb = set(a["marginal_flags"]), set(b["marginal_flags"])
    da, db = set(a["discourse_flags"]), set(b["discourse_flags"])
    return {
        "a": {"stratum": label_a, "classification": a["classification"], "marginal_status": a["marginal_status"],
              "discourse_status": a["discourse_status"], "combined_status": a["combined_status"]},
        "b": {"stratum": label_b, "classification": b["classification"], "marginal_status": b["marginal_status"],
              "discourse_status": b["discourse_status"], "combined_status": b["combined_status"]},
        "classification_differs": a["classification"] != b["classification"],
        "marginal_status_differs": a["marginal_status"] != b["marginal_status"],
        "discourse_status_differs": a["discourse_status"] != b["discourse_status"],
        "marginal_flags_only_a": sorted(ma - mb),
        "marginal_flags_only_b": sorted(mb - ma),
        "discourse_flags_only_a": sorted(da - db),
        "discourse_flags_only_b": sorted(db - da),
    }


def _baseline_axis_ratio(strata_doc, group, key_a, key_b):
    """Per-axis baseline ratio key_b / key_a inside one stratum group (e.g. json / csv)."""
    rows = strata_doc["strata"][group]
    a, b = rows[key_a]["axes"], rows[key_b]["axes"]
    return {axis: round(b[axis] / a[axis], 4) if a[axis] else None for axis in npb.AXIS_ORDER}


def audit_sensitivity(text, strata_doc=None, global_path=None, mask_markdown=True, *, input_domain=None):
    """Run the unified gate under the global baseline and all 11 strata; add confound blocks."""
    npb.require_prose_domain(input_domain)
    strata_doc = strata_doc if strata_doc is not None else npb.load_strata()
    measure = npb.measure_text(text, mask_markdown=mask_markdown)
    records = pdd.sentence_records(text, mask_markdown=mask_markdown)
    labels = [GLOBAL_LABEL] + npb.list_strata(strata_doc)
    rows, bases = [], {}
    for label in labels:
        base, info = resolve_baseline(label, strata_doc, global_path)
        rows.append(_sensitivity_row(label, _audit_measured(measure, records, base, info)))
        bases[label] = base
    by_label = {row["stratum"]: row for row in rows}
    groups = {}
    for group in GROUPS:
        keys = list(strata_doc["strata"].get(group, {}))
        grows = [by_label["%s:%s" % (group, key)] for key in keys]
        groups[group] = {
            "strata": ["%s:%s" % (group, key) for key in keys],
            "classifications": {key: by_label["%s:%s" % (group, key)]["classification"] for key in keys},
            "distinct_classifications": sorted({row["classification"] for row in grows}),
            "all_agree": len({row["classification"] for row in grows}) == 1,
        }
    format_block = _split_block(by_label, "by_format:csv", "by_format:json")
    format_block["baseline_axis_ratio_json_over_csv"] = _baseline_axis_ratio(strata_doc, "by_format", "csv", "json")
    format_block["note"] = (
        "CSV and JSON strata differ by segmentation unit, not register (strata caveat 2): the baseline "
        "json/csv axis ratios below move every threshold. Use the split blocks to see whether a verdict "
        "would flip if the other format had been used.")
    genre_block = _split_block(by_label, "by_genre:written", "by_genre:newspaper")
    genre_block["baseline_axis_ratio_newspaper_over_written"] = _baseline_axis_ratio(
        strata_doc, "by_genre", "written", "newspaper")
    genre_block["note"] = (
        "written vs newspaper is the largest genuine register gap in the scan (written CV 1.31 vs "
        "newspaper 0.74; endings 1.89 vs 0.84 bits); a draft valid for one genre is flagged by the other.")
    return {
        "schema": SENSITIVITY_SCHEMA,
        "input_domain": input_domain,
        "input_domain_status": "DECLARED" if input_domain else "UNDECLARED_NOT_INFERRED",
        "n_sentences": measure["n_sentences"],
        "n_eojeol": measure["n_eojeol"],
        "n_chars": measure["n_chars"],
        "rows": rows,
        "groups": groups,
        "format_confound": format_block,
        "genre_split": genre_block,
        "notes": [
            "Sensitivity runs the same draft through the global baseline and all 11 strata (2 genre, 2 format, 7 edition-year).",
            "A verdict that changes across strata is stratum-dependent; it is not evidence of a textual defect by itself.",
            "Strata pool CSV+JSON occurrences; format/year strata are confounded with sentence segmentation (see strata caveats).",
        ],
    }


def _split_summary(sensitivity_docs, ids, label_a, label_b, positive_ids):
    """Compare one pair of strata (a vs b) across a suite of sensitivity documents."""
    idx = {row["stratum"]: i for i, row in enumerate(sensitivity_docs[ids[0]]["rows"])}
    cls_diff, marg_diff, disc_diff, flag_diff = [], [], [], []
    pos_a, pos_b = [], []
    for fid in ids:
        ra = sensitivity_docs[fid]["rows"][idx[label_a]]
        rb = sensitivity_docs[fid]["rows"][idx[label_b]]
        if ra["classification"] != rb["classification"]:
            cls_diff.append(fid)
        if ra["marginal_status"] != rb["marginal_status"]:
            marg_diff.append(fid)
        if ra["discourse_status"] != rb["discourse_status"]:
            disc_diff.append(fid)
        if set(ra["marginal_flags"]) != set(rb["marginal_flags"]):
            flag_diff.append(fid)
        if fid in positive_ids:
            if ra["combined_status"] in FLAGGED_STATUSES:
                pos_a.append(fid)
            if rb["combined_status"] in FLAGGED_STATUSES:
                pos_b.append(fid)
    n_pos = len(positive_ids)
    return {
        "label_a": label_a, "label_b": label_b,
        "n_drafts": len(ids), "n_positive_controls": n_pos,
        "n_classification_differs": len(cls_diff), "classification_differs_ids": cls_diff,
        "n_marginal_status_differs": len(marg_diff), "marginal_status_differs_ids": marg_diff,
        "n_discourse_status_differs": len(disc_diff), "discourse_status_differs_ids": disc_diff,
        "n_marginal_flag_set_differs": len(flag_diff), "marginal_flag_set_differs_ids": flag_diff,
        "positive_controls_flagged_a": pos_a, "positive_controls_flagged_b": pos_b,
        "positive_fp_rate_a": round(len(pos_a) / n_pos, 4) if n_pos else None,
        "positive_fp_rate_b": round(len(pos_b) / n_pos, 4) if n_pos else None,
    }


def confound_summary(sensitivity_docs, positive_ids=()):
    """Quantify verdict stability across strata for a suite; positive_ids are known-good controls.

    A 'false positive' here is a positive-control fixture flagged (WARN or FAIL) by a
    stratum baseline.  Fixture counts are tiny (synthetic), so rates are illustrative
    of the mechanism, not population estimates.
    """
    ids = sorted(sensitivity_docs)
    if not ids:
        raise ValueError("confound_summary needs at least one sensitivity document")
    labels = [row["stratum"] for row in sensitivity_docs[ids[0]]["rows"]]
    positive_ids = list(positive_ids)
    by_stratum = {}
    for i, label in enumerate(labels):
        flagged = [fid for fid in ids if sensitivity_docs[fid]["rows"][i]["combined_status"] in FLAGGED_STATUSES]
        failed = [fid for fid in ids if sensitivity_docs[fid]["rows"][i]["combined_status"] == "FAIL"]
        pos_flagged = [fid for fid in positive_ids if fid in flagged]
        by_stratum[label] = {
            "n_drafts": len(ids), "n_flagged": len(flagged), "flagged_ids": flagged,
            "n_fail": len(failed), "fail_ids": failed,
            "positive_controls_flagged": pos_flagged,
            "positive_fp_rate": round(len(pos_flagged) / len(positive_ids), 4) if positive_ids else None,
        }
    return {
        "schema": SUITE_SCHEMA,
        "n_drafts": len(ids), "draft_ids": ids,
        "n_positive_controls": len(positive_ids), "positive_control_ids": positive_ids,
        "by_stratum": by_stratum,
        "written_vs_newspaper": _split_summary(sensitivity_docs, ids, "by_genre:written", "by_genre:newspaper", positive_ids),
        "csv_vs_json": _split_summary(sensitivity_docs, ids, "by_format:csv", "by_format:json", positive_ids),
        "notes": [
            "positive_fp_rate = share of known-good control fixtures flagged (WARN or FAIL) by that stratum baseline.",
            "Fixture counts are synthetic and small; rates show the direction of the stratum effect, not a population estimate.",
            "A classification difference between CSV and JSON strata means the same draft's verdict depends on which format baseline is used.",
        ],
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Unified stratum-aware marginal + discourse audit gate for Korean prose")
    parser.add_argument("--text", required=True, help="Korean draft file to audit")
    parser.add_argument("--stratum", default=DEFAULT_STRATUM,
                        help="baseline stratum: written (default), global, newspaper, csv, json, 2020..2025, unknown, or group:key")
    parser.add_argument("--input-domain", choices=npb.INPUT_DOMAINS,
                        help="declare input register; spoken/dialogue comparisons are blocked")
    parser.add_argument("--sensitivity", action="store_true",
                        help="run global + all 11 strata and emit the stratum/format-confound sensitivity document")
    parser.add_argument("--strata", default=str(npb.DEFAULT_STRATA), help="strata artifact JSON (default: committed artifact)")
    parser.add_argument("--baseline", default=str(npb.DEFAULT_BASELINE), help="global baseline JSON (default: committed artifact)")
    parser.add_argument("--out", help="write the JSON result to this path instead of stdout")
    parser.add_argument("--no-markdown-mask", action="store_true",
                        help="do not blank Markdown structure lines before measuring")
    args = parser.parse_args(argv)
    try:
        npb.require_prose_domain(args.input_domain, args.stratum)
        text = Path(args.text).read_text(encoding="utf-8-sig")
        mask = not args.no_markdown_mask
        strata_doc = npb.load_strata(args.strata)
        if args.sensitivity:
            doc = audit_sensitivity(text, strata_doc, args.baseline, mask_markdown=mask, input_domain=args.input_domain)
        else:
            doc = audit_text(text, args.stratum, strata_doc, args.baseline, mask_markdown=mask, input_domain=args.input_domain)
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
