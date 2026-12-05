import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_FILES = 2000;
const MAX_BYTES = 2 * 1024 * 1024 * 1024;

function slug(value: string) {
  return (
    value
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "station"
  );
}

function safeRelative(value: string) {
  return value
    .split("/")
    .map((part) => part.replace(/[^A-Za-z0-9._ -]/g, "_").replace(/^\.+$/, "_"))
    .filter(Boolean);
}

/**
 * A browser cannot hand over a real folder path, so a folder chosen with the
 * native picker is copied into the library and the station points at the copy.
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a multipart upload" }, { status: 400 });
  }

  const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
  const folderName = String(form.get("folderName") ?? "").trim() || files[0]?.webkitRelativePath.split("/")[0] || "";
  if (files.length === 0) {
    return NextResponse.json({ ok: false, error: "Choose a folder with PDFs in it" }, { status: 400 });
  }
  if (files.length > MAX_FILES) {
    return NextResponse.json({ ok: false, error: `Up to ${MAX_FILES} PDFs can be imported at once` }, { status: 413 });
  }

  let total = 0;
  for (const file of files) {
    if (path.extname(file.name).toLowerCase() !== ".pdf") continue;
    total += file.size;
  }
  if (total > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "That folder is larger than 2 GB" }, { status: 413 });
  }

  const base = slug(folderName);
  const root = path.join(process.cwd(), ".data", "stations", base);
  fs.mkdirSync(root, { recursive: true });

  let saved = 0;
  for (const file of files) {
    if (path.extname(file.name).toLowerCase() !== ".pdf") continue;
    const relative = safeRelative(file.webkitRelativePath || file.name);
    if (relative.length === 0) continue;
    const target = path.join(root, ...relative);
    if (!target.startsWith(root + path.sep)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));
    saved += 1;
  }

  if (saved === 0) {
    return NextResponse.json({ ok: false, error: "That folder has no PDFs in it" }, { status: 400 });
  }

  return NextResponse.json({ ok: true, folderPath: root, folderName: folderName || base, count: saved });
}
