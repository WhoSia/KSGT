"""R9.26 cited-quote precheck v2 audit tests.

Synthetic cases plus the committed three-work development cohort; no network,
no provider key and no private prose are needed.
"""
import json
import unittest
from pathlib import Path

from r926_precheck_v2_audit import (
    PROBES,
    V2_CODE,
    audit,
    boundary_table_v2,
    coefficient_drops,
    is_withheld_v2,
    quote_overlap,
)
from r925_overlap_boundary_audit import boundary_table as boundary_table_v1
from r925_overlap_boundary_audit import effective_ratio_drops

HERE = Path(__file__).resolve().parent
COHORT = HERE / "fixtures" / "global_document_dev_v01.json"
AGGREGATE = HERE / "fixtures" / "r926_precheck_v2_aggregate_v01.json"


class QuoteOverlapTests(unittest.TestCase):
    def test_rain_span_against_cited_rain_quote(self):
        overlap = quote_overlap("비가 내리는 오후", "비가 오는 오후")
        self.assertEqual((overlap["spanBigrams"], overlap["quoteBigrams"], overlap["minBigrams"]), (6, 5, 5))
        self.assertEqual((overlap["shared"], overlap["coefficient"], overlap["ratio"]), (3, 0.6, 0.5))

    def test_same_span_against_other_quote_has_zero_shared(self):
        overlap = quote_overlap("비가 내리는 오후", "도서관 게시판")
        self.assertEqual((overlap["shared"], overlap["coefficient"]), (0, 0.0))

    def test_four_bigram_floor_blocks_three_character_verbatim_span(self):
        overlap = quote_overlap("도서관", "도서관 게시판")
        self.assertEqual((overlap["minBigrams"], overlap["shared"], overlap["coefficient"]), (2, 2, 1.0))
        self.assertFalse(is_withheld_v2(overlap))

    def test_coefficient_half_is_withheld_and_low_coefficient_is_not(self):
        self.assertTrue(is_withheld_v2(quote_overlap("신청 마감은 오후 6시다", "수요일 오후 6시")))
        self.assertFalse(is_withheld_v2(quote_overlap("수온이 상승했다", "수온은 측정하지 않았다")))

    def test_repeated_bigrams_shrink_the_distinct_bigram_count(self):
        overlap = quote_overlap("종9종9종", "종9종9종")
        self.assertEqual((overlap["spanBigrams"], overlap["minBigrams"], overlap["coefficient"]), (2, 2, 1.0))
        self.assertFalse(is_withheld_v2(overlap))


class BoundaryTableV2Tests(unittest.TestCase):
    def test_first_withholdable_length_is_five(self):
        table = boundary_table_v2()
        self.assertEqual([r["possible"] for r in table[:4]], [False] * 4)
        self.assertTrue(table[4]["possible"])
        self.assertEqual(table[4]["minShared"], 2)

    def test_effective_coefficient_band_and_drop_count(self):
        table = boundary_table_v2()
        coefficients = [r["effectiveCoefficient"] for r in table if r["possible"]]
        self.assertEqual(min(coefficients), 0.5)
        self.assertEqual(max(coefficients), 0.6)
        drops, rises = coefficient_drops(table)
        self.assertEqual((len(drops), rises), (7, 8))

    def test_v1_table_stays_the_r925_reference(self):
        v1 = boundary_table_v1()
        self.assertEqual(next(r["length"] for r in v1 if r["possible"]), 3)
        self.assertEqual(len(effective_ratio_drops(v1)), 11)


class ProbePanelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.agg = json.loads(AGGREGATE.read_text(encoding="utf-8"))
        cls.rows = {r["id"]: r for r in cls.agg["probeRows"]}

    def test_panel_has_fifteen_unique_probes(self):
        self.assertEqual(len(PROBES), 15)
        self.assertEqual(len(self.rows), 15)

    def test_preregistered_v2_outcomes(self):
        expected = {
            "P1_RAIN_UNSUPPORTED": "WITHHELD", "P2_SMELL_UNSUPPORTED": "ACCEPTED",
            "P3_CONTRADICTION_SHORT": "ACCEPTED", "P4_TWO_CHAR_VERBATIM": "ACCEPTED",
            "P5_THREE_CHAR_VERBATIM": "ACCEPTED", "P6_CONTRADICTION_LONG": "ACCEPTED",
            "P7_NOTICE_SENTENCE": "WITHHELD", "P8_WATER_CLAIM": "ACCEPTED",
            "P9_RAIN_RELABELED": "ACCEPTED", "P10_BOUNDARY_FLIP_6": "ACCEPTED",
            "P11_BOUNDARY_FLIP_7": "ACCEPTED", "P12_RAIN_RELABELED_CITED": "WITHHELD",
            "P13_RAIN_MISSING_CONDITION_CITED": "WITHHELD", "P14_WATER_CLAIM_CITED": "ACCEPTED",
            "P15_RAIN_UNSUPPORTED_OTHER_QUOTE": "ACCEPTED",
        }
        actual = {pid: row["v2"]["outcome"] for pid, row in self.rows.items()}
        self.assertEqual(actual, expected)

    def test_v1_to_v2_change_lists(self):
        self.assertEqual(self.agg["comparison"]["newlyAcceptedUnderV2"],
                         ["P5_THREE_CHAR_VERBATIM", "P6_CONTRADICTION_LONG",
                          "P10_BOUNDARY_FLIP_6", "P15_RAIN_UNSUPPORTED_OTHER_QUOTE"])
        self.assertEqual(self.agg["comparison"]["newlyWithheldUnderV2"],
                         ["P12_RAIN_RELABELED_CITED", "P13_RAIN_MISSING_CONDITION_CITED"])
        self.assertEqual(self.agg["comparison"]["sameOutcomeCount"], 9)

    def test_kind_bypass_closed_for_the_same_cited_quote(self):
        for pid in ("P12_RAIN_RELABELED_CITED", "P13_RAIN_MISSING_CONDITION_CITED"):
            row = self.rows[pid]
            self.assertEqual(row["v1"]["outcome"], "ACCEPTED")
            self.assertEqual(row["v2"]["outcome"], "WITHHELD")
        self.assertEqual(self.rows["P9_RAIN_RELABELED"]["v2"]["outcome"], "ACCEPTED")

    def test_same_span_flips_with_the_cited_quote(self):
        self.assertEqual(self.rows["P15_RAIN_UNSUPPORTED_OTHER_QUOTE"]["v2"]["outcome"], "ACCEPTED")
        self.assertEqual(self.rows["P15_RAIN_UNSUPPORTED_OTHER_QUOTE"]["v2"]["overlap"]["shared"], 0)
        self.assertEqual(self.rows["P1_RAIN_UNSUPPORTED"]["v2"]["overlap"]["coefficient"], 0.6)

    def test_coverage_rows_follow_the_floor_and_repeat_escape(self):
        coverage = self.agg["exhaustiveCoverageV2"]
        flat = [(work, row) for work, block in coverage.items() for row in block["quotePacketReference"]]
        flat += [(work, row) for work, block in coverage.items() for row in block["quoteContainingLine"]]
        for work, row in flat:
            if row["length"] <= 4:
                self.assertEqual(row["withheld"], 0, work)
            if row.get("coveredByLine") is not None:
                self.assertLessEqual(row["coveredByLine"], row["distinctSubstrings"], work)
        water5 = coverage["DEV_WATER_01"]["quotePacketReference"][4]
        self.assertEqual((water5["distinctSubstrings"], water5["withheld"]), (265, 261))
        self.assertEqual(coverage["DEV_NOTICE_01"]["quotePacketReference"][4]["withheld"], 256)


class AggregateReproductionTests(unittest.TestCase):
    def test_committed_aggregate_reproduces_byte_for_byte(self):
        fresh = json.dumps(audit(COHORT), ensure_ascii=False, indent=2) + "\n"
        self.assertEqual(fresh, AGGREGATE.read_text(encoding="utf-8"))

    def test_aggregate_declares_zero_live_work_and_v2_code(self):
        agg = json.loads(AGGREGATE.read_text(encoding="utf-8"))
        self.assertEqual((agg["newModelCalls"], agg["independentReaderRatings"], agg["rawPrivateProseIncluded"]),
                         (0, 0, False))
        self.assertEqual(agg["ruleV2"]["code"], V2_CODE)
        self.assertEqual(agg["ruleV2"]["comparedAgainst"], "CITED_SOURCE_REF_QUOTE_ONLY")
        self.assertEqual(agg["firstWithholdableLengthV2"], 5)
        self.assertEqual(agg["firstWithholdableLengthV1"], 3)


if __name__ == "__main__":
    unittest.main()
