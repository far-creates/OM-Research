import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { exportsDir } from "@/lib/pdf";

export const runtime = "nodejs";

/** Serves generated PDFs only from the exports folder: no path traversal. */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const decoded = decodeURIComponent(name);
  const safe = path.basename(decoded);
  if (!safe || safe !== decoded || !safe.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ ok: false, error: "A .pdf file name is required" }, { status: 400 });
  }
  const file = path.join(exportsDir(), safe);
  if (!fs.existsSync(file)) {
    return NextResponse.json({ ok: false, error: `No generated file named ${safe}` }, { status: 404 });
  }
  const data = fs.readFileSync(file);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${safe}"`,
      "content-length": String(data.byteLength),
    },
  });
}
