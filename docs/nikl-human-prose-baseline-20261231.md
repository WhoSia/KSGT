# NIKL human-prose baseline (2026-12-31) and `prose_rhythm_delta` — a technical note for Korean long-form editing

**Status:** offline descriptive baseline and diagnostic; no model call, no reader rating, no quality verdict.
**Artifacts:** `data/baselines/nikl_gz_prose_20261231.json` · `data/baselines/receipts/` · `tools/nikl_prose_baseline.py` · `tests/test_nikl_prose_baseline.py`
**Source receipts (server PC, read-only, 2026-12-31):** `KSGT_NIKL_GZ_PROSE_SCAN_20261231T030805Z.json` (14 ZIPs, complete) and `KSGT_NIKL_SQLITE_CENSUS_20261231T025322Z.json`.

## What the baseline is

| level | documents | sentences | chars | role |
|---|---:|---:|---:|---|
| occurrence — 14-ZIP scan | 15,889,340 | 265,083,122 | 20,519,681,256 | the rhythm baseline in this artifact |
| canonical — SQLite hash dedupe | 9,018,434 | NOT_MEASURED | NOT_MEASURED | accounting only |

- The scan counts 15,889,340 document occurrences. Six NIKL editions appear as both CSV and JSON (12 files) plus 2024/2025 JSON only: keeping the larger side of each pair gives 9,031,599 unique documents, within 0.15% of the SQLite canonical 9,018,434.
- Occurrence-level figures include both CSV and JSON versions. Do not quote 265M sentences as de-duplicated; a canonical-level rhythm baseline needs a re-scan of de-duplicated text.
- Two genres only: newspaper (12 archives, 84.8% of sentences) and written (2 archives, 15.2%). No spoken corpus. Per-genre CV or ending distributions are not in the receipt — only volume strata are derived here.
- Census feature cross-check (same occurrences, different span rule): characters agree within 0.41% (20.6046B vs 20.5197B) but sentence count is 339.1M vs 265.1M (+27.9%) and -다 share 84.4% vs 81.0%. The rhythm block uses the scan only.

## The six axes (same definitions as the scan)

| axis | baseline | what it measures |
|---|---:|---|
| CV sentence length, chars | 0.8189 | burstiness of sentence size (mean 77.4 chars, SD 63.4) |
| CV sentence length, eojeol | 0.8187 | same, whitespace eojeol (mean 17.7, SD 14.5) |
| share ≤ 8 eojeol | 0.25799 | short-sentence rate (~1 in 4) |
| share ≤ 16 eojeol | 0.58649 | short-to-mid share (~59%) |
| ending entropy (bits, 13 classes) | 1.03925 | spread of sentence-final endings |
| -다 share (DA) | 0.81016 | monotone declarative wall |

Ending mix: DA 81.02%, OTHER 12.97%, NIDA 2.03%, YO 1.40%, EO_A 0.56%, KKA 0.56%, RA 0.39%, JI 0.29%, JA 0.27%, GO 0.24%, NE_GUN 0.14%, NYA 0.09%, EUM_M 0.05%.

## `prose_rhythm_delta` bands (both directions)

Ratio = draft / baseline. Bands: `< 0.50` STRONG_LOW · `< 0.80` LOW · `≤ 1.25` IN_RANGE · `≤ 1.60` HIGH · above STRONG_HIGH. `da_share` uses 1.10 / 1.00 / 0.70 cut points instead.

- **FLATTENING** — LOW or STRONG_LOW on CV chars, CV eojeol, ≤8 share, ≤16 share or ending entropy; HIGH or STRONG_HIGH on `da_share`.
- **OVER_CORRECTION** — HIGH or STRONG_HIGH on CV chars, CV eojeol, ≤8 share, ≤16 share or ending entropy.
- Status: FAIL if any STRONG band, WARN if any flag, PASS if none, NOT_APPLICABLE below 5 sentences (R9.28 `minSentencesForCv`). There is no composite score by design (R9.28 rule).
- R9.28 thresholds in baseline units: CV warn 0.35 = 0.428×, CV fail 0.25 = 0.305×; short-share warn 0.45 = 1.744×. The R9.28 "too many short sentences" line already sits at 1.74× the human short-sentence rate.

## Reading it for long-form Korean fiction editing

1. **Dialogue vs narration ending mix.** The corpus is formal written Korean (newspaper + written): 81% of sentences close in -다 and only 1.4% in -요/-죠. Fiction scenes carry dialogue, which closes in 요/어/까/지/냐 and raises ending entropy. A scene at da_share 0.55 with entropy ~1.4 bits is not a flattening case even though it sits "below" the corpus; low da_share is never flagged. The -다 wall matters when narration itself closes nearly every sentence in -다: da_share ≥ 0.891 (1.10×) and entropy collapsing below ~0.52 bits (0.5×).
2. **Burstiness without mechanical staccato.** The human short-sentence rate is ~1 in 4 (≤8 eojeol) and ~59% ≤16 eojeol, with CV ~0.82. Flattening is losing that spread (CV below ~0.31× or no short sentence at all). The opposite failure is over-correction: pushing the ≤8 share above 1.6× (>41% short) or CV above 1.6× yields staccato fragments, and the diagnostic flags it as STRONG_HIGH almost as fast as flatness — an all-short uniform text triggers both directions at once.
3. **Anti-overcorrection.** Every axis is a review band, not a target to optimize. A draft inside all bands can still be bad prose; a flag is a place to look. Never add one-line fragments just to lift CV — that is the aestheticism failure the upward bands exist to catch.
4. **Practical loop.** Run on a whole scene (≥5 sentences; CV is noisy on a handful), with markdown structure lines masked by default; read flags and delta signs; fix at the paragraph level by hand; re-run only to confirm the flag cleared.

## Reproduce

```
python3 tools/nikl_prose_baseline.py --text draft.md
python3 tools/nikl_prose_baseline.py --build-baseline data/baselines/receipts --out /tmp/b.json
python3 -m unittest discover -s tests -p 'test*.py'
```

## Limits (FACT / INFERENCE / UNVERIFIED)

- FACT: every number above is copied from the two receipts; the builder reproduces the committed artifact byte-for-byte from the committed receipts (tests).
- INFERENCE: canonical-level rhythm figures are NOT measured; pair-max unique documents is an arithmetic reconstruction of the CSV+JSON pairing, not a SQLite query.
- UNVERIFIED: the bands have no precision or recall against human judgments and no reader-preference evidence; newspaper+written is not fiction, and per-genre rhythm needs a per-archive re-scan.
