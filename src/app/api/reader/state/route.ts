import { NextResponse } from "next/server";
import { saveReaderState, getReaderState } from "@/lib/reader";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path");
  if (!path) return NextResponse.json({ ok: false, error: "`path` is required" }, { status: 400 });
  return NextResponse.json({ ok: true, state: getReaderState(path) });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }
  const page = Number(body.page);
  if (typeof body.path !== "string" || !body.path || !Number.isFinite(page)) {
    return NextResponse.json({ ok: false, error: "`path` and `page` are required" }, { status: 400 });
  }
  saveReaderState({
    pdfPath: body.path,
    page,
    pageCount: Number.isFinite(Number(body.pageCount)) ? Number(body.pageCount) : null,
    title: typeof body.title === "string" ? body.title : null,
  });
  return NextResponse.json({ ok: true });
}
