#!/usr/bin/env python3
"""Atomic deterministic guard for Module 3: Manuscript Structure & Logic Review (pure Python stdlib, 0 cross-imports).

Checks:
- Zero local absolute path deadlinks (/Users/..., /home/..., /tmp/...)
- Zero internal audit tag or script/ledger meta-language leakage
- Balanced Chinese fullwidth parentheses & optional numeric conservation when direct editing is authorized
"""
from __future__ import annotations

import argparse
from collections import Counter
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

YEAR_RE = re.compile(r"\b(?:19|20)\d{2}\b")
CITE_RE = re.compile(r"\\cite[a-zA-Z]*\{[^}]+\}|\[[0-9,\s\-–]+\]")
NUM_RE = re.compile(r"(?<![A-Za-z_])[-+]?\d+(?:\.\d+)?%?(?![A-Za-z_])")
ABS_PATH_RE = re.compile(
    r"(?:/Users/[A-Za-z0-9_.\-/]+|/home/[A-Za-z0-9_.\-/]+|/tmp/[A-Za-z0-9_.\-/]+|[A-Za-z]:\\[A-Za-z0-9_.\-\\]+)"
)
AUDIT_OR_META_LEAK_RE = re.compile(
    r"\[(?:Supported|Qualified|Contradicted|Unsupported|AUDIT|VERIFIED|UNVERIFIED)\]|"
    r"\b(?:source\s+packet|provided\s+packet|structure_guard\.py|academic_guard\.py|exit\s*code)\b",
    re.I,
)


def _extract_numbers(text: str) -> list[str]:
    cleaned = YEAR_RE.sub(" ", CITE_RE.sub(" ", text))
    return [m.group(0).lstrip("+") for m in NUM_RE.finditer(cleaned)]


def run_structure_check(src: str, rev: str, review_only: bool = False) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    if ABS_PATH_RE.search(rev):
        errors.append("absolute_local_path_leaked")
    if AUDIT_OR_META_LEAK_RE.search(rev):
        errors.append("audit_or_meta_tag_leaked")
    if rev.count("（") != rev.count("）"):
        errors.append(f"unbalanced_zh_parens: open={rev.count('（')} close={rev.count('）')}")
    if not review_only and src:
        cs, cr = Counter(_extract_numbers(src)), Counter(_extract_numbers(rev))
        missing = list((cs - cr).elements())
        added = list((cr - cs).elements())
        if missing:
            errors.append(f"missing_numbers: {missing[:10]}")
        if added:
            errors.append(f"added_numbers: {added[:10]}")
    return {"ok": len(errors) == 0, "errors": errors, "warnings": warnings}


def main(argv: list[str] | None = None) -> int:
    raw = list(sys.argv[1:] if argv is None else argv)
    if raw and raw[0] == "structure-check":
        raw = raw[1:]
    ap = argparse.ArgumentParser(description="Atomic deterministic guard for manuscript structure & logic review")
    ap.add_argument("--src", default="", help="Optional source manuscript path")
    ap.add_argument("--rev", required=True, help="Review report or revised manuscript path")
    ap.add_argument("--review-only", action="store_true", help="Report-only mode (skip source/rev numeric diff)")
    args = ap.parse_args(raw)
    src_t = Path(args.src).read_text(encoding="utf-8") if args.src else ""
    res = run_structure_check(src_t, Path(args.rev).read_text(encoding="utf-8"), review_only=args.review_only)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
