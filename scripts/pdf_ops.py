#!/usr/bin/env python3
"""PDF writing operations for OM Research Hub.

Reads stay in pdf_extract.py; everything that produces a new file lives here.
Called from src/lib/pdf.ts with an absolute output path, so the Node side is
the only place that decides where files may be written.

Usage:
    python3 scripts/pdf_ops.py extract --pdf a.pdf --pages 3-9,12 --out out.pdf
    python3 scripts/pdf_ops.py merge --pdf a.pdf --pdf b.pdf --pages 2-4 --out out.pdf
    python3 scripts/pdf_ops.py crop --pdf a.pdf --page 7 --box 0.1,0.2,0.9,0.7 --out out.pdf
    python3 scripts/pdf_ops.py info --pdf a.pdf

Every command prints one JSON object and exits 0 on success.
"""

from __future__ import annotations

import argparse
import json
import sys

try:
    from pypdf import PdfReader, PdfWriter
    from pypdf.generic import RectangleObject
except ImportError:  # pragma: no cover
    print(json.dumps({"ok": False, "error": "pypdf is not installed. Run: pip install -r requirements.txt"}))
    sys.exit(2)


def fail(message: str, code: int = 1) -> int:
    print(json.dumps({"ok": False, "error": message}))
    return code


def parse_page_list(value: str | None, page_count: int) -> list[int]:
    """'3-9,12' -> zero-based indices, clamped to the document."""
    if not value or value.strip().lower() == "all":
        return list(range(page_count))
    indices: list[int] = []
    for part in value.split(","):
        part = part.strip()
        if not part:
            continue
        start, _, end = part.partition("-")
        try:
            first = int(start)
            last = int(end or start)
        except ValueError:
            raise ValueError(f"'{part}' is not a page or page range") from None
        if last < first:
            first, last = last, first
        for page in range(max(1, first), min(page_count, last) + 1):
            if page - 1 not in indices:
                indices.append(page - 1)
    if not indices:
        raise ValueError("No pages selected")
    return indices


def cmd_extract(args: argparse.Namespace) -> int:
    reader = PdfReader(args.pdf)
    pages = parse_page_list(args.pages, len(reader.pages))
    writer = PdfWriter()
    for index in pages:
        writer.add_page(reader.pages[index])
    writer.write(args.out)
    print(json.dumps({"ok": True, "out": args.out, "pages": len(pages)}))
    return 0


def cmd_merge(args: argparse.Namespace) -> int:
    writer = PdfWriter()
    added = 0
    sources = []
    for source in args.pdf:
        reader = PdfReader(source)
        # --pages applies to every input, so "merge pages 2-4 of each paper"
        # works the way the merge dialog describes it.
        pages = parse_page_list(args.pages, len(reader.pages))
        for index in pages:
            writer.add_page(reader.pages[index])
            added += 1
        sources.append({"path": source, "pages": len(pages), "pageCount": len(reader.pages)})
    if added == 0:
        return fail("Nothing to merge")
    writer.write(args.out)
    print(json.dumps({"ok": True, "out": args.out, "pages": added, "sources": sources}))
    return 0


def cmd_crop(args: argparse.Namespace) -> int:
    reader = PdfReader(args.pdf)
    if not 1 <= args.page <= len(reader.pages):
        return fail(f"Page {args.page} is outside this document")
    try:
        x0, y0, x1, y1 = (float(part) for part in args.box.split(","))
    except ValueError:
        return fail("--box needs four comma-separated fractions")

    # Fractions arrive in screen space (top-left origin); PDF boxes start at
    # the bottom-left, so the vertical pair flips here.
    left, right = sorted((max(0.0, min(1.0, x0)), max(0.0, min(1.0, x1))))
    top, bottom = sorted((max(0.0, min(1.0, y0)), max(0.0, min(1.0, y1))))
    page = reader.pages[args.page - 1]
    box = page.mediabox
    width = float(box.width)
    height = float(box.height)

    new_left = float(box.left) + left * width
    new_right = float(box.left) + right * width
    new_top = float(box.top) - top * height
    new_bottom = float(box.top) - bottom * height
    if new_right - new_left < 4 or new_top - new_bottom < 4:
        return fail("That region is too small to keep")

    page.cropbox = RectangleObject((new_left, new_bottom, new_right, new_top))
    page.mediabox = RectangleObject((new_left, new_bottom, new_right, new_top))

    writer = PdfWriter()
    writer.add_page(page)
    writer.write(args.out)
    print(
        json.dumps(
            {
                "ok": True,
                "out": args.out,
                "pages": 1,
                "box": [new_left, new_bottom, new_right, new_top],
            }
        )
    )
    return 0


def cmd_info(args: argparse.Namespace) -> int:
    reader = PdfReader(args.pdf)
    pages = []
    for index, page in enumerate(reader.pages):
        box = page.mediabox
        pages.append({"page": index + 1, "width": round(float(box.width), 1), "height": round(float(box.height), 1)})
        if len(pages) >= 5:
            break
    print(json.dumps({"ok": True, "pageCount": len(reader.pages), "sizes": pages}))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="PDF writing operations")
    sub = parser.add_subparsers(dest="command", required=True)

    extract = sub.add_parser("extract", help="keep only the selected pages")
    extract.add_argument("--pdf", required=True)
    extract.add_argument("--pages", default=None)
    extract.add_argument("--out", required=True)
    extract.set_defaults(func=cmd_extract)

    merge = sub.add_parser("merge", help="combine pages from several PDFs")
    merge.add_argument("--pdf", action="append", required=True)
    merge.add_argument("--pages", default=None)
    merge.add_argument("--out", required=True)
    merge.set_defaults(func=cmd_merge)

    crop = sub.add_parser("crop", help="crop one page to a region")
    crop.add_argument("--pdf", required=True)
    crop.add_argument("--page", type=int, required=True)
    crop.add_argument("--box", required=True, help="x0,y0,x1,y1 as 0..1 fractions from the top-left")
    crop.add_argument("--out", required=True)
    crop.set_defaults(func=cmd_crop)

    info = sub.add_parser("info", help="page count and first page sizes")
    info.add_argument("--pdf", required=True)
    info.set_defaults(func=cmd_info)

    args = parser.parse_args()
    try:
        return args.func(args)
    except ValueError as error:
        return fail(str(error))
    except Exception as error:  # noqa: BLE001 - reported verbatim to the caller
        return fail(f"{args.command} failed: {error}")


if __name__ == "__main__":
    raise SystemExit(main())
