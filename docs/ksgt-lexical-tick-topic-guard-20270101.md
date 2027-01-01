# KSGT T-02 lexical-tick candidate — topic-recurrence guard probe (2027-01-01)

Status: RE-ANALYSIS PROTOTYPE, offline. No NIKL text read or moved, no model call, no network, no
slop_gate v1.1 execution. A flag is a review candidate, never an AI-authorship or quality verdict.

Base: WhoSia/KSGT main cb31faf6. Audit: Drive `KSGT-T02-cb31-audit.md` (19J7URMExfhjlW6n0kUaybvxwwHLrGXYO,
SHA-256 661f16e7…). Original T-02 patch: Drive 1bKdA9hniRV3UWRCbvPZNRH6CZj0Ao9_R, 31,968 bytes, SHA-256
1810fca3…; both hashes were re-verified locally before reading.

## What the audit left open
- T-02 `lexical_tick_metrics` is an **independent candidate**. r928 has 7 closing functions and 5 axes
  (sentence_length_cv, paragraph_length_cv, short_long_contrast, paragraph_end_function, ending_diversity)
  and no lexical-tick axis. L-03 expansion stays stopped; this probe adds no axis to r928.
- Audit warnings: counts are sentence incidences, not token occurrences; the density denominator is all
  words; topic words and suffix stripping may create false alarms.

## Re-derived predicate (`tools/ksgt_lexical_tick_probe.cjs`)
T-02 thresholds read from the patch: count>=4, per-1000-words>=15.0, and (adjacent pairs>=4 or max in a
5-sentence window>=4); WARN only. Words pass through r929.contentWord: its 174 stopwords and particle
pattern are set-equal to the T-02 `lexical_tick` block (checked by script). Tokens reuse r929.tokensOf;
that boundary is assumed to match slop_gate `base.tokens`, which is not in this repository.

## Measured counterexamples (authored synthetic Korean, local 2027-01-01)
| fixture | word | count | adj | max/5 | per1000 | raw T-02 |
|---|---|---|---|---|---|---|
| T-02 recall text (모델이 ×5) | 모델 | 5 | 4 | 5 | 454.5 | WARN |
| on-topic 4-paragraph note (조선업 in 8/12 sentences) | 조선업 | 8 | 3 | 4 | 131.1 | WARN |
| local burst in 4-paragraph note (패턴 ×4 in first 4 sentences) | 패턴 | 4 | 3 | 4 | 102.6 | WARN |
| 80-sentence filler + 표본 ×5 | 표본 | 5 | 4 | 5 | 13.3 | none (density floor) |

Row 2 is the false-positive shape the audit predicted: a document-wide topic word still clears the
density floor when the document is short, and it trips the same window rule as a tic.

Other measured artifacts:
- Sentence incidence vs tokens: "표본, 표본, 표본 모두 달랐다." → count 1, tokenOccurrences 3 (undercount).
- Particle-stripping asymmetry: contentWord('어린이')='어린' (merges with the adjective 어린) while
  contentWord('어린이는')='어린이' — one noun splits into two types by particle attachment.

## Topic-recurrence guard (opt-in, `topicGuard: true`)
A raw WARN candidate becomes TOPIC_RECURRENCE_REVIEW when it is document-wide: paragraphCoverage>=0.5,
spanRatio>=0.75, burstShare (maxInWindow/count)<=0.5. Otherwise it stays LEXICAL_TICK_WARN. With the
default `topicGuard: false` only the raw T-02 predicate is reported.
- TOPIC fixture (조선업): coverage 1, span 1, burst 0.5 → TOPIC_RECURRENCE_REVIEW.
- T-02 recall fixture (모델): burst 1.0 → LEXICAL_TICK_WARN.
- BURST fixture (패턴): burst 1.0, span 0.33 → LEXICAL_TICK_WARN.
The thresholds are authored, uncalibrated proposals; no human-labelled set was scored.

## Boundary: R9.28 run rule vs T-02 closing function (same synthetic paragraphs)
r928 measured locally (`analyzeFlattening`):
- 2 paragraphs ending in LIMITATION → paragraph_end_function WARN `CLOSING_FUNCTION_RUN_2` (longestRun 2).
- 3 paragraphs → FAIL `CLOSING_FUNCTION_RUN_3` (longestRun 3), overall status FAIL.
T-02 patch reading (`_closing_run`, `paragraph_end_run_warn`=3): 2 → no finding; 3 → one WARN
`flat_closing_function`, never FAIL. UNCLASSIFIED (T-02) and OTHER (r928) both break a run.
The level and boundary differ, so one rule must not be mapped onto the other without an explicit mapping.
r928 also has endingRunWarn=3 (WARN only) and shortRunWarn=2 / shortRunFail=3.

## CI test scope (draft only)
`ksgt-g10-p1.yml` triggers on `experiments/g10-p1/**` and itself, and runs only g10-p1 Node tests; no
workflow triggers on root `tests/**` or `tools/**`, and none runs `python3 -m unittest discover -s tests`.
`docs/ksgt-g10-p1-test-scope-draft-20270101.patch` adds those two path filters and three read-only steps
(Node tests in tests/, Python unittest, harness guard). It is a draft: `.harness.json` bans editing
`.github/workflows/**` pending a ticket. `git apply --check` passes on cb31faf6; it was not committed.

## What remains unverified
- slop_gate v1.1 was not executed (harness/slop_gate.py base absent from KSGT): parity comes from patch
  source reading, not execution.
- No NIKL/corpus text was read; the false-positive rate on real Korean prose is UNIDENTIFIED.
- Guard thresholds are proposals and need a preregistered evaluation on the authorized server only.

## Next (owner decision)
1. Approve or reject the topic-guard thresholds before any corpus measurement.
2. Server-com aggregated NIKL pilot per the audit protocol (no raw text, excerpts or IDs leave the server).
3. Apply the workflow patch only after owner approval.
