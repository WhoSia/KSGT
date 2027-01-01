# KSGT harness — the working guide for agents and humans

**Status:** v1.0.1 · 2027-01-01 · map for anyone (AI or human) who edits a KSGT gate, threshold, fixture or research record.
**Binding rule:** `AGENTS.md` binds. This directory explains how its rules are applied; where the two disagree, `AGENTS.md` wins and the disagreement is a bug to fix here.
**Machine canon:** `docs/harness/spec/*.json` holds every rule, anti-pattern, checklist item and falsifier as an id. The guards `tools/ksgt_harness_guard.py` (Python) and `experiments/g10-p1/ksgt_harness_guard_v01.cjs` (Node) fail when a spec id is missing from its module page or when ids collide.

## Read in this order

| step | file | answers |
|---|---|---|
| 00 | [00_AUTHORITY_AND_READING_ORDER.md](00_AUTHORITY_AND_READING_ORDER.md) | which source is authoritative on resume |
| 01 | [01_ESSENCE.md](01_ESSENCE.md) | what KSGT is, what it refuses to be (NG ids) |
| 02 | [02_DESIGN_PRINCIPLES.md](02_DESIGN_PRINCIPLES.md) | the design rules (DP ids) |
| 03 | [03_DOUBLE_BOUNDARY.md](03_DOUBLE_BOUNDARY.md) | the two failure directions a prose gate must hold apart |
| 04 | [04_CONFOUND_GUARDS.md](04_CONFOUND_GUARDS.md) | strata, formats, domains, the known detectLanguage defect |
| 05 | [05_ANTI_PATTERNS.md](05_ANTI_PATTERNS.md) | failure patterns to refuse (AP ids) |
| 06 | [06_CHECKLISTS.md](06_CHECKLISTS.md) | pre-flight, in-flight, post-flight checks (P/I/Q ids) |
| 07 | [07_EXPERIMENT_PROTOCOL.md](07_EXPERIMENT_PROTOCOL.md) | how a question becomes a preregistered measurement |
| 08 | [08_FALSIFICATION_MATRIX.md](08_FALSIFICATION_MATRIX.md) | failure mode to falsifier to instrument (F ids) |
| 09 | [09_ARCHIVE_LESSONS.md](09_ARCHIVE_LESSONS.md) | lessons recovered from the chat archive (L-ARC ids) |
| 10 | [10_MAINTENANCE.md](10_MAINTENANCE.md) | how this harness is extended, versioned and pruned |

## How to use it in one loop

1. Before touching a gate: read `01_ESSENCE.md` and the section of `03_DOUBLE_BOUNDARY.md` your change touches.
2. Before writing a report: run the `06_CHECKLISTS.md` post-flight (Q) list.
3. Before opening a measurement: copy the falsifier shape from `08_FALSIFICATION_MATRIX.md`.
4. After a negative result: add the lesson to `05_ANTI_PATTERNS.md` or `08_FALSIFICATION_MATRIX.md`, then bump the spec.

## Commands

    python3 tools/ksgt_harness_guard.py --root .          # spec to markdown sync, id grammar, cross-refs
    python3 tools/ksgt_lineage_consistency_check.py --root .   # CURRENT_STAGE.json vs ACTIVE_LINEAGE.yaml (warning guard)
    python3 -m unittest discover -s tests -p 'test*.py'
    node --test experiments/g10-p1/*.test.cjs

## What this directory is not

Not a constitution that outranks the owner, and not a scoring rubric. A rule here that cannot name the decision it changes is deleted (see 10_MAINTENANCE.md).
