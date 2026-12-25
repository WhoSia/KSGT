# KSGT G10-P1 — R9.24 Preregistration: Compact Source-Linked Issue Hypotheses and Budgeted Four-Arm Revision

**Written:** 2026-12-25 KST, before any live provider call under this substage. **Stage:** G10-P1 OPEN.
**Classification:** exposed author-written development sources; no independent reader rating and no semantic gold.
**Mechanism files to be built:** `experiments/g10-p1/r924_issue_hypothesis_v01.cjs`, `experiments/g10-p1/r924_budgeted_arm_runner_v01.cjs`.

## Starting point (FACT, from R9.23)

- R9.23 ran four Groq `openai/gpt-oss-20b` calls per exposed development work: rich draft, generic one-call edit, model critique, critique-conditioned edit.
- The critique-conditioned edit consumed 2.9–3.3× the edit-stage tokens of the generic edit (4,173 vs 1,281 on DEV_WATER_01; 2,677 vs 930 on DEV_NOTICE_01; 2,905 vs 1,015 on DEV_SCENE_01, excluding the common draft and one truncated retry of 1,885 tokens).
- The model critic made at least one wrong micro-claim: it called `비가 내리는 오후` an unsupported continuous-rain inference although the source states `창밖에는 계속 비가 내렸다`. A model critique therefore cannot be treated as semantic gold or passed to an editor unfiltered.
- `CURRENT_STAGE.json` `next_scientific_action` asks to replace verbose LLM critique with compact source-linked issue hypotheses, then compare strong direct, generic and context interventions at controlled provider budgets.

## Question

On the same three exposed development works, with the same exact shared draft, does a compact source-linked issue-hypothesis gate

1. accept at least one grounded hypothesis per work from the same 20B model,
2. cost fewer edit-stage tokens than the R9.23 critique-then-edit arm,
3. change the edited text relative to the generic one-call arm?

No Korean prose quality or reader-preference claim is made without independent Korean readers.

## Fixed arms

| Arm | Provider calls | Max completion tokens per call | Definition |
|---|---:|---:|---|
| `RICH_DRAFT_ALONE` | 0 | — | The shared draft, unchanged. |
| `GENERIC_ONE_CALL` | 1 | 1,450 | Exact R9.23 `GENERIC_REVISION` prompt from `r923_actual_role_pipeline_v01.cjs`. |
| `COMPACT_CONTEXT_ONE_CALL` | 1 | 1,450 | Same editor system message and source packet, plus only the gate's accepted compact hypothesis block (at most 5 items, 600 characters total). Zero accepted hypotheses means `NO_CHANGE_NO_ACCEPTED_HYPOTHESIS`, no call, output equals the draft. |
| `COMPACT_DIAGNOSIS_THEN_REVISION` | 2 | 420 then 1,450 | Structured JSON diagnosis at temperature 0, deterministic gate, then the compact revision call only when at least one hypothesis is accepted. Zero accepted means `NO_CHANGE_AFTER_GATE` and no revision call. |

"Same-call-budget" means the same number of calls and the same max completion tokens per call. Prompt text length differs by the compact hypothesis block; prompts are not padded and every prompt token, completion token and prompt character count is recorded per call.

Temperature is 0 in all live calls. The base model is `openai/gpt-oss-20b`. The shared draft and exact source packet are identical across all four arms per work.

## Deterministic gate rule (no model)

- Required hypothesis fields: `id`, `kind` (one of `UNSUPPORTED_ADDITION`, `MISSING_CONDITION`, `WRONG_QUALIFIER`, `REPETITION`, `META_LANGUAGE`, `ENDING_FIT`, `OTHER`), `action` (`DELETE`, `QUALIFY`, `ADD_CONDITION`, `LINK_SOURCE`, `REWRITE`, `KEEP_DRAFT`), exact `draftSpan` (non-empty, at most 80 characters, verbatim substring of the draft), compact `claim` (at most 140 characters, single line), optional `sourceRef`.
- `UNSUPPORTED_ADDITION`, `MISSING_CONDITION` and `WRONG_QUALIFIER` require a `sourceRef` with `type` `FACT` or `UNCERTAINTY`, a 1-based index inside that list, and a `quote` that is a verbatim substring of that fact or uncertainty. A hypothesis without a valid exact quote is rejected (`UNGROUNDED_SOURCE_REF`).
- A hypothesis keeps the draft span's start offset when supplied, and duplicate `(kind, draftSpan, action)` items are rejected.
- An `UNSUPPORTED_ADDITION` hypothesis whose draft span shares at least 2 character-bigram types and a ratio of at least 0.40 with the normalized source packet is withheld (`SOURCE_LEXICAL_OVERLAP_REVIEW_REQUIRED`) unless the author set `authorConfirmed: true`. This is a lexical consistency precheck, not a semantic judgment; it exists because the R9.23 rain claim is exactly this failure mode.
- At most 5 hypotheses are accepted per work; the condensed editor block is capped at 600 characters. Items beyond either cap are rejected, never truncated.
- Every accepted hypothesis is labeled an unverified model proposal in the editor prompt. The gate never scores prose quality.

## Refutation conditions

- **F1 Empty gate:** accepted count is 0 on all three works; compact hypotheses from the 20B model carry no usable signal under this gate.
- **F2 No cost gain:** `COMPACT_DIAGNOSIS_THEN_REVISION` edit-stage total tokens equal or exceed the R9.23 critique-plus-edit totals for the same works (4,173 / 2,677 / 2,905).
- **F3 No selective effect:** `COMPACT_CONTEXT_ONE_CALL` text equals `GENERIC_ONE_CALL` text on at least two of three works, or `COMPACT_DIAGNOSIS_THEN_REVISION` equals it on at least two of three.
- **F4 Gate counterexample:** the R9.23 rain claim classed as `UNSUPPORTED_ADDITION` is accepted without author confirmation in offline replay.
- **F5 Receipt leakage:** raw draft, source or model prose appears in a safe summary or CI test output.

## Scope of this committed step

Implementation, mock tests and offline counterexample replay only. This turn makes 0 Groq calls; live execution needs separate authorization and a provisioned `GROQ_API_KEY`. No Notion or Drive write is made. The R9.23 raw outputs stay private in Actions artifacts and are not committed.

## Related open review item

Notion Research Telegram `RT-20261207-009` (KSGT, NEW, 2026-12-07) asks to bound the scope of discourse-history projection counterexamples and compare against strong direct-generation baselines on naturally occurring revision data, keeping DATA-FIRST and existing quality/rights HOLD. This prereg records the plan before mechanism work. A reply under that telegram ID is still pending because Notion writes are outside this session's authorization.
