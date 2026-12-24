#!/usr/bin/env python3
"""Atomic deterministic guard for Module 1: Academic Language Polishing (pure Python stdlib, 0 cross-imports).

Checks:
- Numeric multiset conservation & single-sentence numeric order lock (--allow-reorder optional)
- LaTeX \\cite / \\ref / \\eqref / \\label conservation & unescaped-% truncation block
- Case-sensitive chemical Na symbol protection & balanced Chinese fullwidth parentheses
- Zero leaked internal audit tags, task-ledger meta-talk, script names, or local absolute paths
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
UNESCAPED_PCT_RE = re.compile(r"(?<!\\)\d+(?:\.\d+)?%(?!\s*$)")
ABS_PATH_RE = re.compile(
    r"(?:/Users/[A-Za-z0-9_.\-/]+|/home/[A-Za-z0-9_.\-/]+|/tmp/[A-Za-z0-9_.\-/]+|[A-Za-z]:\\[A-Za-z0-9_.\-\\]+)"
)
AUDIT_OR_META_LEAK_RE = re.compile(
    r"\[(?:Supported|Qualified|Contradicted|Unsupported|AUDIT|VERIFIED|UNVERIFIED|CLAIM-?\d*|EVD-?\d*)\]|"
    r"\b(?:source\s+packet|provided\s+packet|polish_guard\.py|academic_guard\.py|writing_guard(?:_v3)?\.py|exit\s*code)\b|"
    r"(?:实验记录|研究记录|给定材料|台账)(?:中)?(?:未提供|未涉及|未说明)",
    re.I,
)


def extract_numbers(text: str, ignore_years: bool = True) -> list[str]:
    cleaned = CITE_RE.sub(" ", text).replace(r"\%", "%")
    if ignore_years:
        cleaned = YEAR_RE.sub(" ", cleaned)
    return [m.group(0).lstrip("+") for m in NUM_RE.finditer(cleaned)]


def extract_latex_commands(text: str) -> Counter[str]:
    return Counter(re.findall(r"\\(?:cite[a-zA-Z]*|ref|eqref|label)\{[^}]+\}", text))


def check_unescaped_latex_percent(text: str) -> list[str]:
    issues: list[str] = []
    if not re.search(r"\\(?:begin|section|subsection|cite|ref|textbf|emph)\{", text):
        return issues
    for idx, line in enumerate(text.splitlines(), 1):
        if line.lstrip().startswith("%"):
            continue
        code_part = re.split(r"(?<!\\)\s+%", line, maxsplit=1)[0]
        for m in UNESCAPED_PCT_RE.finditer(code_part):
            issues.append(f"L{idx}: unescaped LaTeX percent '{m.group(0)}' (use '\\%')")
    return issues


def run_polish_check(src: str, rev: str, allow_reorder: bool = False) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    s_nums = extract_numbers(src, ignore_years=True)
    r_nums = extract_numbers(rev, ignore_years=True)
    cs, cr = Counter(s_nums), Counter(r_nums)
    missing = list((cs - cr).elements())
    added = list((cr - cs).elements())
    dropped_unique = [x for x in cs if cr[x] == 0]
    unseen_added = [x for x in cr if cs[x] == 0]

    # Pure Discussion de-duplication (every distinct source number survives >=1x, zero increases)
    # or pure summary restatement of an already-present number (zero decreases, zero unseen numbers)
    # emits a warning; ANY dropped unique number, unseen number, or simultaneous decrease+increase (substitution) is a hard error!
    if missing and not added and not dropped_unique:
        warnings.append(f"deduplicated_repeated_numbers: {missing[:10]}")
    elif added and not missing and not unseen_added:
        warnings.append(f"restated_existing_numbers: {added[:10]}")
    else:
        if missing:
            errors.append(f"missing_numbers: {missing[:10]}")
        if added:
            errors.append(f"added_numbers: {added[:10]}")

    if not errors and len(s_nums) == len(r_nums) and s_nums != r_nums:
        if allow_reorder:
            warnings.append("numeric_order_rearranged_across_clauses")
        else:
            errors.append(f"numeric_order_swapped: src={s_nums[:12]} vs rev={r_nums[:12]}")

    sc, rc = extract_latex_commands(src), extract_latex_commands(rev)
    if sc != rc:
        miss = list((sc - rc).elements())
        add = list((rc - sc).elements())
        if miss:
            errors.append(f"missing_latex_refs: {miss[:8]}")
        if add:
            errors.append(f"added_latex_refs: {add[:8]}")

    errors.extend(check_unescaped_latex_percent(rev))
    src_na, rev_na = len(re.findall(r"\bNa\b", src)), len(re.findall(r"\bNa\b", rev))
    if src_na > 0 and rev_na < src_na:
        errors.append(f"chemical_Na_dropped: src={src_na} rev={rev_na}")
    if rev.count("（") != rev.count("）"):
        errors.append(f"unbalanced_zh_parens: open={rev.count('（')} close={rev.count('）')}")
    if AUDIT_OR_META_LEAK_RE.search(rev):
        errors.append("audit_or_meta_tag_leaked")
    if ABS_PATH_RE.search(rev):
        errors.append("absolute_local_path_leaked")
    return {"ok": len(errors) == 0, "errors": errors, "warnings": warnings}


def main(argv: list[str] | None = None) -> int:
    raw = list(sys.argv[1:] if argv is None else argv)
    if raw and raw[0] == "polish-check":
        raw = raw[1:]
    ap = argparse.ArgumentParser(description="Atomic deterministic guard for academic language polishing")
    ap.add_argument("--src", required=True, help="Source manuscript path")
    ap.add_argument("--rev", required=True, help="Polished output path")
    ap.add_argument("--allow-reorder", action="store_true", help="Allow cross-clause numeric order shift")
    args = ap.parse_args(raw)
    res = run_polish_check(
        Path(args.src).read_text(encoding="utf-8"),
        Path(args.rev).read_text(encoding="utf-8"),
        allow_reorder=args.allow_reorder,
    )
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
