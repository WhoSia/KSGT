# 02 — Design principles (DP)

Each principle names the decision it changes. A principle that stops doing that is deleted (DP-14, `10_MAINTENANCE.md`).

| id | principle | why / source |
|---|---|---|
| DP-01 | No composite score: report every axis on its own | R9.28; a weighted sum hides which axis failed |
| DP-02 | Label every claim FACT, INFERENCE or UNVERIFIED; leave a missing number missing | AGENTS.md evidence labels |
| DP-03 | Stratum first: default baseline is `written`, never `global` | 84.8% of the scan is newspaper; Q245 dogfood 5 flags to 0 |
| DP-04 | Measure both directions at once: flattening and over-correction | `03_DOUBLE_BOUNDARY.md`; one-way gates teach aestheticism |
| DP-05 | Freeze thresholds and sample rules before the measurement; never tune after seeing results | R9.35 prereg §1 "바꾸지 않는 것" |
| DP-06 | One file per commit, at most 100 changed lines, author and committer `WhoSia`, zero AI trailers | AGENTS.md; Harness Pack git policy |
| DP-07 | Report a negative or invalid run next to a positive one, with its verdict label | AGENTS.md "Report failed and negative runs" |
| DP-08 | Reuse before writing: existing repo code, stdlib, installed dependency; delete unused helpers | AGENTS.md code defaults (lazy-senior reuse) |
| DP-09 | The repo keeps the current experiment lineage only; superseded evidence goes to Drive and Notion with a pointer | AGENTS.md; owner, 2026-09-14 |
| DP-10 | Never delete or replace without a byte-verified copy | AGENTS.md; RITHM_2.9 recovery incident |
| DP-11 | No self-donation: a KSGT positive control never becomes independent evidence | archive `PEA-Scope 6` L5060 |
| DP-12 | Owner taste is the object of study, not the universal standard | AGENTS.md, writing hygiene |
| DP-13 | Leave the place clean: remove raw downloads, venvs and scratch as soon as the receipt is saved | AGENTS.md cleanup |
| DP-14 | A rule that cannot name the decision it changes is removed; adding stricter instructions is not evidence of improvement | archive `GitHub 경로 변경 사실 확인.md` L1784 |
| DP-15 | Commit count is not progress; no empty or line-split commits | AGENTS.md; HOT constitution |
| DP-16 | An offline round makes 0 model calls and says so | R9.24 to R9.35 headers |

## How a DP is cited

In a report or commit body, cite the id (`DP-03`) and, if the reader needs the reason, the one source cell above. Never cite this file as an authority above `AGENTS.md`.
