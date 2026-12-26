#!/usr/bin/env python3
"""R9.25 lexical-overlap precheck boundary audit for the R9.24 issue-hypothesis gate.

Deterministic, offline Python mirror of normalize, bigramSet and lexicalOverlap from
r924_issue_hypothesis_v01.cjs. It measures which draft spans the withholding rule
selects on the three exposed development source packets. It reads no draft prose,
makes no provider call, and never judges Korean prose quality.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import unicodedata
from pathlib import Path

SCHEMA = "ksgt.r925.overlap-boundary-audit.v1"
MIN_SHARED_BIGRAMS = 2
RATIO_THRESHOLD = 0.40
MAX_TABLE_LENGTH = 20
EXHAUSTIVE_LENGTHS = (1, 2, 3, 4, 5)
DEFAULT_COHORT = Path(__file__).resolve().parent / "fixtures" / "global_document_dev_v01.json"

PROBES: tuple[dict, ...] = (
    {
        "id": "P1_RAIN_UNSUPPORTED",
        "sourceWork": "DEV_SCENE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "비가 내리는 오후",
        "claim": "원천에 없는 계속 내리는 비 추론이다.",
        "sourceRef": {"type": "FACT", "index": 1, "quote": "비가 오는 오후"},
    },
    {
        "id": "P2_SMELL_UNSUPPORTED",
        "sourceWork": "DEV_SCENE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "책 냄새",
        "claim": "원천에 없는 냄새 묘사를 삭제한다.",
        "sourceRef": {"type": "FACT", "index": 4, "quote": "은지는 현우에게 게시판을 가리켰다"},
    },
    {
        "id": "P3_CONTRADICTION_SHORT",
        "sourceWork": "DEV_SCENE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "비가 잠시 그쳤다",
        "claim": "원천과 반대되는 그침 서술이다.",
        "sourceRef": {"type": "FACT", "index": 10, "quote": "계속 비가 내렸다"},
    },
    {
        "id": "P4_TWO_CHAR_VERBATIM",
        "sourceWork": "DEV_SCENE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "오후",
        "claim": "출처 구절 두 글자만 인용했다.",
        "sourceRef": {"type": "FACT", "index": 3, "quote": "오후 4시"},
    },
    {
        "id": "P5_THREE_CHAR_VERBATIM",
        "sourceWork": "DEV_SCENE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "도서관",
        "claim": "출처에 있는 세 글자 구절이다.",
        "sourceRef": {"type": "FACT", "index": 1, "quote": "도서관 게시판"},
    },
    {
        "id": "P6_CONTRADICTION_LONG",
        "sourceWork": "DEV_SCENE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "창밖에는 비가 그쳤다",
        "claim": "원천과 반대되는 그침 서술이다.",
        "sourceRef": {"type": "FACT", "index": 10, "quote": "계속 비가 내렸다"},
    },
    {
        "id": "P7_NOTICE_SENTENCE",
        "sourceWork": "DEV_NOTICE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "신청 마감은 오후 6시다",
        "claim": "초안 문장이 마감 시각을 단정한다.",
        "sourceRef": {"type": "FACT", "index": 2, "quote": "수요일 오후 6시"},
    },
    {
        "id": "P8_WATER_CLAIM",
        "sourceWork": "DEV_WATER_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "수온이 상승했다",
        "claim": "원천에 없는 수온 상승 주장이다.",
        "sourceRef": {"type": "FACT", "index": 6, "quote": "수온은 측정하지 않았다"},
    },
    {
        "id": "P9_RAIN_RELABELED",
        "sourceWork": "DEV_SCENE_01",
        "kind": "WRONG_QUALIFIER",
        "action": "QUALIFY",
        "draftSpan": "비가 내리는 오후",
        "claim": "비 표현의 시제와 자격을 맞춘다.",
        "sourceRef": {"type": "FACT", "index": 10, "quote": "계속 비가 내렸다"},
    },
    {
        "id": "P10_BOUNDARY_FLIP_6",
        "sourceWork": "DEV_NOTICE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "신청나나오후",
        "claim": "경계 검증용 합성 구절이다.",
        "sourceRef": {"type": "FACT", "index": 2, "quote": "수요일 오후 6시"},
    },
    {
        "id": "P11_BOUNDARY_FLIP_7",
        "sourceWork": "DEV_NOTICE_01",
        "kind": "UNSUPPORTED_ADDITION",
        "action": "DELETE",
        "draftSpan": "신청나나라오후",
        "claim": "경계 검증용 합성 구절이다.",
        "sourceRef": {"type": "FACT", "index": 2, "quote": "수요일 오후 6시"},
    },
)


def normalize(text: str) -> str:
    """Return NFC text with whitespace, punctuation and symbols removed.

    Precondition: text is a string. Postcondition: the result has the same base
    letters as NFC text and contains no whitespace, punctuation or symbol characters.
    """
    assert isinstance(text, str), "TEXT_REQUIRED"
    return re.sub(r"[\s\W_]+", "", unicodedata.normalize("NFC", text))


def bigram_set(text: str) -> set[str]:
    """Return the set of character-bigram types of normalized text."""
    n = normalize(text)
    return {n[i:i + 2] for i in range(len(n) - 1)}


def packet_text(task: dict) -> str:
    """Join genre, audience, purpose, facts and uncertainties with newlines.

    Precondition: task carries list-valued facts and uncertainties plus the three
    scalar source fields. Raises ValueError otherwise.
    """
    facts, unc = task.get("facts"), task.get("uncertainties")
    if not isinstance(facts, list) or not isinstance(unc, list):
        raise ValueError("SOURCE_TASK_REQUIRED")
    return "\n".join([task["genre"], task["audience"], task["purpose"], *facts, *unc])


def lexical_overlap(span: str, source_text: str) -> dict:
    """Return length, spanBigrams, shared and ratio for a span against a source packet.

    Postcondition: ratio is 0.0 when the normalized span has fewer than two
    characters; otherwise ratio equals round(shared / spanBigrams, 3).
    """
    span_bigrams, source_bigrams = bigram_set(span), bigram_set(source_text)
    shared = len(span_bigrams & source_bigrams)
    ratio = round(shared / len(span_bigrams), 3) if span_bigrams else 0.0
    return {"length": len(normalize(span)), "spanBigrams": len(span_bigrams), "shared": shared, "ratio": ratio}


def is_withheld(overlap: dict) -> bool:
    """Return True iff the R9.24 precheck withholds on this overlap result."""
    return overlap["shared"] >= MIN_SHARED_BIGRAMS and overlap["ratio"] >= RATIO_THRESHOLD


def min_shared_for_length(length: int) -> int | None:
    """Return the smallest shared-bigram count that is withheld at this span length.

    None means the rule can never withhold at this normalized length. Precondition:
    length >= 1. Postcondition: the returned count c satisfies c >= 2 and
    round(c / (length - 1), 3) >= 0.40, and no smaller c does.
    """
    assert length >= 1, "LENGTH_POSITIVE"
    bigrams = length - 1
    for shared in range(0, bigrams + 1):
        if shared >= MIN_SHARED_BIGRAMS and round(shared / bigrams, 3) >= RATIO_THRESHOLD:
            return shared
    return None


def boundary_table(max_length: int = MAX_TABLE_LENGTH) -> list[dict]:
    """Return the withheld-boundary rows for normalized span lengths 1..max_length."""
    rows = []
    for length in range(1, max_length + 1):
        bigrams = length - 1
        need = min_shared_for_length(length)
        rows.append({
            "length": length,
            "bigrams": bigrams,
            "minShared": need,
            "effectiveRatio": round(need / bigrams, 3) if need is not None else None,
            "possible": need is not None,
        })
    return rows


def effective_ratio_drops(table: list[dict]) -> list[dict]:
    """Return lengths where adding one character lowers the effective required ratio."""
    drops = []
    for prev, cur in zip(table, table[1:]):
        a, b = prev.get("effectiveRatio"), cur.get("effectiveRatio")
        if a is not None and b is not None and b < a:
            drops.append({"fromLength": prev["length"], "toLength": cur["length"], "ratioBefore": a, "ratioAfter": b})
    return drops


def _count_withheld(subs: set[str], source_bigrams: set[str]) -> int:
    """Return how many distinct substrings meet the withholding rule.

    Worst case O(N * L) for N substrings of bounded length L <= 5; each span does
    one O(1)-lookup set intersection against source_bigrams.
    """
    withheld = 0
    for sub in subs:
        grams = bigram_set(sub)
        shared = len(grams & source_bigrams)
        if shared >= MIN_SHARED_BIGRAMS and round(shared / len(grams), 3) >= RATIO_THRESHOLD:
            withheld += 1
    return withheld


def exhaustive_substring_coverage(task: dict, lengths: tuple[int, ...] = EXHAUSTIVE_LENGTHS) -> list[dict]:
    """Count distinct normalized source substrings and how many are withheld per length.

    Worst case O(sum over lengths of N_length * length), with length <= 5, where
    N_length is the distinct normalized substring count of the source packet.
    """
    normalized = normalize(packet_text(task))
    source_bigrams = bigram_set(packet_text(task))
    rows = []
    for length in lengths:
        subs = {normalized[i:i + length] for i in range(len(normalized) - length + 1)}
        rows.append({"length": length, "distinctSubstrings": len(subs),
                     "withheld": _count_withheld(subs, source_bigrams)})
    return rows


def probe_rows(tasks_by_work: dict[str, dict]) -> list[dict]:
    """Return each pre-declared probe with its overlap counts and predicted gate outcome.

    Postcondition: the predicted outcome is WITHHELD only when the probe kind is
    UNSUPPORTED_ADDITION and its overlap meets the withholding rule; other kinds are
    never overlap-checked by the R9.24 gate.
    """
    rows = []
    for probe in PROBES:
        task = tasks_by_work[probe["sourceWork"]]
        overlap = lexical_overlap(probe["draftSpan"], packet_text(task))
        check_applies = probe["kind"] == "UNSUPPORTED_ADDITION"
        rows.append({
            "id": probe["id"],
            "sourceWork": probe["sourceWork"],
            "kind": probe["kind"],
            "action": probe["action"],
            "draftSpan": probe["draftSpan"],
            "claim": probe["claim"],
            "sourceRef": probe["sourceRef"],
            "overlap": overlap,
            "overlapCheckApplies": check_applies,
            "predictedOutcome": "WITHHELD" if check_applies and is_withheld(overlap) else "ACCEPTED",
        })
    return rows


def sha256_bytes(data: bytes) -> str:
    """Return the hex SHA-256 digest of a byte string."""
    return hashlib.sha256(data).hexdigest()


def audit(cohort_path: Path = DEFAULT_COHORT) -> dict:
    """Run the complete R9.25 boundary audit over a committed development cohort file.

    Precondition: cohort_path is a ksgt.g10.p1.global-dev-cohort.v01 JSON file with
    three tasks. Postcondition: the returned dict is deterministic for the same file.
    """
    raw = Path(cohort_path).read_bytes()
    cohort = json.loads(raw.decode("utf-8"))
    if cohort.get("schema") != "ksgt.g10.p1.global-dev-cohort.v01" or len(cohort.get("tasks", [])) != 3:
        raise ValueError("EXACT_DEVELOPMENT_COHORT_REQUIRED")
    tasks_by_work = {t["sourceWork"]: t for t in cohort["tasks"]}
    table = boundary_table()
    coverage = {work: exhaustive_substring_coverage(task) for work, task in tasks_by_work.items()}
    return {
        "schema": SCHEMA,
        "cohortSha256": sha256_bytes(raw),
        "rule": {
            "minSharedBigrams": MIN_SHARED_BIGRAMS,
            "ratioThreshold": RATIO_THRESHOLD,
            "normalization": "NFC_STRIP_WHITESPACE_PUNCTUATION_SYMBOLS",
            "withholdAppliesTo": "UNSUPPORTED_ADDITION_ONLY_UNLESS_AUTHOR_CONFIRMED",
        },
        "boundaryTable": table,
        "firstWithholdableLength": next(r["length"] for r in table if r["possible"]),
        "effectiveRatioDrops": effective_ratio_drops(table),
        "exhaustiveSubstringCoverage": coverage,
        "probes": probe_rows(tasks_by_work),
        "newModelCalls": 0,
        "independentReaderRatings": 0,
        "rawPrivateProseIncluded": False,
        "limitations": [
            "Exposed author-written development sources only; not a holdout and not a quality claim.",
            "Verifies a deterministic lexical rule, not model behaviour or Korean prose quality.",
            "The rule is a source-lexical overlap heuristic; it does not adjudicate meaning.",
        ],
    }


def main() -> int:
    """Write the deterministic audit JSON to --out or standard output."""
    parser = argparse.ArgumentParser(description="R9.25 R9.24 lexical-overlap boundary audit")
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
