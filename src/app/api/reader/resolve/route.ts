import { NextResponse } from "next/server";
import { checkPdfPath } from "@/lib/pdf";
import { registerPdfPath } from "@/lib/reader";

export const runtime = "nodejs";

/** Turns a typed path into the id the reader uses, so the path stays out of the URL. */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }
  const raw = typeof body.path === "string" ? body.path : "";
  const checked = checkPdfPath(raw);
  if (!checked.ok) {
    return NextResponse.json({ ok: false, error: checked.error }, { status: checked.status });
  }
  return NextResponse.json({ ok: true, paperId: registerPdfPath(checked.path) });
}
