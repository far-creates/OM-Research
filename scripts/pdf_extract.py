#!/usr/bin/env python3
"""PDF text extraction for OM Research Hub.

Node never parses PDFs itself: the app shells out to this script and gets
back a small JSON document. Keep the contract stable — scripts/pdf_extract.py
is called from src/lib/pdf.ts and scripts/pdf_ops.py from the same module.

Usage:
    python3 scripts/pdf_extract.py /absolute/path/to/paper.pdf [--pages 1-5|all]
                                      [--full] [--max-pages 400]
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

# One page of dense body text is ~4k characters; a scanned/misencoded page can
# return hundreds of thousands. Cap so a whole-document read stays well under
# the model context instead of failing on one page.
MAX_CHARS_PER_PAGE = 24_000
PREVIEW_CHARS = 600


def parse_pages(value: str | None, page_count: int) -> range:
    if not value:
        return range(0, min(page_count, 3))
    if value.strip().lower() == "all":
        return range(0, page_count)
    start, _, end = value.partition("-")
    try:
        first = max(1, int(start or 1))
        last = min(page_count, int(end or start or first))
    except ValueError:
        return range(0, min(page_count, 3))
    if last < first:
        last = first
    return range(first - 1, last)


def clean_metadata(raw: object) -> dict[str, str]:
    metadata = getattr(raw, "metadata", None) or {}
    keys = ("/Title", "/Author", "/Subject", "/Creator", "/Producer", "/Keywords", "/CreationDate", "/ModDate")
    out: dict[str, str] = {}
    for key in keys:
        try:
            value = metadata.get(key, "")
        except Exception:  # noqa: BLE001 - malformed metadata objects exist
            value = ""
        if value:
            out[key.lstrip("/")] = " ".join(str(value).split())[:400]
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract text from a PDF")
    parser.add_argument("path", help="absolute path to a .pdf file")
    parser.add_argument("--pages", help="1-based page range, e.g. 1-5, or 'all'", default=None)
    parser.add_argument("--full", action="store_true", help="include cleaned page text, not just a preview")
    parser.add_argument("--max-pages", type=int, default=400, help="cap pages read in one call")
    args = parser.parse_args()

    try:
        reader = PdfReader(args.path)
        if reader.is_encrypted:
            try:
                reader.decrypt("")
            except Exception:  # noqa: BLE001 - reported to the caller
                print(json.dumps({"ok": False, "error": "This PDF is password protected"}))
                return 3
        page_count = len(reader.pages)
    except Exception as error:  # noqa: BLE001 - reported verbatim to the caller
        print(json.dumps({"ok": False, "error": f"Could not open PDF: {error}"}))
        return 1

    selected = list(parse_pages(args.pages, page_count))
    truncated = len(selected) > args.max_pages
    selected = selected[: args.max_pages]

    pages = []
    sizes = []
    for index in selected:
        try:
            page = reader.pages[index]
            text = page.extract_text() or ""
            box = page.mediabox
            sizes.append({"page": index + 1, "width": round(float(box.width), 1), "height": round(float(box.height), 1)})
        except Exception as error:  # noqa: BLE001
            pages.append({"page": index + 1, "error": str(error), "chars": 0, "preview": ""})
            sizes.append({"page": index + 1, "width": 0, "height": 0})
            continue
        compact = " ".join(text.split())
        entry: dict[str, object] = {
            "page": index + 1,
            "chars": len(compact),
            "preview": compact[:PREVIEW_CHARS],
        }
        if args.full:
            entry["text"] = compact[:MAX_CHARS_PER_PAGE]
            entry["truncated"] = len(compact) > MAX_CHARS_PER_PAGE
        pages.append(entry)

    print(
        json.dumps(
            {
                "ok": True,
                "pageCount": page_count,
                "title": clean_metadata(reader).get("Title"),
                "metadata": clean_metadata(reader),
                "pages": pages,
                "sizes": sizes,
                "truncated": truncated,
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
