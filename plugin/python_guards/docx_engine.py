#!/usr/bin/env python3
"""Zero-dependency .docx paragraph inspector, yellow-highlight detector, and lossless XML in-place patcher."""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
NS = {"w": W_NS, "m": M_NS}

ET.register_namespace("w", W_NS)
ET.register_namespace("m", M_NS)


def _w(tag: str) -> str:
    return f"{{{W_NS}}}{tag}"


def _m(tag: str) -> str:
    return f"{{{M_NS}}}{tag}"


def _extract_p_content(p: ET.Element) -> tuple[str, list[dict], bool]:
    has_math = (p.find(".//m:oMath", NS) is not None) or (p.find(".//m:oMathPara", NS) is not None)
    chunks: list[str] = []
    hl_spans: list[dict] = []

    def walk_inline(node: ET.Element) -> None:
        for child in list(node):
            if child.tag == _w("r"):
                t_parts = [t.text or "" for t in child.findall("w:t", NS)]
                txt = "".join(t_parts)
                if not txt:
                    continue
                chunks.append(txt)
                rpr = child.find("w:rPr", NS)
                if rpr is not None:
                    hl = rpr.find("w:highlight", NS)
                    shd = rpr.find("w:shd", NS)
                    color = None
                    if hl is not None:
                        val = hl.attrib.get(_w("val"), "")
                        if val and val != "none":
                            color = val
                    elif shd is not None:
                        fill = shd.attrib.get(_w("fill"), "").upper()
                        if fill in {"FFFF00", "FFF2CC", "FFE599", "FFD966"}:
                            color = f"shd:{fill}"
                    if color:
                        hl_spans.append({"text": txt, "color": color})
            elif child.tag in (_m("oMath"), _m("oMathPara")):
                m_parts = [mt.text or "" for mt in child.findall(".//m:t", NS)]
                m_txt = "".join(m_parts).strip()
                if m_txt:
                    chunks.append(m_txt)
            elif child.tag != _w("pPr"):
                walk_inline(child)

    walk_inline(p)
    return "".join(chunks).strip(), hl_spans, has_math


def inspect_docx(docx_path: Path) -> dict:
    with zipfile.ZipFile(docx_path, "r") as zf:
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    body = root.find("w:body", NS)
    paragraphs = []
    highlights = []
    plain_blocks: list[str] = []
    formula_count = 0
    p_idx = 0

    for child in (list(body) if body is not None else []):
        if child.tag == _w("p"):
            idx = p_idx
            p_idx += 1
            p_style = "Normal"
            ppr = child.find("w:pPr", NS)
            if ppr is not None:
                ps = ppr.find("w:pStyle", NS)
                if ps is not None:
                    p_style = ps.attrib.get(_w("val"), "Normal")

            full_text, hl_spans, has_math = _extract_p_content(child)
            if has_math:
                formula_count += 1
            if not full_text and not has_math:
                continue
            paragraphs.append({
                "index": idx,
                "style": p_style,
                "text": full_text,
                "hasMath": has_math,
                "highlights": hl_spans,
            })
            if full_text:
                plain_blocks.append(full_text)
            if hl_spans:
                merged_hl = "".join(x["text"] for x in hl_spans).strip()
                highlights.append({
                    "id": f"H{len(highlights) + 1:02d}",
                    "paragraphIndex": idx,
                    "highlightText": merged_hl,
                    "paragraphText": full_text,
                    "color": hl_spans[0]["color"],
                })
        elif child.tag == _w("tbl"):
            rows_txt = []
            for tr in child.findall("w:tr", NS):
                cells = []
                for tc in tr.findall("w:tc", NS):
                    cell_p = ["".join(t.text or "" for t in p.findall(".//w:t", NS)).strip() for p in tc.findall(".//w:p", NS)]
                    cells.append(" ".join(x for x in cell_p if x))
                if any(cells):
                    rows_txt.append(" | ".join(cells))
            if rows_txt:
                plain_blocks.append("\n".join(rows_txt))

    ordered_indices = [item["index"] for item in paragraphs]
    for h_item in highlights:
        pos = ordered_indices.index(h_item["paragraphIndex"])
        h_item["prevContext"] = paragraphs[pos - 1]["text"] if pos > 0 else ""
        h_item["nextContext"] = paragraphs[pos + 1]["text"] if pos + 1 < len(paragraphs) else ""

    return {
        "format": "docx",
        "fileName": docx_path.name,
        "paragraphCount": len(plain_blocks),
        "formulaParagraphCount": formula_count,
        "highlightCount": len(highlights),
        "paragraphs": paragraphs,
        "highlights": highlights,
        "plainText": "\n\n".join(plain_blocks),
    }


def patch_docx(src_docx: Path, replacements: dict[str, str], out_docx: Path) -> dict:
    """In-place XML paragraph text replacement preserving run-level formatting (<w:rPr> bold/italic/highlight) on untouched spans and skipping <m:oMath> paragraphs."""
    with zipfile.ZipFile(src_docx, "r") as zin:
        xml_bytes = zin.read("word/document.xml")
        other_entries = [(info, zin.read(info.filename)) for info in zin.infolist() if info.filename != "word/document.xml"]

    root = ET.fromstring(xml_bytes)
    patched_indices = []
    skipped_math_indices = []
    xml_space_attr = "{http://www.w3.org/XML/1998/namespace}space"

    for idx, p in enumerate(root.findall(".//w:body/w:p", NS)):
        key = str(idx)
        if key not in replacements:
            continue
        new_text = str(replacements[key])
        t_nodes = [t_el for t_el in p.findall(".//w:r/w:t", NS)]
        old_full = "".join((t.text or "") for t in t_nodes)
        if new_text.strip() == old_full.strip():
            continue
        has_math = (p.find(".//m:oMath", NS) is not None) or (p.find(".//m:oMathPara", NS) is not None)
        if has_math:
            skipped_math_indices.append(idx)
            continue

        # Compute longest common prefix & suffix so localized edits preserve run-level bold/italic/highlight
        lcp = 0
        max_lcp = min(len(old_full), len(new_text))
        while lcp < max_lcp and old_full[lcp] == new_text[lcp]:
            lcp += 1
        lcs = 0
        max_lcs = min(len(old_full) - lcp, len(new_text) - lcp)
        while lcs < max_lcs and old_full[len(old_full) - 1 - lcs] == new_text[len(new_text) - 1 - lcs]:
            lcs += 1

        if t_nodes and (lcp > 0 or lcs > 0):
            edit_start = lcp
            edit_end = len(old_full) - lcs
            rep_mid = new_text[lcp : len(new_text) - lcs]
            pos = 0
            inserted = False
            for i_t, t_el in enumerate(t_nodes):
                seg = t_el.text or ""
                seg_start = pos
                seg_end = pos + len(seg)
                pos = seg_end
                # Special case: pure insertion at boundary
                if edit_start == edit_end:
                    if not inserted and (edit_start <= seg_end or i_t == len(t_nodes) - 1):
                        rel = max(0, min(len(seg), edit_start - seg_start))
                        t_el.text = seg[:rel] + rep_mid + seg[rel:]
                        t_el.attrib[xml_space_attr] = "preserve"
                        inserted = True
                    continue
                if seg_end <= edit_start or seg_start >= edit_end:
                    continue
                keep_left = seg[: max(0, edit_start - seg_start)]
                keep_right = seg[max(0, min(len(seg), edit_end - seg_start)) :]
                if not inserted:
                    t_el.text = keep_left + rep_mid + keep_right
                    inserted = True
                else:
                    t_el.text = keep_left + keep_right
                t_el.attrib[xml_space_attr] = "preserve"
            patched_indices.append(idx)
            continue

        ppr = p.find("w:pPr", NS)
        first_rpr = None
        first_run = p.find("w:r", NS)
        if first_run is not None:
            rpr_cand = first_run.find("w:rPr", NS)
            if rpr_cand is not None:
                first_rpr = ET.fromstring(ET.tostring(rpr_cand))
                hl_node = first_rpr.find("w:highlight", NS)
                if hl_node is not None:
                    first_rpr.remove(hl_node)

        for child in list(p):
            if ppr is not None and child is ppr:
                continue
            p.remove(child)

        new_run = ET.Element(_w("r"))
        if first_rpr is not None:
            new_run.append(first_rpr)
        t_el = ET.SubElement(new_run, _w("t"))
        t_el.attrib[xml_space_attr] = "preserve"
        t_el.text = new_text
        p.append(new_run)
        patched_indices.append(idx)

    out_docx.parent.mkdir(parents=True, exist_ok=True)
    new_xml = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    with zipfile.ZipFile(out_docx, "w", zipfile.ZIP_DEFLATED) as zout:
        for info, data in other_entries:
            zout.writestr(info, data)
        zout.writestr("word/document.xml", new_xml)

    return {
        "status": "ok",
        "outputPath": str(out_docx),
        "patchedParagraphIndices": patched_indices,
        "skippedMathParagraphIndices": skipped_math_indices,
    }


def make_sample_highlighted_docx(out_docx: Path) -> dict:
    """Create a real .docx containing normal prose, yellow <w:highlight> candidates (both keep & revise), and an <m:oMath> formula."""
    content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""
    rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""
    doc_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="{W_NS}" xmlns:m="{M_NS}">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>3. 微塑料老化吸附动力学与沿海基质外推讨论</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>在当今全球生态环境治理的宏大版图中，微塑料污染无疑已成为举世瞩目的范式转移级挑战，值得注意的是，本研究结果不仅具有深远的理论意义，而且为全球所有海岸带管理奠定了坚实基础。</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>室内微宇宙培养在 25 °C、pH 7.8、盐度 32‰ 条件下连续运行 28 d（每组 n = 6）。</w:t></w:r>
      <w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>此处表观分配系数 Kd 仅反映 28 d 准平衡态下的固-液总结合量，并不代表不可逆化学键合份额 [4]。</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>高腐殖酸组（15 mg/L）铜离子吸附量由 4.12 降至 3.74 mg/g，</w:t></w:r>
      <w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>但组间交互项尚未达统计学显著（p = 0.084，n = 6），提示腐殖酸竞争抑制效应在当前小样本窗口下仍可能受孔隙扩散限制 [7]。</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>吸附准二级动力学拟合方程保留原生公式节点：</w:t></w:r>
      <m:oMath><m:r><m:t>t/q_t = 1/(k_2 q_e^2) + t/q_e</m:t></m:r></m:oMath>
    </w:p>
  </w:body>
</w:document>"""
    out_docx.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_docx, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", rels)
        zf.writestr("word/document.xml", doc_xml)
    return {"status": "ok", "docxPath": str(out_docx)}


def _unwrap_pdf_block_lines(raw_text: str) -> str:
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    if not lines:
        return ""
    merged = lines[0]
    for nxt in lines[1:]:
        # Hyphenated English line wrap
        if re.search(r"[A-Za-z]-\s*$", merged) and re.match(r"^[a-z]", nxt):
            merged = merged.rstrip()[:-1] + nxt
        # CJK-to-CJK or CJK punctuation wrap: join without extra spaces
        elif re.search(r"[\u3400-\u9fff，、；：（）《》“”‘’]", merged[-1]) or re.match(r"^[\u3400-\u9fff，。、；：！？）]", nxt):
            merged = merged + nxt
        else:
            merged = merged + " " + nxt
    return re.sub(r"[ \t]{2,}", " ", merged).strip()


def _stdlib_fallback_extract_pdf(pdf_path: Path) -> tuple[int, list[str]]:
    """Zero-dependency pure-stdlib PDF page counter & FlateDecode/raw Tj/TJ text extractor when PyMuPDF is absent."""
    import zlib as _zlib

    raw = pdf_path.read_bytes()
    page_count = len(re.findall(rb"/Type\s*/Page\b", raw))
    streams: list[bytes] = []
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\n?endstream", raw, re.S):
        chunk = m.group(1)
        decompressed = None
        for wbits in (15, -15):
            try:
                decompressed = _zlib.decompress(chunk, wbits)
                break
            except Exception:
                pass
        streams.append(decompressed if decompressed is not None else chunk)
    if not streams:
        streams.append(raw)
    paras: list[str] = []
    for buf in streams:
        if b"BT" not in buf:
            continue
        for bt in re.finditer(rb"BT\b(.*?)\bET", buf, re.S):
            blk = bt.group(1)
            tokens: list[str] = []
            for lit in re.finditer(rb"(?:\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>)\s*Tj|\[(.*?)\]\s*TJ", blk, re.S):
                src_b = lit.group(0)
                for tok in re.finditer(rb"\(((?:\\.|[^\\()])*)\)|<([0-9A-Fa-f\s]+)>", src_b):
                    if tok.group(2) is not None:
                        hx = re.sub(rb"\s+", b"", tok.group(2))
                        if len(hx) % 2 == 1:
                            hx += b"0"
                        bs = bytes.fromhex(hx.decode("ascii"))
                    else:
                        bs = tok.group(1)
                        bs = re.sub(rb"\\([0-7]{1,3})", lambda om: bytes([int(om.group(1), 8) & 0xFF]), bs)
                        bs = (
                            bs.replace(b"\\n", b"\n")
                            .replace(b"\\r", b"\r")
                            .replace(b"\\t", b"\t")
                            .replace(b"\\(", b"(")
                            .replace(b"\\)", b")")
                            .replace(b"\\\\", b"\\")
                        )
                    if bs.startswith(b"\xfe\xff"):
                        txt = bs[2:].decode("utf-16-be", errors="ignore")
                    else:
                        try:
                            txt = bs.decode("utf-8")
                        except UnicodeDecodeError:
                            txt = bs.decode("cp1252", errors="ignore")
                    if txt:
                        tokens.append(txt)
            line = re.sub(r"\s+", " ", "".join(tokens)).strip()
            if line and not re.fullmatch(r"\d{1,3}", line):
                paras.append(line)
    # Deduplicate if raw stream was uncompressed and matched twice
    dedup: list[str] = []
    for p in paras:
        if not dedup or dedup[-1] != p:
            dedup.append(p)
    return max(page_count, 1 if raw.startswith(b"%PDF") else 0), dedup


def extract_pdf(pdf_path: Path) -> dict:
    paragraphs: list[str] = []
    page_count = 0
    try:
        import fitz  # PyMuPDF

        doc = fitz.open(str(pdf_path))
        page_count = len(doc)
        for page in doc:
            pw = float(page.rect.width or 600.0)
            ph = float(page.rect.height or 800.0)
            blocks = page.get_text("blocks")
            text_blocks = []
            for b in blocks:
                x0, y0, x1, y1, btxt, _bno, btype = b[:7]
                if btype != 0:
                    continue
                clean = _unwrap_pdf_block_lines(btxt)
                if not clean:
                    continue
                # Skip bare page numbers in top/bottom margin and vertical arXiv sidebar stamps
                if re.fullmatch(r"\d{1,3}", clean) and (y0 < ph * 0.08 or y1 > ph * 0.90):
                    continue
                if re.search(r"^arXiv:\d{4}\.\d{4,5}v\d+\s*\[", clean):
                    continue
                text_blocks.append((x0, y0, x1, y1, clean))

            # Academic two-column aware ordering: top full-width blocks -> left col -> right col -> bottom full-width
            top_span, left_col, right_col, bot_span = [], [], [], []
            for x0, y0, x1, y1, clean in text_blocks:
                is_wide = (x0 < pw * 0.36) and (x1 > pw * 0.64) and ((x1 - x0) > pw * 0.48)
                cx = (x0 + x1) / 2.0
                item = (y0, y1, x0, x1, clean)
                if is_wide:
                    if y0 < ph * 0.45:
                        top_span.append(item)
                    else:
                        bot_span.append(item)
                elif cx < pw * 0.50:
                    left_col.append(item)
                else:
                    right_col.append(item)

            def is_heading_line(txt: str) -> bool:
                if txt in {"摘要", "参考文献", "致谢", "附录", "Abstract", "References"}:
                    return True
                if len(txt) <= 42 and not re.search(r"[。！？；.!?;]$", txt):
                    if re.match(r"^(?:\d+(?:\.\d+){0,3}|[一二三四五六七八九十]+[、.])\s*\S", txt):
                        return True
                    if re.match(r"^(?:表|图|Table|Figure|Fig\.)\s*\d+", txt):
                        return True
                return False

            for bucket in (top_span, left_col, right_col, bot_span):
                if not bucket:
                    continue
                bucket.sort(key=lambda t: (round(t[0], 1), round(t[2], 1)))
                col_right = max(t[3] for t in bucket)
                col_left = min(t[2] for t in bucket)
                cur_y0, cur_y1, cur_x0, cur_x1, cur_txt = bucket[0]
                cur_lh = max(8.0, cur_y1 - cur_y0)

                for y0, y1, x0, x1, clean in bucket[1:]:
                    lh = max(8.0, y1 - y0)
                    v_gap = y0 - cur_y1
                    # Same visual line split horizontally across two blocks (e.g. inline math/citation)
                    same_row = abs(y0 - cur_y0) <= min(cur_lh, lh) * 0.55
                    # Next wrapped line inside the same paragraph (ctex emits 1 block per line)
                    normal_line_step = (-3.0 <= v_gap <= max(cur_lh, lh) * 0.95)
                    indented_new_para = (x0 - col_left) >= 12.0 and (cur_x1 < col_right - 18.0 or re.search(r"[。！？.!?”’)]$", cur_txt))
                    prev_short_tail = (cur_x1 < col_right - 28.0) and bool(re.search(r"[。！？.!?：:]$", cur_txt))

                    if same_row or (
                        normal_line_step
                        and not is_heading_line(cur_txt)
                        and not is_heading_line(clean)
                        and not indented_new_para
                        and not prev_short_tail
                    ):
                        cur_txt = _unwrap_pdf_block_lines(cur_txt + "\n" + clean)
                        cur_y1 = max(cur_y1, y1)
                        cur_x1 = x1
                        cur_lh = lh
                    else:
                        paragraphs.append(cur_txt)
                        cur_y0, cur_y1, cur_x0, cur_x1, cur_txt = y0, y1, x0, x1, clean
                        cur_lh = lh
                paragraphs.append(cur_txt)
        doc.close()
    except ImportError:
        try:
            from pypdf import PdfReader  # type: ignore

            reader = PdfReader(str(pdf_path))
            page_count = len(reader.pages)
            for pg in reader.pages:
                t = (pg.extract_text() or "").strip()
                if t:
                    paragraphs.extend([p.strip() for p in re.split(r"\n\s*\n", t) if p.strip()])
        except ImportError:
            page_count, paragraphs = _stdlib_fallback_extract_pdf(pdf_path)
    except Exception as exc:
        raise RuntimeError(f"PDF 提取失败: {exc}") from exc

    # Merge standalone section number blocks like "1" + "介绍" -> "1 介绍"
    merged_paras: list[str] = []
    i = 0
    while i < len(paragraphs):
        cur = paragraphs[i]
        if (
            re.fullmatch(r"\d+(?:\.\d+){0,2}", cur)
            and i + 1 < len(paragraphs)
            and len(paragraphs[i + 1]) <= 48
        ):
            merged_paras.append(f"{cur} {paragraphs[i + 1]}")
            i += 2
        else:
            merged_paras.append(cur)
            i += 1

    return {
        "format": "pdf",
        "fileName": pdf_path.name,
        "pageCount": page_count,
        "paragraphCount": len(merged_paras),
        "highlightCount": 0,
        "plainText": "\n\n".join(merged_paras),
    }


def extract_file(file_path: Path) -> dict:
    ext = file_path.suffix.lower()
    if ext == ".docx":
        return inspect_docx(file_path)
    if ext == ".pdf":
        return extract_pdf(file_path)
    if ext in {".doc", ".rtf"} and sys.platform == "darwin":
        txt = subprocess.check_output(
            ["/usr/bin/textutil", "-convert", "txt", "-stdout", str(file_path)],
            text=True,
        )
        blocks = [p.strip() for p in re.split(r"\n\s*\n", txt) if p.strip()]
        return {
            "format": ext.lstrip("."),
            "fileName": file_path.name,
            "paragraphCount": len(blocks),
            "highlightCount": 0,
            "plainText": "\n\n".join(blocks),
        }
    raw = file_path.read_text(encoding="utf-8", errors="replace")
    blocks = [p.strip() for p in re.split(r"\n\s*\n", raw) if p.strip()]
    return {
        "format": ext.lstrip(".") or "txt",
        "fileName": file_path.name,
        "paragraphCount": len(blocks),
        "highlightCount": 0,
        "plainText": "\n\n".join(blocks),
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Lossless .docx/.pdf manuscript extractor and XML patcher")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_ins = sub.add_parser("inspect")
    p_ins.add_argument("--docx", required=True)

    p_ext = sub.add_parser("extract-file")
    p_ext.add_argument("--file", required=True)

    p_pat = sub.add_parser("patch")
    p_pat.add_argument("--docx", required=True)
    p_pat.add_argument("--replacements-file", required=True)
    p_pat.add_argument("--out", required=True)

    p_smp = sub.add_parser("make-sample")
    p_smp.add_argument("--out", required=True)

    args = ap.parse_args()
    if args.cmd == "inspect":
        print(json.dumps(inspect_docx(Path(args.docx)), ensure_ascii=False, indent=2))
        return 0
    if args.cmd == "extract-file":
        print(json.dumps(extract_file(Path(args.file)), ensure_ascii=False, indent=2))
        return 0
    if args.cmd == "patch":
        repl = json.loads(Path(args.replacements_file).read_text(encoding="utf-8"))
        print(json.dumps(patch_docx(Path(args.docx), repl, Path(args.out)), ensure_ascii=False, indent=2))
        return 0
    if args.cmd == "make-sample":
        print(json.dumps(make_sample_highlighted_docx(Path(args.out)), ensure_ascii=False, indent=2))
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
