# KSGT G10-P1 — R9.27: Hugging Face Korean Corpus Candidate Admission Gate (Metadata Manifest)

**Research date:** 2026-12-26 KST. **Stage:** G10-P1 OPEN. **Classification:** offline metadata-only admission gate; public Hugging Face API, datasets-server statistics and dataset cards read; no dataset text copied, no provider call, no reader rating.
**Preregistration:** [`R9_27_HF_KOREAN_CORPUS_ADMISSION_PREREG_20261226.md`](R9_27_HF_KOREAN_CORPUS_ADMISSION_PREREG_20261226.md)
**Predecessor:** [R9.16 corpus-provenance gate](R9_16_CORPUS_PROVENANCE_AND_READER_TRAINING_GATE_20261109.md)

## What changed since R9.16

R9.16 installed the per-record provenance gate (`r916_corpus_provenance_v01.cjs`) and listed NIKL and KoSEnd sources as `HOLD; no text ingested`. It had no way to triage public Hugging Face Korean corpora before ingestion. This round adds a metadata-only admission gate for Hugging Face candidates: a pinned 12-candidate manifest, a deterministic allowlist/provenance/access/field-boundary checker, and an adapter that hands an admitted candidate's records to the existing R9.16 provenance gate as `RESEARCH_ONLY`. No text is ingested and no training permission is granted.

## Files added

| File | Role |
|---|---|
| `r927_hf_corpus_admission_v01.cjs` | Admission gate: `evaluateCandidate`, `validateManifest`, `adapterRecord`, `aggregate` (CLI `--manifest --out`). |
| `r927_hf_corpus_admission_v01.test.cjs` | 10 Node tests (synthetic candidates plus the committed manifest). |
| `fixtures/r927_hf_candidate_manifest_v01.json` | 12-candidate metadata manifest: revision pin, license, rows, fields, per-config bytes, probe hashes/lengths/Hangul ratio, authored source kind and terms risk. |
| `fixtures/r927_hf_admission_aggregate_v01.json` | Deterministic aggregate produced from the manifest by the module. |

## Admission rules (FACT, committed and tested)

- License allowlist: `cc0-1.0`, `cc-by-4.0`, `cc-by-3.0`, `cc-by-2.0`, `cc-by-sa-4.0`, `cc-by-sa-3.0`, `mit`, `apache-2.0`. Missing, NC and ND licenses fail.
- FAIL → **REJECT**: license not allowlisted; gated or private; a declared language list without `ko`; revision not a 40-hex pin; no https license-evidence URL; an admitted field inside `aiAnnotatedFields`; `totalRows === 0`.
- WARN → **HOLD**: source kind not in `HUMAN_WRITTEN` / `HUMAN_SUMMARY` / `HUMAN_AUTHORED_PUBLIC_DOMAIN`; terms risk not `NONE` or `ATTRIBUTION_OR_SHAREALIKE`; no language list on the card; `totalRows` missing; per-config bytes above 50 GiB; no admitted fields; datasets-server first-row probe unavailable.
- no FAIL, no WARN → **ADMIT_METHOD_DEV** (method development only: never reader gold, never training permission).
- `adapterRecord(candidate, sample)` produces the R9.16 record (`datasetId`, `workId`, `text`, `genre`, `split`, `permission: RESEARCH_ONLY`, `permissionEvidenceId`) and throws `TRAINING_NOT_ALLOWED_BY_ADMISSION` if a caller passes `train: true`. The existing `r916.checkRecord` returns a hashed row with no raw text (tested).

## Verification results (FACT, 2026-12-26 KST)

Counts: **3 ADMIT_METHOD_DEV, 7 HOLD, 2 REJECT** of 12 candidates. All twelve decisions match the preregistered table (V1–V5 not met; V6–V8 not met).

| Candidate (config) | License | Rows | Config bytes | Source kind / terms risk | Decision | Reasons |
|---|---|---:|---:|---|---|---|
| `bltlab/lr-sum` (`kor`) | CC BY 4.0 | 13,123 | 57.2 MiB | HUMAN_SUMMARY / NONE | **ADMIT_METHOD_DEV** | — |
| `wikimedia/wikipedia` (`20231101.ko`) | CC BY-SA 3.0 | 647,897 | 1.32 GiB | HUMAN_WRITTEN / ATTRIBUTION_OR_SHAREALIKE | **ADMIT_METHOD_DEV** | — |
| `werty1248/Korean-1930-Novel-Scene-Summarize` | MIT | 12,108 | 23.1 MiB | HUMAN_AUTHORED_PUBLIC_DOMAIN / NONE | **ADMIT_METHOD_DEV** | — (admitted fields `id`,`text`; AI-annotated `scenario`,`event`,`people`,`props` excluded) |
| `HPLT/HPLT2.0_cleaned` (`kor_Hang`) | CC0 1.0 | 38,866,835 | 195.3 GiB | HUMAN_WRITTEN / NONE | HOLD | CONFIG_TOO_LARGE |
| `coastral/korean-writing-style-instruct` | Apache-2.0 | 28,978 | 40.6 MiB | SYNTHETIC / NONE | HOLD | SYNTHETIC_OR_MIXED_PROVENANCE, NO_ADMITTED_FIELDS |
| `heegyu/open-korean-instructions` | MIT | 375,159 | 731.3 MiB | MIXED / NONE | HOLD | LANGUAGE_TAG_UNVERIFIED, SYNTHETIC_OR_MIXED_PROVENANCE, NO_ADMITTED_FIELDS |
| `heegyu/korean-petitions` | MIT | 436,660 | 581.0 MiB | HUMAN_WRITTEN / UPSTREAM_LICENSE_UNVERIFIED | HOLD | LANGUAGE_TAG_UNVERIFIED, TERMS_RISK_OPEN, NO_ADMITTED_FIELDS |
| `daekeun-ml/naver-news-summarization-ko` | Apache-2.0 | 27,400 | 78.7 MiB | HUMAN_WRITTEN / UPSTREAM_PRESS_COPYRIGHT | HOLD | TERMS_RISK_OPEN, NO_ADMITTED_FIELDS |
| `lcw99/wikipedia-korean-20240501` | Apache-2.0 | 515,425 | 11.44 GiB | HUMAN_WRITTEN / UPSTREAM_LICENSE_CONFLICT | HOLD | TERMS_RISK_OPEN, NO_ADMITTED_FIELDS |
| `eliceai/korean-webtext-edu` | MIT | unverified | — | HUMAN_WRITTEN / UPSTREAM_LICENSE_MISSING | HOLD | ROWS_UNVERIFIED, TERMS_RISK_OPEN, NO_ADMITTED_FIELDS |
| `seyoungsong/Open-Korean-Historical-Corpus` | CC BY-NC 4.0 | unverified | — | HUMAN_WRITTEN / NONCOMMERCIAL_OR_NODERIV | **REJECT** | LICENSE_NOT_ALLOWLISTED, ROWS_UNVERIFIED, TERMS_RISK_OPEN, NO_ADMITTED_FIELDS |
| `hanjunlee/KoreanPartyPressRelease` | MIT | unverified | — | HUMAN_WRITTEN / GATED_ACCESS | **REJECT** | GATED_OR_PRIVATE, ROWS_UNVERIFIED, TERMS_RISK_OPEN, NO_ADMITTED_FIELDS, PROBE_ROW_UNAVAILABLE |

### Admitted candidates (method-development only)

1. **`bltlab/lr-sum` (`kor`)** — openly-licensed multilingual summarization dataset (LR-Sum, Findings of ACL 2023). Source is public-domain Voice of America newswire; summaries were written by VOA staff. Korean config: 10,499 train / 1,312 validation / 1,312 test, fields `id,url,title,summary,text`, 57.2 MiB parquet. First-row probe: text 3,072 chars, Hangul ratio 0.945; summary 75 chars, 0.700. Revision pin `deb2e73c…`. Fit: Korean newswire summarization pairs with human summaries — directly usable for the R9.24–R9.26 hypothesis/revision line's source–draft material without copyright risk.
2. **`wikimedia/wikipedia` (`20231101.ko`)** — the official Wikimedia dump, 647,897 Korean articles, fields `id,url,title,text`, 1.32 GiB for this config. CC BY-SA 3.0 / GFDL: attribution and share-alike obligations apply. First-row probe: 3,608 chars, Hangul ratio 0.894. Fit: encyclopedic Korean prose for genre/register baselines.
3. **`werty1248/Korean-1930-Novel-Scene-Summarize`** — 12,108 rows from 96 copyright-expired (public-domain) Korean novels; the novel `text` is human-authored. The dataset card states that scene splitting and the `scenario`/`event`/`people`/`props` summaries were generated by Gemini-1.5-Flash (sometimes GPT-4o); admission covers `id` and `text` only, and the AI-annotated fields are excluded. First-row probe: 240 chars, Hangul ratio 0.927. Fit: literary Korean prose, public domain.

### Held and rejected (short reasons)

- **HOLD — licence-conflict/terms**: `daekeun-ml/naver-news-summarization-ko` (Naver News press copyright), `lcw99/wikipedia-korean-20240501` (Apache-2.0 card conflicts with Wikipedia CC BY-SA 3.0; use the official dump), `heegyu/korean-petitions` (GitHub `lovit/petitions_archive` has no license file; the MIT claim is the uploader's only), `eliceai/korean-webtext-edu` (derived from `HAERAE-HUB/KOREAN-WEBTEXT`, which declares no license; rows not served by datasets-server).
- **HOLD — synthetic or mixed**: `coastral/korean-writing-style-instruct` (Glaive-synthesised style conversations), `heegyu/open-korean-instructions` (KoAlpaca GPT outputs, ShareGPT DeepL translations, OIG-ko, Korquad-chat).
- **HOLD — size**: `HPLT/HPLT2.0_cleaned` (`kor_Hang`) is CC0-1.0 and human-written but 38.87M rows / 195.3 GiB with `pii` and `robotstxt` flags; sampling protocol needed first.
- **REJECT**: `seyoungsong/Open-Korean-Historical-Corpus` (CC BY-NC 4.0), `hanjunlee/KoreanPartyPressRelease` (gated; datasets-server HTTP 401).

### Metadata-only evidence

Every candidate record stores a 40-hex revision pin, license, language tags, split counts, field names, per-config bytes, and a one-row probe with only `chars`, `hangulRatio` and a 16-hex SHA-256 prefix. The longest string anywhere in the manifest is 138 characters; no corpus text is stored (tested). The manifest and aggregate are reproducible: `node r927_hf_corpus_admission_v01.cjs --manifest fixtures/r927_hf_candidate_manifest_v01.json --out fixtures/r927_hf_admission_aggregate_v01.json` regenerates the committed aggregate.

## Evidence and limits

- `node --test experiments/g10-p1/*.test.cjs`: **554 of 554 pass** (544 existing + 10 new R9.27).
- `python3 -B -m unittest test_r925_overlap_boundary_audit.py test_r926_precheck_v2_audit.py`: **30 of 30 pass** (unchanged by R9.27).
- `code-rigor v0.2.0` on the new R9.27 files: 0 errors / 0 warnings.
- Licenses are as the uploader declares them on the Hub; the gate checks the declaration and its upstream consistency notes, not legal title. Rows for `eliceai/korean-webtext-edu` and `seyoungsong/Open-Korean-Historical-Corpus` could not be verified because datasets-server returns no dataset info; `hanjunlee/KoreanPartyPressRelease` is gated (HTTP 401).
- No text ingestion, no training permission, no reader gold, no provider call, no prose-quality claim. An `ADMIT_METHOD_DEV` decision only means the candidate may be downloaded in a later authorized round for method development.

## Related open items

- Notion Research Telegram `RT-20261207-009` remains unacknowledged in this round (no Notion write authorization).
