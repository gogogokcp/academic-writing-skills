#!/usr/bin/env python3
"""Atomic deterministic guard for Module 4: Results & Discussion Drafting (pure Python stdlib, 0 cross-imports).

Checks:
- Multiple-testing (Bonferroni / FDR / BH / Holm) unadjusted raw-p false-significance block
- Negated-causal exemption ("does not prove" produces 0 false alarm)
- Zero Chinese/English task-ledger meta-language ("实验记录未提供…", source packet, script names) in prose
- Case-sensitive chemical Na conservation & study-stage qualifier warning
"""
from __future__ import annotations

import argparse
import csv
import io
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
    r"\[(?:Supported|Qualified|Contradicted|Unsupported|AUDIT|VERIFIED|UNVERIFIED|CLAIM-?\d*|EVD-?\d*)\]|"
    r"\b(?:source\s+packet|provided\s+packet|experiment_and_literature_packet|results_guard\.py|academic_guard\.py|exit\s*code)\b|"
    r"(?:实验记录|研究记录|给定材料|台账|原表)(?:中)?(?:未提供|未涉及|未说明|未记录|没有提供)",
    re.I,
)
MTC_RE = re.compile(r"\b(?:Bonferroni|FDR|Benjamini[-–]Hochberg|Holm|q[-_ ]?value|p_?adj|adjusted\s+p)\b|多重检验|校正后", re.I)
RAW_P_LT05_RE = re.compile(
    r"(?:unadjusted|raw|nominal|未校正|原始)\s*[pP]\s*(?:[=<≤]|was|is|为)?\s*0?\.0[0-4]\d*",
    re.I,
)
ADJ_P_LT05_RE = re.compile(
    r"(?:adjusted|Holm|FDR|Bonferroni|Benjamini[-–]Hochberg|校正后)[^,;()（）]{0,24}?[pPqQ]\s*[=<≤]\s*0?\.0[0-4]\d*",
    re.I,
)
NEGATED_SIG_EN_RE = re.compile(
    r"\b(?:not|no|never|neither|nor|non[- ]?|without|"
    r"fail(?:s|ed)?\s+to\s+(?:be|reach|achieve|show)|"
    r"did\s+not\s+(?:reach|achieve|show)|was\s+not|were\s+not|is\s+not|are\s+not)\b"
    r"[^,;()]{0,30}?\bsignificant(?:ly|ce)?\b",
    re.I,
)
NEGATED_SIG_ZH_RE = re.compile(r"(?:未达|未见|无|不|非|没有)[^，。；（）()]{0,10}?显著")


def _has_unadjusted_raw_p_false_significance(rev: str) -> bool:
    for sent in re.split(r"(?:(?<!\d)\.(?!\d)|[!?。！？;\n])+", rev):
        if not sent.strip() or not RAW_P_LT05_RE.search(sent):
            continue
        if ADJ_P_LT05_RE.search(sent):
            continue
        cleaned = NEGATED_SIG_EN_RE.sub(" ", sent)
        cleaned = NEGATED_SIG_ZH_RE.sub(" ", cleaned)
        if re.search(r"\bsignificant(?:ly)?\b|显著", cleaned, re.I):
            return True
    return False


def _detect_omitted_csv_rows(src: str, rev: str) -> list[str]:
    lines = [ln.strip() for ln in src.strip().splitlines() if ln.strip()]
    if len(lines) < 3 or ("," not in lines[0] and "\t" not in lines[0]):
        return []
    delim = "\t" if "\t" in lines[0] and "," not in lines[0] else ","
    try:
        rows = list(csv.reader(io.StringIO("\n".join(lines)), delimiter=delim))
    except Exception:
        return []
    if len(rows) < 3 or len(rows[0]) < 2:
        return []
    omitted: list[str] = []
    for r in rows[1:]:
        if not r or not r[0].strip():
            continue
        label = r[0].strip()
        if len(label) < 2 or re.match(r"^[-+]?\d+(?:\.\d+)?$", label):
            continue
        if re.match(r"^[A-Za-z][A-Za-z0-9 _\-]*$", label):
            if not re.search(rf"\b{re.escape(label)}\b", rev, re.I):
                omitted.append(label)
        elif label not in rev:
            omitted.append(label)
    return omitted
CAUSAL_RE = re.compile(r"\b(proves?|proved|causes?|caused|determines?|determined)\b", re.I)
NEG_WINDOW_RE = re.compile(
    r"\b(?:not|no|never|cannot|can't|did\s+not|does\s+not|do\s+not|fail(?:s|ed)?\s+to|unlikely\s+to|without)\s+$",
    re.I,
)
STAGE_QUALIFIER_PATTERNS = {
    "exploratory": re.compile(r"\bexploratory\b|探索性", re.I),
    "planned_or_future": re.compile(
        r"\b(?:planned|scheduled\s+for\s+Phase|not\s+(?:yet\s+)?(?:executed|conducted|tested))\b|"
        r"尚未(?:开展|测试|进行)|未开展|拟(?:在|于|开展)|下一步计划",
        re.I,
    ),
    "bench_only_completed": re.compile(r"\bonly\s+completed\b|仅完成(?:了)?", re.I),
}


def run_results_check(src: str, rev: str) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    if AUDIT_OR_META_LEAK_RE.search(rev):
        errors.append("audit_or_meta_tag_leaked")
    if ABS_PATH_RE.search(rev):
        errors.append("absolute_local_path_leaked")
    if MTC_RE.search(src + "\n" + rev) and _has_unadjusted_raw_p_false_significance(rev):
        errors.append("multiple_testing_raw_p_claimed_significant")
    omitted_rows = _detect_omitted_csv_rows(src, rev)
    if omitted_rows:
        warnings.append(f"omitted_source_table_rows: {omitted_rows[:8]}")
    src_na, rev_na = len(re.findall(r"\bNa\b", src)), len(re.findall(r"\bNa\b", rev))
    if src_na > 0 and rev_na < src_na:
        errors.append(f"chemical_Na_dropped: src={src_na} rev={rev_na}")
    if rev.count("（") != rev.count("）"):
        errors.append(f"unbalanced_zh_parens: open={rev.count('（')} close={rev.count('）')}")

    dropped_stage = [k for k, pat in STAGE_QUALIFIER_PATTERNS.items() if pat.search(src) and not pat.search(rev)]
    if dropped_stage:
        warnings.append(f"dropped_stage_or_exploratory_qualifier: {dropped_stage}")

    causals: list[str] = []
    for m in CAUSAL_RE.finditer(rev):
        prefix = rev[max(0, m.start() - 32) : m.start()]
        if not NEG_WINDOW_RE.search(prefix):
            causals.append(m.group(0))
    if causals:
        warnings.append(f"unexempted_strong_causal_terms: {causals[:6]}")
    return {"ok": len(errors) == 0, "errors": errors, "warnings": warnings}


def main(argv: list[str] | None = None) -> int:
    raw = list(sys.argv[1:] if argv is None else argv)
    if raw and raw[0] == "results-check":
        raw = raw[1:]
    ap = argparse.ArgumentParser(description="Atomic deterministic guard for Results & Discussion drafting")
    ap.add_argument("--src", required=True, help="Source table / log path")
    ap.add_argument("--rev", required=True, help="Drafted Results & Discussion path")
    args = ap.parse_args(raw)
    res = run_results_check(Path(args.src).read_text(encoding="utf-8"), Path(args.rev).read_text(encoding="utf-8"))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
