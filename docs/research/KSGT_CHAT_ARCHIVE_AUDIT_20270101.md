# KSGT × CHAT ARCHIVE (짬처리) audit and lineage record — 2027-01-01

| field | value |
|---|---|
| status | read-only archive audit plus a harness round, 0 model calls, no reader rating, no prose-quality claim |
| archive | Drive `CHAT ARCHIVE (짬처리)` (`1rTeoHBsZexB5VPfAuSSRntIZIrfDEVn-`), 75 flat `.md` files |
| repository base | `WhoSia/KSGT` `main@682962f5935d813676079a2889180d03c4a84f93` |
| companion | `docs/harness/09_ARCHIVE_LESSONS.md`, which holds the L-ARC rows |

## 1. Coverage and method

- Live listing: 75 files, 15,256,137 bytes, zero subfolders. Nine novel manuscripts (4,211,252 bytes: `#261123 1.md` to `#261123 7.md`, `#261123 소설 Claude Session.md`, `물무늬.md`) were neither downloaded nor opened.
- The other 66 files (11,044,885 bytes) were downloaded and keyword-scanned for `KSGT`, `한국어`, `humanize`, `평탄화`, `slop`, `슬롭`, `R9`, `NIKL`, `L-01` to `L-05`, `T-01`, `T-02`, `과교정`, `탐미`, `문체`, `말뭉치`, `KLiCKe`, `KoLLA`, `Re3Align`; files with strong hits were read at the matched lines.
- The 2026-12-27 audit of `KSGT 1.md` to `KSGT 31.md` is a different source set; those files are not in this folder (see `work/ksgt_chat_archive_humanize_20261227/KSGT_UNAPPLIED_IDEAS_AUDIT.md`).

## 2. What the keyword scan found (FACT)

| keyword | files with a hit | note |
|---|---:|---|
| `KSGT` | 22 | `노트북 클리너.md` 325, `PEA-Scope 6.md` 23, `GitHub 경로 변경 사실 확인.md` 19, `Research OS 문헌 관리 3.md` 19 |
| `NIKL` | 1 | `노트북 클리너.md` 177 only |
| `KLiCKe`, `KoLLA`, `Re3Align` | 1 | `노트북 클리너.md` 92 only |
| `humanize` | 1 | `2026-08-17__PEA-Scope 4.md` L6838: a PEA skill named `HUMANIZER`, not KSGT |
| `평탄화` | 2 | Notion document flattening only (`GitHub 경로 변경 사실 확인.md` L469, `PEA-Scope 7` L2284) |
| `slop`, `슬롭` | 1 | `PEA-Scope 5.md`: substring of the English word `slope` |
| `R9` | 0 for KSGT | 15 hits are the PEA-Scope stage `M64-R9` |
| `L-01` to `L-05`, `T-01`, `T-02` | 0 | — |
| `과교정`, `탐미` | 0 | — |

**Reading:** the December humanize work (R9.24 to R9.35, `slop_gate`, L-01 to L-05) is not in this archive. It lives in the repository `experiments/g10-p1/` and in Notion. What this folder holds is the July to October 2026 generation: Generation VIII and the first Generation X stages.

## 3. Archive claims against main@682962f5

| # | archive item | file:line | state in main@682962f5 | verdict |
|---:|---|---|---|---|
| 1 | old definition: "Korean Stylistic Generation Theory studies meaning-preserving, context-sensitive, set-valued expressive Korean generation" | `노트북 클리너.md` L10190 | `set-valued` 0 files, `meaning-preserving` 4 files (other contexts); README L5 now says "become natural Korean prose" | wording lost; restored in `01_ESSENCE.md` |
| 2 | a KSGT style rule scoped to the KSGT research chat only (`output_application_feedback_0.2.23.md`) | `PEA-Scope 1.md` L42928, L42936 | no scope record | recorded (L-ARC-02) |
| 3 | "KSGT는 JS로 갈아탔고" | `PEA-Scope 7 FINAL` L832 | Node `.cjs` experiments plus Python baseline tools | matches |
| 4 | RIGC-1: 54 revision requests, 46 local cone, 6 one step, 2 document-wide; 52/54 no global rewrite; row-level certification HOLD | `PEA-Scope 6.md` L4938, L5335, L5350 | no RIGC record; R9.30 revision cone saturated on 4/4 short pilot pairs | imported as `archive_revision_scope_prior_v01.json` with a probe |
| 5 | R7p: sentence faithful to the source versus information a reader can reconstruct | `GitHub 경로 변경 사실 확인.md` L3897 | `R7p` 0 files, `R7k` 0 files | lineage gap |
| 6 | added mandatory relation instructions raised cost and dropped facts; "지침을 강화하는 행위 자체가 성능을 개선한다는 보장은 없다" | same file L1776, L1784 | not in harness docs before this round | now DP-14, L-ARC-05 |
| 7 | Generation X moved on while the registry showed Generation VIII (FRESHNESS HOLD) | same file L675, L950, L953; `노트북 클리너.md` L10447 | `CURRENT_STAGE.json` says generation X G10-P1; `ACTIVE_LINEAGE.yaml` still `G9-P53` | pointer conflict, reported not guessed |
| 8 | synthetic verification versus real style quality; "what counterexample appears when the hypothesis is applied across styles?" | `범용 연구 감사 체계 구축.md` L452, L334 | the first half is in README L9 and AGENTS.md L4 | aligned; cross-style question unrun |
| 9 | null pronoun and discourse literature (Song and Kaiser 2020; Ko et al. 2023; Kwon and Sturt 2013), macro planning (Puduppully 2021, 2022) | `Research OS 문헌 관리 3.md` L1482, L1686, L1705, L1890 | `Puduppully` 1 file; `Kaiser` 0; `Ko et al` 0; `Kweon` 0 | partly in main |
| 10 | "is writing a mere expression process?": discovery of meaning during writing versus a plan fixed beforehand (Galbraith and Baaijen 2018) | `Research OS 문헌 관리 4.md` L3074, L3259 | `Galbraith` 0 files, `knowledge-constituting` 0 files | unapplied hypothesis |
| 11 | KLiCKe WritingTask (14,978 files, 6.886 GiB, P43) and P45 CP5 sufficient statistics (10 parts, 817 MiB, 12.35M documents); local workspace retired 2026-12-23 after SHA-256 verification | `노트북 클리너.md` L10278, L11467, L22080, L25990, L42018 | `KLiCKe` 0 files, `P43` 0, `P33` 0, `P45` 5 theory files | archive-only assets |
| 12 | KSGT used only as a positive-control donor, "not laundered as independent evidence" | `PEA-Scope 6.md` L5060 | no rule before this round | now DP-11 |

## 4. What this round added (0 model calls)

- `docs/harness/` — 12 module pages: authority order, essence and non-goals (NG), design principles (DP), the double boundary, confound guards, anti-patterns (AP), checklists (P/I/Q), experiment protocol, falsification matrix (F), archive lessons (L-ARC), maintenance.
- `docs/harness/spec/` — the machine canon: manifest, rules, anti-patterns, checklists, falsifiers, gates.
- `tools/ksgt_harness_guard.py` (Python) and `experiments/g10-p1/ksgt_harness_guard_v01.cjs` (Node): fail when a spec id is missing from its module page, ids collide, a ref dangles, a gate band loses its order, the default stratum leaves `written`, or a composite score key appears.
- `experiments/g10-p1/archive_revision_scope_prior_v01.json` + `archive_revision_scope_probe_v01.cjs` (+ test): the RIGC-1 prior (46 / 6 / 2 of 54) against the R9.30 measured saturation (4/4 pairs), verdict `SHORT_DOC_SATURATION_CONFIRMED_INSTRUMENT_ONLY`, with a long-form falsifier that needs 10 or more pairs.
- Lessons table: `docs/harness/09_ARCHIVE_LESSONS.md` (L-ARC-01 to L-12).

## 5. Limits and what was not done

- FACT: the archive files were read as text; line numbers are those of the downloaded `.md` at download time (file hashes are in the working receipt, not in this repository).
- INFERENCE: the RIGC-1 counts are a single-chat aggregate; row-level data was not certified in the archive itself (HOLD) and is not re-verified here.
- UNVERIFIED: no model call, no reader rating, no quality or superiority claim; no spoken baseline exists; the `detectLanguage` defect in r928 and r931 (R9.35 section 3) was read and recorded, not patched.
- Next candidates, none started: long-form revision-cone re-measurement against the 0.10 ceiling; a set-valued realization check; the writing-as-knowledge-constitution probe (needs raw texts, since `rawTextIncluded` is false in the r928 aggregate).

## 6. Reproduce

    python3 tools/ksgt_harness_guard.py --root .
    python3 -m unittest discover -s tests -p 'test*.py'
    node --test experiments/g10-p1/*.test.cjs
    node experiments/g10-p1/archive_revision_scope_probe_v01.cjs
