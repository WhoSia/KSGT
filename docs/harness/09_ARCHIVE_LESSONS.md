# 09 — Lessons recovered from the chat archive (L-ARC)

Source: Drive `CHAT ARCHIVE (짬처리)` (`1rTeoHBsZexB5VPfAuSSRntIZIrfDEVn-`), 75 files, read 2026-12-31 to 2027-01-01; 9 novel manuscripts were not opened; 66 files keyword-scanned. Each line gives the archive file and line, and the state in `main@682962f5`. Full table: `docs/research/KSGT_CHAT_ARCHIVE_AUDIT_20270101.md`.

| id | lesson (archive) | source line | in main at 682962f5 |
|---|---|---|---|
| L-ARC-01 | Old definition: "meaning-preserving, context-sensitive, set-valued expressive Korean generation" | `노트북 클리너.md` L10190 | `set-valued` 0 files, `meaning-preserving` 4 files (other contexts) |
| L-ARC-02 | A "KSGT 문체 실험" rule applied only inside the KSGT research chat, by explicit scope record | `2026-07-24__PEA-Scope 1.md` L42928, L42936 | no scope record |
| L-ARC-03 | Language choice: "KSGT는 JS로 갈아탔고"; the repo is Node `.cjs` experiments plus Python baseline tools | `PEA-Scope 7 FINAL` L832 | matches |
| L-ARC-04 | RIGC-1: of 54 revision requests, 46 needed only a local cone, 6 one step, 2 document-wide; 52/54 did not justify a global rewrite; row-level certification stayed HOLD | `PEA-Scope 6.md` L4938, L5350 | no RIGC record; R9.30 measured short-document saturation |
| L-ARC-05 | Instruction strengthening is not guaranteed to improve performance: added mandatory relation instructions raised cost and dropped facts | `GitHub 경로 변경 사실 확인.md` L1776, L1784 | not in docs before this round |
| L-ARC-06 | The lab's own audit named the gap: synthetic verification versus real style quality; "what counterexample appears when the hypothesis is applied across styles?" | `범용 연구 감사 체계 구축.md` L452, L334 | gap accepted in README; the cross-style question is unrun |
| L-ARC-07 | Generation X research had moved on while the registry still pointed at Generation VIII (FRESHNESS HOLD) | `GitHub 경로 변경 사실 확인.md` L675, L953 | `ACTIVE_LINEAGE.yaml` still G9-P53; report as conflict |
| L-ARC-08 | KLiCKe WritingTask (14,978 files, 6.886 GiB, keystroke and revision process, P43) and P45 CP5 sufficient statistics (10 parts, 817 MiB, 12.35M documents) are archive-only lineage; local workspace retired after SHA-256 verification | `노트북 클리너.md` L10278, L11467, L22080, L25990 | KLiCKe 0 files, P43 0, P33 0, P45 5 theory files |
| L-ARC-09 | R7p: distinguish a sentence faithful to the source from information a reader can logically reconstruct | `GitHub 경로 변경 사실 확인.md` L3897 | R7p 0 files, R7k 0 files |
| L-ARC-10 | Old stage labels P23, P24, P33, P43, P45 do not carry into main as stages | `PEA-Scope 6.md`, `노트북 클리너.md` | P23 0, P24 1 label, P33 0, P43 0 |
| L-ARC-11 | KSGT was used only as a positive-control donor, "not laundered as independent evidence" | `PEA-Scope 6.md` L5060 | no rule before this round (now DP-11) |
| L-ARC-12 | The December humanize work is not in this archive: 0 hits for humanize, slop, 과교정, 탐미, R9.x, L-01..05, T-01..02 across the 66 non-manuscript files | scan `keyword_counts_66.json` | lives in GitHub and Notion only |

## Use

An L-ARC id may be cited in a report the way a DP id is. A lesson that turns into a working rule gets a DP or AP id as well, and the L-ARC row notes it.
