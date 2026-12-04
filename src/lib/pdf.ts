import { execFile } from "node:child_process";
import fs from "node:fs";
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

function resolvePython() {
  for (const candidate of PYTHON_CANDIDATES) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
  }
  return "python3";
}

const SCRIPT = path.join(process.cwd(), "scripts", "pdf_extract.py");

export type ExtractedPage = { page: number; chars: number; preview: string; error?: string };

export type ExtractionResult =
  | { ok: true; pageCount: number; title: string | null; pages: ExtractedPage[] }
  | { ok: false; error: string };

/** Validates the path, then shells out to scripts/pdf_extract.py. Never throws. */
export async function extractPdf(
  requestedPath: string,
  pages?: string,
): Promise<{ status: number; result: ExtractionResult }> {
  const filePath = path.resolve(requestedPath);
  if (path.extname(filePath).toLowerCase() !== ".pdf") {
    return { status: 400, result: { ok: false, error: "Only .pdf files are supported" } };
  }
  if (!fs.existsSync(filePath)) {
    return { status: 404, result: { ok: false, error: `No file at ${filePath}` } };
  }

  const range = pages && /^\d{1,3}(-\d{1,3})?$/.test(pages) ? pages : undefined;
  const args = [SCRIPT, filePath, ...(range ? ["--pages", range] : [])];

  try {
    const python = resolvePython();
    const { stdout } = await run(python, args, { timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
    return { status: 200, result: JSON.parse(stdout) as ExtractionResult };
  } catch (error) {
    const message = error instanceof Error ? error.message : "PDF extraction failed";
    const notInstalled = message.includes("ENOENT");
    return {
      status: 500,
      result: {
        ok: false,
        error: notInstalled
          ? "Python is not available. Install python3 and run pip install -r requirements.txt"
          : message,
      },
    };
  }
}
