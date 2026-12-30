# KSGT agent rules

## What KSGT is for (owner direction, 2026-11-21)
KSGT is not a Korean grammar-correction tool. It is the research programme that explains, implements and tests the generative principles of Korean writing, and its deliverable is actual Korean prose judged by Korean readers. Synthetic gate PASS counts, candidate-oracle coverage and edit-legitimacy theory are not evidence that the prose got better. The founding irritation (owner, 2026-07-15) is machine-flat Korean: the "단순한 A가 아니라 B" contrast, "~기능하다", three-item symmetric lists and over-explanatory caveats.

## Writing hygiene (reports, README, generated Korean)
- Do not ship the AI-flat patterns above. Uniform, conflict-free smoothness is the defect this lab exists to name.
- Human reader recruitment is not the default (owner decisions 2026-10-08 G9-P53, 2026-11-05 R9). Use existing Korean human corpora, human paraphrases and published ratings first; a ready blinded packet or a zero-reader counter is not an instruction to recruit.
- Owner's taste is the object of study, not a universal standard; never turn one editor's preference into "natural Korean".

## Working rules
- Recover state first: `CURRENT_STAGE.json` and `ACTIVE_LINEAGE.yaml` are the machine pointers, the Notion entry is meaning authority, the latest Drive chat-archive export is history. If they disagree, report the conflict to the owner and do not guess.
- Commit small verified units frequently (owner, 2026-11-28: many small commits, never one merged lump). Commit count is not progress.
- `main` only. Commit and push as `WhoSia <71053804+WhoSia@users.noreply.github.com>`, no AI attribution trailer; GitHub Actions and bots never author commits.
- The repository holds the current experiment lineage only (owner, 2026-09-14: "keep only the current experiment lineage, always clean up"). Superseded experiments and evidence go to Drive + Notion with a pointer left behind; never delete without a byte-verified copy.
- Development must not crowd out research (owner, 2026-09-28): the theory is the object, the harness only implements it.
- Evidence labels: FACT / INFERENCE / UNVERIFIED. Never fill in a missing date, model name or number.
- Literature: every cited work not held in `RESEARCH_OS_LITERATURE` goes to the single Google Doc `00_MISSING_LITERATURE` (re-read, append, read back); search the Paper Study Library first and extend an existing note. Write one focused study note at a time (owner, 2026-12-07).
- Cleanup: "깨끗한 사람은 남기고 간 자리도 깨끗하다" — remove temporary downloads, venvs and scratch outputs as soon as the receipt is saved.

## Code defaults (owner direction, 2026-12-25)
- Lazy-senior reuse first: prefer existing repo code, the standard library and an already-installed dependency before writing a new helper, wrapper or abstraction. Delete unused helpers instead of keeping them "for later". No speculative frameworks or config layers.
- Keep it safe: boundary validation, error handling, security boundaries and small tests stay mandatory; "lazy" never means skipping checks.
- Native speed only where measured: rewrite a path in Rust (or another native language) only when profiling shows it is the hot path, and record the measured before/after numbers in the receipt. No full rewrite by language taste.

## Scope and upkeep (owner, 2026-12-25)

- After each commit run `git log -1 --format='%an <%ae> | %cn <%ce>%n%B'` and check identity and trailers. Fetch before pushing, push fast-forward only, and never rewrite history without the owner's approval.
- `README.md` holds the current state only. Replace the status text instead of stacking dated entries on top; history lives in Git, Drive and Notion.
- Extend an existing experiment or document before adding one. Actively work at most three lines at once; park one with a one-line reason before opening another.
- Before a run meant to confirm something, commit the question, the method and the result that would refute it. Report failed and negative runs next to successful ones.
- Handing work to another model: in the lab's Notion page, newest at the bottom, write sender, receiver, time, base commit and numbered requests. Re-read the page and fetch before saying what the other side did or did not do.

## Knowledge inbox

Shared by every AI working here (GPT and Claude). Chat memory does not carry over between sessions or providers; these pages do.

- Before substantive research: read the open list (「미처리 목록」) at the top of the Notion page "Research Telegram — Cross-Lab Knowledge Dispatch & Inbox". For each entry addressed to KSGT, read its source, record ACK, APPLIED (with an evidence link), DEFERRED or REJECTED (with a reason) under the telegram, and remove its line from the list. Also read this project's rows in the Paper Study Notes view 「연결 대기」 (view-mode query), judge each, record a one-line judgment in its 「연결 메모」 (if it changes the next step, apply it and add this project to 「관련 연구」), then remove this project's name from 「연결 대기」.
- Before reading a paper: search "Research OS — Paper Study Library" for an existing note and extend it instead of starting a new one.
- When finishing: if a result, counterexample, correction or method would change another project's next step, append a telegram (`RT-YYYYMMDD-NNN`, following the rules on that page) and add its line to the open list. Otherwise send no telegram: if a study note or result touches another project without changing its next step, set 「연결 대기」 to that project on the study note with a one-line 「연결 메모」. Never leave a cross-project link only in a chat report.
- Without Notion access, write "Inbox unchecked" in the report.

## Anti-Drift & Lean Context (H33)
- Pin at start (immutable across compactions): write 3–5 lines once — `GOAL` (exact user outcome), `KEEP/BAN` (hard constraints & exact IDs/terms), `VERIFY` (done criteria) — never paraphrase from summary memory; re-read the pinned block after any compaction/long gap.
- Log short, pointer-first: ≤1 line per step (`fact + ID/path/commit/hash + delta`); no prose recaps, pasted outputs, or stacked history (details live in Git/Drive/receipt).
- Read lean, preserve essence: load JSON/TOC/targeted diffs before full files; never trim hard constraints, exact numbers, or user prohibitions to save tokens.

## Harness Pack v3 pointers (WhoSia/dispatch-hub)
Shared operating rules live in `WhoSia/dispatch-hub` `rules/` (pins in `rules/HARNESS_INDEX.json`; Harness Pack v3 = `f3f3179`):
- `GIT_BRANCH_POLICY_V1.json` — small split commits directly to the default branch (`main`); exceptions only: explicit owner PR request, `@claude` bot branch, `.github/workflows/` scope block; never force-push.
- `GITHUB_IDENTITY_WHOSIA_V1.json` — author = committer = `WhoSia <71053804+WhoSia@users.noreply.github.com>`, zero AI trailers; cross-repo Actions pushes use `DISPATCH_TARGET_PAT`, never `claude[bot]` `GH_TOKEN`.
- `WINDOWS_BAT_PS1_HYGIENE_V1.json` — `.bat` = CRLF + UTF-8 no BOM + `chcp 65001 >nul`; `.ps1` = CRLF + UTF-8 BOM; server paths `C:\Users\김우준` / `C:\KSGT_SERVER`; Drive landing folder `내 PC → INPUT` allowlist only.
- `DRIVE_FIRST_STORAGE_V1.json#DF9` — skip duplicating a Notion-canonical output into `피클 라이브러리`.
