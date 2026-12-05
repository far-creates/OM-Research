import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { checkPdfPath, exportName, exportsDir, runPdfOps, scratchPath } from "@/lib/pdf";
import { pdfPathFromBody } from "@/lib/reader";

export const runtime = "nodejs";

type Body = {
  action?: unknown;
  path?: unknown;
  pages?: unknown;
  inputs?: unknown;
  page?: unknown;
  box?: unknown;
};

function downloadUrl(out: string) {
  return `/api/reader/download/${encodeURIComponent(path.basename(out))}`;
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const pages = typeof body.pages === "string" && body.pages.trim() ? body.pages.trim() : undefined;

  if (action === "merge") {
    const inputs = Array.isArray(body.inputs) ? body.inputs.filter((item): item is string => typeof item === "string") : [];
    const checked = inputs.map((item) => checkPdfPath(item));
    const bad = checked.find((item) => !item.ok);
    if (checked.length < 2) {
      return NextResponse.json({ ok: false, error: "Choose at least two PDFs to merge" }, { status: 400 });
    }
    if (bad && !bad.ok) {
      return NextResponse.json({ ok: false, error: bad.error }, { status: bad.status });
    }
    const out = scratchPath(exportName(checked[0].ok ? checked[0].path : inputs[0], "merged"));
    const result = await runPdfOps([
      "merge",
      ...checked.flatMap((item) => (item.ok ? ["--pdf", item.path] : [])),
      ...(pages ? ["--pages", pages] : []),
      "--out",
      out,
    ]);
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    return NextResponse.json({ ...result, download: downloadUrl(out) });
  }

  const pdfPath = pdfPathFromBody(body);
  if (!pdfPath) {
    return NextResponse.json({ ok: false, error: "`paperId` is required" }, { status: 400 });
  }
  const checked = checkPdfPath(pdfPath);
  if (!checked.ok) {
    return NextResponse.json({ ok: false, error: checked.error }, { status: checked.status });
  }

  if (action === "split" || action === "extract") {
    if (!pages) return NextResponse.json({ ok: false, error: "Choose the pages to keep" }, { status: 400 });
    const suffix = pages.replace(/[^0-9,-]+/g, "").replace(/,/g, "-").slice(0, 24) || "pages";
    const out = scratchPath(exportName(checked.path, `p${suffix}`));
    const result = await runPdfOps(["extract", "--pdf", checked.path, "--pages", pages, "--out", out]);
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    return NextResponse.json({ ...result, download: downloadUrl(out) });
  }

  if (action === "crop") {
    const page = Number(body.page);
    const box = typeof body.box === "string" ? body.box : "";
    if (!Number.isFinite(page) || page < 1 || !box) {
      return NextResponse.json({ ok: false, error: "A page and a region are required" }, { status: 400 });
    }
    const out = scratchPath(exportName(checked.path, `crop-p${page}`));
    const result = await runPdfOps(["crop", "--pdf", checked.path, "--page", String(page), "--box", box, "--out", out]);
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    return NextResponse.json({ ...result, download: downloadUrl(out) });
  }

  if (action === "save-as") {
    const out = scratchPath(exportName(checked.path, "copy"));
    try {
      fs.copyFileSync(checked.path, out);
    } catch (error) {
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "Could not copy the file" },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true, out, pages: 0, download: downloadUrl(out) });
  }

  return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
}

export async function GET() {
  const files = fs
    .readdirSync(exportsDir())
    .filter((name) => name.toLowerCase().endsWith(".pdf"))
    .map((name) => {
      const stats = fs.statSync(path.join(exportsDir(), name));
      return { name, size: stats.size, modified: stats.mtime.toISOString(), download: `/api/reader/download/${encodeURIComponent(name)}` };
    })
    .sort((a, b) => b.modified.localeCompare(a.modified));
  return NextResponse.json({ ok: true, files });
}
