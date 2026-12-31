# Prose audit: run, confounding and domain boundary (2026-12-31)

**Offline protocol:** no provider calls, no raw corpus access, no new reader rating.
Base: `81ea7df0`. Use the two committed baseline summaries and existing fixtures;
the confound calculation uses only the strata artifact (no archive receipt).

## Questions and pre-test falsifiers

1. Does an order-sensitive document axis detect concentrated DA runs across blank
   lines, without treating short DA runs or deliberate stylistic variation as
   a defect? Define maximal positive DA runs across the whole document, nearest-rank
   p95 of run lengths, DA→DA pairs / all adjacent sentence pairs, and count
   DA→DA pairs across paragraph boundaries. No calibrated run thresholds exist:
   report these separately, retain existing window/transition flags and 2×2 cells.
   Falsifiers: reset on paragraph breaks, incorrect empty/tail handling, change
   in an existing fixture's six axes or review cell, or a new low-run penalty.
2. Can three one-way stratifications separate genre, format and year effects?
   Report exact observed margins/count identities; any conditional statistic
   not determined by them is `UNIDENTIFIABLE_FROM_AGGREGATES`.
   No imputation, no causal attribution or weighted quality score.
3. Can a caller declaring spoken/dialogue bypass the written-baseline hold by
   selecting any alternative baseline or sensitivity mode? Any such successful
   baseline comparison is a falsifier. Preserve legacy prose use; a caller must
   declare the input domain (surface quote marks do not establish it).
