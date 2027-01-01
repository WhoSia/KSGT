# 00 — Authority, state recovery and reading order

**Rule of first resort (AGENTS.md):** recover state before any claim about the current stage. A chat memory, a summary or an old receipt is never the stage authority.

## Authority order

| rank | source | what it decides | how it is read |
|---|---|---|---|
| 1 | owner's latest written direction | scope, prohibitions, stage changes | verbatim; outranks every document here |
| 2 | `AGENTS.md` (this repo) | working rules, writing hygiene, code defaults | binds |
| 3 | `CURRENT_STAGE.json` | current stage and official name | machine pointer |
| 4 | `ACTIVE_LINEAGE.yaml`, `ARCHIVE_INDEX.json` | legacy lineage pointers | machine pointer |
| 5 | lab Notion page | meaning authority ("why") | newest at the bottom |
| 6 | latest Drive chat-archive export | history ("why it was decided then") | never overrides rank 2 to 4 |
| 7 | `docs/harness/**` | how the rules are applied; the machine canon for ids | this directory |

When two sources disagree, report the conflict to the owner and do not guess (AGENTS.md). A live example: `ACTIVE_LINEAGE.yaml` still names `G9-P53` while `CURRENT_STAGE.json` names generation X `G10-P1`; the pointer that carries `schema` and `canonical_notion_id` is the stage authority, and the disagreement is written down instead of being papered over. The read-only guard `tools/ksgt_lineage_consistency_check.py --root .` makes that comparison mechanically and prints `LINEAGE_CONFLICT_WARN` with the authority (`--strict` exits 1); it edits neither pointer.

## Reading order on resume (short)

1. `CURRENT_STAGE.json` → `stage`, `official_name`, `current_artifact`, `forbid`, `next_scientific_action`.
2. `ACTIVE_LINEAGE.yaml` → compare `current_stage`; if it differs from rank 3, say so in the report.
3. `git log -8 --format='%h %ad %s' --date=short` → what changed since last time.
4. The one `docs/harness` module your task touches (`03` for gates, `04` for data, `07` for a run).
5. The Notion lab page only for meaning, newest at the bottom.

## Evidence labels (AGENTS.md)

Every factual statement in a report or commit carries one of `FACT`, `INFERENCE`, `UNVERIFIED`. A missing date, model name or number is left missing rather than filled from plausibility.

## Hard no-touch zones (2027-01-01)

- `experiments/g10-p1/r928_*`, `r930_*`, `r931_*`, `r933_*`, `r935_*` and their fixtures: a pending review ticket (DSP-075 follow-up) owns them. Read, do not edit.
- `.github/workflows/**`: workflow files are outside ordinary commits.
- Novel manuscripts and any raw prose the owner did not hand over: never read or quote.

## What a conflict report contains

Guess nothing.

Name both sources with their value, say which one your next step follows and why, and leave the other untouched for the owner. A conflict left in silence is worse than a slow round.
