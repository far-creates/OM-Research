import fs from "node:fs";
import { NextResponse } from "next/server";
import { checkPdfPath } from "@/lib/pdf";

export const runtime = "nodejs";

/** Hands the PDF bytes to pdf.js. Same path validation as every other reader route. */
export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get("path") ?? "";
  const checked = checkPdfPath(requested);
  if (!checked.ok) {
    return NextResponse.json({ ok: false, error: checked.error }, { status: checked.status });
  }
  const data = fs.readFileSync(checked.path);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "content-type": "application/pdf",
      "content-length": String(data.byteLength),
      "cache-control": "no-store",
    },
  });
}
