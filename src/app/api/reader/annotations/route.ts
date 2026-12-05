import { NextResponse } from "next/server";
import {
  addAnnotation,
  deleteAnnotation,
  listAnnotations,
  updateAnnotation,
  type AnnotationKind,
  type Rect,
} from "@/lib/reader";

export const runtime = "nodejs";

const KINDS: AnnotationKind[] = ["highlight", "note", "underline"];

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path");
  if (!path) return NextResponse.json({ ok: false, error: "`path` is required" }, { status: 400 });
  return NextResponse.json({ ok: true, annotations: listAnnotations(path) });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }
  if (typeof body.path !== "string" || !body.path) {
    return NextResponse.json({ ok: false, error: "`path` is required" }, { status: 400 });
  }
  const page = Number(body.page);
  if (!Number.isFinite(page) || page < 1) {
    return NextResponse.json({ ok: false, error: "`page` must be a page number" }, { status: 400 });
  }
  const kind = KINDS.includes(body.kind as AnnotationKind) ? (body.kind as AnnotationKind) : "highlight";
  const annotation = addAnnotation({
    pdfPath: body.path,
    page,
    cropId: typeof body.cropId === "string" ? body.cropId : null,
    kind,
    color: typeof body.color === "string" ? body.color : "accent",
    quote: typeof body.quote === "string" ? body.quote : "",
    body: typeof body.body === "string" ? body.body : "",
    rects: Array.isArray(body.rects) ? (body.rects as Rect[]).slice(0, 200) : [],
  });
  return NextResponse.json({ ok: true, annotation }, { status: 201 });
}

export async function PATCH(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }
  if (typeof body.id !== "string" || typeof body.body !== "string") {
    return NextResponse.json({ ok: false, error: "`id` and `body` are required" }, { status: 400 });
  }
  updateAnnotation(body.id, body.body);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "`id` is required" }, { status: 400 });
  deleteAnnotation(id);
  return NextResponse.json({ ok: true });
}
