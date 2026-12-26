# KSGT G10-P1 — R9.27 Preregistration: Hugging Face Korean Corpus Candidate Admission Gate (Metadata Manifest)

**Written:** 2026-12-26 KST, before the candidate gate module and the manifest aggregate are written into this repository. **Stage:** G10-P1 OPEN.
**Classification:** offline metadata-only admission gate on public Hugging Face dataset cards and datasets-server statistics; no dataset text is copied into the repository and no provider call is made.
**Mechanism files to be built:** `experiments/g10-p1/r927_hf_corpus_admission_v01.cjs`, `experiments/g10-p1/r927_hf_corpus_admission_v01.test.cjs`, `experiments/g10-p1/fixtures/r927_hf_candidate_manifest_v01.json`, `experiments/g10-p1/fixtures/r927_hf_admission_aggregate_v01.json`.
**Predecessor:** [R9.16 corpus-provenance gate](R9_16_CORPUS_PROVENANCE_AND_READER_TRAINING_GATE_20261109.md), [R9.25 report](R9_25_OVERLAP_PRECHECK_BOUNDARY_VERIFICATION_20261226.md)

## Starting point (FACT)

- R9.16 installed `r916_corpus_provenance_v01.cjs` for per-record provenance: hashed text identity, split cohesion, research/training permission assertions and rater receipts. It requires a verified source before any external Korean corpus may be used, and it states that the code does not verify legal license documents.
- R9.16 listed NIKL and KoSEnd sources as `HOLD; no text ingested`. No public Hugging Face candidate manifest or deterministic admission gate exists in the repository.
- The task for this round asks which public Korean datasets with a clear permissive license can be used for the KSGT method-development line (Korean prose, style, genre and summarization material) and to record the verification in a small metadata-only artifact. Large-scale ingestion is out of scope.

## Question

Can a deterministic, metadata-only gate decide, from a pinned Hugging Face manifest, which public Korean corpus candidates are admitted to KSGT method development, which are held, and which are rejected, without reading or storing corpus text?

## Manifest schema (`ksgt.r927.hf-corpus-candidate-manifest.v1`)

Each candidate record carries: `id`, `revision` (40-hex commit pin), `lastModified`, `downloads`, `likes`, `gated`, `private`, `license`, `languages`, `licenseEvidenceUrl`, `config`, `fields`, `splits`, `totalRows`, `configBytes`, `probeRow` (availability plus per-field character count, Hangul ratio and a 16-hex SHA-256 prefix only), and the authored judgement fields `sourceKind`, `termsRisk`, `fit`, `admittedFields`, `excludedFields`, optional `aiAnnotatedFields`, `note`, `checkedAt`. The manifest is assembled from the public Hugging Face API, the datasets-server `info`/`size`/`first-rows` endpoints and the dataset card; no dataset file is downloaded.

## Admission rules (preregistered)

Allowlisted licenses: `cc0-1.0`, `cc-by-4.0`, `cc-by-3.0`, `cc-by-2.0`, `cc-by-sa-4.0`, `cc-by-sa-3.0`, `mit`, `apache-2.0`. Any other or missing license fails.

Allowed source kinds for admission: `HUMAN_WRITTEN`, `HUMAN_SUMMARY`, `HUMAN_AUTHORED_PUBLIC_DOMAIN`. Allowed terms risks for admission: `NONE`, `ATTRIBUTION_OR_SHAREALIKE` (with an obligation note).

**FAIL (decision REJECT):**
- `LICENSE_NOT_ALLOWLISTED` — license missing or outside the allowlist (includes NC and ND);
- `GATED_OR_PRIVATE` — `gated` or `private` is true;
- `NO_KOREAN_LANGUAGE_TAG` — a language list is present and does not contain `ko`;
- `NO_REVISION_PIN` — `revision` is not a 40-hex commit;
- `NO_LICENSE_EVIDENCE_URL` — no https evidence URL;
- `AI_ANNOTATED_FIELD_ADMITTED` — `admittedFields` intersects `aiAnnotatedFields`;
- `ZERO_ROWS` — `totalRows` is exactly 0.

**WARN (decision HOLD when no FAIL):**
- `SYNTHETIC_OR_MIXED_PROVENANCE` — sourceKind is not an allowed kind (synthetic, mixed, translated);
- `TERMS_RISK_OPEN` — termsRisk is not allowed;
- `LANGUAGE_TAG_UNVERIFIED` — the card declares no language list (probe row only);
- `ROWS_UNVERIFIED` — `totalRows` is missing;
- `CONFIG_TOO_LARGE` — `configBytes` above 50 GiB (needs sampling before use);
- `NO_ADMITTED_FIELDS` — `admittedFields` is empty;
- `PROBE_ROW_UNAVAILABLE` — datasets-server returned no first row.

**Decision:** REJECT if any FAIL; else HOLD if any WARN; else `ADMIT_METHOD_DEV` (method development only — never reader gold, never training permission).

The module also exports `adapterRecord(candidate, sample)`, which builds the R9.16 record shape (`datasetId`, `workId`, `text`, `genre`, `split`, `permission: RESEARCH_ONLY`, `permissionEvidenceId`) so that admitted candidates feed the existing `r916.checkRecord` without new provenance machinery. The adapter never sets `TRAINING_ALLOWED`.

## Candidates verified (12) and preregistered expected decisions

| # | Candidate (config) | License | Rows | Expected decision | Main reason |
|---|---|---|---:|---|---|
| 1 | `bltlab/lr-sum` (`kor`) | CC BY 4.0 | 13,123 | **ADMIT_METHOD_DEV** | human VOA summaries over public-domain newswire |
| 2 | `wikimedia/wikipedia` (`20231101.ko`) | CC BY-SA 3.0 | 647,897 | **ADMIT_METHOD_DEV** | official dump; attribution and share-alike noted |
| 3 | `werty1248/Korean-1930-Novel-Scene-Summarize` | MIT | 12,108 | **ADMIT_METHOD_DEV** | public-domain novel text; AI scene/summary fields excluded |
| 4 | `HPLT/HPLT2.0_cleaned` (`kor_Hang`) | CC0 1.0 | 38,866,835 | HOLD | `CONFIG_TOO_LARGE` (about 210 GB) |
| 5 | `coastral/korean-writing-style-instruct` | Apache-2.0 | 28,978 | HOLD | synthetic (Glaive); no admitted fields |
| 6 | `heegyu/open-korean-instructions` | MIT | 375,159 | HOLD | mixed synthetic/translated; no admitted fields |
| 7 | `heegyu/korean-petitions` | MIT | 436,660 | HOLD | upstream archive has no license; no admitted fields |
| 8 | `daekeun-ml/naver-news-summarization-ko` | Apache-2.0 | 27,400 | HOLD | upstream press copyright; no admitted fields |
| 9 | `lcw99/wikipedia-korean-20240501` | Apache-2.0 | 515,425 | HOLD | license conflict with Wikipedia CC BY-SA; no admitted fields |
| 10 | `eliceai/korean-webtext-edu` | MIT | unverified | HOLD | upstream has no license; rows unverified; no admitted fields |
| 11 | `seyoungsong/Open-Korean-Historical-Corpus` | CC BY-NC 4.0 | unverified | **REJECT** | non-commercial license |
| 12 | `hanjunlee/KoreanPartyPressRelease` | MIT | unverified | **REJECT** | gated (HTTP 401 on datasets-server) |

## Refutation conditions

- **V1** The committed aggregate's decision for any candidate differs from the table above → rule or manifest false.
- **V2** Any candidate with a missing or non-allowlisted license (including NC/ND) is not REJECT → allowlist false.
- **V3** Any gated or private candidate is not REJECT → access rule false.
- **V4** A candidate whose `admittedFields` intersects `aiAnnotatedFields` (e.g. the novel dataset admits `scenario`) is not REJECT → field rule false.
- **V5** A candidate with an unallowed source kind or terms risk is ADMIT → hold rule false.
- **V6** `adapterRecord` emits `TRAINING_ALLOWED` or a record `r916.checkRecord` rejects, or the manifest contains any corpus text longer than the probe hashes → scope or adapter failure.
- **V7** The manifest stores raw dataset text instead of hashes, lengths and a Hangul ratio → privacy scope failure.
- **V8** The aggregate cannot be reproduced from the committed manifest by the committed module → reproducibility failure.

## Scope of this committed step

Metadata-only candidate admission. No text ingestion, no training permission, no reader evaluation gold, no model call, no claim about Korean prose quality. A decision of `ADMIT_METHOD_DEV` means the candidate may be downloaded in a later authorized round for method development only; it is not an admission of the data into any evaluation or training split.
