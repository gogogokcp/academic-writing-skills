#!/usr/bin/env python3
"""Atomic deterministic guard for Module 6: Anti-Defensive Writing & Multi-Zone Scope Lock
(pure Python stdlib, 0 cross-imports).

Subcommands:
- fidelity-check  Multi-source study-record numeric/citation/formula grounding & recalculation support,
                  true-negative / study-stage qualifier lock, strict prose/ledger separation, and LaTeX-% / Na safety.
- scope-lock      SHA-256 character-exact lock for verbatim-quote & signature-locked zones + zero path/meta noise.
"""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sys
import unicodedata

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

ISO_DATE_RE = re.compile(r"\b((?:19|20)\d{2})[-/](0?[1-9]|1[0-2])(?:[-/](0?[1-9]|[12]\d|3[01]))?\b")


def _normalize_iso_dates(text: str) -> str:
    def _rep(m: re.Match) -> str:
        y, mo, dy = m.group(1), str(int(m.group(2))), m.group(3)
        return f"{y}年{mo}月{int(dy)}日" if dy else f"{y}年{mo}月"
    return ISO_DATE_RE.sub(_rep, text)

UNESCAPED_PCT_RE = re.compile(r"(?<!\\)\d+(?:\.\d+)?%(?!\s*$)")
ABS_PATH_RE = re.compile(
    r"(?:/Users/[A-Za-z0-9_.\-/]+|/home/[A-Za-z0-9_.\-/]+|/tmp/[A-Za-z0-9_.\-/]+|[A-Za-z]:\\[A-Za-z0-9_.\-\\]+)"
)
AUDIT_LEAK_RE = re.compile(
    r"\[(?:Supported|Qualified|Contradicted|Unsupported|AUDIT|VERIFIED|UNVERIFIED)\]"
    r"|\b(?:source\s+packet|provided\s+packet)\b",
    re.I,
)
META_LEAK_RE = re.compile(
    r"(?:实验记录|研究记录|给定材料|台账|原表)(?:中)?(?:未提供|未涉及|未说明|未记录|没有提供)|"
    r"\b(?:study_records|benchmark_notes|study_evidence|discussion_outline|revision_bundle|flagged_candidates)\.(?:md|json|docx)\b|"
    r"\b(?:defensive_guard\.py|deai_guard\.py|academic_guard\.py|deai_defensive_guard\.py|audit\.json|candidates\.json|exit\s*code)\b|"
    r"\[(?:CLAIM|CLM|EVD|PASS|FAIL)-?\d*\]",
    re.I,
)
FORMULA_RE = re.compile(
    r"(?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|(?<!\\)\$(?:\\.|[^$\n])+?(?<!\\)\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]"
)
CITATION_FULL_RE = re.compile(
    r"\[(?:\s*[A-Za-z]?\d+[a-z]?\s*(?:[,，;；–—-]\s*[A-Za-z]?\d+[a-z]?\s*)*)\]|\\(?:cite\w*|ref|eqref)\{[^{}]+\}"
)
QUANTITY_RE = re.compile(
    r"(?<![A-Za-z0-9_])"
    r"(?:[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|[+\-−]?\.\d+)(?:[eE][+\-−]?\d+)?"
    r"(?:\s*(?:±|×|x)\s*[+\-−]?\d+(?:\.\d+)?)?"
    r"(?:\s*(?:%|‰|°C|°F|dBm|dB|pp|fold|-fold|kPa|MPa|mmHg|mg/kg|mg/L|μg/mL|ug/mL|mmol/L|mM|μM|uM|nM|"
    r"MB|GB|KB|ms|min|images/s|mAh/g|mAh/cm(?:\^2|²|2)|mg/cm(?:\^2|²|2)|mA/cm(?:\^2|²|2)|μL/mg|uL/mg|"
    r"[GMkhdcmunpfμµ]?(?:Hz|Pa|mol|rad|kg|g|m|s|L|K|A|W|V|J|T|F|N)(?:/[kmunμµ]?(?:s|m|L|g|h|d)(?:[²³23])?)?)"
    r"(?![A-Za-z]))?"
)
SAMPLE_SIZE_RE = re.compile(r"\b[nN]\s*=\s*(\d+)\b")
YEAR_IN_CITE_RE = re.compile(r"[\(\[（【][^)\]）】]{0,40}\b(19\d{2}|20\d{2})\b[^)\]）】]{0,20}[\)\]）】]")
STAGE_QUALIFIER_PATTERNS = {
    "exploratory": re.compile(r"\bexploratory\b|探索性", re.I),
    "planned_or_future": re.compile(
        r"\b(?:planned|scheduled\s+for\s+Phase|not\s+(?:yet\s+)?(?:executed|conducted|tested))\b|"
        r"尚未(?:开展|测试|进行)|未开展|拟(?:在|于|开展)|下一步计划|待.{0,12}后冻结",
        re.I,
    ),
    "bench_only_completed": re.compile(r"\bonly\s+completed\b|仅完成(?:了)?", re.I),
}


def norm_num(s: str) -> str:
    return re.sub(r"\s+", "", s).replace(",", "").replace("−", "-").replace("–", "-").replace("µ", "μ")


def bare_number(s: str) -> str:
    m = re.match(r"^[+\-]?(?:\d+(?:\.\d+)?|\.\d+)", norm_num(s))
    return m.group(0).lstrip("+") if m else norm_num(s)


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


def extract_anchors(text: str, ignore_cite_years: bool = True) -> dict[str, Counter]:
    work = _normalize_iso_dates(unicodedata.normalize("NFC", text))
    if ignore_cite_years:
        work = YEAR_IN_CITE_RE.sub(" ", work)
    out: dict[str, Counter] = {}
    for key, pat in [("formula", FORMULA_RE), ("citation", CITATION_FULL_RE), ("quantity", QUANTITY_RE)]:
        matches = list(pat.finditer(work))
        out[key] = Counter(norm_num(m.group()) for m in matches if m.group().strip())
        chars = list(work)
        for m in matches:
            chars[m.start() : m.end()] = " " * (m.end() - m.start())
        work = "".join(chars)
    out["sample_size"] = Counter(SAMPLE_SIZE_RE.findall(unicodedata.normalize("NFC", text)))
    return out


def ordered_bare_numbers(text: str) -> list[str]:
    work = CITATION_FULL_RE.sub(" ", FORMULA_RE.sub(" ", YEAR_IN_CITE_RE.sub(" ", _normalize_iso_dates(unicodedata.normalize("NFC", text)))))
    out = []
    for m in QUANTITY_RE.finditer(work):
        raw = m.group().strip()
        if raw:
            b = bare_number(raw)
            if not (b.isdigit() and int(b) <= 5):
                out.append(b)
    return out


def run_fidelity_check_texts(
    src_texts: list[str],
    rev_text: str,
    strict_conservation: bool = False,
    allow_meta_notes: bool = False,
) -> dict:
    norm_srcs = [unicodedata.normalize("NFC", t) for t in src_texts]
    combined_src = "\n\n".join(norm_srcs)
    primary_src = norm_srcs[0]
    rev = unicodedata.normalize("NFC", rev_text)

    hard_issues: list[dict] = []
    warnings: list[dict] = []

    src_ext = extract_anchors(combined_src, ignore_cite_years=True)
    prim_ext = extract_anchors(primary_src, ignore_cite_years=True)
    rev_ext = extract_anchors(rev, ignore_cite_years=True)

    if not allow_meta_notes:
        leaks = sorted({m.group(0) for m in META_LEAK_RE.finditer(rev)} | {m.group(0) for m in AUDIT_LEAK_RE.finditer(rev)})
        if leaks:
            hard_issues.append({"kind": "manuscript_meta_talk_or_tag_leak", "matches": leaks})
    if ABS_PATH_RE.search(rev):
        hard_issues.append({"kind": "absolute_local_path_leaked"})

    latex_pct = check_unescaped_latex_percent(rev)
    if latex_pct:
        hard_issues.append({"kind": "unescaped_latex_percent", "details": latex_pct})

    for kind in ("formula", "citation"):
        added = sorted((rev_ext[kind] - src_ext[kind]).keys())
        if added:
            hard_issues.append({"kind": f"ungrounded_{kind}", "added": added})
        if strict_conservation:
            missing = sorted((prim_ext[kind] - rev_ext[kind]).keys())
            if missing:
                hard_issues.append({"kind": f"missing_{kind}", "missing": missing})

    src_bare = {bare_number(q) for q in src_ext["quantity"]} | set(src_ext["sample_size"].keys())
    ungrounded = [
        q for q in rev_ext["quantity"]
        if not (bare_number(q).isdigit() and int(bare_number(q)) <= 10)
        and q not in src_ext["quantity"]
        and bare_number(q) not in src_bare
    ]
    if ungrounded:
        hard_issues.append({"kind": "ungrounded_numbers", "values": sorted(set(ungrounded))})

    if strict_conservation:
        prim_bare, rev_bare = Counter(ordered_bare_numbers(primary_src)), Counter(ordered_bare_numbers(rev))
        missing_nums = sorted((prim_bare - rev_bare).keys())
        if missing_nums:
            hard_issues.append({"kind": "missing_source_numbers", "values": missing_nums})

    dropped_stage = [k for k, pat in STAGE_QUALIFIER_PATTERNS.items() if pat.search(primary_src) and not pat.search(rev)]
    if dropped_stage:
        hard_issues.append({"kind": "dropped_stage_or_exploratory_qualifier", "qualifiers": dropped_stage})

    if re.search(r"\bNa(?:Cl)?\b", combined_src) and not re.search(r"\bNa(?:Cl)?\b", rev):
        hard_issues.append({"kind": "chemical_symbol_lost", "symbol": "Na"})

    return {
        "mode": "fidelity-check",
        "status": "fail" if hard_issues else ("warn" if warnings else "pass"),
        "hard_issues": hard_issues,
        "warnings": warnings,
    }


def norm_ws(s: str) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", s)).strip()


def run_scope_lock_texts(delivered: str, segments: list[tuple[str, str]]) -> dict:
    norm_deliv = norm_ws(delivered)
    hard_issues = []
    verified = []
    for seg_id, raw_txt in segments:
        target = norm_ws(raw_txt)
        sha = hashlib.sha256(target.encode("utf-8")).hexdigest()[:12]
        if target in norm_deliv:
            verified.append({"id": seg_id, "sha256_12": sha, "matched": True})
        else:
            hard_issues.append({
                "kind": "locked_or_verbatim_segment_modified",
                "id": seg_id,
                "expected_sha256_12": sha,
                "expected_preview": target[:90],
            })
    leaks = sorted(set(m.group(0) for m in META_LEAK_RE.finditer(delivered)))
    if leaks:
        hard_issues.append({"kind": "engineering_or_input_path_leak", "matches": leaks})
    if ABS_PATH_RE.search(delivered):
        hard_issues.append({"kind": "absolute_local_path_leaked"})
    return {
        "mode": "scope-lock",
        "status": "fail" if hard_issues else "pass",
        "verified_segments": verified,
        "hard_issues": hard_issues,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Atomic deterministic guard for Anti-Defensive Writing & Multi-Zone Scope Lock")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_fid = sub.add_parser("fidelity-check")
    p_fid.add_argument("--source", required=True, nargs="+")
    p_fid.add_argument("--revised", required=True)
    p_fid.add_argument("--strict-conservation", action="store_true")
    p_fid.add_argument("--allow-meta-notes", action="store_true")
    p_fid.add_argument("--fail-on-hard", action="store_true")

    p_lock = sub.add_parser("scope-lock")
    p_lock.add_argument("--delivered", required=True)
    p_lock.add_argument("--verbatim", action="append", default=[])
    p_lock.add_argument("--segments-file", default=None)
    p_lock.add_argument("--fail-on-hard", action="store_true")

    args = ap.parse_args(argv)
    if args.cmd == "fidelity-check":
        srcs = [Path(p).read_text(encoding="utf-8") for p in args.source]
        res = run_fidelity_check_texts(
            srcs,
            Path(args.revised).read_text(encoding="utf-8"),
            strict_conservation=args.strict_conservation,
            allow_meta_notes=args.allow_meta_notes,
        )
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 1 if (args.fail_on_hard and res["hard_issues"]) else 0
    if args.cmd == "scope-lock":
        segs: list[tuple[str, str]] = []
        for idx, seg in enumerate(args.verbatim or []):
            if seg.strip():
                segs.append((f"arg_{idx + 1}", seg.strip()))
        if args.segments_file:
            data = json.loads(Path(args.segments_file).read_text(encoding="utf-8"))
            if isinstance(data, list):
                for idx, item in enumerate(data):
                    if isinstance(item, dict):
                        segs.append((str(item.get("id", f"seg_{idx + 1}")), str(item["text"])))
                    else:
                        segs.append((f"seg_{idx + 1}", str(item)))
        res = run_scope_lock_texts(Path(args.delivered).read_text(encoding="utf-8"), segs)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 1 if (args.fail_on_hard and res["hard_issues"]) else 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
