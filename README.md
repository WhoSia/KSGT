# KSGT — Korean Stylistic Generation Theory

## Current active stage: Generation X G10-P1 — Lightweight Discourse-Guided Korean Prose Generation

**ACTIVE — stage constitution 2026-11-03; state re-verified 2027-01-02 (below).** Official full name: **KSGT Generation X G10-P1 — Lightweight Discourse-Guided Korean Prose Generation: Source-Conditioned Planning, Contextual Linguistic Realization & End-to-End Quality Evaluation**.

The central deliverable is **actual Korean paragraph/document prose**, generated with existing language models and a lightweight source-conditioned discourse planning and contextual realization harness. Its value must be tested against matched strong direct-generation and rich-prompt baselines using independent Korean human reader preference, source-fidelity checks and real computation costs—not inferred from synthetic gate PASS counts, candidate-oracle coverage or editing legitimacy theory.

[Notion official G10-P1](https://app.notion.com/p/40def561cf9281a0b990ee1b3662b79e) · [Generation IX non-success program closure](experiments/g9/GENERATION_IX_PROGRAM_CLOSURE_20261103.md) · [G10-P1 program](experiments/g10-p1/RESEARCH_PROGRAM.md).

**Historical status caveat:** Generation IX was administratively closed as a program at user direction, with P59/P60 unresolved questions and P64 exploratory HOLD explicitly transferred. This is not an earned semantic/reader-quality PASS; historical G9 files remain for audit. The source of truth for the active stage is `CURRENT_STAGE.json`.


KSGT studies **how context, information structure, discourse, syntax, register, and factual commitments become natural Korean prose**. The research objective is a passage-level Korean-writing system that can be judged for naturalness and factual integrity against a generic LLM baseline—not AI detector evasion, not a string-blacklist, and not a general proposer/approval/governance theory.

## Current state — 2027-01-02 (HEAD `1a3986b3`)

- **Stage:** Generation X **G10-P1** is active in `CURRENT_STAGE.json` (status `OPEN_ENGINEERING_AND_RESEARCH_NO_HUMAN_OR_MODEL_SUPERIORITY_CLAIM`); no human-reader or model-superiority claim is established.
- **Recent work (2026-12-31 → 2027-01-02):**
  - NIKL human-prose rhythm baseline and `prose_rhythm_delta` — 14-ZIP scan, 15,889,340 document occurrences, 265,083,122 sentences ([note](docs/nikl-human-prose-baseline-20261231.md));
  - R9.28 flattening guard and the offline over-correction attack probe ([probe](docs/ksgt-overcorrection-attack-20270102.md));
  - T-02 lexical-tick topic-recurrence guard probe ([probe](docs/ksgt-lexical-tick-topic-guard-20270101.md));
  - fact-surface token diagnostic (`tools/ksgt_fact_tokens.cjs`) with an adversarial fixture;
  - CI test-scope audit (Q448): 55 workflows, 104 committed test files at HEAD — 83 reachable by push, 21 not run ([audit](docs/ksgt-ci-test-scope-audit-20270102.md), re-measured at HEAD). The unrun Python tests pass locally (Q462, [verification](docs/ksgt-unrun-tests-verification-20270102.md)); the v2 workflow patch is drafted but **not applied** pending owner sign-off.
- **Run checks:** `python3 -m unittest discover -s tests -p 'test_*.py'` (206 tests OK at HEAD) · `node --test tests/*.test.cjs` · `python3 tools/ksgt_ci_test_scope_audit.py --root .` · `python3 tools/ksgt_lineage_consistency_check.py`.

## Map

[`artifacts/`](artifacts) · [`experiments/`](experiments)

## Start here

[ACTIVE_LINEAGE.yaml](ACTIVE_LINEAGE.yaml) · [AGENTS.md](AGENTS.md) · [ARCHIVE_INDEX.json](ARCHIVE_INDEX.json) · [CLAUDE.md](CLAUDE.md) · [CURRENT_STAGE.json](CURRENT_STAGE.json)

## Earlier README

The full chronology that used to be on this page is unchanged in [README at 4fdf3bec](https://github.com/WhoSia/KSGT/blob/4fdf3becd5d60911697681f9b5678d6fc76c6e2c/README.md). "Current" labels there describe their own dates.
