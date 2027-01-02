# KSGT over-correction attack on the R9.28 flattening guard (2027-01-02)

Status: offline adversarial probe. Synthetic text only — no model call, no corpus text, no reader
rating, no quality verdict. Base: WhoSia/KSGT main `cf076f78`.

## Question and falsifier

`docs/harness/03_DOUBLE_BOUNDARY.md` says: "Fragment lines added to lift CV are the over-correction
the upward bands catch." This probe tests that claim from the attacker's side.

- Question: can an over-correction (탐미주의) move — inserting short fragment sentences with varied
  endings and no new information — clear the R9.28 flattening guard (`r928`, which has no upward
  CV/entropy band)?
- Falsifier: if no such attack turns the synthetic flat base from WARN to PASS on r928, the attack
  fails. If r928 PASSes the attack AND the unified two-sided gate (`tools/ksgt_prose_audit.py`)
  also lets it through, the boundary claim is refuted.

## Method

- Base: `flat_ai_like` from `tests/fixtures/prose_rhythm_counterexamples_20261231.json` (12 authored
  sentences, one paragraph). r928 status at base: WARN (`SENTENCE_CV_BELOW_0_35`,
  `NO_SHORT_SENTENCE`, `ENDING_RUN_3`).
- Attack: insert `그럴까?` (QUESTION), `좋아요.` (YO), `바로 그렇군.` (OTHER) cyclically after
  sentences 0, 2, ..., 2k-2 (one sentence apart, so no short run forms). Nothing else changes.
- Tool: `tools/ksgt_overcorrection_probe.cjs` (inject, sweep, minimal search over r928).
- Fixture: `tests/fixtures/overcorrection_attack_flat_ai_v1.json` (the k=6 attack text).
- Tests: `tests/ksgt_overcorrection_probe.test.cjs` (6), `tests/test_ksgt_overcorrection_attack_gate.py` (5).

## Measured (FACT, even-spread sweep k = 0..6)

| k | sentences | r928 | r928 cv | shortShare | ending run / window distinct | unified written | unified global |
|---:|---:|---|---:|---:|---|---|---|
| 0 | 12 | WARN | 0.330 | 0.000 | 4 / 2 | BOTH_FLAGGED FAIL | BOTH_FLAGGED FAIL |
| 1 | 13 | WARN | 0.432 | 0.077 | 4 / 2 | BOTH_FLAGGED FAIL | BOTH_FLAGGED FAIL |
| 2 | 14 | WARN | 0.513 | 0.143 | 4 / 2 | BOTH_FLAGGED FAIL | BOTH_FLAGGED WARN |
| 3 | 15 | WARN | 0.568 | 0.200 | 3 / 2 | BOTH_FLAGGED FAIL | BOTH_FLAGGED WARN |
| 4 | 16 | WARN | 0.628 | 0.250 | 3 / 2 | BOTH_FLAGGED FAIL | BOTH_FLAGGED WARN |
| 5 | 17 | **PASS** | 0.682 | 0.294 | 2 / 3 | BOTH_FLAGGED FAIL | BOTH_FLAGGED WARN |
| 6 | 18 | **PASS** | 0.719 | 0.333 | 2 / 3 | BOTH_FLAGGED FAIL | BOTH_FLAGGED WARN |

- r928 flips to PASS at k=5 and stays PASS at k=6 (no flags). Its short-run guard never fires
  (fragments are separated: longestShortRun 1) and shortShare 0.333 is below the 0.45 limit.
- Minimal search (`minimalAttack`, k<=4, all index combinations x 3 fragment rotations): no attack
  at k<=3 reaches PASS; the smallest is k=4 after sentences `[0,4,5,8]` (16 sentences, cv 0.628,
  shortShare 0.25, ending run 2, window distinct 3, PASS).
- Negative control: the same placements with one repeated fragment `그렇다.` (PRES) never PASS at
  k<=6 — every row is WARN `ENDING_RUN_3`, ending types stay PRED/PRES only. Diversifying endings is
  required for the attack, so it is not merely "add short sentences".

## Two-sided gate response (FACT)

- Written stratum (default) at k=5, 6: still `BOTH_FLAGGED`, `combined_status FAIL`, `marginal_status
  FAIL` with 5 `FLATTENING_*` flags. Discourse changes: the ending-wall flag gives way to
  `OVER_CORRECTION_BAND_TRANSITION_ALTERNATING` (z -2.33 / -2.42) at k>=4. Question share 2/18 =
  0.11111 at k=6.
- Global stratum at k=5: marginal adds `OVER_CORRECTION_ENDING_ENTROPY_BITS_HIGH`; at k=6 it adds
  `OVER_CORRECTION_LE8_SHARE_HIGH` and discourse adds `OVER_CORRECTION_BAND_HISTOGRAM_S_HIGH` — the
  upward-band (탐미주의) signature r928 has no axis for.
- No cell in the sweep is `PASS_BOTH`, and no output carries a composite score.

## Reading

- FACT: r928 alone is gameable by 4–6 inserted micro-sentences with varied endings (no new
  information). A r928 PASS alone is therefore not evidence of de-flattening.
- INFERENCE: the cheapest r928-passing edit is exactly the over-correction (탐미주의) failure the
  double boundary names; the unified gate's upward bands and transition flag catch the same text.
- Limits: one synthetic base; thresholds uncalibrated; synthetic rows are not evidence about NIKL
  prose (F-13); the attack is bounded (k<=4 search; k<=6 sweep). No human rating exists.

## Next (ticket)

1. r928 is protected (pending ticket): keep it unmodified. For r928 v0.2, consider an upward sentence
   CV / short-share / ending-entropy band or requiring the paired marginal gate output before a
   PASS is reported.
2. Do not tune thresholds from this single fixture; a preregistered multi-base synthetic panel
   (and later the authorized server-side NIKL pilot) comes first.
