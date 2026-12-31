# Unified stratum-aware + discourse audit gate (2026-12-31)

**Status:** offline diagnostic gate; no model call, no reader rating, no quality verdict.
**Tool:** `tools/ksgt_prose_audit.py` · **Fixtures:** `tests/fixtures/prose_audit_strata_counterexamples_20261231.json` · **Tests:** `tests/test_ksgt_prose_audit.py`
**Built on:** `tools/nikl_prose_baseline.py`, `tools/prose_discourse_diagnostics.py`, `data/baselines/nikl_gz_prose_strata_20261231.json`.

## Question and design

Can a gate that keeps the six **marginal** axes and the order-sensitive **discourse** layer separate catch an AI-polished Korean essay that passes the `written` stratum marginal bands — without over-correcting a human-style diverse written control?

- `marginal` = `prose_rhythm_delta` (CV chars/eojeol, ≤8/≤16 share, ending entropy, -다 share) against ONE baseline (global or a stratum).
- `discourse` = `discourse_diagnostics` (S/M/L histogram, S/M/L transition z, -다 run and 10-sentence window entropy).
- Review cells: `PASS_BOTH` / `MARGINAL_ONLY` / `DISCOURSE_ONLY` / `BOTH_FLAGGED` (+ `NOT_APPLICABLE`). Combined status: any FAIL → FAIL, any WARN → WARN. **No composite score** (R9.28): the document carries `no_composite_score: true` and no `score` key.
- Default stratum is `written`: the 14-ZIP scan is 84.8% newspaper and the global average over-corrects written prose (Q245 dogfood: 5 global OVER_CORRECTION flags → 0 under `written`). Other views: `--stratum global|newspaper|csv|json|2020..2025|unknown`; `--sensitivity` runs global + all 11 strata.

## Written-stratum fixtures — one inventory, four orders

Fixtures 1–4 are the **same 26 synthetic sentences** in four orders, so their six marginal axes are identical (CV eojeol 1.13, ≤8 0.423, ≤16 0.769, ending entropy 1.99 bits, -다 0.50) — only sentence order separates PASS from FAIL.

| fixture | order | marginal (written) | discourse (written) | classification |
|---|---|---|---|---|
| `written_diverse_human_control` | interleaved control | PASS (0 flags) | PASS (z +0.08, window min 1.16) | **PASS_BOTH** |
| `written_polished_ending_wall` | 10 -다 sentences consecutive | PASS | FAIL: `FLATTENING_ENDING_WALL_WINDOW_STRONG_LOW`, window min 0.0 bits, -다 run 12, z +0.08 | **DISCOURSE_ONLY** |
| `written_polished_block_sorted` | sorted S→M→L | PASS | FAIL: `FLATTENING_BAND_TRANSITION_CLUSTERED`, z +5.81 | **DISCOURSE_ONLY** |
| `written_polished_alternating` | alternating bands | PASS | FAIL: `OVER_CORRECTION_BAND_TRANSITION_ALTERNATING`, z −3.19 | **DISCOURSE_ONLY** |

- The three counterexamples isolate the discourse layer: zero marginal flags, STRONG order flag. The ending wall's transition z is deliberately unflagged (0.08), so the window check is what catches it.
- `newspaper_style_control` (25 sentences, CV eojeol 0.71, -다 0.84): **PASS_BOTH** under `newspaper`, `BOTH_FLAGGED` under `written` — the genre boundary is real in both directions.
- `spoken_dialogue_gap_control` (short dialogue): flagged under **every** stratum (e.g. `written`: `OVER_CORRECTION_LE8_SHARE_STRONG_HIGH`) because the 14 ZIPs hold no spoken corpus. Recorded as a known gap, not a counterexample.

## Truth table — 12 fixtures × 5 baselines (marginal/discourse + cell)

`natural_mixed`, `block_sorted_clone`, `marginal_matched_metronome`, `da_wall_block`, `flat_ai_like`, `overcorrected_staccato` are the Q237 fixtures (global-matched); the rest are new above. P/W/F = PASS/WARN/FAIL; cell = PASS_BOTH / MARGINAL_ONLY / DISCOURSE_ONLY / BOTH_FLAGGED.

| fixture | global | **written** (default) | newspaper | csv | json |
|---|---|---|---|---|---|
| `natural_mixed` | P/P PASS | F/W BOTH | W/P MARG | F/W BOTH | P/W DISC |
| `block_sorted_clone` | P/F DISC | F/F BOTH | W/F BOTH | F/F BOTH | P/F DISC |
| `marginal_matched_metronome` | P/F DISC | F/F BOTH | W/F BOTH | F/F BOTH | P/F DISC |
| `da_wall_block` | P/F DISC | F/F BOTH | W/F BOTH | F/F BOTH | P/F DISC |
| `flat_ai_like` | F/F BOTH | F/F BOTH | F/F BOTH | F/F BOTH | F/F BOTH |
| `overcorrected_staccato` | F/F BOTH | W/F BOTH | F/F BOTH | F/F BOTH | F/F BOTH |
| `written_diverse_human_control` | F/F BOTH | **P/P PASS** | F/F BOTH | F/F BOTH | F/W BOTH |
| `written_polished_ending_wall` | F/F BOTH | **P/F DISC** | F/F BOTH | F/F BOTH | F/F BOTH |
| `written_polished_block_sorted` | F/F BOTH | **P/F DISC** | F/F BOTH | F/F BOTH | F/F BOTH |
| `written_polished_alternating` | F/F BOTH | **P/F DISC** | F/F BOTH | F/F BOTH | F/F BOTH |
| `newspaper_style_control` | W/P MARG | F/F BOTH | **P/P PASS** | W/W BOTH | W/W BOTH |
| `spoken_dialogue_gap_control` | F/F BOTH | F/F BOTH | F/F BOTH | F/F BOTH | F/F BOTH |

- Reading: the written-like control is a **false positive under global** (5 marginal OVER_CORRECTION flags) and clean under `written`; the three order-only counterexamples are `DISCOURSE_ONLY` exactly where the default stratum applies; the Q237 global counterexamples fail under `written` (they were written in newspaper-like register — stratum mismatch, not a refutation of Q237).

## Genres vs formats — sensitivity and CSV/JSON confounding

Suite summary over the 12 drafts (`audit.confound_summary`, positive controls = the two genre-matched controls; synthetic counts, not population rates).

- **Genre (written vs newspaper):** baseline axis ratios newspaper/written = CV chars 0.562, CV eojeol 0.571, ≤8 0.503, ≤16 0.761, ending entropy 0.4425, -다 1.473. Across the suite: classification differs on **6/12**, marginal status on **10/12**, marginal flag set on **12/12**. Each genre stratum flags the other genre's control (written flags `newspaper_style_control`; newspaper flags `written_diverse_human_control`), pooled positive FP 0.5; the matched control passes on its own stratum (0/1 each).
- **Format (csv vs json):** baseline axis ratios json/csv = CV chars 0.7763, CV eojeol 0.7542, ≤8 1.4177, ≤16 **1.942**, ending entropy 0.8635, -다 1.0793 (a segmentation-unit artefact: JSON `form` is orthographically split, CSV rows are coarser).
  - A **different classification** on **4/12** drafts (`natural_mixed`, `block_sorted_clone`, `marginal_matched_metronome`, `da_wall_block`: CSV BOTH_FLAGGED → JSON DISCOURSE_ONLY); marginal status differs 4/12; discourse status differs 1/12 (written control: csv FAIL vs json WARN); marginal flag **set** differs on **12/12**.
  - Positive-control false-positive rate is **1.0 under csv and 1.0 under json** (both controls flagged by both format strata): using the other format does **not** rescue the genre-mismatch false positives, while it rewrites every draft's flag list and flips a third of the verdicts. Format strata must not be used as the gate's baseline (`written`/`newspaper` are); they quantify how far segmentation alone can move a verdict.
  - Per-stratum flagged (WARN or FAIL) count of 12: global 11, written 11, newspaper 11, csv 12, json 12, edition-year 11–12.

## Usage

```
python3 tools/ksgt_prose_audit.py --text draft.md                        # default: --stratum written
python3 tools/ksgt_prose_audit.py --text draft.md --stratum global
python3 tools/ksgt_prose_audit.py --text draft.md --sensitivity          # global + 11 strata + format/genre blocks
python3 -m unittest tests.test_ksgt_prose_audit
```

- Unknown strata (including `spoken`) exit 2 with `NO_STRATUM_MATCH`; no silent fallback. `--out PATH` writes the JSON.

## Limits (FACT / INFERENCE / UNVERIFIED)

- FACT: all baseline numbers come from the committed 2026-12-31 stratum artifact (occurrence-level); fixture measurements recompute from the fixture texts (26/25 sentences, synthetic).
- FACT: the 12-draft suite is tiny and written for these tests; positive-FP rates (0.5/1.0) describe the mechanism, not human prose at large.
- INFERENCE: `DISCOURSE_ONLY` is the honest signature of order-level flattening that marginal strata cannot see; `MARGINAL_ONLY` is register/stratum mismatch.
- UNVERIFIED: thresholds (ratio bands, z ±2/±3, window 0.50/0.25 bits) are pre-registered review candidates with zero reader calibration; transition/window checks have no NIKL baseline (self-null only); canonical de-duplicated rhythm is `NOT_MEASURED`.
- **Remaining gap:** no spoken/dialogue stratum exists — the dialogue control fails every stratum.
