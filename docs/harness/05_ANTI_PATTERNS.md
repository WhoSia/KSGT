# 05 — Anti-patterns (AP)

Each entry is a failure seen or foreseeable in this lab. When a new one happens, add the row and check whether an old row is now subsumed (`10_MAINTENANCE.md`).

| id | anti-pattern | what it does | instead |
|---|---|---|---|
| AP-01 | Single composite score | a weighted sum hides which axis failed | report axes separately (DP-01) |
| AP-02 | Global baseline for written prose | over-corrects written register (5 flags where written gives 0) | stratum `written` (DP-03) |
| AP-03 | Optimising a band | adds fragment lines to lift CV; aestheticism | fix at paragraph level, re-run only to confirm |
| AP-04 | Synthetic PASS as quality evidence | treats a gate PASS as prose quality | state the ceiling: no reader, no quality claim |
| AP-05 | Fresh comparator or planted number as human evidence | fabricates a standard | existing corpora and published ratings first |
| AP-06 | Tuning a threshold after results | makes the falsifier unfalsifiable | freeze before the run (DP-05) |
| AP-07 | Occurrence count quoted as de-duplicated | inflates volume by ~1.76x | give both figures and their level |
| AP-08 | Format stratum as gate baseline | recovers no false positives, flips a third of verdicts | csv/json as diagnosis only |
| AP-09 | Silent fallback of an unknown stratum to global | hides a missing baseline | `NO_STRATUM_MATCH`, exit 2 |
| AP-10 | Token match treated as a defect claim | string blacklist logic | context and meaning evidence first (NG-02) |
| AP-11 | Editing a file another ticket owns | breaks pending review | read only; note the owner ticket |
| AP-12 | Stacking dated status lines in README | turns the current state into a history log | replace the status text; history lives in Git |
| AP-13 | Deleting without a byte-verified copy | permanent evidence loss | verify, then delete, pointer left behind |
| AP-14 | Adding a stricter instruction as progress | raised cost, dropped facts in the archive record | a rule must name the decision it changes (DP-14) |
| AP-15 | One editor's taste written as "natural Korean" | turns a preference into a law | owner taste is the object of study (DP-12) |
| AP-16 | Reading prose the owner did not hand over | privacy and rights breach | never read or quote it |
| AP-17 | One merged lump, or empty line-split commits | hides the review unit; commit count as progress | one file, 100 changed lines or fewer (DP-06) |
| AP-18 | Adding a new document instead of extending | document sprawl | extend the existing page or module (AGENTS.md) |
| AP-19 | Filling a missing number by plausibility | invents a fact | leave it UNVERIFIED and say so |
| AP-20 | Using KSGT's own earlier result as independent evidence | self-donation | label it a positive-control donor only (DP-11) |
