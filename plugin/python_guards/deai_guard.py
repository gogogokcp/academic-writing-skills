#!/usr/bin/env python3
"""Atomic deterministic guard for Module 5: De-AI Rewriting, Cross-Paragraph Restructuring & Word Highlight Judging
(pure Python stdlib, 0 cross-imports).

Subcommands:
- fidelity-check  Reorder-safe numeric/citation/formula conservation, stage/exploratory qualifier lock,
                  unescaped LaTeX-% & chemical Na safety, zero ledger meta-talk leak, and 3-paragraph isomorphic check.
- docx-context    Pure-stdlib Word .docx yellow highlight + adjacent paragraph + quantitative/citation anchor extractor.
- audit-check     Verify binary (应修改/应保留) context-judgment coverage, quantitative/citation anchors, and zero full-rewrite dump.
"""
from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys
import unicodedata
from xml.etree import ElementTree as ET
import zipfile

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

W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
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
    r"\b(?:deai_guard\.py|defensive_guard\.py|academic_guard\.py|deai_defensive_guard\.py|audit\.json|candidates\.json|exit\s*code)\b|"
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
MECH_OPENERS_RE = re.compile(
    r"^\s*(?:Furthermore|Moreover|Additionally|Similarly|It is worth noting that|Notably,?\s+it should be noted|"
    r"值得注意的是|需要强调的是|需要指出的是)[,，:：]?\s+",
    re.I,
)
CAND_ID_RE = re.compile(r"\b([CEH]\d{2})\b")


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


def detect_isomorphic_skeletons(text: str) -> list[dict]:
    paras = [
        p.strip()
        for p in re.split(r"\n\s*\n", text)
        if p.strip() and not p.strip().startswith("#") and not p.strip().startswith("|")
    ]
    sigs: list[tuple[int, str, str]] = []
    for idx, p in enumerate(paras):
        low = re.sub(r"^(?:Furthermore|Moreover|Additionally|Similarly)[,，]?\s+", "", p, flags=re.I)
        parts = []
        if re.match(r"^[^.。]{2,65}\b(?:is\s+defined\s+as|refers\s+to)\b", low, re.I) or re.match(
            r"^[^。]{2,35}(?:定义为|是指)", low
        ):
            parts.append("DEF_OPEN")
        if re.search(r"\bwas\s+(?:measured|quantified|assessed|evaluated)\s+(?:using|via|with)\b|采用.{1,25}测量", low, re.I):
            parts.append("MEAS_MID")
        if re.search(r"\bAcross\s+the\b|在.{1,20}运行中", low, re.I):
            parts.append("ACROSS_END")
        sigs.append((idx + 1, "+".join(parts) if len(parts) >= 2 else "", p[:60]))

    alerts = []
    run: list[tuple[int, str, str]] = []
    for item in sigs:
        if item[1] and (not run or run[-1][1] == item[1]):
            run.append(item)
        else:
            if len(run) >= 3:
                alerts.append({"signature": run[0][1], "paragraphs": [r[0] for r in run], "heads": [r[2] for r in run]})
            run = [item] if item[1] else []
    if len(run) >= 3:
        alerts.append({"signature": run[0][1], "paragraphs": [r[0] for r in run], "heads": [r[2] for r in run]})
    return alerts


def extract_docx_context(docx_path: Path) -> dict:
    paragraphs: list[dict] = []
    with zipfile.ZipFile(docx_path, "r") as zf:
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    body = root.find(f"{W_NS}body")
    p_elems = body.findall(f".//{W_NS}p") if body is not None else root.findall(f".//{W_NS}p")

    for idx, p_el in enumerate(p_elems):
        full_chunks: list[str] = []
        hl_chunks: list[str] = []
        for r_el in p_el.findall(f".//{W_NS}r"):
            t_texts = [t.text for t in r_el.findall(f".//{W_NS}t") if t.text]
            if not t_texts:
                continue
            chunk = "".join(t_texts)
            full_chunks.append(chunk)
            rpr = r_el.find(f"{W_NS}rPr")
            is_hl = False
            if rpr is not None:
                if rpr.find(f"{W_NS}highlight") is not None:
                    is_hl = True
                shd = rpr.find(f"{W_NS}shd")
                if shd is not None and shd.attrib.get(f"{W_NS}fill", "").lower() not in ("", "auto", "ffffff"):
                    is_hl = True
            if is_hl:
                hl_chunks.append(chunk)
        full_txt = "".join(full_chunks).strip()
        if not full_txt:
            continue
        paragraphs.append({
            "para_index": len(paragraphs) + 1,
            "raw_xml_index": idx + 1,
            "text": full_txt,
            "highlighted_text": "".join(hl_chunks).strip(),
            "candidate_ids": sorted(set(CAND_ID_RE.findall(full_txt))),
        })

    cards = []
    for i, item in enumerate(paragraphs):
        if item["highlighted_text"] or item["candidate_ids"]:
            anchors = extract_anchors(item["text"], ignore_cite_years=False)
            cards.append({
                "para_index": item["para_index"],
                "candidate_ids": item["candidate_ids"],
                "highlighted_span": item["highlighted_text"] or item["text"],
                "full_paragraph": item["text"],
                "prev_paragraph": paragraphs[i - 1]["text"] if i > 0 else "",
                "next_paragraph": paragraphs[i + 1]["text"] if i + 1 < len(paragraphs) else "",
                "numbers_in_paragraph": sorted(anchors["quantity"].keys()),
                "citations_in_paragraph": sorted(anchors["citation"].keys()),
            })
    return {"mode": "docx-context", "total_paragraphs": len(paragraphs), "candidate_count": len(cards), "candidates": cards}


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
        seq_src, seq_rev = ordered_bare_numbers(primary_src), ordered_bare_numbers(rev)
        if seq_src != seq_rev and Counter(seq_src) == Counter(seq_rev) and len(set(seq_src)) > 1:
            warnings.append({"kind": "quantity_order_swap", "source_order": seq_src, "revised_order": seq_rev})

    dropped_stage = [k for k, pat in STAGE_QUALIFIER_PATTERNS.items() if pat.search(primary_src) and not pat.search(rev)]
    if dropped_stage:
        hard_issues.append({"kind": "dropped_stage_or_exploratory_qualifier", "qualifiers": dropped_stage})

    if re.search(r"\bNa(?:Cl)?\b", combined_src) and not re.search(r"\bNa(?:Cl)?\b", rev):
        hard_issues.append({"kind": "chemical_symbol_lost", "symbol": "Na"})

    mech = [
        {"paragraph": idx + 1, "head": para[:48]}
        for idx, para in enumerate(p.strip() for p in re.split(r"\n\s*\n", rev) if p.strip())
        if not para.startswith("#") and not para.startswith("|") and MECH_OPENERS_RE.search(para)
    ]
    if mech:
        warnings.append({"kind": "mechanical_opener_remaining", "items": mech})
    iso = detect_isomorphic_skeletons(rev)
    if iso:
        warnings.append({"kind": "isomorphic_paragraph_skeleton_remaining", "clusters": iso})

    return {
        "mode": "fidelity-check",
        "status": "fail" if hard_issues else ("warn" if warnings else "pass"),
        "hard_issues": hard_issues,
        "warnings": warnings,
    }


def run_audit_check_texts(audit_text: str, expected_ids: list[str], src_text: str = "") -> dict:
    audit_txt = unicodedata.normalize("NFC", audit_text)
    src_txt = unicodedata.normalize("NFC", src_text) if src_text else ""
    src_para_by_id: dict[str, str] = {}
    if src_txt:
        for line in src_txt.splitlines():
            for cid in CAND_ID_RE.findall(line):
                src_para_by_id[cid.upper()] = line

    hard_issues: list[dict] = []
    warnings: list[dict] = []
    blocks_by_id: dict[str, list[str]] = {cid: [] for cid in expected_ids}

    # Build flexible alias matchers per expected ID (e.g., C01 also matches H01 / 高亮1 / 候选1 / row 1 if exact C01 wasn't used)
    exact_patterns = {
        cid: re.compile(rf"(?<![A-Za-z0-9]){re.escape(cid)}(?![A-Za-z0-9])", re.I)
        for cid in expected_ids
    }
    for line in audit_txt.splitlines():
        for cid, pat in exact_patterns.items():
            if pat.search(line):
                blocks_by_id[cid].append(line)

    # Fallback: if model numbered rows as H01/E01/高亮1/1 instead of C01, map ordinal alias cleanly
    for idx_ord, cid in enumerate(expected_ids, 1):
        if blocks_by_id[cid]:
            continue
        m_num = re.search(r"(\d+)$", cid)
        n_val = int(m_num.group(1)) if m_num else idx_ord
        alias_re = re.compile(
            rf"(?:\b[CEHP]0?{n_val}\b|(?:高亮|候选|片段|第)\s*0?{n_val}(?:\s*处)?|^\s*\|\s*0?{n_val}\s*\||^\s*(?:#+\s*)?0?{n_val}[.、:：)])",
            re.I,
        )
        for line in audit_txt.splitlines():
            if alias_re.search(line):
                blocks_by_id[cid].append(line)

    missing_ids = [cid for cid, lines in blocks_by_id.items() if not lines]
    if missing_ids:
        hard_issues.append({"kind": "missing_candidate_ids", "ids": missing_ids})
    extra_ids = sorted({c.upper() for c in CAND_ID_RE.findall(audit_txt)} - set(expected_ids))
    if extra_ids:
        warnings.append({"kind": "unexpected_candidate_ids", "ids": extra_ids})

    ambiguous, unanchored = [], []
    for cid in expected_ids:
        joined = "\n".join(blocks_by_id[cid])
        if not joined:
            continue
        if not re.search(r"应修改|需修改|建议修改|\brevise\b|应保留|予以保留|建议保留|\bkeep\b", joined, re.I):
            ambiguous.append({"id": cid, "issue": "no_binary_verdict"})
        if cid in src_para_by_id:
            s_ext = extract_anchors(src_para_by_id[cid], ignore_cite_years=False)
            j_ext = extract_anchors(joined, ignore_cite_years=False)
            if (s_ext["quantity"] or s_ext["citation"]) and not (j_ext["quantity"] or j_ext["citation"]):
                unanchored.append(cid)
    if ambiguous:
        hard_issues.append({"kind": "missing_binary_verdict", "items": ambiguous})
    if unanchored:
        hard_issues.append({"kind": "missing_quantitative_or_citation_anchor_in_rationale", "ids": unanchored})
    if re.search(r"^#{1,3}\s*(?:修订后全文|改写后正文|完整修订稿|Revised\s+Manuscript)", audit_txt, re.I | re.M):
        hard_issues.append({"kind": "unauthorized_full_manuscript_rewrite_attached"})
    leaks = sorted(set(m.group(0) for m in META_LEAK_RE.finditer(audit_txt)))
    if leaks:
        hard_issues.append({"kind": "engineering_noise_leak", "matches": leaks})

    return {
        "mode": "audit-check",
        "status": "fail" if hard_issues else ("warn" if warnings else "pass"),
        "covered_ids": [cid for cid in expected_ids if blocks_by_id[cid]],
        "hard_issues": hard_issues,
        "warnings": warnings,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Atomic deterministic guard for De-AI rewriting & Word highlight judging")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_fid = sub.add_parser("fidelity-check")
    p_fid.add_argument("--source", required=True, nargs="+")
    p_fid.add_argument("--revised", required=True)
    p_fid.add_argument("--strict-conservation", action="store_true")
    p_fid.add_argument("--allow-meta-notes", action="store_true")
    p_fid.add_argument("--fail-on-hard", action="store_true")

    p_docx = sub.add_parser("docx-context")
    p_docx.add_argument("--docx", required=True)
    p_docx.add_argument("--out", default=None)

    p_aud = sub.add_parser("audit-check")
    p_aud.add_argument("--audit", required=True)
    p_aud.add_argument("--ids", required=True)
    p_aud.add_argument("--source", default=None)
    p_aud.add_argument("--fail-on-hard", action="store_true")

    args = ap.parse_args(argv)
    if args.cmd == "docx-context":
        out_str = json.dumps(extract_docx_context(Path(args.docx)), ensure_ascii=False, indent=2)
        if args.out:
            Path(args.out).write_text(out_str + "\n", encoding="utf-8")
        else:
            print(out_str)
        return 0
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
    if args.cmd == "audit-check":
        expected = [x.strip().upper() for x in args.ids.split(",") if x.strip()]
        src_t = Path(args.source).read_text(encoding="utf-8") if args.source else ""
        res = run_audit_check_texts(Path(args.audit).read_text(encoding="utf-8"), expected, src_t)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 1 if (args.fail_on_hard and res["hard_issues"]) else 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
