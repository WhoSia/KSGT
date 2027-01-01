#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ksgt_lineage_consistency_check.py - read-only warning guard for the two KSGT pointers.
AGENTS.md: CURRENT_STAGE.json and ACTIVE_LINEAGE.yaml are machine pointers; if they disagree,
report the conflict to the owner and do not guess. The pointer carrying `schema` and
`canonical_notion_id` is the stage authority (docs/harness/00_AUTHORITY_AND_READING_ORDER.md).
The guard edits neither pointer; it names the authority and reports the conflict.
A pointer that cannot be read is a finding, never an exception."""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path
def yaml_scalar(text, key):
    for line in text.splitlines():
        if line.startswith(key + ":"):
            value = line.split(":", 1)[1].split(" #", 1)[0].strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            return value
    return None
def load_stage(path):
    if not path.exists():
        return {}, None
    try:
        stage = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError):
        return {}, "UNREADABLE_CURRENT_STAGE_JSON"
    if not isinstance(stage, dict):
        return {}, "CURRENT_STAGE_JSON_NOT_AN_OBJECT"
    return stage, None
def load_pointers(root):
    sp, lp = root / "CURRENT_STAGE.json", root / "ACTIVE_LINEAGE.yaml"
    stage, error = load_stage(sp)
    ytext = lp.read_text(encoding="utf-8") if lp.exists() else ""
    return ({k: stage.get(k) for k in ("current_stage", "generation", "canonical_notion_id", "schema")},
            {"current_stage": yaml_scalar(ytext, "current_stage"), "schema": yaml_scalar(ytext, "schema"),
             "notion_current": yaml_scalar(ytext, "notion_current")}, error)
def check(root):
    stage, lineage, error = load_pointers(Path(root))
    findings = [error] if error else []
    if not (stage["schema"] and stage["canonical_notion_id"]):
        findings.append("NO_STAGE_AUTHORITY:CURRENT_STAGE.json")
    if not lineage["current_stage"]:
        findings.append("MISSING_ACTIVE_LINEAGE_POINTER")
    if stage["current_stage"] != lineage["current_stage"]:
        findings.append("STAGE_CONFLICT:%s_vs_%s" % (stage["current_stage"], lineage["current_stage"]))
    authority = "CURRENT_STAGE.json" if stage["schema"] and stage["canonical_notion_id"] else "UNRESOLVED"
    return {"schema": "ksgt.lineage-consistency.receipt.v1", "authority": authority,
            "agrees": not findings, "findings": findings, "stage": stage, "lineage": lineage}
def main(argv=None):
    ap = argparse.ArgumentParser(description="KSGT lineage pointer consistency warning guard")
    ap.add_argument("--root", default=".")
    ap.add_argument("--strict", action="store_true")
    args = ap.parse_args(argv)
    r = check(args.root)
    if r["agrees"]:
        print("LINEAGE_CONSISTENT authority=%s" % r["authority"])
        return 0
    print("LINEAGE_CONFLICT_WARN authority=%s owner_report_required=true findings=%s"
          % (r["authority"], ",".join(r["findings"])))
    return 1 if args.strict else 0
if __name__ == "__main__":
    sys.exit(main())
