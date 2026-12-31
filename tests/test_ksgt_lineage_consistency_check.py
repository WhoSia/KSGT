import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("ksgt_lineage_consistency_check", ROOT / "tools" / "ksgt_lineage_consistency_check.py")
mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mod)
STAGE = {"schema": "ksgt.current-stage.v3", "canonical_notion_id": "x", "current_stage": "G10-P1", "generation": "X"}

def _write(root, stage, lineage):
    if stage is not None:
        (root / "CURRENT_STAGE.json").write_text(json.dumps(stage), encoding="utf-8")
    if lineage is not None:
        (root / "ACTIVE_LINEAGE.yaml").write_text(lineage, encoding="utf-8")

class LineageConsistencyCheckTests(unittest.TestCase):
    def test_repo_reports_conflict_and_stage_authority(self):
        r = mod.check(ROOT)
        self.assertFalse(r["agrees"])
        self.assertEqual(r["authority"], "CURRENT_STAGE.json")
        self.assertEqual(r["findings"], ["STAGE_CONFLICT:G10-P1_vs_G9-P53"])
        self.assertEqual(r["stage"]["current_stage"], "G10-P1")
        self.assertEqual(r["lineage"]["current_stage"], "G9-P53")
    def test_matching_pointers_pass(self):
        with tempfile.TemporaryDirectory() as d:
            _write(Path(d), STAGE, "schema: ksgt.active-lineage.v6\ncurrent_stage: G10-P1\n")
            self.assertTrue(mod.check(Path(d))["agrees"])
    def test_missing_pointers_reported(self):
        with tempfile.TemporaryDirectory() as d:
            _write(Path(d), {}, "")
            r = mod.check(Path(d))
            self.assertIn("NO_STAGE_AUTHORITY:CURRENT_STAGE.json", r["findings"])
            self.assertIn("MISSING_ACTIVE_LINEAGE_POINTER", r["findings"])
            self.assertEqual(r["authority"], "UNRESOLVED")
    def test_cli_warn_zero_and_strict_one(self):
        with tempfile.TemporaryDirectory() as d:
            _write(Path(d), STAGE, "current_stage: G9-P53\n")
            self.assertEqual(mod.main(["--root", d]), 0)
            self.assertEqual(mod.main(["--root", d, "--strict"]), 1)
    def test_repo_cli_warn_mode_zero(self):
        self.assertEqual(mod.main(["--root", str(ROOT)]), 0)

if __name__ == "__main__":
    unittest.main()
