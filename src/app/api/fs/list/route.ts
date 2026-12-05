import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export type FsEntry = { name: string; path: string; kind: "dir" | "pdf"; pdfs?: number };

function expand(value: string) {
  const home = os.homedir();
  if (value === "~") return home;
  if (value.startsWith("~/")) return path.join(home, value.slice(2));
  return value;
}

function places() {
  const home = os.homedir();
  const candidates = [
    { label: "Home", path: home },
    { label: "Documents", path: path.join(home, "Documents") },
    { label: "Downloads", path: path.join(home, "Downloads") },
    { label: "Desktop", path: path.join(home, "Desktop") },
    { label: "This project", path: process.cwd() },
  ];
  return candidates.filter((place) => {
    try {
      return fs.statSync(/*turbopackIgnore: true*/ place.path).isDirectory();
    } catch {
      return false;
    }
  });
}

function pdfCount(directory: string) {
  try {
    return fs
      .readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === ".pdf").length;
  } catch {
    return 0;
  }
}

/** Directory listing for the in-app picker, so nobody has to type a path. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const requested = url.searchParams.get("path")?.trim() ?? "";
  const wantsPdfs = url.searchParams.get("mode") === "pdf";

  const target = path.resolve(/*turbopackIgnore: true*/ expand(requested || "~"));
  let stats: fs.Stats;
  try {
    stats = fs.statSync(/*turbopackIgnore: true*/ target);
  } catch {
    return NextResponse.json({ ok: false, error: `No folder at ${target}` }, { status: 404 });
  }
  if (!stats.isDirectory()) {
    return NextResponse.json({ ok: false, error: `${target} is not a folder` }, { status: 400 });
  }

  let dirents: fs.Dirent[];
  try {
    dirents = fs.readdirSync(/*turbopackIgnore: true*/ target, { withFileTypes: true });
  } catch {
    return NextResponse.json({ ok: false, error: `This folder cannot be read: ${target}` }, { status: 403 });
  }

  const entries: FsEntry[] = [];
  for (const entry of dirents) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(/*turbopackIgnore: true*/ target, entry.name);
    if (entry.isDirectory()) {
      entries.push({ name: entry.name, path: full, kind: "dir", pdfs: pdfCount(full) });
    } else if (wantsPdfs && entry.isFile() && path.extname(entry.name).toLowerCase() === ".pdf") {
      entries.push({ name: entry.name, path: full, kind: "pdf" });
    }
    if (entries.length >= 400) break;
  }
  entries.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dir" ? -1 : 1));

  const parent = path.dirname(target);
  return NextResponse.json({
    ok: true,
    path: target,
    home: os.homedir(),
    parent: parent === target ? null : parent,
    places: places(),
    entries,
  });
}
