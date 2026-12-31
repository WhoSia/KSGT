import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("ksgt_harness_guard", ROOT / "tools" / "ksgt_harness_guard.py")
guard = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(guard)

MANIFEST = {"schema": "ksgt.harness.manifest.v1", "id_pattern": "^(DP|NG|AP|P|I|Q|F|L-ARC)-[0-9]{2}$"}
PAGE = "docs/harness/x.md"


def _specs(items, schema="ksgt.harness.rules.v1"):
    return {"s.json": {"schema": schema, "module": PAGE, "items": items}}


def _pages(text="DP-01 AP-01"):
    return {PAGE: text}


class HarnessGuardTests(unittest.TestCase):
    def test_repo_harness_is_valid(self):
        self.assertEqual(guard.validate(ROOT), [])

    def test_manifest_grammar_accepts_and_rejects(self):
        import re
        pat = re.compile(MANIFEST["id_pattern"])
        for good in ("DP-01", "NG-08", "AP-20", "P-01", "I-08", "Q-14", "F-01", "L-ARC-12"):
            self.assertTrue(pat.match(good), good)
        for bad in ("DP-1", "X-01", "dp-01", "LARC-01", ""):
            self.assertFalse(pat.match(bad), bad)

    def test_clean_specs_pass(self):
        self.assertEqual(guard.check_specs(MANIFEST, _specs([{"id": "DP-01"}]), _pages()), [])

    def test_duplicate_id_detected(self):
        errs = guard.check_specs(MANIFEST, _specs([{"id": "DP-01"}, {"id": "DP-01"}]), _pages())
        self.assertTrue(any("duplicate id: DP-01" in e for e in errs))

    def test_bad_id_grammar_detected(self):
        errs = guard.check_specs(MANIFEST, _specs([{"id": "DP-1"}]), _pages("DP-1"))
        self.assertTrue(any("bad id grammar" in e for e in errs))

    def test_missing_id_on_module_page_detected(self):
        errs = guard.check_specs(MANIFEST, _specs([{"id": "DP-02"}]), _pages("DP-01 AP-01"))
        self.assertTrue(any("not on its module page" in e for e in errs))

    def test_unknown_ref_detected(self):
        errs = guard.check_specs(MANIFEST, _specs([{"id": "DP-01", "refs": ["AP-09"]}]), _pages())
        self.assertTrue(any("unknown id AP-09" in e for e in errs))

    def test_known_ref_accepted(self):
        items = [{"id": "DP-01"}, {"id": "AP-01", "refs": ["DP-01"]}]
        self.assertEqual(guard.check_specs(MANIFEST, _specs(items), _pages()), [])

    def test_bad_schema_detected(self):
        errs = guard.check_specs(MANIFEST, _specs([{"id": "DP-01"}], schema="other.v1"), _pages())
        self.assertTrue(any("bad schema" in e for e in errs))

    def test_score_key_detected_nested(self):
        spec = _specs([{"id": "DP-01", "detail": {"score": 0.9}}])
        errs = guard.check_specs(MANIFEST, spec, _pages())
        self.assertTrue(any("score key in s.json" in e for e in errs))

    def test_no_composite_score_flag_is_not_a_score_key(self):
        self.assertFalse(guard._has_score_key({"no_composite_score": True}))

    def test_gate_bands_unordered_detected(self):
        gates = {"bands": [{"upper_lt": 0.8}, {"upper_lt": 0.5}], "default_stratum": "written", "strata": ["written"]}
        self.assertTrue(any("bands are not ordered" in e for e in guard.check_gates(gates)))

    def test_gate_default_stratum_checked(self):
        gates = {"bands": [{"upper_lt": 0.5}, {"upper_gt": 0.5}], "default_stratum": "spoken", "strata": ["written"]}
        self.assertTrue(any("default stratum is not in strata" in e for e in guard.check_gates(gates)))

    def test_gate_default_stratum_unavailable_detected(self):
        gates = {"bands": [{"upper_lt": 0.5}], "default_stratum": "spoken", "strata": ["spoken"], "unavailable_strata": ["spoken"]}
        self.assertTrue(any("marked unavailable" in e for e in guard.check_gates(gates)))

    def test_real_gate_spec_passes(self):
        gates = json.loads((ROOT / "docs/harness/spec/ksgt_harness_gates.v1.json").read_text(encoding="utf-8"))
        self.assertEqual(guard.check_gates(gates), [])

    def test_missing_manifest_and_cli_exit(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertTrue(any("missing manifest" in e for e in guard.validate(Path(tmp))))
            self.assertEqual(guard.main(["--root", tmp]), 1)
        self.assertEqual(guard.main(["--root", str(ROOT)]), 0)


if __name__ == "__main__":
    unittest.main()
