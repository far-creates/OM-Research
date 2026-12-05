import fs from "node:fs";
import { NextResponse } from "next/server";
import { checkPdfPath } from "@/lib/pdf";

export const runtime = "nodejs";

function readSlice(file: string, start: number, length: number) {
  const buffer = Buffer.alloc(length);
  const handle = fs.openSync(file, "r");
  try {
    fs.readSync(handle, buffer, 0, length, start);
  } finally {
    fs.closeSync(handle);
  }
  return buffer;
}

/** Hands the PDF bytes to pdf.js. Same path validation as every other reader route. */
export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get("path") ?? "";
  const checked = checkPdfPath(requested);
  if (!checked.ok) {
    return NextResponse.json({ ok: false, error: checked.error }, { status: checked.status });
  }

  const size = fs.statSync(checked.path).size;
  const headers: Record<string, string> = {
    "content-type": "application/pdf",
    "accept-ranges": "bytes",
    "cache-control": "no-store",
  };

  // pdf.js (and Safari) ask for byte ranges while paging; honour them so a
  // large document does not have to be read whole on every request.
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match || (!match[1] && !match[2])) {
      return new NextResponse(null, {
        status: 416,
        headers: { ...headers, "content-range": `bytes */${size}` },
      });
    }
    let start = match[1] ? Number(match[1]) : NaN;
    let end = match[2] ? Number(match[2]) : NaN;
    if (Number.isNaN(start)) {
      const suffix = Math.min(Number.isNaN(end) ? size : end, size);
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else {
      end = Number.isNaN(end) ? size - 1 : Math.min(end, size - 1);
    }
    if (start > end || start >= size) {
      return new NextResponse(null, {
        status: 416,
        headers: { ...headers, "content-range": `bytes */${size}` },
      });
    }
    const body = readSlice(checked.path, start, end - start + 1);
    return new NextResponse(new Uint8Array(body), {
      status: 206,
      headers: {
        ...headers,
        "content-range": `bytes ${start}-${end}/${size}`,
        "content-length": String(body.byteLength),
      },
    });
  }

  const data = fs.readFileSync(checked.path);
  return new NextResponse(new Uint8Array(data), {
    headers: { ...headers, "content-length": String(data.byteLength) },
  });
}
