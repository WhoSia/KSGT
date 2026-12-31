# 07 — Experiment protocol

An offline round in this repo has five stages. R9.35 is the reference example of all five written down.

## Stage 1 — question

One sentence, tied to the essence test (`01_ESSENCE.md`): which generation or revision decision would change if the answer were yes. Record the stage (`G10-P1 OPEN`) and the basis commit.

## Stage 2 — preregistration (committed before the run)

- **Sample rule**: where texts come from, inclusion and exclusion, language rule, minimum size. R9.35 S1: `.md` under `experiments/`, markdown masked, 5 or more prose paragraphs, `detectLanguage` = `ko`, this report excluded.
- **Falsifier conditions** with ids (F-01 to F-14, `08_FALSIFICATION_MATRIX.md`): each written as a measurable value and a threshold.
- **Validity floor** (for example manual precision below 0.60 means `INVALID`).
- **Frozen list**: thresholds, sample rules and source files that will not be changed after the result ("바꾸지 않는 것").
- **What is not measured**: synthetic rows excluded from the verdict, no reader rating, no model call.

## Stage 3 — run and record

Results file names, options, and the exact commands to reproduce. A run list, not a narrative. The preregistered aggregate is committed before an exploratory rerun; the exploratory run is labelled `탐색 분석 (사후, 판정에 넣지 않음)`.

## Stage 4 — report the verdict table

| measurement | value | preregistered condition | verdict |
|---|---|---|---|
| example: warnings per document | 0/1 | F1 silence: share = 0 | `REJECTED_SILENT (n=1)` |

Verdict vocabulary: `PASS`, `FAIL`, `REJECTED_SILENT`, `REJECTED_SATURATED`, `INVALID`, `NO_ELIGIBLE_DOCS`, `HOLD`, `INCONCLUSIVE`, `NOT_MEASURED`. Use the label that matches the condition; do not soften a `REJECTED_SILENT` into "promising".

## Stage 5 — limits and next step

A `FACT` / `INFERENCE` / `UNVERIFIED` split (R9.35 section 7). List what the sample could not answer, and the one next action; a negative result that closes a line is a result, reported as one.

## Rules that apply to every stage

- A confirming run needs its question, method and refuting result committed first (AGENTS.md).
- Exploratory tweaks after seeing data are allowed only if labelled exploratory and kept out of the verdict.
- An `INVALID` run is reported with its precision figure; the instrument is repaired before the question is asked again.
- Reproducibility line: Node and Python versions, external dependencies (none), and the command line.
