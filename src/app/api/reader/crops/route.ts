import { NextResponse } from "next/server";
import { createCrop, deleteCrop, listCrops, renameCrop, type Rect } from "@/lib/reader";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path");
  if (!path) return NextResponse.json({ ok: false, error: "`path` is required" }, { status: 400 });
  return NextResponse.json({ ok: true, crops: listCrops(path) });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }
  const page = Number(body.page);
  const rect = body.rect as Partial<Rect> | undefined;
  if (typeof body.path !== "string" || !body.path || !Number.isFinite(page) || page < 1) {
    return NextResponse.json({ ok: false, error: "`path` and `page` are required" }, { status: 400 });
  }
  const safe: Rect = {
    x: Math.min(1, Math.max(0, Number(rect?.x) || 0)),
    y: Math.min(1, Math.max(0, Number(rect?.y) || 0)),
    w: Math.min(1, Math.max(0, Number(rect?.w) || 0)),
    h: Math.min(1, Math.max(0, Number(rect?.h) || 0)),
  };
  if (safe.w < 0.02 || safe.h < 0.02) {
    return NextResponse.json({ ok: false, error: "That region is too small to crop" }, { status: 400 });
  }
  const crop = createCrop({
    pdfPath: body.path,
    page,
    name: typeof body.name === "string" ? body.name : "",
    rect: safe,
  });
  return NextResponse.json({ ok: true, crop }, { status: 201 });
}

export async function PATCH(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }
  if (typeof body.id !== "string" || typeof body.name !== "string") {
    return NextResponse.json({ ok: false, error: "`id` and `name` are required" }, { status: 400 });
  }
  renameCrop(body.id, body.name);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "`id` is required" }, { status: 400 });
  deleteCrop(id);
  return NextResponse.json({ ok: true });
}
