# 10 — Maintenance: how this harness grows, changes and shrinks

## Adding a rule

1. Give it an id in the grammar of `docs/harness/spec/ksgt_harness_manifest.v1.json` (`DP`, `NG`, `AP`, `P`, `I`, `Q`, `F`, `L-ARC` plus two digits).
2. Add the row to its module page and the object to the matching `docs/harness/spec/*.v1.json`.
3. Run `python3 tools/ksgt_harness_guard.py --root .` and `node --test experiments/g10-p1/*.test.cjs`.
4. Commit one file per commit, 100 changed lines or fewer, `WhoSia` identity, no trailer.

## Pruning (DP-14)

When a rule can no longer name the decision it changes, delete it rather than leave it in place. When a new row makes an old row redundant, fold the old row into the new one and keep the id in a "superseded by" note. Length is not value. A harness that only grows becomes noise the next model skips.

One-in, one-out check before a version bump: is any current row now false, duplicate or unused?

## Versioning

| change | bump |
|---|---|
| wording fix, same meaning | patch (1.0.x) |
| new ids or new module file | minor (1.x.0) |
| an id changes meaning, or a rule is reversed | major (x.0.0) |

Record the bump in the manifest `version` field and in the change table below.

## Archive-sourced rows

An `L-ARC` row carries the drive file name and line. When the archive export is refreshed, re-check the line before citing it.

## What stays outside this directory

- `AGENTS.md` binds and is edited only with the owner's direction.
- `CURRENT_STAGE.json` and `ACTIVE_LINEAGE.yaml` are machine pointers and live outside this harness.
- The automation workflows under `.github/workflows/` are not changed by a harness round.

## Change log

| version | date | change |
|---|---|---|
| 1.0.0 | 2027-01-01 | first harness directory: 12 module pages, 6 spec files, Python and Node guards, archive lessons |
| 1.0.1 | 2027-01-01 | pointer additions only: lineage guard in the README commands and the authority page, set-valued checker beside the set-valued lesson; no id changes |

## Guard invariants (machine-checked)

- every id is unique across all spec files;
- every id appears on its module page;
- every path listed in the manifest exists, and every markdown file under `docs/harness` is listed;
- no spec or guard output carries a composite `score` key;
- gate bands stay ordered and the default stratum stays `written`.
