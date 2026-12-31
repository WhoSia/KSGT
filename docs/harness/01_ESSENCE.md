# 01 — KSGT의 본질 · Essence and non-goals

**One sentence:** KSGT studies how a Korean writer's context, information structure, discourse, syntax, register and factual commitments become natural Korean prose, and it is judged by whether that changes a real generation or revision decision a Korean reader can feel.

## The founding irritation (owner, 2026-07-15; AGENTS.md)

Machine-flat Korean: the `단순한 A가 아니라 B` contrast, `~기능하다`, three-item symmetric lists, and over-explanatory caveats. The lab exists to name that defect rather than to sell a detector.

## The definition that aged (FACT, archive evidence)

`CHAT ARCHIVE (짬처리)` → `노트북 클리너.md` line 10190 quotes the KSGT_R5 README recovered from the old local workspace:

> KSGT (Korean Stylistic Generation Theory) studies meaning-preserving, context-sensitive, set-valued expressive Korean generation.

Two terms in that line have no counterpart in the current repository: **meaning-preserving** (4 files, other contexts) and **set-valued** (0 files in `main@682962f5`). Set-valued was the oldest promise of the programme: one source meaning admits a set of acceptable surface realizations, so a gate that accepts one shape only has stopped measuring KSGT prose. It measures one editorial habit instead (see `03_DOUBLE_BOUNDARY.md`).

## The definition that binds now (FACT, README.md at 682962f5)

KSGT studies how context, information structure, discourse, syntax, register, and factual commitments become natural Korean prose. The deliverable is actual Korean prose judged by Korean readers; synthetic gate PASS counts, candidate-oracle coverage and edit-legitimacy theory are not evidence that the prose got better.

## Essence test for any change

A change earns its commit only if the commit message answers: which generation or revision decision does this change, for which reader? A tool that produces a new number without a decision is infrastructure at best, and it is recorded as infrastructure with a one-line reason and no research claim attached to it.

## Non-goals (hard)

| id | KSGT is not |
|---|---|
| NG-01 | an AI-detector evasion toolkit |
| NG-02 | a string blacklist or cliché dictionary as an end in itself |
| NG-03 | a general proposer, approval or governance theory |
| NG-04 | a Korean grammar-correction tool |
| NG-05 | an evaluator-science lab (KSGT-Judge is a bounded branch with its own ceiling) |
| NG-06 | a fresh human-recruitment programme (default is NO-FRESH-RECRUITMENT, DATA-FIRST) |
| NG-07 | a typography, design or output-format rulebook |
| NG-08 | one editor's taste promoted to "natural Korean" |

## Two guardrails that come straight from the essence

- Detector is not judge; style feature is not quality; context and meaning evidence come before defect claims (HOT constitution, lab Notion page).
- Uniform, conflict-free smoothness is the defect this lab exists to name. A device that removes variation to look clean is the same defect in a new coat.

## Where the essence lives in code

The axes, bands and flags of `03_DOUBLE_BOUNDARY.md` and the strata of `04_CONFOUND_GUARDS.md` are the only current instruments. If the essence above and an instrument disagree, the instrument is provisional; write the disagreement down as an AP entry.
