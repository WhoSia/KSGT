#!/usr/bin/env python3
"""R9.26 audit of the cited-quote precheck v2 candidate against the R9.24 v1 rule.

Deterministic, offline Python mirror of r926_precheck_v2_candidate.cjs; reuses the R9.25
Python mirror for normalization, bigrams and the v1 boundary table. Reads only the committed
development cohort and authored probes; makes no provider call and judges no prose.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import r925_overlap_boundary_audit as r925

SCHEMA = "ksgt.r926.precheck-v2-aggregate.v1"
SOURCE_REQUIRED_KINDS = frozenset({"UNSUPPORTED_ADDITION", "MISSING_CONDITION", "WRONG_QUALIFIER"})
V2_MIN_MIN_BIGRAMS = 4
V2_MIN_SHARED_BIGRAMS = 2
V2_COEFFICIENT = 0.50
V2_CODE = "SOURCE_QUOTE_LEXICAL_ECHO_REVIEW_REQUIRED"
REFERENCE_QUOTE_BIGRAMS = 20
MAX_TABLE_LENGTH = 20
COVERAGE_LENGTHS = (1, 2, 3, 4, 5)
DEFAULT_COHORT = Path(__file__).resolve().parent / "fixtures" / "global_document_dev_v01.json"

NEW_PROBES: tuple[dict, ...] = (
    {
        "id": "P12_RAIN_RELABELED_CITED",
        "sourceWork": "DEV_SCENE_01",
        "kind": "WRONG_QUALIFIER",
        "action": "QUALIFY",
        "draftSpan": "비가 내리는 오후",
        "claim": "같은 빗줄기 구절에 원천 1번 인용을 다시 단다.",
        "sourceRef": {"type": "FACT", "index": 1, "quote": "비가 오는 오후"},
    },
    {
        "id": "P13_RAIN_MISSING_CONDITION_CITED",
        "sourceWork": "DEV_SCENE_01",
        "kind": "MISSING_CONDITION",
        "action": "ADD_CONDITION",
        "draftSpan": "비가 내리는 오후",
        "claim": "빗줄기 구절에 조건을 보완한다.",
        "sourceRef": {"type": "FACT", "index": 1, "quote": "비가 오는 오후"},
    },
    {
        "id": "P14_WATER_CLAIM_CITED",
        "sourceWork": "DEV_WATER_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "수온이 상승했다",
        "claim": "원천에 없는 수온 상승 주장이다.",
        "sourceRef": {"type": "FACT", "index": 6, "quote": "수온은 측정하지 않았다"},
    },
    {
        "id": "P15_RAIN_UNSUPPORTED_OTHER_QUOTE",
        "sourceWork": "DEV_SCENE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "비가 내리는 오후",
        "claim": "원천 1번의 다른 부분을 인용한다.",
        "sourceRef": {"type": "FACT", "index": 1, "quote": "도서관 게시판"},
    },
)
PROBES: tuple[dict, ...] = tuple(r925.PROBES) + NEW_PROBES


def quote_overlap(span: str, quote: str) -> dict:
    """Return bigram counts of a span against one cited quote.

    Postcondition: coefficient is round(shared / minBigrams, 3) when minBigrams > 0,
    else 0.0; ratio is round(shared / spanBigrams, 3) when spanBigrams > 0, else 0.0.
    """
    assert isinstance(span, str) and isinstance(quote, str), "SPAN_AND_QUOTE_REQUIRED"
    span_grams, quote_grams = r925.bigram_set(span), r925.bigram_set(quote)
    shared = len(span_grams & quote_grams)
    min_bigrams = min(len(span_grams), len(quote_grams))
    return {
        "spanBigrams": len(span_grams),
        "quoteBigrams": len(quote_grams),
        "minBigrams": min_bigrams,
        "shared": shared,
        "coefficient": round(shared / min_bigrams, 3) if min_bigrams else 0.0,
        "ratio": round(shared / len(span_grams), 3) if span_grams else 0.0,
    }


def is_withheld_v2(overlap: dict) -> bool:
    """Return True iff the candidate v2 rule withholds on this overlap result."""
    return (
        overlap["minBigrams"] >= V2_MIN_MIN_BIGRAMS
        and overlap["shared"] >= V2_MIN_SHARED_BIGRAMS
        and overlap["coefficient"] >= V2_COEFFICIENT
    )


def boundary_table_v2(max_length: int = MAX_TABLE_LENGTH,
                      reference_quote_bigrams: int = REFERENCE_QUOTE_BIGRAMS) -> list[dict]:
    """Return the v2 withholding table for normalized span lengths 1..max_length.

    The reference quote has reference_quote_bigrams bigram types, so minBigrams is
    min(L - 1, reference_quote_bigrams). Postcondition: minShared is the smallest shared
    count meeting the v2 rule or None when withholding is impossible at that length.
    """
    assert max_length >= 1 and reference_quote_bigrams >= 1, "LENGTH_POSITIVE"
    rows = []
    for length in range(1, max_length + 1):
        bigrams = length - 1
        min_bigrams = min(bigrams, reference_quote_bigrams)
        need = next(
            (shared for shared in range(0, bigrams + 1)
             if min_bigrams >= V2_MIN_MIN_BIGRAMS and shared >= V2_MIN_SHARED_BIGRAMS
             and round(shared / min_bigrams, 3) >= V2_COEFFICIENT),
            None,
        )
        rows.append({
            "length": length,
            "bigrams": bigrams,
            "minBigrams": min_bigrams,
            "minShared": need,
            "effectiveCoefficient": round(need / min_bigrams, 3) if need is not None else None,
            "possible": need is not None,
        })
    return rows


def coefficient_drops(table: list[dict]) -> tuple[list[dict], int]:
    """Return transitions where the effective coefficient falls, and the count of rises.

    Postcondition: only adjacent lengths whose effectiveCoefficient is not None on both
    sides are compared; drops and rises count strictly decreasing and increasing steps.
    """
    drops, rises = [], 0
    for prev, cur in zip(table, table[1:]):
        a, b = prev.get("effectiveCoefficient"), cur.get("effectiveCoefficient")
        if a is None or b is None:
            continue
        if b < a:
            drops.append({"fromLength": prev["length"], "toLength": cur["length"],
                          "coefficientBefore": a, "coefficientAfter": b})
        elif b > a:
            rises += 1
    return drops, rises


def _v1_outcome(probe: dict, task: dict) -> dict:
    """Return the frozen R9.24 rule outcome for one probe."""
    overlap = r925.lexical_overlap(probe["draftSpan"], r925.packet_text(task))
    applies = probe["kind"] == "UNSUPPORTED_ADDITION"
    held = applies and overlap["shared"] >= r925.MIN_SHARED_BIGRAMS and overlap["ratio"] >= r925.RATIO_THRESHOLD
    return {"applies": applies, "overlap": overlap, "outcome": "WITHHELD" if held else "ACCEPTED"}


def _v2_outcome(probe: dict, task: dict) -> dict:
    """Return the candidate v2 outcome for one probe using its cited sourceRef quote."""
    applies = probe["kind"] in SOURCE_REQUIRED_KINDS
    overlap = quote_overlap(probe["draftSpan"], probe["sourceRef"]["quote"])
    held = applies and is_withheld_v2(overlap)
    return {"applies": applies, "overlap": overlap, "outcome": "WITHHELD" if held else "ACCEPTED"}


def probe_rows(tasks_by_work: dict[str, dict]) -> list[dict]:
    """Return all 15 pre-declared probes scored under v1 and v2."""
    rows = []
    for probe in PROBES:
        task = tasks_by_work[probe["sourceWork"]]
        rows.append({
            "id": probe["id"],
            "sourceWork": probe["sourceWork"],
            "kind": probe["kind"],
            "action": probe["action"],
            "draftSpan": probe["draftSpan"],
            "claim": probe["claim"],
            "sourceRef": probe["sourceRef"],
            "v1": _v1_outcome(probe, task),
            "v2": _v2_outcome(probe, task),
        })
    return rows


def _first_line_containing(sub: str, lines: list[str]) -> str | None:
    """Return the first source line that contains sub, else None."""
    return next((line for line in lines if sub in line), None)


def _packet_overlap_for_sub(sub: str, packet_bigrams: set[str]) -> dict:
    """Return the v2 overlap shape of a substring against the whole packet bigram set."""
    grams = r925.bigram_set(sub)
    shared = len(grams & packet_bigrams)
    min_bigrams = min(len(grams), len(packet_bigrams))
    return {"minBigrams": min_bigrams, "shared": shared,
            "coefficient": round(shared / min_bigrams, 3) if min_bigrams else 0.0}


def _coverage_rows(task: dict, lengths: tuple[int, ...] = COVERAGE_LENGTHS) -> dict:
    """Return v2 exhaustive substring coverage under the packet-quote and line-quote conditions.

    Postcondition: each row reports its length, distinct normalized substrings, how many
    are covered by a single source line (facts and uncertainties only), and withheld counts.
    """
    normalized = r925.normalize(r925.packet_text(task))
    packet_bigrams = r925.bigram_set(r925.packet_text(task))
    lines = [r925.normalize(line) for line in [*task["facts"], *task["uncertainties"]]]
    packet_rows, line_rows = [], []
    for length in lengths:
        subs = {normalized[i:i + length] for i in range(len(normalized) - length + 1)}
        packet_held = sum(1 for sub in subs if is_withheld_v2(_packet_overlap_for_sub(sub, packet_bigrams)))
        paired = [(sub, _first_line_containing(sub, lines)) for sub in subs]
        covered = [(sub, line) for sub, line in paired if line is not None]
        line_held = sum(1 for sub, line in covered if is_withheld_v2(quote_overlap(sub, line)))
        packet_rows.append({"length": length, "distinctSubstrings": len(subs), "withheld": packet_held})
        line_rows.append({"length": length, "distinctSubstrings": len(subs),
                          "coveredByLine": len(covered), "withheld": line_held})
    return {"quotePacketReference": packet_rows, "quoteContainingLine": line_rows}


def build_comparison(rows: list[dict]) -> dict:
    """Return per-probe v1→v2 change lists and summary counters."""
    newly_accepted = [r["id"] for r in rows if r["v1"]["outcome"] == "WITHHELD" and r["v2"]["outcome"] == "ACCEPTED"]
    newly_withheld = [r["id"] for r in rows if r["v1"]["outcome"] == "ACCEPTED" and r["v2"]["outcome"] == "WITHHELD"]
    same = sum(1 for r in rows if r["v1"]["outcome"] == r["v2"]["outcome"])
    return {"newlyAcceptedUnderV2": newly_accepted, "newlyWithheldUnderV2": newly_withheld,
            "sameOutcomeCount": same, "probeCount": len(rows)}


def audit(cohort_path: Path = DEFAULT_COHORT) -> dict:
    """Run the complete R9.26 candidate comparison over the committed development cohort.

    Postcondition: the returned dict is deterministic for the same cohort file.
    """
    raw = Path(cohort_path).read_bytes()
    cohort = json.loads(raw.decode("utf-8"))
    if cohort.get("schema") != "ksgt.g10.p1.global-dev-cohort.v01" or len(cohort.get("tasks", [])) != 3:
        raise ValueError("EXACT_DEVELOPMENT_COHORT_REQUIRED")
    tasks_by_work = {t["sourceWork"]: t for t in cohort["tasks"]}
    v1_table = r925.boundary_table()
    v2_table = boundary_table_v2()
    v2_drops, v2_rises = coefficient_drops(v2_table)
    rows = probe_rows(tasks_by_work)
    return {
        "schema": SCHEMA,
        "cohortSha256": hashlib.sha256(raw).hexdigest(),
        "ruleV1": {"minSharedBigrams": r925.MIN_SHARED_BIGRAMS, "ratioThreshold": r925.RATIO_THRESHOLD,
                   "withholdAppliesTo": "UNSUPPORTED_ADDITION_ONLY_UNLESS_AUTHOR_CONFIRMED"},
        "ruleV2": {"minMinBigrams": V2_MIN_MIN_BIGRAMS, "minSharedBigrams": V2_MIN_SHARED_BIGRAMS,
                   "coefficientThreshold": V2_COEFFICIENT, "code": V2_CODE,
                   "withholdAppliesTo": "SOURCE_REQUIRED_KINDS_UNLESS_AUTHOR_CONFIRMED",
                   "comparedAgainst": "CITED_SOURCE_REF_QUOTE_ONLY"},
        "boundaryTableV1": v1_table,
        "boundaryTableV2": v2_table,
        "firstWithholdableLengthV1": next(r["length"] for r in v1_table if r["possible"]),
        "firstWithholdableLengthV2": next(r["length"] for r in v2_table if r["possible"]),
        "v1EffectiveRatioDrops": len(r925.effective_ratio_drops(v1_table)),
        "v2EffectiveCoefficientDrops": v2_drops,
        "v2EffectiveCoefficientRises": v2_rises,
        "probeRows": rows,
        "comparison": build_comparison(rows),
        "exhaustiveCoverageV2": {work: _coverage_rows(task) for work, task in tasks_by_work.items()},
        "newModelCalls": 0,
        "independentReaderRatings": 0,
        "rawPrivateProseIncluded": False,
        "limitations": [
            "Exposed author-written development sources only; not a holdout and not a quality claim.",
            "Candidate rule v2 is separate; the frozen R9.24 gate and runner are not modified.",
            "Lexical overlap against the cited quote is still not semantic adjudication.",
        ],
    }


def main() -> int:
    """Write the deterministic audit JSON to --out or standard output."""
    parser = argparse.ArgumentParser(description="R9.26 cited-quote precheck v2 audit")
    parser.add_argument("--cohort", type=Path, default=DEFAULT_COHORT)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()
    result = audit(args.cohort)
    payload = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.out is None:
        print(payload, end="")
    else:
        args.out.write_text(payload, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
