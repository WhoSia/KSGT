import contextlib
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("ksgt_ci_test_scope_audit", ROOT / "tools" / "ksgt_ci_test_scope_audit.py")
mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mod)

PUSH_WF = """name: X
on:
  push:
    paths:
      - 'tests/**'
      - "experiments/g10-p1/test_c.py"
  workflow_dispatch:
jobs:
  t:
    runs-on: ubuntu-latest
    steps:
      - run: node --test tests/*.test.cjs
      - name: py
        run: |
          python3 -m unittest discover -s tests -p 'test*.py'
          python -m py_compile tools/x.py
"""

MANUAL_WF = """name: M
on:
  workflow_dispatch:
jobs:
  t:
    runs-on: ubuntu-latest
    steps:
      - run: python3 -m unittest discover -s tests
"""


def _repo(root, files):
    for rel, text in files.items():
        p = Path(root) / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, encoding="utf8")


class CiScopeAuditTests(unittest.TestCase):
    def test_parse_push_paths_and_folded_run_commands(self):
        push, paths, runs = mod.parse_workflow(PUSH_WF)
        self.assertTrue(push)
        self.assertEqual(paths, ["tests/**", "experiments/g10-p1/test_c.py"])
        self.assertEqual(len(runs), 2); self.assertIn("unittest discover -s tests -p 'test*.py'", runs[1])
        self.assertIn("py_compile", runs[1])

    def test_manual_only_workflow_has_no_push_trigger(self):
        push, paths, runs = mod.parse_workflow(MANUAL_WF)
        self.assertFalse(push); self.assertIsNone(paths)
        self.assertIn("tests/test*.py", mod.runner_targets(runs))

    def test_runner_targets_ignore_non_runner_mentions(self):
        self.assertEqual(mod.runner_targets(["python -m py_compile tests/test_only_compiled.py"]), set())
        self.assertEqual(mod.runner_targets(["python -m unittest -v test_r910_sha_replay.py"]),
                         {"test_r910_sha_replay.py"})
        self.assertEqual(mod.runner_targets(["python3 -m unittest discover -s tests"]), {"tests/test*.py"})

    def test_basename_applies_only_to_a_literal_file_argument(self):
        self.assertIsNotNone(mod.covered("tests/test_a.py", {"test_a.py"}))
        self.assertIsNotNone(mod.covered("tests/test_a.py", {"tests/test*.py"}))
        self.assertIsNone(mod.covered("tests/test_a.py", {"experiments/*.py"}))

    def test_audit_separates_triggered_without_a_runner(self):
        with tempfile.TemporaryDirectory() as root:
            _repo(root, {".github/workflows/x.yml": PUSH_WF, ".github/workflows/m.yml": MANUAL_WF,
                         "tests/a.test.cjs": "", "tests/test_b.py": "", "experiments/g10-p1/test_c.py": ""})
            r = mod.audit(root)
            by = {f["path"]: f for f in r["files"]}
            self.assertEqual(r["schema"], mod.SCHEMA)
            self.assertEqual(r["summary"], {"test_files": 3, "reachable": 2, "unreachable": 1,
                                            "workflows": 2, "push_workflows": 1})
            self.assertEqual(by["tests/a.test.cjs"]["executed_by"], ["x.yml"])
            self.assertTrue(by["tests/test_b.py"]["reachable"])
            self.assertEqual(by["experiments/g10-p1/test_c.py"]["triggered_by"], ["x.yml"])
            self.assertFalse(by["experiments/g10-p1/test_c.py"]["reachable"])

    def test_cli_json_and_text(self):
        with tempfile.TemporaryDirectory() as root:
            _repo(root, {".github/workflows/x.yml": PUSH_WF, "tests/a.test.cjs": ""})
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                self.assertEqual(mod.main(["--root", root, "--json"]), 0)
            self.assertEqual(json.loads(buf.getvalue())["summary"]["reachable"], 1)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                self.assertEqual(mod.main(["--root", root]), 0)
            self.assertIn("unreachable=0", buf.getvalue())


if __name__ == "__main__":
    unittest.main()
