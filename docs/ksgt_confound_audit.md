# Prose audit: run, confounding and domain boundary (2026-12-31)

**Offline protocol:** no provider calls, no raw corpus access, no new reader rating.
Base: `81ea7df0`. Use the two committed baseline summaries and existing fixtures;
the confound calculation uses only the strata artifact (no archive receipt).

## Questions and pre-test falsifiers

1. Does an order-sensitive document axis detect concentrated DA runs across blank
   lines, without treating short DA runs or deliberate stylistic variation as
   a defect? Define maximal positive DA runs across the whole document, nearest-rank
   p95 of run lengths, DA→DA pairs / all adjacent sentence pairs, and count
   DA→DA pairs across paragraph boundaries. No calibrated run thresholds exist:
   report these separately, retain existing window/transition flags and 2×2 cells.
   Falsifiers: reset on paragraph breaks, incorrect empty/tail handling, change
   in an existing fixture's six axes or review cell, or a new low-run penalty.
2. Can three one-way stratifications separate genre, format and year effects?
   Report exact observed margins/count identities; any conditional statistic
   not determined by them is `UNIDENTIFIABLE_FROM_AGGREGATES`.
   No imputation, no causal attribution or weighted quality score.
3. Can a caller declaring spoken/dialogue bypass the written-baseline hold by
   selecting any alternative baseline or sensitivity mode? Any such successful
   baseline comparison is a falsifier. Preserve legacy prose use; a caller must
   declare the input domain (surface quote marks do not establish it).

## Aggregate-only result (FACT, 0 model calls)

Source: `data/baselines/nikl_gz_prose_strata_20261231.json`, strata and their caveats.
N = 265,083,122 sentence occurrences; paired CSV/JSON editions counted twice.
Canonical sentence metrics are NOT_MEASURED. Shares below use integer bucket counts
where available; CV and entropy use stored rounded axes, not means of stratum CVs.

| Marginal group | Sentences | ≤16 count | ≤16 share | CV chars | DA share |
|---|---:|---:|---:|---:|---:|
| written | 40,294,422 | 29,630,652 | .73535 | 1.3084 | .57819 |
| newspaper | 224,788,700 | 125,838,322 | .55981 | .7356 | .85175 |
| csv | 79,738,268 | 28,195,485 | .35360 | .7774 | .76762 |
| json | 185,344,854 | 127,273,489 | .68668 | .6035 | .82846 |
| 2020 | 14,364,264 | 7,584,249 | .52799 | .7143 | .87089 |
| 2021 | 21,185,032 | 10,588,702 | .49982 | .6992 | .89577 |
| 2022 | 22,362,880 | 11,082,963 | .49560 | .6333 | .89430 |
| 2023 | 23,858,556 | 11,866,175 | .49736 | .6439 | .90064 |
| 2024 | 17,743,090 | 11,475,906 | .64678 | .5477 | .90325 |
| 2025 | 13,819,560 | 8,536,557 | .61772 | .5398 | .90331 |
| unknown | 151,749,740 | 94,334,422 | .62164 | .9335 | .74647 |

| Observed ratio, not isolated effect | CV chars | CV eojeol | ≤8 | ≤16 | entropy | DA |
|---|---:|---:|---:|---:|---:|---:|
| written/newspaper | 1.7787 | 1.7501 | 1.9882 | 1.3136 | 2.2598 | .6788 |
| json/csv | .7763 | .7542 | 1.4177 | **1.9420** | .8635 | 1.0793 |
| 2025/2020 | .7557 | .7514 | 1.0434 | 1.1699 | .7955 | 1.0372 |

Written is 15.201% of sentences (newspaper 84.799%); JSON 69.920%.
The respective ≤16 marginal differences are +17.5547, +33.3084 and +8.9721
percentage points. These are overlapping contrasts, NOT additive contributions.
The earlier 12-draft fixture result (12/12 marginal flag sets changed, 4/12
classification changes, see `docs/prose-audit-gate-20261231.md`) is a sensitivity
result, not an estimate of causal format effects or a population error rate.

### What is identifiable in genre × format?

Let U = `UNIDENTIFIABLE_FROM_AGGREGATES`. Archive counts follow the artifact's
one written CSV/JSON pair, six CSV and eight JSON archives in total.
The caveat gives two written occurrence counts without explicit per-format labels.
They are therefore kept as an unordered pair, not fitted or guessed.

| Cell | Archives | Possible sentence counts from caveat + margins (not estimates) | ≤16 / entropy / DA / exact CV |
|---|---:|---|---|
| written × CSV | 1 | 11,702,468 OR 28,591,954 | U |
| written × JSON | 1 | 28,591,954 OR 11,702,468 (complement) | U |
| newspaper × CSV | 5 | 68,035,800 OR 51,146,314 (same ordering) | U |
| newspaper × JSON | 7 | 156,752,900 OR 173,642,386 (same ordering) | U |

The artifact caveat does record within-format CV contrasts (written CSV 1.2122
vs newspaper archive range 0.60–0.73; written JSON .7779 vs .53–.59).
This shows a descriptive separation within formats, but the newspaper ranges
are not the pooled cell CV; exact axis vectors and adjusted effects remain U.
Even if the written pair's count labels were supplied, set x = written-CSV
≤16 count. Written-JSON = 29,630,652 − x, newspaper-CSV = 28,195,485 − x,
newspaper-JSON = 97,642,837 + x. Margins provide no unique x. CV and entropy
are nonlinear and cannot be obtained by subtracting or averaging marginal axes.

### Year confounding: identifiable structural support, not effects

- Written is in unknown year; unknown-year newspaper = 111,455,318 sentences,
  64,703,770 ≤16 (58.0536%); 26.5532% of unknown-year sentences are written.
- 2024 and 2025 are newspaper × JSON only: 31,562,650 sentences, 20,012,463
  ≤16 (63.4055%); 17.0291% of the JSON margin. CSV cells there are structural
  zero, so within-year format comparison is impossible. 2020–2023 have both
  formats but their joint pooled metrics are U. Unknown is not a date.
- The caveat's matched-edition 2020 contrast (CSV .34032 vs JSON .63946 ≤16,
  9.23 vs 15.53 sent/doc) suggests a segmentation mechanism; it is not a
  causal estimate or verified matched-document experiment.
- Genre, format and year *adjusted or causal effects*: U. Even a full joint
  descriptive scan cannot resolve corpus selection or canonical duplication.

Next server scan contract: `data/baselines/nikl_genre_format_year_scan_spec_v1.json`.

## Spoken/dialogue admission and guard (HOLD)

Candidate: NIKL 모두의 말뭉치 [일상 대화 말뭉치 2024 / 음성 말뭉치 2024](https://kli.korean.go.kr/main/requestMain.do?lang=ko),
v1.0 (catalogue checked 2026-12-31). Public catalogue and an application
route do not mean unrestricted/open-license data. The official
[FAQ](https://kli.korean.go.kr/corpus/boards/faqList.do) restricts use to the
approved purpose and period and prohibits third-party transfer or licensing.
Exact edition-specific agreement, authorized account/scope and redistribution
permission must be checked before acquisition; no raw data, training, publication
or external-provider transfer authorized here. No download performed.

Admit `spoken` (verbatim/normalized speech transcripts, separate views),
`dialogue` (conversational turns; separate spoken from scripted/fictional and
typed chat), with distinct source, medium, task/topic, speaker count, interaction
and edition tags. Keep speaker/session grouped for sampling; do not pool audio,
orthographic sentence units, turn units and utterance units. Do not infer a
sentence boundary from a pause or speaker switch. Store only rights-cleared
aggregate counts/moments/ending histograms and provenance; assess coverage,
duplicate/session leakage and privacy before any comparison. A quoted sentence
inside written prose is not sufficient to classify the entire draft as dialogue.

Until an appropriate baseline is explicitly admitted:
- All three comparison CLIs accept `--input-domain written|newspaper|spoken|dialogue`.
- Declared `spoken` or `dialogue`, or a spoken/dialogue stratum request, rejects
  comparison with `OUT_OF_DOMAIN_SPOKEN_BASELINE_MISSING` (exit 2, no output
  written). This also blocks unified sensitivity, global and format/year fallback.
- Python unified API and low-level comparison APIs accept `input_domain=`;
  a spoken/dialogue request raises ValueError before producing measurements
  against a baseline. Standalone measurement without comparison remains possible.
- Legacy undeclared prose inputs remain compatible; unified output records
  `UNDECLARED_NOT_INFERRED`. Its verdict is provisional if the domain is unknown.
  Integrators MUST declare known spoken/dialogue input. No automatic domain
  classifier is claimed, so mislabeled or undeclared speech is not detectable.
- Do not substitute the written or newspaper rhythm or turn absence of a
  domain baseline into OVER_CORRECTION/FLATTENING. No new scalar score.

## Run regression scope

The old 12 fixtures are synthetic (including the human-style controls), not
independent human ratings. A short human-authored public-domain excerpt from
Hyun Jin-geon, [동정 (1926), Wikisource revision 123486](https://ko.wikisource.org/w/index.php?title=동정_(현진건)&oldid=123486),
checks boundary continuity without a run-only verdict. The excerpt is not a
population baseline. A newly authored aesthetic-overcorrection adversary has
zero DA runs yet still trips existing high-short-share review; minimizing the
run axes cannot purchase a PASS.
