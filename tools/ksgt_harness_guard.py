#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ksgt_harness_guard.py - machine checks for the KSGT harness (stdlib only, 0 model calls).

validate(root) returns error strings (empty = OK): manifest paths exist and every
docs/harness/*.md is listed; spec schemas start with ksgt.harness.; ids follow the manifest
grammar and are unique; every id appears on its module page; every ref resolves; gate bands
stay ordered and the default stratum is a real stratum; no spec object carries a score key.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
MANIFEST = "docs/harness/spec/ksgt_harness_manifest.v1.json"


def _has_score_key(obj) -> bool:
    if isinstance(obj, dict):
        return "score" in obj or any(_has_score_key(v) for v in obj.values())
    if isinstance(obj, list):
        return any(_has_score_key(v) for v in obj)
    return False


def check_gates(gates: dict) -> list:
    errs = []
    edges = [b.get("upper_lt", b.get("upper_le", b.get("upper_gt"))) for b in gates.get("bands", [])]
    if not edges or any(e is None for e in edges) or edges != sorted(edges):
        errs.append("gate bands are not ordered with a single edge each")
    if gates.get("default_stratum") not in gates.get("strata", []):
        errs.append("gate default stratum is not in strata")
    if gates.get("default_stratum") in gates.get("unavailable_strata", []):
        errs.append("gate default stratum is marked unavailable")
    if "score" in gates:
        errs.append("gate spec carries a score key")
    return errs


def check_specs(manifest: dict, specs: dict, pages: dict) -> list:
    errs, seen, refs = [], {}, []
    pattern = re.compile(manifest.get("id_pattern", "^$"))
    for rel, spec in specs.items():
        if not str(spec.get("schema", "")).startswith("ksgt.harness."):
            errs.append("bad schema in %s" % rel)
        if _has_score_key(spec):
            errs.append("score key in %s" % rel)
    for rel, spec in specs.items():
        for item in spec.get("items", []):
            sid = item.get("id", "")
            if not pattern.match(sid):
                errs.append("bad id grammar: %s" % sid)
            if sid in seen:
                errs.append("duplicate id: %s (%s, %s)" % (sid, seen[sid], rel))
            seen[sid] = rel
            module = item.get("module", spec.get("module", ""))
            if not pages.get(module, "").count(sid):
                errs.append("id %s not on its module page %s" % (sid, module))
            refs.extend((sid, r) for r in item.get("refs", []))
        if spec.get("schema") == "ksgt.harness.gates.v1":
            errs.extend(check_gates(spec))
    errs.extend("%s refers to unknown id %s" % (sid, ref) for sid, ref in refs if ref not in seen)
    return errs


def validate(root: Path) -> list:
    mpath = root / MANIFEST
    if not mpath.exists():
        return ["missing manifest: %s" % MANIFEST]
    manifest = json.loads(mpath.read_text(encoding="utf-8"))
    errs = [] if manifest.get("schema") == "ksgt.harness.manifest.v1" else ["manifest schema mismatch"]
    listed_paths = list(manifest.get("modules", [])) + list(manifest.get("spec_files", []))
    listed_paths += list(manifest.get("guards", {}).values())
    errs.extend("listed path missing: %s" % rel for rel in listed_paths if not (root / rel).exists())
    listed = {p for p in manifest.get("modules", []) if p.endswith(".md")}
    on_disk = {p.relative_to(root).as_posix() for p in (root / "docs" / "harness").glob("*.md")}
    errs.extend("markdown not listed in manifest: %s" % x for x in sorted(on_disk - listed))
    specs = {rel: json.loads((root / rel).read_text(encoding="utf-8"))
             for rel in manifest.get("spec_files", []) if (root / rel).exists()}
    pages = {rel: ((root / rel).read_text(encoding="utf-8") if (root / rel).exists() else "")
             for rel in manifest.get("modules", [])}
    errs.extend(check_specs(manifest, specs, pages))
    return errs


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="KSGT harness guard: spec to markdown sync")
    ap.add_argument("--root", default=".")
    errs = validate(Path(ap.parse_args(argv).root))
    if errs:
        print("\n".join("ERROR " + e for e in errs))
        return 1
    print("HARNESS_GUARD_OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
