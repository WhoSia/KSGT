# 06 — Checklists (P pre-flight, I in-flight, Q post-flight)

A check is a yes/no question. The machine canon in `docs/harness/spec/ksgt_harness_checklists.v1.json` carries the same ids and names; the guard fails when an id here is missing or collides.

## P — before the work

| id | check |
|---|---|
| P-01 | State recovered: `CURRENT_STAGE.json` read, stage and official name quoted from it |
| P-02 | `ACTIVE_LINEAGE.yaml` compared with rank 3; a difference is named in the report |
| P-03 | Protected files for this round listed (r928/r930/r931/r933/r935, workflows, other owners' drafts) |
| P-04 | Question written in one sentence, with the result that would refute it, before any run |
| P-05 | Baseline and stratum named, with the source of every threshold |
| P-06 | Sample rule fixed: inclusion, exclusion, language rule, minimum size |
| P-07 | Evidence ceiling stated: model calls, reader rating, what may not be claimed |
| P-08 | Data rights and prohibitions clear: what may be read, what stays closed |
| P-09 | Literature searched in the study library first; unheld work goes to `00_MISSING_LITERATURE` |
| P-10 | Fixture provenance: `synthetic_only` flag, excluded from the verdict |
| P-11 | Existing tool or helper reused before a new one is written (DP-08) |
| P-12 | Model-call budget fixed (0 for an offline round) |
| P-13 | Ids follow the grammar in the manifest; no ad-hoc ids |
| P-14 | Working tree clean before the first commit |

## I — during the work

| id | check |
|---|---|
| I-01 | Question, method and falsifier committed before a run meant to confirm something |
| I-02 | No threshold or sample rule changed after seeing a value |
| I-03 | Negative and failed runs written up next to positive ones |
| I-04 | No raw prose in commits: hashes and aggregates only |
| I-05 | Each commit: one file, 100 changed lines or fewer, `WhoSia` identity, no AI trailer |
| I-06 | A conflict between sources is logged, not resolved by guessing |
| I-07 | At most three lines of work open at once; a parked one carries a one-line reason |
| I-08 | A tool whose validity floor fails (`INVALID`) stops the round's claim |

## Q — before the report

| id | check |
|---|---|
| Q-01 | `git log` shows `WhoSia` author and committer on every commit, zero trailers |
| Q-02 | Every commit is one file and at most 100 changed lines |
| Q-03 | Python suite run: test count and `OK` reported |
| Q-04 | Node suite run: pass and fail counts reported |
| Q-05 | `slop_gate` 0 errors, 0 warnings on every new prose document |
| Q-06 | CI run id and conclusion reported (dispatch when the path filter excludes the push) |
| Q-07 | Evidence labels present in the report (`FACT`, `INFERENCE`, `UNVERIFIED`) |
| Q-08 | Limits section present: what was not measured |
| Q-09 | No composite score in any new output |
| Q-10 | `git diff --name-only` confirms protected files untouched |
| Q-11 | Scratch, raw downloads and venvs removed; only the receipt remains |
| Q-12 | Where relevant, the two boundary directions and the set-valued wording are named |
| Q-13 | No claim above the ceiling: no human-quality or superiority claim |
| Q-14 | Receipt written: paths, hashes, CI run id, next step |
