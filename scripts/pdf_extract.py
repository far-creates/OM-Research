#!/usr/bin/env python3
"""PDF text extraction for OM Research Hub.

Node never parses PDFs itself: the app shells out to this script and gets
back a small JSON document. Keep the contract stable — scripts/pdf_extract.py
is called from src/app/api/pdf/route.ts.

Usage:
    python3 scripts/pdf_extract.py /absolute/path/to/paper.pdf [--pages 1-5]
"""

from __future__ import annotations

import argparse
import json
import sys

try:
    from pypdf import PdfReader
except ImportError:  # pragma: no cover - reported to the UI as a status signal
    print(
        json.dumps(
            {
                "ok": False,
                "error": "pypdf is not installed. Run: pip install -r requirements.txt",
            }
        )
    )
    sys.exit(2)


def parse_range(value: str | None, page_count: int) -> range:
    if not value:
        return range(0, min(page_count, 3))
    start, _, end = value.partition("-")
    first = max(1, int(start or 1))
    last = min(page_count, int(end or start or first))
    return range(first - 1, last)


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract text from a PDF")
    parser.add_argument("path", help="absolute path to a .pdf file")
    parser.add_argument("--pages", help="1-based page range, e.g. 1-5", default=None)
    args = parser.parse_args()

    try:
        reader = PdfReader(args.path)
    except Exception as error:  # noqa: BLE001 - reported verbatim to the caller
        print(json.dumps({"ok": False, "error": f"Could not open PDF: {error}"}))
        return 1

    page_count = len(reader.pages)
    pages = []
    for index in parse_range(args.pages, page_count):
        try:
            text = reader.pages[index].extract_text() or ""
        except Exception as error:  # noqa: BLE001
            text = ""
            pages.append({"page": index + 1, "error": str(error), "chars": 0, "preview": ""})
            continue
        pages.append(
            {
                "page": index + 1,
                "chars": len(text),
                "preview": " ".join(text.split())[:600],
            }
        )

    metadata = reader.metadata or {}
    print(
        json.dumps(
            {
                "ok": True,
                "pageCount": page_count,
                "title": str(metadata.get("/Title", "")) or None,
                "pages": pages,
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
