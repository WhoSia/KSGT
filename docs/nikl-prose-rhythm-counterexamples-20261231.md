# NIKL prose rhythm counterexamples (2026-12-31) — order-sensitive diagnostics for `prose_rhythm_delta`

**Status:** offline diagnostic and synthetic-fixture test; no model call, no reader rating, no quality verdict.
**Artifacts:** `tools/prose_discourse_diagnostics.py` · `tests/test_prose_discourse_diagnostics.py` · `tests/fixtures/prose_rhythm_counterexamples_20261231.json`
**Baseline (measured, occurrence level):** `data/baselines/nikl_gz_prose_20261231.json` (265,083,122 NIKL sentences, 14-ZIP scan 2026-12-31).

## 1. Question and refutation criterion (fixed before the fixture run)

**Question.** The six-axis `prose_rhythm_delta` compares a draft with the NIKL baseline on CV chars, CV eojeol, ≤8-eojeol share, ≤16-eojeol share, ending entropy and -다 share. All six are **marginal** statistics: they do not change when the sentences of a draft are reordered. Does that diagnostic catch a draft whose marginals match the baseline but whose sentence order is mechanical (a metronome) or whose -다 sentences form a local wall?

**Refutation criterion.** The gap claim would be refuted if the marginal-matched metronome fixture returned FAIL or WARN (any flag) under `prose_rhythm_delta`, or if reordering one fixture's sentences into blocks changed any of its six axes.

**Result (synthetic fixtures, §5).** Metronome: `PASS`, 0 flags. Block-sorted clone: axes byte-identical to the natural control, `PASS`. Claim holds.

## 2. Measured NIKL facts this note uses (FACT)

- Receipt eojeol buckets: `0-4` 7.772%, `5-8` 18.027%, `9-16` 32.85%, `17-24` 20.1%, `25-32` 10.033%, `33-48` 7.581%, `49+` 3.636%.
- Macro bands recomputed from those counts: **S (0-8) 0.25799 · M (9-16) 0.3285 · L (17+) 0.41351**.
- Ending shares: DA 81.016%, OTHER 12.972%, NIDA 2.032%, YO 1.399%, EO_A 0.56%, KKA 0.559%, RA 0.387%, JI 0.286%, JA 0.266%, GO 0.241%, NE_GUN 0.142%, NYA 0.091%, EUM_M 0.049%; entropy 1.03925 bits.
- The receipt carries **no** band-transition counts, **no** windowed entropy, **no** quote stratification, and only two genres (newspaper 84.8% of sentences, written 15.2%; no spoken corpus).

## 3. The new layer in `tools/prose_discourse_diagnostics.py` (reuses the Q210 rules)

| block | what it measures | baseline | flags |
|---|---|---|---|
| `band_histogram` | 7 receipt buckets (display only) + macro S/M/L shares | S/M/L macro shares above; 7 bucket shares | only S and L carry direction (short-side and long-tail deviations); M is report-only |
| `band_transition` | S/M/L sequence, 3×3 transition counts, same-band repeat share vs i.i.d. null built from the draft's own macro-band shares, z-score | none exists (order test) | z ≥ +2 `FLATTENING_BAND_TRANSITION_CLUSTERED`; z ≤ −2 `OVER_CORRECTION_BAND_TRANSITION_ALTERNATING`; \|z\| ≥ 3 is STRONG; needs n ≥ 8 and a non-degenerate marginal |
| `ending_runs` | longest -다 run; min ending entropy over sliding 10-sentence windows | no windowed baseline | window min < 0.50 bits `FLATTENING_ENDING_WALL_WINDOW_LOW`; ≤ 0.25 bits `…_STRONG_LOW` |
| `dialogue_split` | quoted vs narration ending entropy and -다 share (quote-mark surface proxy) | NOT_AVAILABLE_IN_SOURCE_RECEIPT | none (descriptive) |
| `question_surface` | final question mark or KKA/NYA ending share vs the measured KKA+NYA 0.0065 | 0.0065 | none (dialogue legitimately raises it) |

- Bands reuse `prose_rhythm_delta`: ratio < 0.50 STRONG_LOW, < 0.80 LOW, ≤ 1.25 IN_RANGE, ≤ 1.60 HIGH, above STRONG_HIGH.
- **No composite score** (R9.28 rule; a test asserts no key contains "score"). Status: FAIL if any STRONG flag, WARN if flags remain, PASS if none, NOT_APPLICABLE below 5 sentences (flag list emptied).
- `z = (T − E) / sqrt(Var)`, where T is the observed count of adjacent equal macro bands, q = Σp², r = Σp³, E = (N−1)q, Var = (N−1)q(1−q) + 2(N−2)(r − q²): an i.i.d. null from the draft's own marginal (normal approximation, order only).
- The seven-bucket rows are deliberately **not** flagged: on the natural control the 0-4 bucket alone sits at 3.22× the baseline (tiny dialogue lines) while all macro bands are in range.

## 4. Synthetic fixtures (SYNTHETIC TEST FIXTURE — written for this test, not human prose, not model output)

All six live in `tests/fixtures/prose_rhythm_counterexamples_20261231.json` (`synthetic_only: true`, provenance string). They are the only text used here; no NIKL prose is quoted.

| fixture | sentences | six-axis status | new status | key new numbers |
|---|---:|---|---|---|
| `natural_mixed` (control) | 20 | PASS | PASS | z −1.22; longest -다 run 3; window min 0.72 bits; quoted share 0.25 |
| `block_sorted_clone` (same 20 sentences, sorted by length) | 20 | **PASS** | **FAIL** | z +4.97 CLUSTERED STRONG; window min 0.47 bits WARN; axes identical to control |
| `marginal_matched_metronome` (8-sentence length template ×3) | 24 | **PASS** | **FAIL** | z −3.43 ALTERNATING STRONG; all six axes IN_RANGE |
| `da_wall_block` (18 -다 then 6 quoted dialogue) | 24 | **PASS** | **FAIL** | window min 0.0 bits STRONG; longest -다 run 18; z −1.26 (order fine) |
| `flat_ai_like` (uniform -다, no short sentence) | 12 | FAIL (5 flags) | FAIL | S band 0.0 STRONG_LOW; window min 0.0 bits; z −0.97 |
| `overcorrected_staccato` (2-3 eojeol fragments alternating with long sentences) | 16 | FAIL (2 STRONG flags) | FAIL | S band 1.94× STRONG_HIGH; z −3.04 ALTERNATING STRONG |

- **Counterexample reading:** the three middle rows pass every six-axis band and are still flagged by the order-sensitive layer; the last two rows confirm the existing diagnostic is not bypassed (both layers fire in the expected direction).
- **Permutation invariance:** natural and block-sorted clone have identical `axes` dicts and both `PASS`; only the new layer separates them.

## 5. Limits (FACT / INFERENCE / UNVERIFIED)

- **FACT:** baseline bucket and ending shares are copied from the committed occurrence-level receipt; the builder in `tools/nikl_prose_baseline.py` reproduces the baseline artifact byte-for-byte (existing tests).
- **MEASURED (this draft):** every fixture number is recomputed by the committed tests; the fixtures are synthetic and small (12-24 sentences).
- **INFERENCE:** the i.i.d. z null assumes exchangeable band draws from the draft's own marginal; it is a normal approximation and says nothing about quality or human preference.
- **UNVERIFIED:** thresholds (ratio bands, z = 2/3, 0.50/0.25 bits) have no precision or recall against reader judgments; no NIKL transition matrix, windowed entropy or quote stratification exists; `dialogue_split` is a quote-mark proxy; the baseline is newspaper + written, not fiction; canonical-level rhythm is still NOT_MEASURED.

## 6. Reproduce

```
python3 tools/prose_discourse_diagnostics.py --text DRAFT.md --with-rhythm
python3 -m unittest tests.test_prose_discourse_diagnostics
python3 -m unittest discover -s tests -p 'test*.py'
```
