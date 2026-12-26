# KSGT G10-P1 — R9.26 Preregistration: Candidate Precheck v2 (Cited-Quote Overlap, Source-Linked Kind Scope, Length Floor)

**Written:** 2026-12-26 KST, before any measurement script under this substage. **Stage:** G10-P1 OPEN.
**Classification:** offline candidate mechanism and verification on the three exposed author-written development sources; no provider call, no reader rating, no semantic gold.
**Mechanism files to be built:** `experiments/g10-p1/r926_precheck_v2_candidate.cjs`, `experiments/g10-p1/r926_precheck_v2_candidate.test.cjs`, `experiments/g10-p1/r926_precheck_v2_audit.py`, `experiments/g10-p1/test_r926_precheck_v2_audit.py`, `experiments/g10-p1/r926_precheck_crosscheck.test.cjs`, `experiments/g10-p1/fixtures/r926_precheck_v2_aggregate_v01.json`.
**Predecessor:** [R9.25 verification](R9_25_OVERLAP_PRECHECK_BOUNDARY_VERIFICATION_20261226.md)

## Starting point (FACT, from R9.25)

- The frozen `r924_issue_hypothesis_v01.cjs` gate withholds an unconfirmed `UNSUPPORTED_ADDITION` hypothesis when the draft span and the **whole source packet** share at least 2 character-bigram types and `ratio = shared / spanBigrams` is at least 0.40.
- R9.25 measured that rule: the effective required ratio is a non-monotonic staircase (first withholdable span length 3, 11 drops over lengths 3–20); every distinct source substring of length 3–5 is withheld (100%) and none of length 1–2; the same rain span is accepted when relabelled `WRONG_QUALIFIER` (P9); adding one character to a span can flip withheld to accepted (P10/P11).
- R9.25 stated that a mechanism change (for example comparing against the cited sourceRef quote or a length-aware threshold) needs its own preregistered round. That round is this one. The frozen R9.24 gate and runner are not modified; the candidate lives in a separate module and is not wired into the runner.

## Question

If the precheck compares a draft span only with the source quote the hypothesis itself cites, applies to every source-linked kind rather than only `UNSUPPORTED_ADDITION`, and requires a minimum bigram count on both sides, which of the R9.25 probe panel and the exhaustive source substrings does it select, and which R9.25 defects does it remove or keep?

## Candidate rule v2 (deterministic, offline)

For a hypothesis whose `kind` is in `SOURCE_REQUIRED_KINDS = {UNSUPPORTED_ADDITION, MISSING_CONDITION, WRONG_QUALIFIER}` and whose `authorConfirmed` is not true:

1. Validate `sourceRef` against the task exactly as R9.24 does (`type` FACT or UNCERTAINTY, `index` in range, `quote` a verbatim substring of that line). An invalid sourceRef is a rejection code, not a hold.
2. `A = bigramSet(draftSpan)` and `B = bigramSet(sourceRef.quote)` using the R9.24 normalization (NFC; strip whitespace, punctuation and symbols; character-bigram types).
3. `shared = |A ∩ B|`, `minBigrams = min(|A|, |B|)`, `coefficient = round(shared / minBigrams, 3)`, `ratio = round(shared / |A|, 3)`.
4. **WITHHELD** (`SOURCE_QUOTE_LEXICAL_ECHO_REVIEW_REQUIRED`) iff `minBigrams >= 4` and `shared >= 2` and `coefficient >= 0.50`.

Other kinds and confirmed hypotheses are not overlap-checked. A withheld item is held only for author review; it is never marked as supported, and nothing in v2 judges meaning or prose quality.

## Method

1. Implement the candidate in `r926_precheck_v2_candidate.cjs` (reusing `normalize`, `bigramSet`, `KINDS` and `validateSourceRef` from the frozen R9.24 module) with unit tests.
2. Mirror the candidate in `r926_precheck_v2_audit.py` (reusing the R9.25 Python mirror for normalization, bigrams and the v1 boundary table) and record in one deterministic aggregate:
   - the **v2 boundary table** for normalized span length L = 1..20 against a reference quote of 20 bigram types or more: `minShared(L)`, effective coefficient `minShared / min(L − 1, 20)`, `possible`, and every length at which the effective coefficient falls as the span grows; the v1 table from R9.25 is carried beside it for comparison.
   - a **probe panel of 15 authored probes** (the 11 R9.25 probes unchanged plus P12–P15), each scored under v1 (R9.24 rule) and v2, with the Python expected outcome for both:
     - `P1`–`P11`: the exact R9.25 probe definitions.
     - `P12_RAIN_RELABELED_CITED`: same span `비가 내리는 오후`, `WRONG_QUALIFIER`/`QUALIFY`, sourceRef `FACT` #1 quote `비가 오는 오후`.
     - `P13_RAIN_MISSING_CONDITION_CITED`: same span, `MISSING_CONDITION`/`ADD_CONDITION`, sourceRef `FACT` #1 quote `비가 오는 오후`.
     - `P14_WATER_CLAIM_CITED`: `DEV_WATER_01`, span `수온이 상승했다`, `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #6 quote `수온은 측정하지 않았다` (same as P8; a named repeat witness for the invented-claim row).
     - `P15_RAIN_UNSUPPORTED_OTHER_QUOTE`: span `비가 내리는 오후`, `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #1 quote `도서관 게시판`.
   - **exhaustive substring coverage** of the three dev packets for lengths 1–5 under v2 in two reference conditions: (a) cited quote = the whole source packet (comparable with R9.25's coverage), and (b) cited quote = the first single source line (fact or uncertainty) that contains the substring (only substrings fully inside one line).
3. A Node cross-check test runs the actual frozen `r924` gate on all 15 probes and the candidate `v2Decision` on all 15 probes, and compares each outcome and count with the committed Python aggregate.
4. Only spans already public in the R9.24/R9.25 reports, the committed development cohort, or authored here are read or written. No private draft, model output, reader text or external data is read.

## Preregistered predictions (to be checked against the committed aggregate)

- **E1** The v2 boundary table has first withholdable length 5; length 1–4 is never withholdable.
- **E2** For lengths 5–20 the v2 effective coefficient stays within [0.500, 0.600] and falls at 7 of the 15 steps (R9.25 v1: 11 drops over lengths 3–20, band [0.400, 1.000]).
- **E3** Probe outcomes under v2: WITHHELD for P1, P7, P12, P13; ACCEPTED for P2, P3, P4, P5, P6, P8, P9, P10, P11, P14, P15. Compared with v1 this newly accepts P5, P6 and P10.
- **E4** The label bypass closes for the same cited quote: P12 and P13 are WITHHELD although their kinds are `WRONG_QUALIFIER` and `MISSING_CONDITION`; v1 accepts both.
- **E5** The decision follows the cited quote, not the span alone: the same span `비가 내리는 오후` is WITHHELD while it cites `비가 오는 오후` (P1, P12, P13) and ACCEPTED while it cites `도서관 게시판` (P15, shared 0).
- **E6** The invented-claim row stays accepted: `수온이 상승했다` (P8, P14) shares 1 of its 6 bigrams with the cited quote (`coefficient` 0.167).
- **E7** Exhaustive coverage under v2: reference (a) quote = whole packet gives 0% withheld at lengths 1–4 and 100% at length 5; reference (b) quote = containing line gives 0% at lengths 1–4.

## Refutation conditions

- **V1** A probe's v2 outcome or overlap counts in the committed aggregate disagree with the actual candidate module or with the frozen R9.24 gate for the v1 column → mirror or implementation false.
- **V2** The v2 boundary table first withholdable length is not 5, or a span of length ≤ 4 is withholdable → E1 false.
- **V3** The v2 effective coefficient band or drop count differs from E2 → E2 false.
- **V4** Any probe outcome differs from E3, or a v2 decision applies to a hypothesis of a kind outside `SOURCE_REQUIRED_KINDS` or to an `authorConfirmed` hypothesis → E3/scope false.
- **V5** P12 or P13 is accepted under v2 → E4 false (the label bypass is not closed for the cited quote).
- **V6** P15 is withheld, or P8/P14 is withheld → E5 or E6 false.
- **V7** Coverage at lengths 1–4 is non-zero in either reference condition, or the length-5 quote-packet coverage is not 100% → E7 false.
- **V8** Any private prose, provider output or reader text appears in the committed aggregate or tests → scope failure.

## Scope of this committed step

Candidate rule and offline verification only. The frozen R9.24 gate and runner are not modified, and the live four-arm slate remains unauthorized. No Groq call, no human rating, no semantic gold, no claim about Korean prose quality. v2 is not adopted on the strength of these results; the report states which defects it removes and which remain.
