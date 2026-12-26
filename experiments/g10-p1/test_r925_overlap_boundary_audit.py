"""R9.25 lexical-overlap boundary audit tests.

Synthetic cases plus the committed three-work development cohort; no network,
no provider key and no private prose are needed.
"""
import json
import unittest
from pathlib import Path

from r925_overlap_boundary_audit import (
    PROBES,
    audit,
    boundary_table,
    exhaustive_substring_coverage,
    is_withheld,
    lexical_overlap,
    min_shared_for_length,
    normalize,
    packet_text,
)

HERE = Path(__file__).resolve().parent
COHORT = HERE / "fixtures" / "global_document_dev_v01.json"
AGGREGATE = HERE / "fixtures" / "r925_overlap_boundary_aggregate_v01.json"
SCENE = {
    "genre": "scene_essay",
    "audience": "일반 독자",
    "purpose": "두 인물의 동작을 관찰 가능한 범위에서 묘사한다.",
    "facts": [
        "비가 오는 오후에 은지는 도서관 게시판을 보고 있었다.",
        "은지는 현우에게 게시판을 가리켰다.",
        "창밖에는 계속 비가 내렸다.",
    ],
    "uncertainties": ["두 사람의 감정이나 관계는 알려지지 않았다."],
}


class OverlapMirrorTests(unittest.TestCase):
    def test_normalize_strips_space_and_punctuation_and_applies_nfc(self):
        self.assertEqual(normalize("비가 내리는 오후, 은지."), "비가내리는오후은지")
        self.assertEqual(normalize("\u1100\u1161"), "가")

    def test_rain_claim_overlap_matches_r924_reported_value(self):
        overlap = lexical_overlap("비가 내리는 오후", packet_text(SCENE))
        self.assertEqual((overlap["spanBigrams"], overlap["shared"], overlap["ratio"]), (6, 4, 0.667))
        self.assertTrue(is_withheld(overlap))

    def test_unsourced_smell_span_has_zero_overlap_and_is_accepted(self):
        overlap = lexical_overlap("책 냄새", packet_text(SCENE))
        self.assertEqual((overlap["spanBigrams"], overlap["shared"], overlap["ratio"]), (2, 0, 0.0))
        self.assertFalse(is_withheld(overlap))

    def test_two_character_source_span_has_ratio_one_but_shared_one(self):
        overlap = lexical_overlap("오후", packet_text(SCENE))
        self.assertEqual((overlap["shared"], overlap["ratio"]), (1, 1.0))
        self.assertFalse(is_withheld(overlap))


class BoundaryTableTests(unittest.TestCase):
    def test_min_shared_is_none_for_lengths_below_three(self):
        self.assertIsNone(min_shared_for_length(1))
        self.assertIsNone(min_shared_for_length(2))
        self.assertEqual(min_shared_for_length(3), 2)

    def test_boundary_rows_for_six_and_seven_characters(self):
        table = {row["length"]: row for row in boundary_table()}
        self.assertEqual((table[6]["minShared"], table[6]["effectiveRatio"]), (2, 0.4))
        self.assertEqual((table[7]["minShared"], table[7]["effectiveRatio"]), (3, 0.5))
        self.assertEqual((table[11]["minShared"], table[11]["effectiveRatio"]), (4, 0.4))

    def test_same_two_shared_bigrams_flip_outcome_between_length_six_and_seven(self):
        source = packet_text(json.loads(COHORT.read_text("utf-8"))["tasks"][1])
        six = lexical_overlap("신청나나오후", source)
        seven = lexical_overlap("신청나나라오후", source)
        self.assertEqual((six["shared"], six["ratio"], is_withheld(six)), (2, 0.4, True))
        self.assertEqual((seven["shared"], seven["ratio"], is_withheld(seven)), (2, 0.333, False))

    def test_first_withholdable_length_and_ratio_drops_are_recorded(self):
        result = audit(COHORT)
        self.assertEqual(result["firstWithholdableLength"], 3)
        self.assertTrue(any(d["fromLength"] == 5 and d["toLength"] == 6 for d in result["effectiveRatioDrops"]))


class ExhaustiveCoverageTests(unittest.TestCase):
    def test_synthetic_packet_substrings_of_length_three_are_all_withheld(self):
        task = {"genre": "g", "audience": "a", "purpose": "p", "facts": ["가나다라마바사"], "uncertainties": []}
        rows = {row["length"]: row for row in exhaustive_substring_coverage(task)}
        self.assertEqual(rows[1]["withheld"], 0)
        self.assertEqual(rows[2]["withheld"], 0)
        self.assertEqual(rows[3]["withheld"], rows[3]["distinctSubstrings"])
        self.assertEqual(rows[4]["withheld"], rows[4]["distinctSubstrings"])

    def test_dev_cohort_coverage_is_zero_withheld_below_three_and_complete_above(self):
        coverage = audit(COHORT)["exhaustiveSubstringCoverage"]
        pairs = [(work, row) for work, rows in coverage.items() for row in rows]
        for work, row in pairs:
            with self.subTest(work=work, length=row["length"]):
                if row["length"] <= 2:
                    self.assertEqual(row["withheld"], 0)
                else:
                    self.assertEqual(row["withheld"], row["distinctSubstrings"])


class ProbeAndAggregateTests(unittest.TestCase):
    def test_probe_ids_are_unique_and_cover_the_three_development_works(self):
        ids = [probe["id"] for probe in PROBES]
        self.assertEqual(len(ids), 11)
        self.assertEqual(len(set(ids)), 11)
        self.assertEqual({probe["sourceWork"] for probe in PROBES}, {"DEV_WATER_01", "DEV_NOTICE_01", "DEV_SCENE_01"})

    def test_relabelled_rain_probe_keeps_overlap_but_is_predicted_accepted(self):
        probes = {probe["id"]: probe for probe in audit(COHORT)["probes"]}
        rain, relabelled = probes["P1_RAIN_UNSUPPORTED"], probes["P9_RAIN_RELABELED"]
        self.assertEqual(rain["overlap"], relabelled["overlap"])
        self.assertEqual((rain["predictedOutcome"], relabelled["predictedOutcome"]), ("WITHHELD", "ACCEPTED"))
        self.assertEqual((rain["overlapCheckApplies"], relabelled["overlapCheckApplies"]), (True, False))

    def test_committed_aggregate_is_reproduced_by_the_audit(self):
        committed = json.loads(AGGREGATE.read_text("utf-8"))
        self.assertEqual(audit(COHORT), committed)

    def test_aggregate_declares_zero_live_work_and_no_private_prose(self):
        committed = json.loads(AGGREGATE.read_text("utf-8"))
        self.assertEqual((committed["newModelCalls"], committed["independentReaderRatings"]), (0, 0))
        self.assertFalse(committed["rawPrivateProseIncluded"])


if __name__ == "__main__":
    unittest.main()
