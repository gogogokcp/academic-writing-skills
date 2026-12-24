#!/usr/bin/env python3
"""Deterministic checker for scientific figure legends & manuscript figure callouts (pure stdlib).

Checks:
1. Length & local absolute path leakage (`/Users/...`, `/home/...`, `/tmp/...`).
2. Undecoded HTML entities (`&lt;`, `&gt;`, `&plusmn;`, `&times;`, `&nbsp;`, `&#...;`).
3. LaTeX float pitfalls (`Figure~\\cref` double prefix, `\\label` before `\\caption`).
4. Funnel plot inverted SE y-axis reversal errors (claiming small SE is at bottom or large SE at top).
5. Core scientific caption elements (`n`, error bar definition, statistical test / P threshold).
6. Manuscript ↔ Legend figure number & panel letter cross-reference alignment (`--manuscript`).
"""
from __future__ import annotations

import argparse
import json
import re
import sys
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
LATEX_DOUBLE_CREF_RE = re.compile(r"\b(?:Figures?|Figs?\.?|Tables?)\s*[~ ]*\s*\\[cC]ref\{")
LATEX_FLOAT_BLOCK_RE = re.compile(r"\\begin\{(figure\*?|table\*?)\}(.*?)\\end\{\1\}", re.S)
SAMPLE_SIZE_RE = re.compile(r"(?:\bn\s*=\s*[\d,]+|\bk\s*=\s*\d+|样本量|纳入\s*\d+\s*项|n\s*=\s*\[?AUTHOR)", re.I)
ERROR_BAR_RE = re.compile(
    r"\b(?:SDs?|SEMs?|IQRs?|CIs?|PIs?|SEs?|s\.d\.|s\.e\.m\.|standard deviations?|standard errors?|confidence intervals?|prediction intervals?)\b"
    r"|误差棒|标准差|标准误|置信区间|预测区间",
    re.I,
)
STAT_TEST_RE = re.compile(
    r"\b(?:t[-– ]?tests?|ANOVAs?|Mann[-– ]Whitney|Wilcoxon|Kruskal|chi[-– ]square|Fisher(?:'s)?|log[-– ]rank|McNemar|permutation|"
    r"Bonferroni|Tukey(?:'s)?|Benjamini|FDR|Holm|REML|DerSimonian|Mantel[-– ]Haenszel|Egger(?:'s)?|Begg(?:'s)?|Hartung[-– ]Knapp|Welch(?:'s)?)\b|"
    r"[Pp]\s*[<≤=]\s*0?\.\d+|检验|校正|效应模型|随机效应|固定效应",
    re.I,
)

# Catches inverted SE axis misinterpretation in funnel plot legends
FUNNEL_SE_REVERSED_PATTERNS = [
    re.compile(r"(?:top|apex)\s+of\s+the\s+funnel(?:(?!(?:\bbottom\b|\bbase\b|[.\n])).){0,70}\b(?:larger?\s+SE|larger?\s+standard\s+error|smaller?\s+sample|lower\s+precision)", re.I),
    re.compile(r"(?:bottom|base)\s+of\s+the\s+funnel(?:(?!(?:\btop\b|\bapex\b|[.\n])).){0,70}\b(?:smaller?\s+SE|smaller?\s+standard\s+error|larger?\s+sample|higher\s+precision)", re.I),
    re.compile(r"(?:漏斗图)?顶部(?:(?!(?:底部|[。；\n])).){0,40}(?:标准误较大|SE\s*较大|大\s*SE|小样本|精度较低)"),
    re.compile(r"(?:漏斗图)?底部(?:(?!(?:顶部|[。；\n])).){0,40}(?:标准误较小|SE\s*较小|小\s*SE|大样本|高精度|精度较高)"),
]

LEGEND_HEAD_RE = re.compile(
    r"(?:^|\n)\s*(?:#+\s*)?(?:\*\*)?(?:Figure|Fig\.?|图)\s*(\d+)\b([^\n]*)",
    re.I,
)
MANUSCRIPT_FIG_REF_RE = re.compile(
    r"(?:\b(?:Figures?|Figs?\.?)\s*(\d+)([a-zA-Z])?(?:\s*[-–,and&/]+\s*([a-zA-Z]))?\b|图\s*(\d+)\s*([a-zA-Z])?)",
)
PANEL_DEF_RE = re.compile(
    r"(?:(?:\(|(?<=\s)|(?<=\*\*)|^)\b([a-h])\b(?:\)|[.,:])|\*\*([a-h])[.,):]?\*\*)",
)


def _strip_fenced_code(text: str) -> str:
    return re.sub(r"```.*?```", "", text, flags=re.S)


def extract_legend_figures(legend_text: str) -> dict[str, set[str]]:
    """Return mapping {fig_num_str: set_of_defined_lowercase_panels} from legend blocks."""
    clean = _strip_fenced_code(legend_text)
    matches = list(LEGEND_HEAD_RE.finditer(clean))
    figs: dict[str, set[str]] = {}
    for idx, m in enumerate(matches):
        fnum = m.group(1)
        start = m.start()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(clean)
        # Stop before conflict audit table section if present
        block = re.split(r"\n\s*#+\s*.*?(?:核查|冲突|Audit|Conflict|Discrepanc)", clean[start:end], maxsplit=1)[0]
        panels: set[str] = set()
        for pm in PANEL_DEF_RE.finditer(block):
            ch = (pm.group(1) or pm.group(2) or "").lower()
            if ch:
                panels.add(ch)
        figs.setdefault(fnum, set()).update(panels)
    return figs


def check_figure_refs(legend_text: str, manuscript_text: str) -> dict:
    """Cross-check manuscript Figure/panel callouts against defined Figure legends."""
    defined = extract_legend_figures(legend_text)
    clean_ms = _strip_fenced_code(manuscript_text)
    cited_figs: set[str] = set()
    orphan_figs: set[str] = set()
    orphan_panels: set[str] = set()

    for m in MANUSCRIPT_FIG_REF_RE.finditer(clean_ms):
        fnum = m.group(1) or m.group(4)
        p1 = (m.group(2) or m.group(5) or "").lower()
        p2 = (m.group(3) or "").lower()
        if not fnum:
            continue
        cited_figs.add(fnum)
        if defined and fnum not in defined:
            orphan_figs.add(f"Figure {fnum}")
        elif fnum in defined and defined[fnum]:
            for p in (p1, p2):
                if p and p in "abcdefgh" and p not in defined[fnum]:
                    orphan_panels.add(f"Figure {fnum}{p}")

    unreferenced = sorted(
        [f"Figure {k}" for k in defined if k not in cited_figs],
        key=lambda s: int(s.split()[1]),
    ) if defined and cited_figs else []

    return {
        "defined_figures": {k: sorted(v) for k, v in sorted(defined.items(), key=lambda kv: int(kv[0]))},
        "cited_figures": sorted(cited_figs, key=int),
        "orphan_manuscript_figure_refs": sorted(orphan_figs),
        "orphan_manuscript_panel_refs": sorted(orphan_panels),
        "unreferenced_legend_figures": unreferenced,
    }


def check_legend(text: str, manuscript_text: str | None = None) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    clean = _strip_fenced_code(text)

    if len(text.strip()) < 40:
        errors.append("legend_too_short")
    if ABS_PATH_RE.search(text):
        errors.append("absolute_local_path_leaked")
    if HTML_ENTITY_RE.search(clean):
        errors.append("undecoded_html_entity")
    if LATEX_DOUBLE_CREF_RE.search(clean):
        errors.append("latex_double_cref_prefix")
    for fm in LATEX_FLOAT_BLOCK_RE.finditer(clean):
        body = fm.group(2)
        cap_pos = body.find("\\caption")
        lbl_pos = body.find("\\label")
        if cap_pos != -1 and lbl_pos != -1 and lbl_pos < cap_pos:
            errors.append("latex_label_before_caption")
            break
    primary_legend = re.split(r"\n\s*#+\s*.*?(?:核查|冲突|Audit|Conflict|Discrepanc)", clean, maxsplit=1, flags=re.I)[0]
    for pat in FUNNEL_SE_REVERSED_PATTERNS:
        if pat.search(primary_legend):
            errors.append("funnel_inverted_se_axis_reversed")
            break

    if not SAMPLE_SIZE_RE.search(clean):
        warnings.append("missing_sample_size_n")
    if not ERROR_BAR_RE.search(clean):
        warnings.append("missing_error_bar_definition")
    if not STAT_TEST_RE.search(clean):
        warnings.append("missing_statistical_test_or_p_threshold")

    ref_audit = None
    if manuscript_text is not None:
        ref_audit = check_figure_refs(text, manuscript_text)
        if ref_audit["orphan_manuscript_figure_refs"]:
            warnings.append("manuscript_cites_missing_figure:" + ",".join(ref_audit["orphan_manuscript_figure_refs"]))
        if ref_audit["orphan_manuscript_panel_refs"]:
            warnings.append("manuscript_cites_missing_panel:" + ",".join(ref_audit["orphan_manuscript_panel_refs"]))
        if ref_audit["unreferenced_legend_figures"]:
            warnings.append("legend_figure_not_cited_in_manuscript:" + ",".join(ref_audit["unreferenced_legend_figures"]))

    out = {"ok": len(errors) == 0, "errors": errors, "warnings": warnings}
    if ref_audit is not None:
        out["figure_ref_audit"] = ref_audit
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="Deterministic scientific figure legend & cross-ref checker")
    ap.add_argument("--legend", required=True, help="Path to generated figure legend markdown/tex file")
    ap.add_argument("--manuscript", default=None, help="Optional path to manuscript draft to cross-check Figure callouts")
    args = ap.parse_args()
    legend_txt = Path(args.legend).read_text(encoding="utf-8")
    ms_txt = Path(args.manuscript).read_text(encoding="utf-8") if args.manuscript else None
    res = check_legend(legend_txt, manuscript_text=ms_txt)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
