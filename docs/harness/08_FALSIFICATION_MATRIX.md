# 08 — Falsification matrix (F)

Failure mode → falsifier → instrument → verdict when the falsifier holds. Thresholds are the pre-registered ones in R9.35 unless a round states its own.

| id | failure mode | falsifier condition | instrument | verdict |
|---|---|---|---|---|
| F-01 | detector is silent at this sample | flagged share = 0 | per-document warnings | `REJECTED_SILENT` |
| F-02 | detector saturates | flagged share >= 0.90 | per-document warnings | `REJECTED_SATURATED` |
| F-03 | length is the real driver | Pearson abs(r) of warnings vs sentences > 0.90 | per-document counts | rejected (re-measures length) |
| F-04 | duplicate of the short baseline rule | every flagged document is also caught by the short rule | side-by-side count | rejected (adds no document) |
| F-05 | invalid labels | manual precision < 0.60 | audit sample, fixed seed | `INVALID` |
| F-06 | no eligible text | eligible documents = 0 | sample rule | `NO_ELIGIBLE_DOCS` |
| F-07 | order blindness | marginal axes identical across re-orderings | written-stratum panel: four orders | look at the discourse layer |
| F-08 | over-correction | genre-matched human control flagged under its own stratum | control fixture | band error to fix |
| F-09 | stratum mismatch | control from another genre flagged | cross-genre control | not a refutation of the detector |
| F-10 | domain leak | `spoken` text scored against written or newspaper | domain guard | block before baseline lookup |
| F-11 | format artefact | verdict flips between csv and json | sensitivity sweep | segmentation artefact, not signal |
| F-12 | language detection | `mixed` for a mostly-Hangul text | `detectLanguage` | language claim void until fixed |
| F-13 | synthetic rows steer the verdict | any synthetic row counted as evidence | provenance flag | excluded from verdict |
| F-14 | composite score appears | any output object has a `score` key | output audit | reject the object |

## How to add a falsifier

One row per failure mode, an id in `docs/harness/spec/ksgt_harness_falsifiers.v1.json`, and the module line this table lives on. If a new falsifier is just an old one in other words, extend the old row.
