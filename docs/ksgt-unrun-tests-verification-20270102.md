# Unrun CI test verification and workflow patch status (2027-01-02, Q462)

Base: WhoSia/KSGT main `cf076f78`. Local runs only (Node v22.11.0, Python 3.12.16); no workflow was
edited, no Actions run was triggered by this check. FACT = run locally at `cf076f78`.

## What the audit reports at cf076f78

`python3 tools/ksgt_ci_test_scope_audit.py --root .`:
`workflows=55 push_workflows=53 test_files=101 reachable=82 unreachable=19`.

The 19 are the 18 reported at `6c09a670` (4 `tests/*.test.cjs`, 9 `tests/test_*.py`, 5
`experiments/g10-p1/test_*.py`) plus `tests/test_ksgt_ci_test_scope_audit.py`, which Q448 added
after that count. All 19 are root `tests/**` files (no push path filter) or g10-p1 Python files that
`ksgt-g10-p1.yml` never hands to `unittest`.

## Result: all previously unrun tests pass locally; no defect found

No test file and no tool was changed for this finding. The only skip is the documented R8 blind
packet skip from `aff6c6a`.

| file | runner | result |
|---|---|---|
| `tests/ksgt_fact_tokens.test.cjs` | node --test | 5 pass |
| `tests/ksgt_lexical_tick_probe.test.cjs` | node --test | 8 pass |
| `tests/ksgt_profile_guard.test.cjs` | node --test | 6 pass |
| `tests/r928_adversarial_audit.test.cjs` | node --test | 5 pass |
| `tests/test_ksgt_harness_gates_parity.py` | unittest | 6 OK |
| `tests/test_ksgt_harness_guard.py` | unittest | 16 OK |
| `tests/test_ksgt_lineage_consistency_check.py` | unittest | 8 OK (prints known STAGE_CONFLICT warning) |
| `tests/test_ksgt_prose_audit.py` | unittest | 28 OK |
| `tests/test_nikl_prose_baseline.py` | unittest | 32 OK |
| `tests/test_nikl_prose_strata.py` | unittest | 18 OK |
| `tests/test_nikl_sqlite_stats_scan.py` | unittest | 9 OK |
| `tests/test_prose_discourse_diagnostics.py` | unittest | 45 OK |
| `tests/test_server_receipt.py` | unittest | 33 OK |
| `experiments/g10-p1/test_r910_blind_packet.py` | unittest | 11 tests OK, skipped=11 |
| `experiments/g10-p1/test_r911_boundary_identification.py` | unittest | 6 OK |
| `experiments/g10-p1/test_r911_r8_style_failure_probe.py` | unittest | 5 OK |
| `experiments/g10-p1/test_r925_overlap_boundary_audit.py` | unittest | 14 OK |
| `experiments/g10-p1/test_r926_precheck_v2_audit.py` | unittest | 16 OK |
| `tests/test_ksgt_ci_test_scope_audit.py` (19th) | unittest | 6 OK |

Totals: 24 Node tests and 195 root Python tests (the 18) plus 52 g10-p1 Python tests (41 OK, 11
skipped); the 19th file adds 6. Skip reason for all 11 blind-packet tests:
`R910_BLIND_PACKET_GENERATOR_NOT_IN_PUBLIC_REPO` (the generator lives only on Drive).

## Unapplied patch v2: ready for owner approval

`docs/ksgt-g10-p1-test-scope-draft-v2-20270102.patch` (adds `tests/**` and `tools/**` push paths and
four steps to `ksgt-g10-p1.yml`: tests Node, tests Python unittest, g10-p1 Python unittest, harness
guard).

- `git apply --check` passes on `cf076f78`; applied to a scratch copy the audit reads
  `test_files=101 reachable=101 unreachable=0`.
- Scratch run of the added steps: tests Node 24/24, tests Python 201 OK, g10-p1 Python 62 OK
  (skipped=17), harness guard `HARNESS_GUARD_OK`, existing dry-run smokes exit 0.
- **Not applied**: `.harness.json` forbids editing `.github/workflows/**` pending a ticket/owner
  sign-off. Applying it is a one-file change to `.github/workflows/ksgt-g10-p1.yml`.
- After this wave (two new tests under `tests/`), the audit reads `test_files=103`; v2's paths
  and steps cover both new files as well (scratch re-measure `unreachable=0`).

## Limits

- Local execution only: tests under `tests/**` still do not run in GitHub Actions until v2 is
  applied. CI runs `53179396074` and `53179396044` on `cf076f78` cover only the g10-p1 and r910
  workflows.
- Whether the GitHub runner has `python3` for the new steps is UNVERIFIED; existing workflows
  already call `python3` without setup-python.
- The known `STAGE_CONFLICT:G10-P1_vs_G9-P53` warning printed by the lineage test is pre-existing
  and intentional (CURRENT_STAGE.json is authoritative); it is not a test failure.
