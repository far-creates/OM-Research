import fs from "node:fs";
import { NextResponse } from "next/server";
import { resolvePdfId } from "@/lib/reader";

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

/** Hands the PDF bytes to pdf.js. The URL carries a registry id, never a path. */
export async function GET(request: Request, { params }: { params: Promise<{ paperId: string }> }) {
  const { paperId } = await params;
  const pdfPath = resolvePdfId(paperId);
  if (!pdfPath) {
    return NextResponse.json({ ok: false, error: "Unknown paper" }, { status: 404 });
  }
  let size = 0;
  try {
    size = fs.statSync(pdfPath).size;
  } catch {
    return NextResponse.json({ ok: false, error: `No file at ${pdfPath}` }, { status: 404 });
  }

  const headers: Record<string, string> = {
    "content-type": "application/pdf",
    "accept-ranges": "bytes",
    "cache-control": "no-store",
  };

  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match || (!match[1] && !match[2])) {
      return new NextResponse(null, { status: 416, headers: { ...headers, "content-range": `bytes */${size}` } });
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
      return new NextResponse(null, { status: 416, headers: { ...headers, "content-range": `bytes */${size}` } });
    }
    const body = readSlice(pdfPath, start, end - start + 1);
    return new NextResponse(new Uint8Array(body), {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(body.byteLength) },
    });
  }

  const data = fs.readFileSync(pdfPath);
  return new NextResponse(new Uint8Array(data), {
    headers: { ...headers, "content-length": String(data.byteLength) },
  });
}
