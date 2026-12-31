# 04 — Data confounds, strata and domain guards

## Strata (FACT)

`--stratum global|newspaper|csv|json|2020..2025|unknown|group:<key>`; the default is `written`. The 14-ZIP scan is 84.8% newspaper, so the global average over-corrects written prose: Q245 dogfood moved 5 global OVER_CORRECTION flags to 0 under `written`.
A stratum with no baseline (`spoken`) or an unknown name returns exit 2 and `NO_STRATUM_MATCH`; there is no silent fallback to global.

## Genre ratios, newspaper divided by written (FACT)

CV chars 0.562 · CV eojeol 0.571 · 8-or-fewer 0.503 · 16-or-fewer 0.761 · ending entropy 0.4425 · -다 1.473.
Across 12 synthetic drafts: classification differs 6/12, marginal status 10/12, marginal flag set 12/12. Each genre stratum flags the other genre's control; matched controls pass on their own stratum.

## Format confound, json divided by csv (FACT)

CV chars 0.7763 · CV eojeol 0.7542 · 8-or-fewer 1.4177 · 16-or-fewer 1.942 · ending entropy 0.8635 · -다 1.0793. This is a segmentation artefact: JSON `form` is orthographically split, CSV rows are coarser.
Classification differs 4/12; marginal flag set 12/12; positive-control false-positive rate is 1.0 under csv and 1.0 under json.
**Rule:** format strata are never the gate baseline (`written` and `newspaper` are). Use csv and json only as a sensitivity diagnosis.

## Occurrence versus canonical (FACT)

15,889,340 document occurrences against 9,018,434 canonical (SQLite hash dedupe, accounting only; canonical rhythm NOT_MEASURED). Never quote 265M sentences as de-duplicated. Six NIKL editions appear as both CSV and JSON.

## The known `detectLanguage` defect (FACT, R9.35 section 3)

In `r931` and `r928`, `detectLanguage` returns `mixed` when the minority script is below 20% and the majority language when it is 20% or above: a 90% Hangul / 10% Latin text is `mixed`, a 70/30 text is `ko`. The direction of the rule is inverted. `r931` only reports the value; `r928` runs its Korean axes for `mixed`. A pending ticket owns the fix; this round did not edit those two files.

## Masking and size floors

- Markdown structure lines are masked by default (`--no-markdown-mask` disables it).
- Inline code must be masked before any fragment measure: R9.35 saw file-name dots cut sentences and produce 8 of 8 fragment false positives without it.
- CV axes need at least 5 sentences; 3-paragraph pilot texts saturate the revision-cone measure at the whole document.
- The corpus is formal written Korean (81% -다, 1.4% -요/-죠). Fiction dialogue lowers `da_share` legitimately; low `da_share` is never flagged.

## Domain guard rule (2026-12-31, commit 682962f)

Spoken input is rejected before baseline lookup: a declared `spoken` domain never borrows the written or newspaper baseline. The absent spoken corpus is recorded as a gap, not patched with the nearest stratum.
