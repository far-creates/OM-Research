import { NextResponse } from "next/server";
import { extractPdf } from "@/lib/pdf";

export const runtime = "nodejs";

type Body = { path?: unknown; pages?: unknown; full?: unknown };

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }

  if (typeof body.path !== "string" || body.path.length === 0) {
    return NextResponse.json({ ok: false, error: "`path` is required" }, { status: 400 });
  }

  const pages = typeof body.pages === "string" ? body.pages : undefined;
  const { status, result } = await extractPdf(body.path, pages, { full: body.full === true });
  return NextResponse.json(result, { status });
}
