import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const PYTHON_CANDIDATES = [
  process.env.RESEARCH_HUB_PYTHON,
  // A runtime shipped beside the app (electron-builder extraResources).
  process.env.OM_RESOURCES_PATH
    ? path.join(process.env.OM_RESOURCES_PATH, "python", "bin", "python")
    : undefined,
  path.join(process.cwd(), ".venv", "bin", "python"),
].filter((candidate): candidate is string => Boolean(candidate));

/** Interpreter probed for pypdf once per process; a bare `.venv` can exist without it. */
let pythonWithPypdf: string | null | undefined;

function hasPypdf(python: string) {
  const probe = spawnSync(python, ["-c", "import pypdf"], { timeout: 15_000, stdio: "ignore" });
  return probe.status === 0;
}

function resolvePython() {
  if (pythonWithPypdf !== undefined) return pythonWithPypdf ?? "python3";
  for (const candidate of PYTHON_CANDIDATES) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate) && hasPypdf(candidate)) {
      pythonWithPypdf = candidate;
      return candidate;
    }
  }
  // PATH `python3` is the last resort; the script reports the missing module
  // with an install hint rather than failing silently.
  pythonWithPypdf = hasPypdf("python3") ? "python3" : null;
  return pythonWithPypdf ?? "python3";
}

const EXTRACT_SCRIPT = path.join(process.cwd(), "scripts", "pdf_extract.py");
const OPS_SCRIPT = path.join(process.cwd(), "scripts", "pdf_ops.py");

export type ExtractedPage = { page: number; chars: number; preview: string; text?: string; error?: string };
export type PageSize = { page: number; width: number; height: number };

export type ExtractionResult =
  | {
      ok: true;
      pageCount: number;
      title: string | null;
      pages: ExtractedPage[];
      metadata?: Record<string, string>;
      sizes?: PageSize[];
      truncated?: boolean;
    }
  | { ok: false; error: string };

/** Paths the reader accepts: absolute .pdf files that exist and are not directories. */
export function checkPdfPath(requestedPath: string): { ok: true; path: string } | { ok: false; error: string; status: number } {
  if (!requestedPath || !requestedPath.trim()) {
    return { ok: false, error: "No file path given", status: 400 };
  }
  // Copied paths arrive quoted, and a leading ~ means the home folder.
  const cleaned = requestedPath.trim().replace(/^["'`]|["'`]$/g, "").trim();
  const home = os.homedir();
  const expanded = cleaned === "~" ? home : cleaned.startsWith("~/") ? path.join(home, cleaned.slice(2)) : cleaned;
  const full = path.resolve(expanded);
  if (path.extname(full).toLowerCase() !== ".pdf") {
    return { ok: false, error: "Only .pdf files are supported", status: 400 };
  }
  let stats: fs.Stats | undefined;
  try {
    stats = fs.statSync(full);
  } catch {
    stats = undefined;
  }
  if (!stats || !stats.isFile()) {
    return { ok: false, error: `No file at ${full}`, status: 404 };
  }
  return { ok: true, path: full };
}

function pageRange(value: string | undefined, allowAll = false) {
  if (!value) return undefined;
  if (allowAll && value.trim().toLowerCase() === "all") return "all";
  return /^\d{1,4}(-\d{1,4})?$/.test(value.trim()) ? value.trim() : undefined;
}

/** The scripts print `{"ok":false,"error":"..."}` and exit non-zero; keep that reason. */
function scriptError(error: unknown) {
  const streams = error as { stdout?: string; stderr?: string } | null;
  for (const stream of [streams?.stdout, streams?.stderr]) {
    const start = stream ? stream.indexOf("{") : -1;
    if (start < 0) continue;
    try {
      const parsed = JSON.parse(stream!.slice(start)) as { error?: unknown };
      if (typeof parsed.error === "string" && parsed.error) return parsed.error;
    } catch {
      // Not JSON — fall through to the process message below.
    }
  }
  return undefined;
}

function failure(error: unknown) {
  const fromScript = scriptError(error);
  if (fromScript) return fromScript;
  const message = error instanceof Error ? error.message : "PDF extraction failed";
  const notInstalled = message.includes("ENOENT");
  return notInstalled
    ? "Python is not available. Install python3 and run pip install -r requirements.txt"
    : message;
}

/**
 * Validates the path, then shells out to scripts/pdf_extract.py. Never throws.
 * `full` returns cleaned page text (used by the AI panel and search), not just
 * the preview the dashboard list needs.
 */
export async function extractPdf(
  requestedPath: string,
  pages?: string,
  options: { full?: boolean; timeoutMs?: number } = {},
): Promise<{ status: number; result: ExtractionResult }> {
  const checked = checkPdfPath(requestedPath);
  if (!checked.ok) {
    return { status: checked.status, result: { ok: false, error: checked.error } };
  }

  const range = pageRange(pages, true);
  const args = [
    EXTRACT_SCRIPT,
    checked.path,
    ...(range ? ["--pages", range] : []),
    ...(options.full ? ["--full"] : []),
  ];

  try {
    const python = resolvePython();
    const { stdout } = await run(python, args, {
      timeout: options.timeoutMs ?? 120_000,
      maxBuffer: 32 * 1024 * 1024,
    });
    return { status: 200, result: JSON.parse(stdout) as ExtractionResult };
  } catch (error) {
    return { status: 500, result: { ok: false, error: failure(error) } };
  }
}

export type PdfOpResult = { ok: true; out: string; pages: number } | { ok: false; error: string };

/** Writes a derived PDF (split, merge, crop) through scripts/pdf_ops.py into `out`. */
export async function runPdfOps(args: string[]): Promise<PdfOpResult> {
  try {
    const python = resolvePython();
    const { stdout } = await run(python, [OPS_SCRIPT, ...args], {
      timeout: 120_000,
      maxBuffer: 32 * 1024 * 1024,
    });
    return JSON.parse(stdout) as PdfOpResult;
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

export function exportsDir() {
  const dir = path.join(process.cwd(), ".data", "reader-exports");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export type ExportedFile = { name: string; size: number; modified: string; download: string };

/** Generated PDFs, newest first — the reader shows the last few. */
export function listExports(): ExportedFile[] {
  return fs
    .readdirSync(exportsDir())
    .filter((name) => name.toLowerCase().endsWith(".pdf"))
    .map((name) => {
      const stats = fs.statSync(path.join(exportsDir(), name));
      return {
        name,
        size: stats.size,
        modified: stats.mtime.toISOString(),
        download: `/api/reader/download?name=${encodeURIComponent(name)}`,
      };
    })
    .sort((a, b) => b.modified.localeCompare(a.modified));
}

/** Safe, readable output name: "attention.pdf" -> "attention-p2-4-2026-12-05.pdf". */
export function exportName(basePdf: string, suffix: string) {
  const stem = path
    .basename(basePdf, path.extname(basePdf))
    .replace(/[^a-zA-Z0-9-_ ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60) || "document";
  const stamp = new Date().toISOString().slice(0, 10);
  return `${stem}-${suffix}-${stamp}.pdf`;
}

export function scratchPath(name: string) {
  return path.join(exportsDir(), name);
}

export const homeDir = os.homedir();
