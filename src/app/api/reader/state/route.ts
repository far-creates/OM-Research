import { NextResponse } from "next/server";
import { pdfPathFromBody, saveReaderState } from "@/lib/reader";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }
  const pdfPath = pdfPathFromBody(body);
  const page = Number(body.page);
  if (!pdfPath || !Number.isFinite(page)) {
    return NextResponse.json({ ok: false, error: "`paperId` and `page` are required" }, { status: 400 });
  }
  saveReaderState({
    pdfPath,
    page,
    pageCount: Number.isFinite(Number(body.pageCount)) ? Number(body.pageCount) : null,
    title: typeof body.title === "string" ? body.title : null,
  });
  return NextResponse.json({ ok: true });
}
