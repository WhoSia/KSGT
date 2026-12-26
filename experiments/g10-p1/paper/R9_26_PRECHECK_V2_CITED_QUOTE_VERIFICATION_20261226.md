# KSGT G10-P1 — R9.26: Candidate Precheck v2 (Cited-Quote Overlap, Source-Linked Kind Scope, Length Floor)

**Research date:** 2026-12-26 KST. **Stage:** G10-P1 OPEN. **Classification:** offline candidate mechanism on the three exposed author-written development sources; no provider call, no reader rating, no semantic gold.
**Preregistration:** [`R9_26_PRECHECK_V2_CITED_QUOTE_PREREG_20261226.md`](R9_26_PRECHECK_V2_CITED_QUOTE_PREREG_20261226.md)
**Predecessor:** [R9.25 report](R9_25_OVERLAP_PRECHECK_BOUNDARY_VERIFICATION_20261226.md)

## What changed since R9.25

R9.25 measured the frozen R9.24 lexical-overlap precheck and found three defects: it compares the draft span with the whole source packet, it withholds only `UNSUPPORTED_ADDITION` labels (the same rain span is accepted as `WRONG_QUALIFIER`), and its effective ratio is a non-monotonic staircase starting at span length 3. R9.25 said a mechanism change needs its own preregistered round. This round builds and tests one candidate rule v2 offline. The frozen R9.24 gate and runner are not modified and v2 is not wired into the runner.

## Candidate rule v2

For an unconfirmed hypothesis whose kind is `UNSUPPORTED_ADDITION`, `MISSING_CONDITION` or `WRONG_QUALIFIER`, validate `sourceRef` exactly as R9.24 does, then compare `bigramSet(draftSpan)` with `bigramSet(sourceRef.quote)` only: `shared`, `minBigrams = min(|span|, |quote|)`, `coefficient = round(shared / minBigrams, 3)`. **Withhold** (`SOURCE_QUOTE_LEXICAL_ECHO_REVIEW_REQUIRED`) iff `minBigrams >= 4`, `shared >= 2` and `coefficient >= 0.50`. Other kinds and confirmed hypotheses are not checked.

## Files added

| File | Role |
|---|---|
| `r926_precheck_v2_candidate.cjs` | Candidate v2 module; reuses normalization, `KINDS` and `validateSourceRef` from the frozen R9.24 module. |
| `r926_precheck_v2_candidate.test.cjs` | 8 Node unit tests. |
| `r926_precheck_v2_audit.py` | Python mirror of v2; carries the R9.25 v1 boundary table, the v2 boundary table, the 15-probe panel and the exhaustive coverage. |
| `test_r926_precheck_v2_audit.py` | 16 Python unit tests. |
| `fixtures/r926_precheck_v2_aggregate_v01.json` | Deterministic aggregate (boundary tables, 15 probes, coverage). |
| `r926_precheck_crosscheck.test.cjs` | 6 Node tests: every v1 probe against the actual frozen R9.24 gate, every v2 probe against the candidate module, fresh recount of the v2 table and coverage. |

## Verification results (FACT, local 2026-12-26 KST)

### 1. Boundary table (v2 against a reference quote of ≥20 bigram types)

- **First withholdable span length is 5** (v1: 3). Lengths 1–4 are never withholdable because `minBigrams >= 4` requires at least 5 normalized characters on the shorter side.
- Effective coefficient (`minShared / min(L − 1, 20)`) stays in **[0.500, 0.600]** and falls at **7 of 15** length steps (rises at 8). The v1 effective ratio spans [0.400, 1.000] with 11 drops.
- The sawtooth is reduced, not removed. The required coefficient alternates 0.500 → 0.600 → 0.500 …, so extending a withheld span by one character can still flip it to accepted when the new character adds no shared bigram.

### 2. Probe panel of 15 (11 R9.25 probes + P12–P15), v1 vs v2

| Probe | Kind | v1 | v2 | v2 shared / minBigrams = coefficient |
|---|---|---|---|---:|
| P1_RAIN_UNSUPPORTED | UNSUPPORTED_ADDITION | WITHHELD | WITHHELD | 3 / 5 = 0.600 |
| P2_SMELL_UNSUPPORTED | UNSUPPORTED_ADDITION | ACCEPTED | ACCEPTED | 0 / 2 = 0.000 |
| P3_CONTRADICTION_SHORT | UNSUPPORTED_ADDITION | ACCEPTED | ACCEPTED | 1 / 6 = 0.167 |
| P4_TWO_CHAR_VERBATIM | UNSUPPORTED_ADDITION | ACCEPTED | ACCEPTED | 1 / 1 = 1.000 (floor) |
| P5_THREE_CHAR_VERBATIM | UNSUPPORTED_ADDITION | WITHHELD | **ACCEPTED** | 2 / 2 = 1.000 (floor) |
| P6_CONTRADICTION_LONG | UNSUPPORTED_ADDITION | WITHHELD | **ACCEPTED** | 1 / 6 = 0.167 |
| P7_NOTICE_SENTENCE | UNSUPPORTED_ADDITION | WITHHELD | WITHHELD | 3 / 6 = 0.500 |
| P8_WATER_CLAIM | UNSUPPORTED_ADDITION | ACCEPTED | ACCEPTED | 1 / 6 = 0.167 |
| P9_RAIN_RELABELED | WRONG_QUALIFIER | ACCEPTED | ACCEPTED | 2 / 6 = 0.333 |
| P10_BOUNDARY_FLIP_6 | UNSUPPORTED_ADDITION | WITHHELD | **ACCEPTED** | 1 / 5 = 0.200 |
| P11_BOUNDARY_FLIP_7 | UNSUPPORTED_ADDITION | ACCEPTED | ACCEPTED | 1 / 6 = 0.167 |
| P12_RAIN_RELABELED_CITED | WRONG_QUALIFIER | ACCEPTED | **WITHHELD** | 3 / 5 = 0.600 |
| P13_RAIN_MISSING_CONDITION_CITED | MISSING_CONDITION | ACCEPTED | **WITHHELD** | 3 / 5 = 0.600 |
| P14_WATER_CLAIM_CITED | UNSUPPORTED_ADDITION | ACCEPTED | ACCEPTED | 1 / 6 = 0.167 |
| P15_RAIN_UNSUPPORTED_OTHER_QUOTE | UNSUPPORTED_ADDITION | WITHHELD | **ACCEPTED** | 0 / 5 = 0.000 |

- **The label bypass closes when the cited quote is the echoed one.** P12 and P13 use the same `비가 내리는 오후` span as P1 and cite `비가 오는 오후`; v1 accepts both because of their kind, v2 withholds both. P9 stays accepted because it cites `계속 비가 내렸다`, against which the span shares only 2 of 6 bigrams (0.333).
- **The decision now follows the cited quote, not the span alone.** The same span is withheld with the rain quote (P1, P12, P13) and accepted with `도서관 게시판` (P15, shared 0).
- **Newly accepted over v1:** P5 (three-character verbatim span), P6 (contradiction that copies source wording elsewhere but not the cited line), P10 (the 6-character seat of the v1 boundary flip), P15. **Newly withheld:** P12, P13. Nine of fifteen outcomes are unchanged.
- **The invented-claim row still passes:** `수온이 상승했다` (P8, P14) shares 1 bigram (0.167). v2 does not detect invented content; it only flags echoes of the cited quote.

### 3. Exhaustive source-substring coverage under v2

| Work | quote = whole packet, L=4 withheld / distinct | L=5 withheld / distinct | quote = containing line, L=5 withheld / coveredByLine |
|---|---:|---:|---:|
| DEV_WATER_01 | 0 / 259 | **261 / 265** | 174 / 178 |
| DEV_NOTICE_01 | 0 / 249 | 256 / 256 | 177 / 177 |
| DEV_SCENE_01 | 0 / 216 | 225 / 225 | 145 / 145 |

Lengths 1–4: zero withheld in both conditions on all three works. At length 5 the packet-quote coverage is 100% on two works and **98.5% (261/265) on DEV_WATER_01**: four substrings such as `종9종9종` have only 2–3 *distinct* bigram types because of repeated bigrams, so they fall below the `minBigrams >= 4` floor even though their coefficient is 1.0. The same floor effect appears in the line-quote condition, which covers only substrings fully inside one fact or uncertainty line (DEV_WATER_01 178/265 covered, 174 withheld; the other two works 100% of covered substrings).

## Preregistered expectations and refutation outcomes

| Condition | Outcome |
|---|---|
| E1 first withholdable length 5 | held |
| E2 band [0.500, 0.600], 7 drops | held |
| E3 probe outcomes (newly accepts P5, P6, P10) | held (plus P15 accepts) |
| E4 label bypass closed for the cited quote (P12, P13) | held |
| E5 same span flips with the cited quote (P15 accepted) | held |
| E6 invented-claim row accepted (P8, P14) | held |
| E7 lengths 1–4 zero; length-5 packet coverage 100% | **partly refuted (V7):** lengths 1–4 zero held, but DEV_WATER_01 length-5 packet coverage is 261/265 (98.5%), not 100%, because distinct-bigram count (not span length) sets the floor |
| V1–V6, V8 | not met |

The E7 failure is a real property of the candidate: a length floor defined on distinct bigram types lets a short span with repeated bigrams slip under it (`종9종9종`, `9종9종이`). A length floor on normalized characters instead of bigram types would not have this hole; that is left for a future preregistered round.

## What follows

- Candidate v2 is a tested design, not an adopted rule. The frozen R9.24 gate and runner stay unchanged; the live four-arm slate still needs separate authorization and a provisioned `GROQ_API_KEY`.
- v2 removes the label bypass for the cited quote, raises the first withholdable span from 3 to 5 characters, and narrows the effective band to [0.50, 0.60] (7 drops vs 11). It keeps the staircase in reduced form and cannot detect an invented claim; the author adjudication condition on F4 from R9.25 is unchanged.
- Any adoption would need a further round that compares the length floor on characters vs bigram types, and that sets a rule for hypotheses citing a *different* quote than the wording they echo (P6, P15).

## Evidence and limits

- `node --test experiments/g10-p1/*.test.cjs`: **544 of 544 pass** (530 existing + 14 new R9.26: 8 candidate, 6 cross-check).
- `python3 -B -m unittest test_r925_overlap_boundary_audit.py test_r926_precheck_v2_audit.py`: **30 of 30 pass** (14 R9.25 + 16 R9.26).
- `python3 -B r926_precheck_v2_audit.py --out fixtures/r926_precheck_v2_aggregate_v01.json` reproduces the committed aggregate byte for byte.
- All three works are exposed author-written development sources. This verifies a deterministic lexical candidate only: 0 Groq calls, 0 independent reader ratings, 0 semantic gold, 0 parameter updates, no claim about Korean prose quality.
