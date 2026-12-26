# KSGT G10-P1 — R9.25: Pre-Live Verification of the R9.24 Lexical-Overlap Precheck Boundary

**Research date:** 2026-12-26 KST. **Stage:** G10-P1 OPEN. **Classification:** offline verification on the three exposed author-written development sources; no provider call, no reader rating, no semantic gold.
**Preregistration:** [`R9_25_OVERLAP_PRECHECK_BOUNDARY_PREREG_20261226.md`](R9_25_OVERLAP_PRECHECK_BOUNDARY_PREREG_20261226.md)
**Predecessor:** [R9.24 report](R9_24_COMPACT_ISSUE_HYPOTHESIS_HARNESS_20261225.md)

## What changed since R9.24

R9.24 built the compact issue-hypothesis gate and reported one offline catch: the R9.23 rain claim `비가 내리는 오후` is withheld at 0.667 bigram overlap while the unsourced `책 냄새` is accepted at 0.000. It did not characterise what the precheck selects or whether that catch shows semantic discrimination. The R9.24 live four-arm slate still needs separate authorization and is not executed here. This round verifies the precheck's boundary offline; the frozen R9.24 gate and runner are not modified.

## Files added

| File | Role |
|---|---|
| `r925_overlap_boundary_audit.py` | Python mirror of `normalize`, `bigramSet` and `lexicalOverlap`; boundary table, exhaustive source-substring coverage, pre-declared probe scoring. |
| `test_r925_overlap_boundary_audit.py` | 14 unit tests (synthetic cases, committed cohort, exact aggregate reproduction). |
| `fixtures/r925_overlap_boundary_aggregate_v01.json` | Deterministic aggregate: boundary table, coverage counts, 11 probe outcomes. |
| `r925_overlap_boundary_fixture.test.cjs` | 7 Node tests running every probe through the actual `r924_issue_hypothesis_v01.cjs` gate and recounting the exhaustive coverage with the gate rule. |

## Verification results (FACT, local 2026-12-26 KST)

### 1. Boundary table is a non-monotonic staircase

A normalized span of length L has L − 1 character-bigram types. Withholding requires `shared >= 2` and `round(shared / (L − 1), 3) >= 0.40`.

- **L = 1 and L = 2 can never be withheld.** At most one bigram exists, below the `shared >= 2` floor. Witness `P4_TWO_CHAR_VERBATIM`: span `오후` has shared 1, ratio **1.0**, and is still accepted.
- **L = 3** needs 2 of 2 shared bigrams (ratio 1.0).
- The smallest shared count and its effective required ratio by length: 4 → 2 (0.667), 5 → 2 (0.500), 6 → 2 (0.400), 7 → 3 (0.500), 8 → 3 (0.429), 9 → 4 (0.500), 10 → 4 (0.444), 11 → 4 (0.400), 12 → 5 (0.455), 13 → 5 (0.417), 14 → 6 (0.462), 15 → 6 (0.429), 16 → 6 (0.400), 17 → 7 (0.438), 18 → 7 (0.412), 19 → 8 (0.444), 20 → 8 (0.421).
- The effective requirement is not a fixed 40%. Growing a span by one character lowers it at 11 lengths and raises it at 6 (7, 9, 12, 14, 17, 19). Witness: `신청나나오후` (6 characters, shared 2 of 5 = 0.40 → withheld) vs `신청나나라오후` (7 characters, shared 2 of 6 = 0.333 → accepted) share the same two source bigrams and flip outcome.

### 2. Exhaustive source-substring coverage (three dev packets, lengths 1–5)

| Work | L=1 distinct/withheld | L=2 | L=3 | L=4 | L=5 |
|---|---:|---:|---:|---:|---:|
| DEV_WATER_01 | 126 / 0 | 213 / 0 | 245 / 245 | 259 / 259 | 265 / 265 |
| DEV_NOTICE_01 | 120 / 0 | 208 / 0 | 239 / 239 | 249 / 249 | 256 / 256 |
| DEV_SCENE_01 | 101 / 0 | 179 / 0 | 202 / 202 | 216 / 216 | 225 / 225 |

Every distinct normalized source substring of 3–5 characters is withheld (100%), and none of 1–2 characters is. In practice the rule fires on any ≥3-character quote of source wording.

### 3. Pre-declared probe panel through the actual R9.24 gate

| Probe | Span | Kind | Shared / bigrams | Ratio | Outcome |
|---|---|---|---:|---:|---|
| P1_RAIN_UNSUPPORTED | `비가 내리는 오후` | UNSUPPORTED_ADDITION | 4 / 6 | 0.667 | WITHHELD |
| P2_SMELL_UNSUPPORTED | `책 냄새` | UNSUPPORTED_ADDITION | 0 / 2 | 0.000 | ACCEPTED |
| P3_CONTRADICTION_SHORT | `비가 잠시 그쳤다` | UNSUPPORTED_ADDITION | 1 / 6 | 0.167 | ACCEPTED |
| P4_TWO_CHAR_VERBATIM | `오후` | UNSUPPORTED_ADDITION | 1 / 1 | 1.000 | ACCEPTED |
| P5_THREE_CHAR_VERBATIM | `도서관` | UNSUPPORTED_ADDITION | 2 / 2 | 1.000 | WITHHELD |
| P6_CONTRADICTION_LONG | `창밖에는 비가 그쳤다` | UNSUPPORTED_ADDITION | 4 / 8 | 0.500 | WITHHELD |
| P7_NOTICE_SENTENCE | `신청 마감은 오후 6시다` | UNSUPPORTED_ADDITION | 6 / 9 | 0.667 | WITHHELD |
| P8_WATER_CLAIM | `수온이 상승했다` | UNSUPPORTED_ADDITION | 2 / 6 | 0.333 | ACCEPTED |
| P9_RAIN_RELABELED | `비가 내리는 오후` | WRONG_QUALIFIER | 4 / 6 | 0.667 | ACCEPTED |
| P10_BOUNDARY_FLIP_6 | `신청나나오후` | UNSUPPORTED_ADDITION | 2 / 5 | 0.400 | WITHHELD |
| P11_BOUNDARY_FLIP_7 | `신청나나라오후` | UNSUPPORTED_ADDITION | 2 / 6 | 0.333 | ACCEPTED |

P9 carries the exact P1 span, wording and overlap, and is accepted because the R9.24 gate applies the overlap check only to `UNSUPPORTED_ADDITION` (and unconfirmed items of that kind). Refutation conditions V1–V7 were evaluated and none is met.

### 4. Interpretation: the F4 rain case is arithmetically forced, not semantic

- The precheck compares the draft span's own character bigrams with the source packet. The rain span is a near-quote of source wording (`비가 오는 오후`, `계속 비가 내렸다`); 4 of its 6 bigrams occur in the source packet. Its withholding is decided by spelling, not by whether the model's claim is right.
- An unfounded addition that introduces new words has low overlap and is accepted: `책 냄새` 0.000, `수온이 상승했다` 0.333, and the contradiction `비가 잠시 그쳤다` 0.167. A contradiction that copies more source wording (`창밖에는 비가 그쳤다`, 0.500) is withheld.
- The rule is bound to the label: the same rain span under `WRONG_QUALIFIER` with a valid sourceRef is accepted (P9). A critic that labels the same issue differently bypasses the precheck.
- Therefore the R9.24 F4 result (rain withheld) is a fact about lexical overlap, not evidence that the precheck discriminates an unsupported claim from a supported one. F4 as written cannot fail for a source-echoing span and cannot catch an invented span.

## What follows for the live slate (still not authorized)

- Keep the frozen gate unchanged: withholding only holds an item back for author review and never marks an unverified item as supported.
- Restate F4 before any live run. Report each withheld item with its overlap counts and count F4 only when an author adjudicates the withheld span as actually source-supported; do not read lexical withholding as a semantic pass.
- Report the boundary table with the live summary: any 3-character source phrase will be withheld, 1–2-character spans can never be withheld, and adding one character can flip the outcome.
- A mechanism change (for example comparing overlap against the cited sourceRef quote, or a length-aware threshold) was not built or tested here; it needs its own preregistered round.

## Evidence and limits

- `node --test experiments/g10-p1/*.test.cjs`: **530 of 530 pass** (523 existing + 7 new R9.25).
- `python3 -B -m unittest test_r925_overlap_boundary_audit.py`: **14 of 14 pass**.
- Re-running `python3 -B r925_overlap_boundary_audit.py --out fixtures/r925_overlap_boundary_aggregate_v01.json` reproduces the committed aggregate byte for byte.
- GitHub Actions [51902364191](https://github.com/WhoSia/KSGT/actions/runs/51902364191) success on push of the R9.25 commits.
- All three works are exposed author-written development sources. This verifies a deterministic lexical rule only: 0 Groq calls, 0 independent reader ratings, 0 semantic gold, 0 parameter updates, no claim about Korean prose quality.

## Related open items

- Notion Research Telegram `RT-20261207-009` remains unacknowledged; Notion writes are outside this round's authorization.
- The historical G9 snapshot was moved out of `CURRENT_STAGE.json` into `artifacts/g9_final_snapshot_20261103.json` with a pointer left in place, so the stage pointer is readable without a 41 KB file.
