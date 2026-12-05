import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb } from "./db";

/**
 * A station is a name plus a folder of PDFs to study. The folder is remembered
 * by identity (volume + inode) and by the names of the PDFs inside it, so a
 * folder that is renamed or moved is found again instead of dropped.
 */

const MAX_PDFS = 500;
const MAX_DEPTH = 4;
const SEARCH_BUDGET_MS = 2_500;
const SEARCH_MAX_DIRS = 4_000;
/** A station whose folder stayed missing is not re-searched on every request. */
const MISS_TTL_MS = 60_000;
const misses = new Map<string, number>();

export type StationPdf = {
  /** Path relative to the station folder, used as the display name. */
  name: string;
  path: string;
  size: number;
  modified: string;
};

export type FolderState = "linked" | "relinked" | "empty" | "missing";

export type Station = {
  id: string;
  name: string;
  folderPath: string;
  previousPath: string | null;
  state: FolderState;
  pdfs: StationPdf[];
  totalBytes: number;
  createdAt: string;
};

type StationRecord = {
  id: string;
  name: string;
  folderPath: string;
  previousPath: string | null;
  folderDevice: string | null;
  folderInode: string | null;
  folderSignature: string | null;
  createdAt: string;
};

type FolderIdentity = { device: string; inode: string };

export function normalizeFolderPath(input: string) {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const expanded =
    trimmed === "~" || trimmed.startsWith("~/") ? path.join(os.homedir(), trimmed.slice(1)) : trimmed;
  return path.resolve(expanded);
}

function isDirectory(target: string) {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function identityOf(target: string): FolderIdentity | null {
  try {
    const stats = fs.statSync(target, { bigint: true });
    return { device: stats.dev.toString(), inode: stats.ino.toString() };
  } catch {
    return null;
  }
}

/** Every PDF under a folder, breadth-first, bounded so a huge tree cannot stall a page. */
export function listPdfs(root: string): StationPdf[] {
  const found: StationPdf[] = [];
  const queue: { dir: string; depth: number }[] = [{ dir: root, depth: 0 }];

  while (queue.length > 0 && found.length < MAX_PDFS) {
    const current = queue.shift();
    if (!current) break;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current.dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(current.dir, entry.name);

      if (entry.isDirectory()) {
        if (current.depth < MAX_DEPTH && entry.name !== "node_modules") {
          queue.push({ dir: full, depth: current.depth + 1 });
        }
        continue;
      }
      if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== ".pdf") continue;

      try {
        const stats = fs.statSync(full);
        found.push({
          name: path.relative(root, full),
          path: full,
          size: stats.size,
          modified: stats.mtime.toISOString(),
        });
      } catch {
        /* the file vanished while scanning */
      }
    }
  }

  return found.sort((a, b) => a.name.localeCompare(b.name));
}

function signatureOf(pdfs: StationPdf[]) {
  return JSON.stringify(pdfs.map((pdf) => pdf.name.toLowerCase()).sort());
}

function parseSignature(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : null;
  } catch {
    return null;
  }
}

function walkDirs(roots: string[]): string[] {
  const deadline = Date.now() + SEARCH_BUDGET_MS;
  const seen = new Set<string>();
  const visited: string[] = [];
  const queue = roots.map((root) => ({ dir: root, depth: 0 }));

  while (queue.length > 0 && visited.length < SEARCH_MAX_DIRS && Date.now() < deadline) {
    const current = queue.shift();
    if (!current) break;
    if (seen.has(current.dir)) continue;
    seen.add(current.dir);
    visited.push(current.dir);
    if (current.depth >= MAX_DEPTH) continue;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === "node_modules") continue;
      queue.push({ dir: path.join(current.dir, entry.name), depth: current.depth + 1 });
    }
  }

  return visited;
}

function searchRootsFor(previousPath: string) {
  const roots: string[] = [];
  let dir = path.dirname(previousPath);
  for (let i = 0; i < 4; i += 1) {
    roots.push(dir);
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  roots.push(os.homedir(), process.cwd());

  const unique: string[] = [];
  for (const root of roots) {
    if (!unique.includes(root) && isDirectory(root)) unique.push(root);
  }
  return unique;
}

/**
 * Looks for the folder after a rename or move: first by volume+inode, then by
 * the set of PDF names it held. Returns the new absolute path, if found.
 */
function findMovedFolder(record: StationRecord, roots: string[]): string | null {
  const knownSignature = parseSignature(record.folderSignature);
  const hasIdentity = Boolean(record.folderDevice && record.folderInode);
  // Nothing to recognise the folder by (sample rows, older databases).
  if (!hasIdentity && (!knownSignature || knownSignature.length === 0)) return null;

  const lastMiss = misses.get(record.id);
  if (lastMiss && Date.now() - lastMiss < MISS_TTL_MS) return null;

  const visited = walkDirs(roots);

  if (record.folderDevice && record.folderInode) {
    for (const dir of visited) {
      const identity = identityOf(dir);
      if (!identity) continue;
      if (identity.device !== record.folderDevice || identity.inode !== record.folderInode) continue;

      // Same inode on the same volume: the folder itself, under a new name.
      if (knownSignature && knownSignature.length > 0) {
        const candidate = signatureOf(listPdfs(dir));
        if (candidate !== record.folderSignature) {
          const shared = parseSignature(candidate)?.some((name) => knownSignature.includes(name));
          // An inode can be reused after deletion; require the contents to agree.
          if (!shared) continue;
        }
      }
      return dir;
    }
  }

  if (!knownSignature || knownSignature.length === 0) {
    misses.set(record.id, Date.now());
    return null;
  }

  // Fall back to content: a directory holding exactly the same PDF names.
  for (const dir of visited) {
    const pdfs = listPdfs(dir);
    if (pdfs.length === 0) continue;
    if (signatureOf(pdfs) === record.folderSignature) {
      misses.delete(record.id);
      return dir;
    }
  }
  misses.set(record.id, Date.now());
  return null;
}

function selectStations(): StationRecord[] {
  return getDb()
    .prepare(
      `SELECT id, name, folder_path AS folderPath, previous_path AS previousPath,
              folder_device AS folderDevice, folder_inode AS folderInode,
              folder_signature AS folderSignature, created_at AS createdAt
         FROM stations
        ORDER BY name COLLATE NOCASE`,
    )
    .all() as StationRecord[];
}

function saveFolder(
  id: string,
  folderPath: string,
  identity: FolderIdentity | null,
  signature: string,
  previousPath: string | null,
) {
  getDb()
    .prepare(
      `UPDATE stations
          SET folder_path = ?, previous_path = ?, folder_device = ?, folder_inode = ?,
              folder_signature = ?, verified_at = ?
        WHERE id = ?`,
    )
    .run(
      folderPath,
      previousPath,
      identity?.device ?? null,
      identity?.inode ?? null,
      signature,
      new Date().toISOString(),
      id,
    );
}

function toStation(record: StationRecord): Station {
  if (!isDirectory(record.folderPath)) {
    const moved = findMovedFolder(record, searchRootsFor(record.folderPath));
    if (moved) {
      const pdfs = listPdfs(moved);
      saveFolder(record.id, moved, identityOf(moved), signatureOf(pdfs), record.folderPath);
      return {
        id: record.id,
        name: record.name,
        folderPath: moved,
        previousPath: record.folderPath,
        state: pdfs.length > 0 ? "relinked" : "empty",
        pdfs,
        totalBytes: pdfs.reduce((sum, pdf) => sum + pdf.size, 0),
        createdAt: record.createdAt,
      };
    }
    return {
      id: record.id,
      name: record.name,
      folderPath: record.folderPath,
      previousPath: record.previousPath,
      state: "missing",
      pdfs: [],
      totalBytes: 0,
      createdAt: record.createdAt,
    };
  }

  const pdfs = listPdfs(record.folderPath);
  const signature = signatureOf(pdfs);
  if (signature !== record.folderSignature || !record.folderDevice) {
    saveFolder(record.id, record.folderPath, identityOf(record.folderPath), signature, null);
  }

  return {
    id: record.id,
    name: record.name,
    folderPath: record.folderPath,
    previousPath: null,
    state: pdfs.length > 0 ? "linked" : "empty",
    pdfs,
    totalBytes: pdfs.reduce((sum, pdf) => sum + pdf.size, 0),
    createdAt: record.createdAt,
  };
}

export function getStations(): Station[] {
  return selectStations().map(toStation);
}

export type StationActionResult = { ok: boolean; message: string };

export function createStation(input: { name: string; folderPath: string }): StationActionResult {
  const name = input.name.trim();
  const folderPath = normalizeFolderPath(input.folderPath);

  if (!name) return { ok: false, message: "Give the station a name." };
  if (name.length > 80) return { ok: false, message: "Keep the station name under 80 characters." };
  if (!folderPath) return { ok: false, message: "Choose the folder of PDFs to study." };
  if (!isDirectory(folderPath)) return { ok: false, message: `No folder at ${folderPath}` };

  const duplicate = getDb()
    .prepare("SELECT id FROM stations WHERE folder_path = ?")
    .get(folderPath) as { id: string } | undefined;
  if (duplicate) return { ok: false, message: "That folder already belongs to a station." };

  const pdfs = listPdfs(folderPath);
  const id = `stn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const summary =
    pdfs.length === 0
      ? "Empty folder — add PDFs to start"
      : `${pdfs.length} PDF${pdfs.length === 1 ? "" : "s"} on this machine`;

  getDb()
    .prepare(
      `INSERT INTO stations (id, name, summary, folder_path, folder_device, folder_inode,
                             folder_signature, previous_path, verified_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    )
    .run(
      id,
      name,
      summary,
      folderPath,
      identityOf(folderPath)?.device ?? null,
      identityOf(folderPath)?.inode ?? null,
      signatureOf(pdfs),
      new Date().toISOString(),
      new Date().toISOString(),
    );

  return {
    ok: true,
    message:
      pdfs.length === 0
        ? `Station “${name}” created. No PDFs in that folder yet.`
        : `Station “${name}” created with ${pdfs.length} PDF${pdfs.length === 1 ? "" : "s"}.`,
  };
}

/** Points an existing station at its folder again, keeping the station itself. */
export function locateStationFolder(id: string, folderInput: string): StationActionResult {
  const record = selectStations().find((station) => station.id === id);
  if (!record) return { ok: false, message: "That station no longer exists." };

  const folderPath = normalizeFolderPath(folderInput);
  if (!folderPath || !isDirectory(folderPath)) {
    return { ok: false, message: folderPath ? `No folder at ${folderPath}` : "Choose the folder to link." };
  }

  const pdfs = listPdfs(folderPath);
  const moving = path.resolve(record.folderPath) !== folderPath;
  saveFolder(id, folderPath, identityOf(folderPath), signatureOf(pdfs), moving ? record.folderPath : null);

  return {
    ok: true,
    message:
      pdfs.length === 0
        ? `Linked ${folderPath}. No PDFs found there yet.`
        : `Linked ${folderPath} with ${pdfs.length} PDF${pdfs.length === 1 ? "" : "s"}.`,
  };
}

/** Drops the station and its reading rows; the folder on disk is left alone. */
export function removeStation(id: string): StationActionResult {
  const record = selectStations().find((station) => station.id === id);
  if (!record) return { ok: false, message: "That station no longer exists." };

  getDb().prepare("DELETE FROM stations WHERE id = ?").run(id);
  return { ok: true, message: `Removed “${record.name}”. The folder on disk is untouched.` };
}
