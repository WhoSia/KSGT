# NIKL v3 strata baseline (2026-12-31) — genre, format and edition rhythms behind the global average

**Status:** offline descriptive strata summary; no model call, no reader rating, no quality verdict.
**Artifact:** `data/baselines/nikl_gz_prose_strata_20261231.json` (compact, 101 lines) · `tools/nikl_prose_baseline.py` (`--stratum` / `--build-strata`) · `tools/prose_discourse_diagnostics.py` (`--stratum`) · `tests/test_nikl_prose_strata.py`
**Source receipt (server PC, read-only, 2026-12-31):** `KSGT_NIKL_GZ_PROSE_SCAN_20261231T063203Z.json` — v3 scanner, 14/14 ZIPs, `complete: true`, 3,781.2 s, errors 0/0/0/0, sha256 `b37473d0…f577e851`, 60,015 B. The raw receipt stays in Drive `INPUT/receipts` and is not committed; the artifact is its verified summary.
**Backward compatibility:** the Q210 global baseline `data/baselines/nikl_gz_prose_20261231.json` and every default output are unchanged. Strata are opt-in via `--stratum`.

## What v3 added and what was verified

- `strata.by_genre` (newspaper 12 archives · written 2), `strata.by_format` (csv 6 · json 8) and `strata.by_edition_year` (2020–2025, unknown) — 11 strata, each pooling its archives' accumulators with the same definitions as `totals`.
- Guarded in `build_strata_artifact`: every group's `documents · sentences · eojeol · chars` sum exactly to `totals` (15,889,340 · 265,083,122 · 4,685,845,266 · 20,519,681,256); ending counts and both bucket sets sum to each stratum's sentences; entropy, `-다` share, ≤8/≤16 shares recompute from counts; archive rhythms sum to totals (mismatches 0, entropy delta 0.0).
- Shape quirk: `totals.flattening_axes` nests `sentence_length_cv_chars` / `_eojeol` as `{cv, thresholds, status_if_scored_r928}`, while the 11 stratum blocks store flat cv numbers. The artifact normalizes both into one `axes{}` of six numbers.

## Stratum rhythm vs the global occurrence average

| stratum | sentences (share) | CV chars | CV eojeol | ≤8 eojeol | ≤16 eojeol | ending entropy | -다 share |
|---|---:|---:|---:|---:|---:|---:|---:|
| **global (occurrence)** | 265,083,122 (1) | 0.8189 | 0.8187 | 0.25799 | 0.58649 | 1.03925 | 0.81016 |
| newspaper (12 arch) | 224,788,700 (0.848) | 0.7356 | 0.7356 | 0.2243 | 0.55981 | 0.8363 | 0.85175 |
| **written (2 arch)** | 40,294,422 (0.152) | **1.3084** | **1.2874** | **0.44596** | **0.73535** | **1.88983** | **0.57819** |
| csv (6 arch) | 79,738,268 (0.301) | 0.7774 | 0.7861 | 0.19968 | 0.3536 | 1.1428 | 0.76762 |
| json (8 arch) | 185,344,854 (0.699) | 0.6035 | 0.5929 | 0.28308 | 0.68668 | 0.98678 | 0.82846 |
| 2020 | 14,364,264 (0.054) | 0.7143 | 0.7176 | 0.19859 | 0.52799 | 0.73906 | 0.87089 |
| 2025 | 13,819,560 (0.052) | 0.5398 | 0.5392 | 0.20721 | 0.61772 | 0.5879 | 0.90331 |

### What actually differs

1. **Genre is the big split (newspaper vs written).** Written is 15.2% of sentences but has CV 1.31 (1.60× global), ≤8 share 0.446 (1.73×), ending entropy 1.89 bits (1.82×) and `-다` share 0.578 (0.71× global) with 2,004.6 sentences per document (books/essays). Newspaper is tighter and more `-다`-heavy (CV 0.74, entropy 0.84, `-다` 0.85). The genre gap survives inside each format (written vs newspaper CV chars: CSV 1.2122 vs 0.60–0.73; JSON 0.7779 vs 0.53–0.59), so it is not only a format artefact.
2. **Format is confounded with sentence segmentation — do not read `csv`/`json` as registers.** In the same 2020 edition CSV shows CV 0.6764, ≤16 share 0.34032, 9.23 sentences/doc, while JSON shows 0.5735 / 0.63946 / 15.53. JSON `paragraph[].form` is orthographically sentence-split; CSV `sentence` rows are coarser. The `by_format` rhythm gap is a unit artefact.
3. **Edition year is confounded with format.** 2024 and 2025 are JSON-only, and `unknown` pools the legacy newspaper files with the written edition (4 archives, 57.2% of sentences). CV 0.71→0.54 and `-다` 0.87→0.90 across 2020→2025 mix a format shift with any time trend.
4. **`-다` share below baseline is never flagged** (dialogue lowers it), so the written stratum's 0.578 does not turn dialogue-heavy prose into a warning; only an above-baseline `-다` wall flags.

## Why a stratum-aware baseline is better than the global average

- A draft sitting on the **written** stratum (CV 1.31, ≤8 0.45, entropy 1.89, `-다` 0.58): on the global baseline `prose_rhythm_delta` returns **FAIL with 5 OVER_CORRECTION flags** (CV HIGH, ≤8 STRONG_HIGH, ≤16 HIGH, entropy STRONG_HIGH); on `--stratum written` it is **PASS, 0 flags**.
- A draft sitting on the **global** average evaluated against `--stratum written` returns FAIL (5 FLATTENING flags + `FLATTENING_DA_SHARE_STRONG_HIGH`).
- `prose_discourse_diagnostics --stratum written` likewise swaps the macro-band shares (S 0.446 · M 0.289 · L 0.265 vs global 0.258 · 0.329 · 0.414); a written-like histogram that global flags `OVER_CORRECTION_BAND_HISTOGRAM_S_STRONG_HIGH` passes under `written`.
- Use the global baseline for general long-form editing; use `--stratum written` for essay/book prose and `--stratum newspaper` for news-style copy. Format/year strata exist for inspection; their confounds make them weaker references.

## Usage

```
python3 tools/nikl_prose_baseline.py --text draft.md --stratum written
python3 tools/prose_discourse_diagnostics.py --text draft.md --stratum newspaper --with-rhythm
python3 tools/nikl_prose_baseline.py --build-strata KSGT_NIKL_GZ_PROSE_SCAN_20261231T063203Z.json --out data/baselines/nikl_gz_prose_strata_20261231.json
```

- Keys: `newspaper`, `written` (by_genre) · `csv`, `json` (by_format) · `2020`–`2025`, `unknown` (by_edition_year); `group:key` (e.g. `by_genre:written`) is accepted. Unknown keys (including `spoken`, because the 14 ZIPs contain no spoken corpus) exit 2 with `NO_STRATUM_MATCH` and the available list — never a silent fallback to the global average.
- Output keeps `baseline_id` `nikl_gz_prose_strata_20261231:by_genre:written`, adds a `stratum` block (`matched`, archives, documents, sentences, sentence_share, source_receipt_sha256) and replaces the baseline note.

## Limits (FACT / INFERENCE / UNVERIFIED)

- FACT: all numbers come from the v3 receipt; the builder guards recompute every sum, entropy and share (0 mismatches).
- FACT: every stratum is **occurrence-level** — CSV+JSON pairs are counted twice (written = 2 archives of one edition: 11,702,468 + 28,591,954 sentences); canonical (de-duplicated) rhythm is `NOT_MEASURED` (only the 9,018,434 canonical document count exists).
- INFERENCE: the genre contrast is a register difference between newspaper and written Korean, not a fiction baseline; there is no spoken stratum and no reader-preference calibration.
- UNVERIFIED: band thresholds are unchanged from Q210 and still review candidates, not verdicts.
