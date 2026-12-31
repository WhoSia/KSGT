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


def audit_text(text, stratum=DEFAULT_STRATUM, strata_doc=None, global_path=None, mask_markdown=True):
    """Run the unified gate on one text under one stratum (default: written)."""
    base, info = resolve_baseline(stratum, strata_doc, global_path)
    measure = npb.measure_text(text, mask_markdown=mask_markdown)
    records = pdd.sentence_records(text, mask_markdown=mask_markdown)
    doc = _audit_measured(measure, records, base, info)
    if info["group"] == GLOBAL_LABEL:
        doc["notes"].append("Baseline is the global occurrence-level NIKL baseline (newspaper + written pooled).")
    else:
        doc["notes"].append("Baseline is the %s stratum (%s documents, %s sentences, occurrence-level)."
                            % (info["matched"], info["documents"], info["sentences"]))
    return doc


