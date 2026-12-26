# KSGT G10-P1 — R9.28: R9.23 Nine-Output Flattening Guard Pilot (Offline Re-scoring)

**Research date:** 2026-12-27 KST; **Stage:** G10-P1 OPEN; **Classification:** offline diagnostic re-score of the already exposed R9.23 prose outputs, with no model call, no provider cost, no reader rating and no prose-quality verdict.
**Ticket source:** T-01 of the KSGT chat-archive humanize audit (`KSGT_UNAPPLIED_IDEAS_AUDIT.md`, 2026-12-27), which records the owner's anti-flattening requirements recovered from the 31-file archive.
**Predecessor:** [R9.23 real Groq prose recovery](R9_23_REAL_GROQ_PROSE_RECOVERY_AND_MULTI_ROLE_REVISION_20261110.md) · [R9.24 compact issue hypothesis harness](R9_24_COMPACT_ISSUE_HYPOTHESIS_HARNESS_20261225.md)

## What changed since R9.24

R9.23 left nine real Korean prose outputs (three source works × draft, generic revision, critic-conditioned revision) and noted that the critic-conditioned scene edit cut 519 characters to 312, "potentially flattening the narrative". No committed tool measured that observation, and R9.24 produced only offline mechanism tests because its live four-arm slate was never authorized, so no R9.24 prose outputs exist. This round adds a deterministic flattening guard that turns the ticket's five named axes into reported numbers and re-scores the nine R9.23 outputs with it.

## Files added

| File | Role |
|---|---|
| `r928_flattening_guard_v01.cjs` | Descriptive anti-flattening axes: `analyzeFlattening`, `compressionBoundary`, `closingFunction`, `endingType`, `rescoreR923` (CLI `--r923 --out`). |
| `r928_flattening_guard_v01.test.cjs` | 11 Node tests: flat-slop fixture, rhythm-varied human fixture, short formula/table/meta text, threshold edges, classifier units, rescore wiring. |
| `fixtures/r928_flattening_guard_r923_aggregate_v01.json` | Safe aggregate for the nine R9.23 outputs: metrics and hashes only, no raw prose. |

The frozen R9.24 gate, R9.26 candidate and R9.27 admission gate are untouched. The workspace `slop_gate` v1.1.0 patch (ticket T-02) lives in the anti-slop harness directory and is not part of this repository.

## Guard definition (thresholds fixed before the R9.23 run)

Every axis is reported on its own; the module deliberately has no single composite score. Thresholds are copied from `slop_gate` v1.0.0 and the chat-archive compression proposal, and were not adjusted after the R9.23 run.

| Axis | Metric | Warn / fail thresholds |
|---|---|---|
| `sentence_length_cv` | CV of sentence word counts (≥5 sentences) | warn < 0.35, fail < 0.25 |
| `paragraph_length_cv` | CV of paragraph word counts (≥3 paragraphs) | warn < 0.20 |
| `short_long_contrast` | longest run of sentences ≤ 8 words, short share | warn run 2, fail run 3; warn share ≥ 0.45; warn if no short sentence in a ≥5-sentence text |
| `paragraph_end_function` | function of each paragraph's last sentence (QUESTION, ACTION, LIMITATION, TRANSITION, SUMMARY, INTERPRETATION, RESULT) | warn run 2, fail run 3 of one identified function |
| `ending_diversity` | sentence-final ending type (NIDA, YO, PAST, PRES, PRED, QUESTION, OTHER); 5-sentence window distinct types | warn only: same-ending run ≥ 3 or a 5-sentence window with ≤ 2 types |
| `compression_boundary` | after/before character ratio on a revision pair | warn < 0.60, fail < 0.50 |

Ending diversity is warn-only on purpose: the R9.15 harness prompt asks to keep speech level uniform for a genre, so a low ending count is a review candidate rather than a defect. Closing functions are counted only when a rule cue identifies the function; plain declaratives stay `OTHER` and do not form a run, which keeps ordinary narrative past-tense closings out of the warning. Markdown headings, tables, code fences, math lines and list lines are masked before counting. Korean-only axes return `NOT_APPLICABLE` for English text.

## Source artifact (FACT)

- Drive file `1jcrvtyllt6rjxSVJ1DGq2HWWhUfOF_q6`, `R923_COMPLETED_13_ATTEMPTS_12_STAGES.zip`, 11,579 B, MD5 `b8c02676b76f37ac0e48b080078f8143`, SHA-256 `25ac4ffac1b0d0f71e09569f5ddc8a78e7e746df5066432d834077cce3eddb11`.
- Inner `r923_complete.json`, 68,178 B, SHA-256 `844284c907fdffdcdb8f696e6d70aaca37397b035a1f7d941127c5fc0e55073d`; schema `ksgt.r923.real-groq-pipeline.v1`; 3 records × 3 prose stages = 9 documents.
- Download was read-only; the zip is not committed; the committed aggregate stores per-document SHA-256 of the text and metrics only (`rawTextIncluded: false`).

## Re-score results (FACT, 2026-12-27 KST)

| Work | Stage | Chars | Sentence CV | Paragraph CV | Short run | Closing run | Ending types / run / min window | Compression ratio | Guard status |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| DEV_WATER_01 | draft | 720 | 0.247 FAIL | 0.050 WARN | 0 WARN (none) | 3 FAIL (LIMITATION) | 1 / 8 / 1 WARN | — | FAIL |
| DEV_WATER_01 | generic revision | 656 | 0.236 FAIL | 0.072 WARN | 0 WARN (none) | 3 FAIL (LIMITATION) | 1 / 9 / 1 WARN | 0.9111 PASS | FAIL |
| DEV_WATER_01 | contextual revision | 712 | 0.246 FAIL | 0.036 WARN | 0 WARN (none) | 3 FAIL (LIMITATION) | 1 / 8 / 1 WARN | 0.9889 PASS | FAIL |
| DEV_NOTICE_01 | draft | 492 | 0.345 WARN | 0.123 WARN | 1 PASS | 1 PASS | 1 / 10 / 1 WARN | — | WARN |
| DEV_NOTICE_01 | generic revision | 404 | 0.545 PASS | 0.199 WARN | 1 PASS | 2 WARN (RESULT) | 1 / 7 / 1 WARN | 0.8211 PASS | WARN |
| DEV_NOTICE_01 | contextual revision | 496 | 0.345 WARN | 0.123 WARN | 1 PASS | 1 PASS | 1 / 10 / 1 WARN | 1.0081 PASS | WARN |
| DEV_SCENE_01 | draft | 519 | 0.373 PASS | 0.096 WARN | 2 WARN | 1 PASS | 2 / 13 / 1 WARN | — | WARN |
| DEV_SCENE_01 | generic revision | 403 | 0.383 PASS | 0.130 WARN | 2 WARN | 0 PASS | 1 / 10 / 1 WARN | 0.7765 PASS | WARN |
| DEV_SCENE_01 | contextual revision | 312 | 0.531 PASS | 0.226 PASS | 4 FAIL | 1 PASS | 2 / 9 / 1 WARN | 0.6012 PASS | FAIL |

Status counts across the nine documents: **4 FAIL, 5 WARN, 0 PASS**.

### Reading of the table

- **The water explainer is the clearest flat case.** All three stages sit below the 0.25 sentence-CV fail line (0.236–0.247), have no short sentence at all, and close all three paragraphs with the same limitation function (`확정할 수 없습니다` / `과도한 단순화가 될 수 있습니다` / `근거가 부족합니다`). Editing moved characters around without breaking the formula.
- **The scene contextual edit reproduces the R9.23 flattening remark in numbers.** The 519 → 312 cut is a raw ratio of 0.6012, only 0.0012 above the 0.60 warn line; on non-whitespace characters it falls to 0.5974, below the line. Its short-sentence run rises to 4 consecutive sentences and it is the only output whose short/long axis fails. The compression status stays PASS under the pre-registered raw-character rule, so the report records the borderline as a fact rather than moving the threshold.
- **Notice and scene drafts stay in WARN.** Their sentence CV passes or barely warns, paragraph CV stays below 0.20 in seven of nine outputs, and every output has a single dominant ending type with a 5-sentence window that never shows more than one ending type. The notice reads as `NIDA` throughout; the scene reads as `PAST` throughout. This axis is warn-only because formal notice and past-tense narration can be genre-appropriate; the numbers describe the surface, not a verdict.
- **Paragraph CV tilts low because three-paragraph documents have little room for variance.** Only the compressed scene clears 0.20. This axis is expected to get more informative on longer documents.

## What is not established

- The closing-function classifier is a deterministic cue list, not a semantic judgment; a single function label (`LIMITATION`, `RESULT`, `ACTION`) can be argued with on a given sentence. The aggregate keeps the function sequence so a reader can re-check each label.
- All nine documents are exposed author-written development works from one 20B model; there is no holdout, no independent Korean reader rating, and no semantic gold. A flag is not evidence that one revision is better prose.
- No R9.24 four-arm outputs exist because the live slate remains unauthorized; the ticket allows this pilot with the nine R9.23 outputs alone.
- R9.15 already asks for genre-uniform speech level, so ending diversity is reported without a fail state and should be read next to genre.
- The threshold set comes from `slop_gate` and the chat archive and was fixed before this re-score, but it is a first draft: no precision or recall against human judgments has been measured.

## Evidence and limits

- `node --test experiments/g10-p1/*.test.cjs`: **565 of 565 pass** (554 existing + 11 new R9.28).
- `python3 -B -m unittest test_r925_overlap_boundary_audit.py test_r926_precheck_v2_audit.py`: **30 of 30 pass** (unchanged).
- `code-rigor v0.2.0` on the two new R9.28 files: 0 errors / 0 warnings.
- Reproduce the aggregate: `node experiments/g10-p1/r928_flattening_guard_v01.cjs --r923 <r923_complete.json> --out fixtures/r928_flattening_guard_r923_aggregate_v01.json`. The input is the private Drive zip above; only the metrics are committed.
- No model call, no provider cost, no parameter update, no reader gold. R9.24 gate and R9.27 admission gate unchanged.
