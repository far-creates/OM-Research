import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { registerPdfPath } from "@/lib/reader";

export const runtime = "nodejs";

const MAX_BYTES = 200 * 1024 * 1024;

/**
 * Browsers cannot hand the app an absolute path, so a file chosen there is
 * copied into the library's own imports folder and the reader opens that copy.
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a multipart upload" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ ok: false, error: "Choose a PDF file" }, { status: 400 });
  }
  if (path.extname(file.name).toLowerCase() !== ".pdf") {
    return NextResponse.json({ ok: false, error: "Only .pdf files are supported" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "PDFs up to 200 MB can be opened this way" }, { status: 413 });
  }

  const imports = path.join(process.cwd(), ".data", "imports");
  fs.mkdirSync(imports, { recursive: true });

  const base = path.basename(file.name).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+/, "") || "paper.pdf";
  const stem = base.slice(0, -4);
  let target = path.join(imports, `${stem}.pdf`);
  for (let copy = 2; fs.existsSync(target); copy += 1) {
    target = path.join(imports, `${stem}-${copy}.pdf`);
  }

  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ ok: true, path: target, paperId: registerPdfPath(target) });
}
