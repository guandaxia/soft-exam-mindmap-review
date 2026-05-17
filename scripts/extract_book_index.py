#!/usr/bin/env python3
"""Extract searchable text from the local textbook PDF.

The generated JSON is meant for local study use. Do not commit it when the
source PDF is copyrighted.
"""

from __future__ import annotations

import argparse
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path

from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF = ROOT / "02、软件设计师官方教程（第5版）.pdf"
DEFAULT_OUTPUT = ROOT / "data" / "book-index.json"


def normalize_text(text: str) -> str:
    text = text.replace("\u3000", " ")
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def compact_text(text: str) -> str:
    return re.sub(r"\s+", "", text)


def parse_sections(reader: PdfReader, page_offset: int = 11) -> list[dict]:
    toc_text = "\n".join((reader.pages[i].extract_text() or "") for i in range(5, 10))
    toc_text = normalize_text(toc_text)
    pattern = re.compile(
        r"(?P<number>(?:第\d+章)|(?:\d{1,2}(?:\.\d{1,2}){1,2}))"
        r"\s*(?P<title>[\u4e00-\u9fffA-Za-z/()（）\-· ]{2,45}?)"
        r"(?:…|\.|\s){2,}"
        r"(?P<page>\d{1,3})"
    )

    raw_sections = []
    seen = set()
    for match in pattern.finditer(toc_text):
        number = match.group("number").strip()
        title = re.sub(r"\s+", "", match.group("title")).strip()
        logical_page = int(match.group("page"))
        if not title or (number, title, logical_page) in seen:
            continue
        seen.add((number, title, logical_page))
        level = 1 if number.startswith("第") else number.count(".") + 1
        raw_sections.append({
            "number": number,
            "title": title,
            "level": level,
            "page": logical_page,
            "pdfPage": logical_page + page_offset,
            "key": compact_text(title).lower(),
        })

    raw_sections.sort(key=lambda item: (item["pdfPage"], item["level"], item["number"]))
    sections = []
    for index, section in enumerate(raw_sections):
        next_section = next(
            (
                candidate
                for candidate in raw_sections[index + 1 :]
                if candidate["level"] <= section["level"] and candidate["pdfPage"] >= section["pdfPage"]
            ),
            None,
        )
        end_pdf_page = (next_section["pdfPage"] - 1) if next_section else len(reader.pages)
        sections.append({
            **section,
            "endPdfPage": max(section["pdfPage"], end_pdf_page),
        })
    return sections


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract PDF text for the review web app.")
    parser.add_argument("--pdf", default=str(DEFAULT_PDF), help="Path to the textbook PDF.")
    parser.add_argument("--output", default=str(DEFAULT_OUTPUT), help="Output JSON path.")
    args = parser.parse_args()

    logging.getLogger("pypdf").setLevel(logging.ERROR)

    pdf_path = Path(args.pdf)
    output_path = Path(args.output)
    if not pdf_path.exists():
        raise SystemExit(f"PDF not found: {pdf_path}")

    reader = PdfReader(str(pdf_path))
    sections = parse_sections(reader)
    pages = []
    for index, page in enumerate(reader.pages, start=1):
        text = normalize_text(page.extract_text() or "")
        if text:
            pages.append({
                "page": index,
                "text": text,
            })

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(
            {
                "source": pdf_path.name,
                "pageCount": len(reader.pages),
                "indexedPages": len(pages),
                "generatedAt": datetime.now(timezone.utc).isoformat(),
                "sections": sections,
                "pages": pages,
            },
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )

    print(f"indexed {len(pages)}/{len(reader.pages)} pages, sections={len(sections)} -> {output_path}")


if __name__ == "__main__":
    main()
