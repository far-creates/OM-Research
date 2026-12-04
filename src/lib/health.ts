import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export type PdfEngineStatus =
  | { ok: true; python: string; pypdf: string }
  | { ok: false; python: string | null; reason: string };

let cached: PdfEngineStatus | null = null;

function pythonBinary() {
  if (process.env.RESEARCH_HUB_PYTHON) return process.env.RESEARCH_HUB_PYTHON;
  const venv = path.join(process.cwd(), ".venv", "bin", "python");
  return fs.existsSync(venv) ? venv : "python3";
}

/** Probed once per server process: reports what is actually installed. */
export function getPdfEngineStatus(): PdfEngineStatus {
  if (cached) return cached;

  const python = pythonBinary();
  const probe = spawnSync(
    python,
    ["-c", "import pypdf, sys; print(pypdf.__version__); print(sys.version.split()[0])"],
    { encoding: "utf8", timeout: 4000 },
  );

  if (probe.error || probe.status !== 0) {
    cached = {
      ok: false,
      python: probe.error ? null : python,
      reason: probe.error ? "python3 not found" : "pypdf not installed",
    };
    return cached;
  }

  const [pypdf, version] = probe.stdout.trim().split("\n");
  cached = { ok: true, python: `Python ${version}`, pypdf: `pypdf ${pypdf}` };
  return cached;
}

export function resetEngineStatus() {
  cached = null;
}
