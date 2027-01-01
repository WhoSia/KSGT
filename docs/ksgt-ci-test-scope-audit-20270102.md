# KSGT CI test-scope audit (2027-01-02, Q448)

Read-only measurement at main `6c09a670`. This task ran no workflow on GitHub and changed no file
under `.github/workflows/` (`.harness.json` forbids it pending a ticket). FACT = measured here;
UNVERIFIED = not run.

## Question
Q402 left `docs/ksgt-g10-p1-test-scope-draft-20270101.patch` unapplied. At `6c09a670`, how many
committed test files does a push actually execute in GitHub Actions, and what does the draft close?

## Tool (FACT)
`tools/ksgt_ci_test_scope_audit.py` (stdlib only, read-only) parses each workflow's `on.push.paths`
filters and the files its `run:` commands hand to `node --test` or `unittest`. A test file is
reachable when one push-triggered workflow both matches it with a path filter and runs it; a
`py_compile` mention is not execution. Tests: `tests/test_ksgt_ci_test_scope_audit.py` (6, pass).

    python3 tools/ksgt_ci_test_scope_audit.py --root .        # add --json for every file

## Measured at 6c09a670 (FACT)
`workflows=55 push_workflows=53 test_files=100 reachable=82 unreachable=18`

| test glob | files | reachable | unreachable |
|---|---|---|---|
| tests/*.test.cjs | 4 | 0 | 4 |
| tests/test_*.py | 9 | 0 | 9 |
| experiments/g10-p1/*.test.cjs | 81 | 81 | 0 |
| experiments/g10-p1/test_*.py | 6 | 1 | 5 |

- All 13 files under `tests/` match no push path filter (`trigger=-`). They pass locally at
  6c09a670: `node --test tests/*.test.cjs` 24/24, `python3 -m unittest discover -s tests -p
  'test*.py'` 195 tests OK, `python3 tools/ksgt_harness_guard.py --root .` HARNESS_GUARD_OK.
- Among `experiments/g10-p1/test_*.py`, only `test_r910_sha_replay.py` runs, via
  `ksgt-r910-evidence.yml`.
- The Actions list agrees: the newest run is 53016885789 on `438b31c2` (2026-12-31 18:27 UTC,
  success). The 22 commits after it (tools/, tests/, docs/, .harness.json) started no run.

## Draft v1 in a scratch copy (FACT)
`git apply --check` passes on 6c09a670. With v1 applied: `test_files=100 reachable=95
unreachable=5`. It closes 13 of the 18; the five g10-p1 Python test files stay out.

## Finding: the g10-p1 Python tests error on discovery (FACT)
`python3 -m unittest discover -s experiments/g10-p1 -p 'test*.py'` at 6c09a670 ran 52 tests and
ended `FAILED (errors=1, skipped=6)`: `ModuleNotFoundError: No module named 'r910_blind_packet'`
at `experiments/g10-p1/test_r910_blind_packet.py:9`. `gh api
repos/WhoSia/KSGT/commits?path=experiments/g10-p1/r910_blind_packet.py` is empty, so the generator
was never in this repository; `ksgt-r910-evidence.yml` only py_compiles that test.

Commit `aff6c6a` (8 added, 2 removed) makes the import optional. Without the generator both
classes skip with reason `R910_BLIND_PACKET_GENERATOR_NOT_IN_PUBLIC_REPO`; discovery is then 62
tests OK (skipped=17: 45 ok, 11 of the skips in this file) and py_compile still passes. With the
generator present the file is unchanged (UNVERIFIED here: the module is absent).

## Draft v2 (proposal, not applied)
`docs/ksgt-g10-p1-test-scope-draft-v2-20270102.patch` is draft v1 plus one step,
`python3 -m unittest discover -s experiments/g10-p1 -p 'test*.py'`. On a scratch copy of this tree
with v2 applied:
- audit: `test_files=101 reachable=101 unreachable=0` (101 includes this wave's new test file)
- workflow steps run locally: g10-p1 node 680/680, tests node 24/24, tests python 201 OK, g10-p1
  python 62 OK (skipped=17), harness guard OK, both dry-run smokes exit 0.

## Limits
- Textual reading only: no Actions run, no `!` negation in path filters and no `branches:` check.
  `ksgt-r910-evidence.yml` also filters `branches: [main]`; pushes here target main.
- Seven push workflows hand nothing to node --test or unittest (inline python or Groq scripts) and
  contribute no runner targets.
- Whether the GitHub runner has python3 for the new step is UNVERIFIED; existing workflows already
  call `python3` without setup-python.
- Applying either draft is the owner's decision; the workflow file was left untouched.
