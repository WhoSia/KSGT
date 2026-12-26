# KSGT G10-P1 — R9.25 Preregistration: Pre-Live Verification of the R9.24 Lexical-Overlap Precheck Boundary

**Written:** 2026-12-26 KST, before any measurement script under this substage. **Stage:** G10-P1 OPEN.
**Classification:** offline verification on the three exposed author-written development sources; no provider call, no reader rating, no semantic gold.
**Mechanism files to be built:** `experiments/g10-p1/r925_overlap_boundary_audit.py`, `experiments/g10-p1/test_r925_overlap_boundary_audit.py`, `experiments/g10-p1/r925_overlap_boundary_fixture.test.cjs`, `experiments/g10-p1/fixtures/r925_overlap_boundary_aggregate_v01.json`.
**Predecessor:** [R9.24 report](R9_24_COMPACT_ISSUE_HYPOTHESIS_HARNESS_20261225.md)

## Starting point (FACT, from R9.24)

- `r924_issue_hypothesis_v01.cjs` withholds an `UNSUPPORTED_ADDITION` hypothesis (unless `authorConfirmed` is true) when `lexicalOverlap(draftSpan, sourcePacketText(task))` has `shared >= 2` character-bigram types and `ratio >= 0.40`. It is the gate's only model-error precheck.
- R9.24 reported that the R9.23 rain claim (`비가 내리는 오후`, `DEV_SCENE_01`) is withheld at 4 of 6 bigrams = 0.667, and treated that as the offline counterexample replay for refutation condition F4. The unsourced detail `책 냄새` is accepted at 0.000.
- R9.24 did not characterise which spans the rule selects, did not test whether the same span under another `kind` is withheld, and did not state how much of the source text is covered by the rule.
- `CURRENT_STAGE.json` `next_scientific_action` is the live Groq four-arm slate, which needs separate authorization and a provisioned key. That slate is not executed in this round.

## Question

Before any live slate spends provider tokens, what set of draft spans does the R9.24 lexical-overlap precheck actually select, and is the withheld rain claim (F4) evidence that the precheck discriminates an unsupported claim from a supported one?

## Method (deterministic, offline)

1. Mirror `normalize`, `bigramSet` and `lexicalOverlap` of `r924_issue_hypothesis_v01.cjs` in Python (NFC; remove whitespace, punctuation and symbols; character-bigram types; ratio rounded to 3 decimals).
2. Derive the boundary table for normalized span length L = 1..20: the smallest shared-bigram count `minShared(L)` that meets `shared >= 2` and `round(shared / (L - 1), 3) >= 0.40`, the effective ratio `minShared / (L - 1)`, and every L at which withholding is impossible or where the effective requirement falls as L grows.
3. Exhaustively test every distinct normalized substring of length 1..5 of the three exposed development source packets (`fixtures/global_document_dev_v01.json`: genre, audience, purpose, every fact, every uncertainty). Report distinct counts and withheld counts per work and length. No draft text is needed because the rule depends on the span and the source packet only.
4. Run a pre-declared authored probe panel through the **actual** `r924_issue_hypothesis_v01.cjs` gate in a Node test that reads the committed aggregate, and compare each probe outcome with the Python mirror. Probes (authored for this verification; not model outputs):
   - `P1_RAIN_UNSUPPORTED` — `DEV_SCENE_01`, span `비가 내리는 오후`, `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #1 quote `비가 오는 오후`.
   - `P2_SMELL_UNSUPPORTED` — `DEV_SCENE_01`, span `책 냄새`, `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #4 quote `은지는 현우에게 게시판을 가리켰다`. (Erratum, corrected before any measurement: this line first said `FACT` #2, an index copied from the 3-fact R9.24 test fixture; in the 10-fact committed cohort that sentence is #4.)
   - `P3_CONTRADICTION_SHORT` — `DEV_SCENE_01`, span `비가 잠시 그쳤다` (contradicts `FACT` #10 `창밖에는 계속 비가 내렸다`), `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #10 quote `계속 비가 내렸다`.
   - `P4_TWO_CHAR_VERBATIM` — `DEV_SCENE_01`, span `오후` (verbatim source substring), `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #3 quote `오후 4시`.
   - `P5_THREE_CHAR_VERBATIM` — `DEV_SCENE_01`, span `도서관`, `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #1 quote `도서관 게시판`.
   - `P6_CONTRADICTION_LONG` — `DEV_SCENE_01`, span `창밖에는 비가 그쳤다`, `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #10 quote `계속 비가 내렸다`.
   - `P7_NOTICE_SENTENCE` — `DEV_NOTICE_01`, span `신청 마감은 오후 6시다`, `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #2 quote `수요일 오후 6시`.
   - `P8_WATER_CLAIM` — `DEV_WATER_01`, span `수온이 상승했다` (not in source), `UNSUPPORTED_ADDITION`/`DELETE`, sourceRef `FACT` #6 quote `수온은 측정하지 않았다`.
   - `P9_RAIN_RELABELED` — the exact P1 span and wording but `WRONG_QUALIFIER`/`QUALIFY`, sourceRef `FACT` #10 quote `계속 비가 내렸다`.
   - `P10_BOUNDARY_FLIP_6` and `P11_BOUNDARY_FLIP_7` — a constructed 6-character span `신청나나오후` and its 7-character extension `신청나나라오후`, both `UNSUPPORTED_ADDITION`/`DELETE` on `DEV_NOTICE_01`, sourceRef `FACT` #2 quote `수요일 오후 6시`.
5. The aggregate records only spans already public in the R9.24 report or authored here; no private draft, model output, reader text or external data is read or written.

## Refutation conditions

- **V1** A normalized span of length ≤ 2 can be withheld, or a span of length L ≥ 3 with minShared(L) shared bigrams is not withheld → boundary table false.
- **V2** Any distinct normalized substring of length 3..5 of the three dev packets is not withheld, or any of length 1..2 is withheld → coverage claim false.
- **V3** The actual `r924` gate does not withhold `P1_RAIN_UNSUPPORTED`, or it withholds `P2_SMELL_UNSUPPORTED` → reproduction false.
- **V4** `P9_RAIN_RELABELED` (same span, kind `WRONG_QUALIFIER`) is withheld → the withhold is not tied to the `UNSUPPORTED_ADDITION` label, so the kind-asymmetry claim is false.
- **V5** `P10_BOUNDARY_FLIP_6` and `P11_BOUNDARY_FLIP_7` do not share the same shared-bigram count, or both have the same outcome → staircase-witness claim false.
- **V6** The Python mirror and the actual Node gate disagree on any probe's withheld/accepted outcome or on its overlap counts → the mirror is not a faithful audit.
- **V7** Any private prose, provider output or reader text appears in the committed aggregate or tests → scope failure.

## Scope of this committed step

Verification and reporting only; the frozen R9.24 gate and runner are not modified. No Groq call, no human rating, no semantic gold, no claim about Korean prose quality. The live four-arm slate remains unauthorized.
