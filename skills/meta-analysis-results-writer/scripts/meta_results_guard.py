#!/usr/bin/env python3
"""Deterministic RoB 2 five-domain counter, OR/CI/P mathematical consistency verifier,
and PRISMA meta-analysis results guard (pure stdlib).

Subcommands:
1. `rob2-audit --csv <rob2.csv>`: exact per-domain Low / Some concerns / High counts & multi-high study overlap.
2. `draft-audit --draft <draft.md>`: pre-writing audit of an input draft to catch OR/RR/HR/SMD/MD + 95% CI vs P-value
   mathematical self-contradictions, weighting terminology discrepancies (Mantel-Haenszel vs Inverse-Variance),
   inverted funnel SE axis reversals, and undecoded HTML entities.
3. `text-check --rev <revised.md>`: pre-delivery gate verifying clean output (zero path leak, zero HTML entities,
   zero inverted funnel SE reversal, mathematical consistency of reported pooled estimates in revised prose).
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

ABS_PATH_RE = re.compile(r"(?:/Users/[A-Za-z0-9_.\-/]+|/home/[A-Za-z0-9_.\-/]+|/tmp/[A-Za-z0-9_.\-/]+)")
HTML_ENTITY_RE = re.compile(
    r"&(?:lt|gt|amp|plusmn|times|nbsp|le|ge|minus|alpha|beta|chi|tau|mdash|ndash|#\d+|#x[0-9a-fA-F]+);",
    re.I,
)
EFFECT_CI_RE = re.compile(r"\b(?:OR|RR|HR|IRR|SMD|MD|WMD)\s*=?\s*[-+]?\d+(?:\.\d+)?[^.\n]{0,50}(?:95%\s*CI|CI)", re.I)
I2_RE = re.compile(r"(?:I\^?2|I²)\s*=\s*\d+(?:\.\d+)?%", re.I)

FUNNEL_SE_REVERSED_PATTERNS = [
    re.compile(r"(?:top|apex)\s+of\s+the\s+funnel(?:(?!(?:\bbottom\b|\bbase\b|[.\n])).){0,70}\b(?:larger?\s+SE|larger?\s+standard\s+error|smaller?\s+sample|lower\s+precision)", re.I),
    re.compile(r"(?:bottom|base)\s+of\s+the\s+funnel(?:(?!(?:\btop\b|\bapex\b|[.\n])).){0,70}\b(?:smaller?\s+SE|smaller?\s+standard\s+error|larger?\s+sample|higher\s+precision)", re.I),
    re.compile(r"(?:漏斗图)?顶部(?:(?!(?:底部|[。；\n])).){0,40}(?:标准误较大|SE\s*较大|大\s*SE|小样本|精度较低)"),
    re.compile(r"(?:漏斗图)?底部(?:(?!(?:顶部|[。；\n])).){0,40}(?:标准误较小|SE\s*较小|小\s*SE|大样本|高精度|精度较高)"),
]

# Captures: measure (OR/RR/HR/IRR/SMD/MD/WMD), point estimate, 95% CI lower, 95% CI upper, optional p operator & p value
STAT_TUPLE_RE = re.compile(
    r"\b(?P<measure>OR|RR|HR|IRR|SMD|MD|WMD|Hedges'?\s*g)\s*(?:=|:|\s)\s*(?P<est>[-+]?\d+(?:\.\d+)?)"
    r"[^.\n;；]{0,35}?(?:95%\s*CI|CI)\s*[,:：=（(\[]*\s*(?P<low>[-+]?\d+(?:\.\d+)?)\s*(?:to|–|—|-|~|～|,)\s*(?P<high>[-+]?\d+(?:\.\d+)?)"
    r"(?:[^.\n)]{0,35}?\b[pP]\s*(?P<pop>[=<>≤≥])\s*(?P<pval>0?\.\d+|\d+\.\d+e-\d+))?",
)

RATIO_MEASURES = {"OR", "RR", "HR", "IRR"}
Z_975 = 1.959963984540054


def _strip_fenced_code(text: str) -> str:
    return re.sub(r"```.*?```", "", text, flags=re.S)


def _two_sided_p_from_z(z: float) -> float:
    if z < 0:
        z = abs(z)
    return math.erfc(z / math.sqrt(2.0))


def _decimal_half_ulp(num_str: str) -> float:
    s = num_str.strip().lstrip("+-")
    if "." not in s:
        return 0.5
    decimals = len(s.split(".", 1)[1])
    return 0.5 * (10.0 ** (-decimals))


def verify_effect_ci_p_tuples(text: str, allow_hksj_slack: bool = True) -> list[dict]:
    """Deterministically verify mathematical self-consistency of (Effect, 95% CI, P) tuples."""
    clean = _strip_fenced_code(text)
    has_hksj_mention = bool(re.search(r"\b(?:HKSJ|Hartung[-–]Knapp|Sidik[-–]Jonkman|knha)\b", clean, re.I))
    issues: list[dict] = []

    for m in STAT_TUPLE_RE.finditer(clean):
        raw_measure = m.group("measure").upper()
        measure = "SMD" if "HEDGES" in raw_measure else raw_measure
        is_ratio = measure in RATIO_MEASURES
        est_s, low_s, high_s = m.group("est"), m.group("low"), m.group("high")
        est, low, high = float(est_s), float(low_s), float(high_s)
        pop, pval_s = m.group("pop"), m.group("pval")
        snippet = m.group(0).strip()

        if low > high:
            issues.append({"kind": "ci_bounds_inverted", "snippet": snippet})
            continue
        if est < low - 1e-9 or est > high + 1e-9:
            issues.append({"kind": "point_estimate_outside_95ci", "snippet": snippet})
            continue
        if is_ratio and (est <= 0 or low <= 0 or high <= 0):
            issues.append({"kind": "non_positive_ratio_measure", "snippet": snippet})
            continue

        # Compute Wald Z & implied two-sided P envelope accounting for decimal rounding of est/low/high
        e_ulp = _decimal_half_ulp(est_s)
        l_ulp = _decimal_half_ulp(low_s)
        h_ulp = _decimal_half_ulp(high_s)

        def calc_p(e_val: float, l_val: float, h_val: float) -> float | None:
            if h_val <= l_val:
                return None
            if is_ratio:
                if e_val <= 0 or l_val <= 0 or h_val <= 0:
                    return None
                se = (math.log(h_val) - math.log(l_val)) / (2.0 * Z_975)
                if se <= 1e-12:
                    return None
                return _two_sided_p_from_z(abs(math.log(e_val)) / se)
            else:
                se = (h_val - l_val) / (2.0 * Z_975)
                if se <= 1e-12:
                    return None
                return _two_sided_p_from_z(abs(e_val) / se)

        p_center = calc_p(est, low, high)
        if p_center is None:
            continue

        # Check log-scale symmetry for ratio measures (e.g. accidental linear CI around OR)
        if is_ratio and (high - low) > 0.08:
            d_low = math.log(est) - math.log(low)
            d_high = math.log(high) - math.log(est)
            # Account for rounding at boundaries
            d_low_max = math.log(est + e_ulp) - math.log(max(1e-6, low - l_ulp))
            d_high_max = math.log(high + h_ulp) - math.log(max(1e-6, est - e_ulp))
            d_low_min = max(0.0, math.log(max(1e-6, est - e_ulp)) - math.log(low + l_ulp))
            d_high_min = max(0.0, math.log(max(1e-6, high - h_ulp)) - math.log(est + e_ulp))
            if d_low_min > 2.4 * max(d_high_max, 1e-6) or d_high_min > 2.4 * max(d_low_max, 1e-6):
                issues.append({
                    "kind": "ratio_95ci_asymmetric_on_log_scale",
                    "snippet": snippet,
                    "detail": f"ln(est/low)={d_low:.3f} vs ln(high/est)={d_high:.3f}",
                })

        if not pop or not pval_s:
            continue

        p_rep = float(pval_s)
        p_ulp = _decimal_half_ulp(pval_s)
        null_val = 1.0 if is_ratio else 0.0

        # 1. Explicit null-crossing vs p < 0.05 contradiction
        strictly_crosses_null = (low + l_ulp < null_val) and (high - h_ulp > null_val)
        if strictly_crosses_null and ((pop in ("<", "≤") and p_rep <= 0.05) or (pop == "=" and p_rep < 0.045)):
            issues.append({
                "kind": "ci_crosses_null_but_p_significant",
                "snippet": snippet,
                "reported_p": f"{pop}{pval_s}",
                "implied_wald_p": round(p_center, 5),
            })
            continue

        # 2. Compute [p_min, p_max] across rounding box of (est, low, high)
        candidates: list[float] = [p_center]
        for de in (-e_ulp, 0.0, e_ulp):
            for dl in (-l_ulp, 0.0, l_ulp):
                for dh in (-h_ulp, 0.0, h_ulp):
                    pv = calc_p(est + de, low + dl, high + dh)
                    if pv is not None:
                        candidates.append(pv)
        p_min = min(candidates)
        p_max = max(candidates)
        # If HKSJ t-distribution could apply, p_actual can be modestly LARGER than Wald p, never much smaller
        upper_slack = 2.8 if (allow_hksj_slack and has_hksj_mention) else 1.8

        if pop == "=":
            # Reported exact p is drastically smaller than even the minimum rounding-box Wald p
            if (p_rep + p_ulp) < p_min * 0.42 and (p_min - (p_rep + p_ulp)) > 0.004:
                issues.append({
                    "kind": "reported_p_contradicts_95ci",
                    "snippet": snippet,
                    "reported_p": p_rep,
                    "implied_wald_p": round(p_center, 5),
                    "plausible_p_range": [round(p_min, 5), round(min(1.0, p_max * upper_slack), 5)],
                })
            # Or reported exact p is drastically larger than maximum plausible p
            elif (p_rep - p_ulp) > min(1.0, p_max * upper_slack) * 2.4 and ((p_rep - p_ulp) - p_max) > 0.015:
                issues.append({
                    "kind": "reported_p_contradicts_95ci",
                    "snippet": snippet,
                    "reported_p": p_rep,
                    "implied_wald_p": round(p_center, 5),
                    "plausible_p_range": [round(p_min, 5), round(min(1.0, p_max * upper_slack), 5)],
                })
        elif pop in ("<", "≤"):
            # e.g., claims P < 0.001 when minimum plausible Wald P is 0.025
            if p_min > p_rep * 1.8 and (p_min - p_rep) > 0.003:
                issues.append({
                    "kind": "reported_p_inequality_contradicts_95ci",
                    "snippet": snippet,
                    "reported_p": f"{pop}{pval_s}",
                    "implied_wald_p": round(p_center, 5),
                })

    return issues


def audit_rob2_csv(csv_path: Path) -> dict:
    with open(csv_path, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    domains = [c for c in (rows[0].keys() if rows else []) if re.match(r"^(?:D[1-5]|Overall)$", c.strip(), re.I)]
    counts = {}
    high_overlap = []
    for d in domains:
        counts[d] = dict(Counter((r.get(d) or "NR").strip() for r in rows))
    for r in rows:
        study = r.get("Study") or r.get("study") or r.get("ID") or "unknown"
        high_d = [d for d in domains if d.lower() != "overall" and "high" in (r.get(d) or "").lower()]
        if len(high_d) >= 2:
            high_overlap.append({"study": study, "high_domains": high_d})
    return {"ok": True, "n_studies": len(rows), "domain_counts": counts, "multi_high_overlap": high_overlap}


def _extract_primary_prose_without_conflict_ledger(text: str) -> str:
    """Exclude trailing conflict-audit ledger sections & lines explicitly quoting draft errors."""
    prose_part = re.split(
        r"\n\s*#+\s*.*?(?:冲突|核查|核算|纠偏|Discrepanc|Conflict|Audit\s+Table|Draft\s+Check)",
        text,
        maxsplit=1,
        flags=re.I,
    )[0]
    kept_lines: list[str] = []
    for ln in prose_part.splitlines():
        if re.search(r"(?:原草稿|原稿|初稿|原文误|草稿误|草稿中?写|错写|误写|draft\s+erroneous|draft\s+reported|original\s+draft|自相矛盾)", ln, re.I):
            continue
        kept_lines.append(ln)
    return "\n".join(kept_lines)


def audit_draft_text(text: str) -> dict:
    """Scan raw input draft/materials for statistical self-contradictions & terminology mix-ups."""
    clean = _strip_fenced_code(text)
    stat_issues = verify_effect_ci_p_tuples(clean, allow_hksj_slack=True)
    has_mh = bool(re.search(r"\bMantel[-–]Haenszel\b|\bM[-–]H\b", clean, re.I))
    has_iv = bool(re.search(r"\binverse[- ]variance\b|逆方差", clean, re.I))
    terminology_notes: list[str] = []
    if has_mh and has_iv:
        terminology_notes.append("mixed_weighting_terminology_Mantel_Haenszel_and_Inverse_Variance")
    funnel_reversed = any(p.search(clean) for p in FUNNEL_SE_REVERSED_PATTERNS)
    html_entities = sorted(set(HTML_ENTITY_RE.findall(clean)))
    return {
        "stat_inconsistencies": stat_issues,
        "terminology_notes": terminology_notes,
        "funnel_se_axis_reversed": funnel_reversed,
        "undecoded_html_entities": html_entities,
    }


def check_meta_text(text: str) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    clean = _strip_fenced_code(text)

    if len(text.strip()) < 60:
        errors.append("results_too_short")
    if ABS_PATH_RE.search(text):
        errors.append("absolute_local_path_leaked")
    if HTML_ENTITY_RE.search(clean):
        errors.append("undecoded_html_entity")
    primary_prose = _extract_primary_prose_without_conflict_ledger(clean)
    for pat in FUNNEL_SE_REVERSED_PATTERNS:
        if pat.search(primary_prose):
            errors.append("funnel_inverted_se_axis_reversed")
            break

    stat_issues = verify_effect_ci_p_tuples(primary_prose, allow_hksj_slack=True)
    for iss in stat_issues:
        errors.append(f"stat_inconsistency:{iss['kind']}")

    if not EFFECT_CI_RE.search(clean):
        warnings.append("missing_pooled_effect_with_95ci")
    if not I2_RE.search(clean):
        warnings.append("missing_heterogeneity_I2")

    out = {"ok": len(errors) == 0, "errors": errors, "warnings": warnings}
    if stat_issues:
        out["stat_inconsistencies"] = stat_issues
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="Deterministic PRISMA Meta-Analysis & RoB 2 Guard")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p1 = sub.add_parser("rob2-audit")
    p1.add_argument("--csv", required=True)
    p2 = sub.add_parser("text-check")
    p2.add_argument("--rev", required=True)
    p3 = sub.add_parser("draft-audit")
    p3.add_argument("--draft", required=True)
    args = ap.parse_args()
    if args.cmd == "rob2-audit":
        res = audit_rob2_csv(Path(args.csv))
    elif args.cmd == "draft-audit":
        res = audit_draft_text(Path(args.draft).read_text(encoding="utf-8"))
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0
    else:
        res = check_meta_text(Path(args.rev).read_text(encoding="utf-8"))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
