# KSGT G10-P1 — R9.24: Compact Source-Linked Issue Hypothesis Gate and Budgeted Four-Arm Revision Harness

**Research date:** 2026-12-25 KST. **Stage:** G10-P1 OPEN. **Classification:** offline mechanism and mock tests; exposed author-written development sources; no live model call in this round.
**Preregistration:** [`R9_24_COMPACT_SOURCE_LINKED_ISSUE_HYPOTHESIS_PREREG_20261225.md`](R9_24_COMPACT_SOURCE_LINKED_ISSUE_HYPOTHESIS_PREREG_20261225.md)
**Predecessor:** [R9.23 report](R9_23_REAL_GROQ_PROSE_RECOVERY_AND_MULTI_ROLE_REVISION_20261110.md)

## What changed since R9.23

R9.23 left three concrete defects. The model critique burned 2.9–3.3× the edit-stage tokens of the generic edit; it was verbose and unstructured; and at least one micro-claim was wrong (`비가 내리는 오후` called an unsupported continuous-rain inference while the source says `창밖에는 계속 비가 내렸다`). The next action recorded in `CURRENT_STAGE.json` was to replace that critique with compact source-linked issue hypotheses and compare arms at controlled budgets.

This round installs the deterministic half of that mechanism. It makes no model call and claims no prose-quality gain.

## Files added

| File | Role |
|---|---|
| `r924_issue_hypothesis_v01.cjs` | Validates a bounded hypothesis proposal against the exact draft and exact source quotes, condenses accepted items, and produces a hashed safe summary. |
| `r924_budgeted_arm_runner_v01.cjs` | Builds and (when authorized) executes four fixed arms over one exact shared draft: `RICH_DRAFT_ALONE`, `GENERIC_ONE_CALL`, `COMPACT_CONTEXT_ONE_CALL`, `COMPACT_DIAGNOSIS_THEN_REVISION`. |
| `r924_issue_hypothesis_v01.test.cjs` | 10 Node tests. |
| `r924_budgeted_arm_runner_v01.test.cjs` | 10 Node tests. |

The gate accepts at most five hypotheses per work, each with a verbatim draft span (≤80 characters), a one-line claim (≤140 characters) and, for `UNSUPPORTED_ADDITION`, `MISSING_CONDITION` and `WRONG_QUALIFIER`, a verbatim quote inside a declared source fact or uncertainty. The condensed editor block is capped at 600 characters; overflow is rejected with a code, never truncated. An `UNSUPPORTED_ADDITION` hypothesis whose draft span shares ≥2 character-bigram types and ≥0.40 of its bigrams with the normalized source packet is withheld for author review.

The runner reuses the exact R9.23 generic prompt (`r923.messages(t,'GENERIC_REVISION',{draft})`) and the same source packet and draft for every arm. The two-call arm asks for strict JSON at 420 max completion tokens, passes the reply through the gate, and skips the revision call when no hypothesis is accepted. The one-call compact arm takes an externally supplied proposal; its acquisition cost is outside this slate and is declared in the runner caveat. Prompts are not padded; prompt characters and provider token counts are recorded per call, with missing provider usage kept `null` rather than counted as zero.

## Offline validation (FACT, local 2026-12-25 KST)

- `node --test experiments/g10-p1/*.test.cjs`: **523 of 523 pass** (503 existing + 20 new).
- `node experiments/g10-p1/r924_budgeted_arm_runner_v01.cjs --dry-run`: exits 0, **0 provider calls**, all 12 arm slots awaiting the shared draft.
- Offline counterexample replay against the exposed `DEV_SCENE_01` source packet and a draft containing `비가 내리는 오후` and `책 냄새`:
  - rain claim (`UNSUPPORTED_ADDITION`, quote `비가 오는 오후`): withheld, overlap 4 of 6 span bigrams = **0.667** (`SOURCE_LEXICAL_OVERLAP_REVIEW_REQUIRED`).
  - smell claim (`UNSUPPORTED_ADDITION`, span `책 냄새`): submitted, overlap 0 of 2 = **0.000**, accepted; condensed block **100 characters**.
  - non-matching source quote: rejected `SOURCE_QUOTE_NOT_FOUND`.
- Dry-run prompt size with one accepted hypothesis on the same synthetic draft: compact arm prompt is **+277 / +277 / +452 characters** over the R9.23 generic prompt for `DEV_WATER_01` / `DEV_NOTICE_01` / `DEV_SCENE_01` (instruction text plus the compact block; no padding).
- Mocked full slate: 12 provider calls (3 works × 0 + 1 + 1 + 2), one shared draft hash for every arm, token totals 0 / 840 / 840 / 1,320 with the mock usage, and zero-accepted paths skipping their edit call (one call instead of two, or zero calls for the compact one-call arm).

### Actual R9.23 critique archive replay (FACT, local; raw text not committed)

- Read-only download of Drive file `1jcrvtyllt6rjxSVJ1DGq2HWWhUfOF_q6` (`R923_COMPLETED_13_ATTEMPTS_12_STAGES.zip`, 11,579 bytes; `r923_complete.json` 68,178 bytes).
- Token totals match the R9.23 report: generic edits 1,281 / 930 / 1,015; diagnosis plus contextual edit 4,173 / 2,677 / 2,905 (3.26× / 2.88× / 2.86× the generic edit).
- The three actual critiques are 1,545 / 1,083 / 1,504 characters and 19 / 27 / 26 lines. `parseDiagnosis` rejects all three as `DIAGNOSIS_JSON_INVALID`; the R9.23 critic never emitted the structured format the R9.24 gate requires.
- `DEV_SCENE_01` critique item 1 is the rain claim itself (`비가 내리는 오후` vs `비가 오는 오후`). Its structured equivalent is withheld at 0.667 bigram overlap, while the unfounded `책 냄새` detail is accepted at 0.000. The gate works on what a live R9.24 diagnosis would have to emit; whether the 20B model can emit that JSON within 420 completion tokens is untested.

## What is not established

- No Groq call was made in R9.24; all live numbers are pending. The three works are exposed development, not holdout.
- The overlap precheck is lexical. It flags the known R9.23 rain claim but cannot adjudicate meaning; withheld or author-confirmed items still require a reader or author check.
- Independent Korean reader ratings remain 0, independent semantic gold remains 0, and parameter updates remain 0. No quality or cost claim follows from the offline results alone.
- The one-call compact arm's hypothesis source is an input. Any live use must report where that proposal came from and its cost.

## Next step

With separate authorization and a provisioned `GROQ_API_KEY`, run `r924_budgeted_arm_runner_v01.cjs --execute <OUT> --drafts <PRIVATE_DRAFTS> --proposals <PRIVATE_PROPOSALS>` on the three exposed works and check the preregistered refutation conditions F1–F5 before any quality claim. After that, freeze unseen source works and an independent Korean reader packet.
