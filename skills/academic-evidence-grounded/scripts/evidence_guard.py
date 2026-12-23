#!/usr/bin/env python3
"""Atomic deterministic guard for Module 2: Literature Evidence & Citation Grounding (pure Python stdlib, 0 cross-imports).

Checks:
- Zero leaked internal 4-state audit tags ([Supported], [Qualified], [Contradicted], [Unsupported]) in prose
- Zero source-packet / ledger / script-name meta-language leakage
- Zero local absolute path leakage & balanced Chinese fullwidth parentheses
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sys

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

ABS_PATH_RE = re.compile(
    r"(?:/Users/[A-Za-z0-9_.\-/]+|/home/[A-Za-z0-9_.\-/]+|/tmp/[A-Za-z0-9_.\-/]+|[A-Za-z]:\\[A-Za-z0-9_.\-\\]+)"
)
AUDIT_OR_META_LEAK_RE = re.compile(
    r"\[(?:Supported|Qualified|Contradicted|Unsupported|AUDIT|VERIFIED|UNVERIFIED|CLAIM-?\d*|CLM-?\d*|EVD-?\d*)\]|"
    r"\b(?:source\s+packet|provided\s+packet|experiment_and_literature_packet|evidence_guard\.py|academic_guard\.py|exit\s*code)\b|"
    r"(?:实验记录|研究记录|给定材料|台账)(?:中)?(?:未提供|未涉及|未说明)",
    re.I,
)


def run_evidence_check(rev: str) -> dict:
    errors: list[str] = []
    if AUDIT_OR_META_LEAK_RE.search(rev):
        errors.append("audit_or_meta_tag_leaked")
    if ABS_PATH_RE.search(rev):
        errors.append("absolute_local_path_leaked")
    if rev.count("（") != rev.count("）"):
        errors.append(f"unbalanced_zh_parens: open={rev.count('（')} close={rev.count('）')}")
    return {"ok": len(errors) == 0, "errors": errors, "warnings": []}


def main(argv: list[str] | None = None) -> int:
    raw = list(sys.argv[1:] if argv is None else argv)
    if raw and raw[0] == "evidence-check":
        raw = raw[1:]
    ap = argparse.ArgumentParser(description="Atomic deterministic guard for literature evidence & citation checking")
    ap.add_argument("--rev", required=True, help="Revised manuscript / review deliverable path")
    args = ap.parse_args(raw)
    res = run_evidence_check(Path(args.rev).read_text(encoding="utf-8"))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
