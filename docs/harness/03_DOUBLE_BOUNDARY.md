# 03 — The double boundary: flattening on one side, over-correction on the other

**Question this module answers:** what does a prose gate measure, what is a flag, and which failure sits on each side?

## The six marginal axes and the one NIKL baseline (FACT, receipts 2026-12-31)

`data/baselines/nikl_gz_prose_20261231.json` — 15,889,340 document occurrences, 265,083,122 sentences, 20,519,681,256 chars; 84.8% newspaper, 15.2% written; no spoken layer.

| axis | baseline | reads as |
|---|---:|---|
| CV sentence length (chars) | 0.8189 | burstiness of sentence size |
| CV sentence length (eojeol) | 0.8187 | the same, whitespace eojeol |
| share of 8 eojeol or fewer | 0.25799 | about 1 sentence in 4 |
| share of 16 eojeol or fewer | 0.58649 | about 59% |
| ending entropy (13 classes, bits) | 1.03925 | spread of sentence-final endings |
| -다 share (DA) | 0.81016 | declarative wall |

Ending mix in percent: DA 81.02, OTHER 12.97, NIDA 2.03, YO 1.40, EO_A 0.56, KKA 0.56, RA 0.39, JI 0.29, JA 0.27, GO 0.24, NE_GUN 0.14, NYA 0.09, EUM_M 0.05.

## Bands (ratio = draft divided by baseline)

`< 0.50` STRONG_LOW · `< 0.80` LOW · `<= 1.25` IN_RANGE · `<= 1.60` HIGH · `> 1.60` STRONG_HIGH. `da_share` uses cut points 1.10 / 1.00 / 0.70 instead.

- **FLATTENING** — LOW or STRONG_LOW on CV chars, CV eojeol, 8-or-fewer share, 16-or-fewer share or ending entropy; HIGH or STRONG_HIGH on `da_share`.
- **OVER_CORRECTION** — HIGH or STRONG_HIGH on CV chars, CV eojeol, 8-or-fewer share, 16-or-fewer share or ending entropy. This is the aestheticism (탐미주의) failure: adding one-line fragments or staccato to look less AI.
- **Status** — FAIL if any STRONG band, WARN if any flag, PASS if none, NOT_APPLICABLE below 5 sentences. There is no composite score (R9.28).

## The order-sensitive discourse layer

Marginal axes cannot see sentence order, because a histogram of lengths is the same whatever order the sentences stand in. `tools/prose_discourse_diagnostics.py` adds the S/M/L histogram, S/M/L transition z, the -다 run and a 10-sentence window entropy. The unified gate `tools/ksgt_prose_audit.py` keeps both layers side by side and never adds them up:

| cell | meaning |
|---|---|
| `PASS_BOTH` | marginal bands in range and order layer clean |
| `MARGINAL_ONLY` | order clean but a band is broken (genre or stratum mismatch) |
| `DISCOURSE_ONLY` | marginal axes identical to a human control, only the order is machine-flat |
| `BOTH_FLAGGED` | both layers flagged |
| `NOT_APPLICABLE` | fewer than 5 sentences |

Four written-stratum fixtures hold the same 26 sentences in four orders. Their marginal axes are identical: a human control passes, while an ending wall, a block-sorted text and an alternating text all land in `DISCOURSE_ONLY`. Order is a signal the marginal layer cannot see.

## Why the two sides are one boundary

An all-short uniform text trips FLATTENING and OVER_CORRECTION together (2026-12-31 note). Fragment lines added to lift CV are the over-correction the upward bands catch. Measured adversarial case (2027-01-02): `docs/ksgt-overcorrection-attack-20270102.md` — 4–6 inserted micro-sentences flip r928 alone to PASS, while the unified gate stays BOTH_FLAGGED.

## The set-valued lesson from the old definition (FACT, archive)

The recovered KSGT_R5 README (`CHAT ARCHIVE`, `노트북 클리너.md` L10190) said KSGT studies "meaning-preserving, context-sensitive, set-valued expressive Korean generation". Set-valued means one source meaning admits a set of acceptable realizations. Good prose comes in more than one shape, so a gate must pass more than one shape; a gate that passes only one is wrong about the prose.

On fixtures, `experiments/g10-p1/ksgt_set_valued_check_v01.cjs` reads a `ksgt.set-valued.v1` input (one source meaning, `allowed_shapes`, `realizations`) and returns a `ksgt.set-valued.receipt.v1`: a shape outside the allowed set is `OUTSIDE_ALLOWED_SET:<id>`, an empty allowed set is `EMPTY_ALLOWED_SET`, and accepted realizations that converge on one shape while the set holds two or more are `MODE_COLLAPSE`. Fixture prototype only; no corpus measurement exists yet.

## Reading flags without fooling yourself

- A flag is a place to look rather than a verdict on quality; the bands have no precision or recall against human judgment (UNVERIFIED).
- Inside all bands can still be bad prose; outside a band can still be good prose.
- Never edit a text to clear a flag. Fix at paragraph level by hand and re-run only to confirm the flag cleared.
