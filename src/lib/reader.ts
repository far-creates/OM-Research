import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { getStations, type Station } from "./stations";

/**
 * Reader persistence. Everything the reader adds — where you stopped, marks,
 * crops, AI threads — lives here, keyed by the absolute PDF path. The PDF file
 * itself is never modified; derived files go to .data/reader-exports.
 */

export type AnnotationKind = "highlight" | "note" | "underline";
export type Rect = { x: number; y: number; w: number; h: number };

export type Annotation = {
  id: string;
  pdfPath: string;
  page: number;
  cropId: string | null;
  kind: AnnotationKind;
  color: string;
  quote: string;
  body: string;
  rects: Rect[];
  createdAt: string;
};

export type Crop = {
  id: string;
  pdfPath: string;
  page: number;
  name: string;
  rect: Rect;
  createdAt: string;
  noteCount: number;
};

export type AiMessage = {
  id: string;
  threadKey: string;
  role: "user" | "assistant";
  content: string;
  scope: string;
  pages: string;
  provider: string;
  createdAt: string;
};

export type ReaderState = { pdfPath: string; page: number; pageCount: number | null; title: string | null; openedAt: string };

export type LibraryPaper = {
  path: string;
  paperId: string;
  name: string;
  size: number;
  modified: string;
  stationId: string;
  stationName: string;
  page: number | null;
  pageCount: number | null;
  openedAt: string | null;
};

const now = () => new Date().toISOString();

/** Stable, URL-safe id for a PDF path; the path itself never enters the URL. */
export function registerPdfPath(pdfPath: string): string {
  const normalized = path.resolve(pdfPath);
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM papers_registry WHERE pdf_path = ?")
    .get(normalized) as { id: string } | undefined;
  if (existing) return existing.id;

  const id = crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 12);
  db.prepare("INSERT OR IGNORE INTO papers_registry (id, pdf_path, created_at) VALUES (?, ?, ?)").run(
    id,
    normalized,
    now(),
  );
  return id;
}

export function resolvePdfId(id: string): string | null {
  if (!/^[a-f0-9]{12}$/.test(id)) return null;
  const row = getDb().prepare("SELECT pdf_path FROM papers_registry WHERE id = ?").get(id) as
    | { pdf_path: string }
    | undefined;
  return row ? String(row.pdf_path) : null;
}

/** Request bodies carry `paperId`; `path` stays accepted for older desktop builds. */
export function pdfPathFromBody(body: Record<string, unknown>): string | null {
  if (typeof body.paperId === "string") {
    const resolved = resolvePdfId(body.paperId);
    if (resolved) return resolved;
  }
  if (typeof body.path === "string" && body.path) return body.path;
  return null;
}


function parseRects(value: unknown): Rect[] {
  try {
    const parsed = JSON.parse(String(value ?? "[]")) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        const rect = item as Partial<Rect>;
        const x = Number(rect?.x);
        const y = Number(rect?.y);
        const w = Number(rect?.w);
        const h = Number(rect?.h);
        if (![x, y, w, h].every((n) => Number.isFinite(n))) return null;
        return {
          x: Math.min(1, Math.max(0, x)),
          y: Math.min(1, Math.max(0, y)),
          w: Math.min(1, Math.max(0, w)),
          h: Math.min(1, Math.max(0, h)),
        };
      })
      .filter((rect): rect is Rect => Boolean(rect));
  } catch {
    return [];
  }
}

function parseRect(value: unknown): Rect {
  return parseRects(`[${String(value ?? "")}]`)[0] ?? { x: 0, y: 0, w: 1, h: 1 };
}

export function getReaderState(pdfPath: string): ReaderState | null {
  const row = getDb()
    .prepare("SELECT pdf_path, page, page_count, title, opened_at FROM reader_state WHERE pdf_path = ?")
    .get(pdfPath) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    pdfPath: String(row.pdf_path),
    page: Number(row.page) || 1,
    pageCount: row.page_count === null ? null : Number(row.page_count),
    title: row.title === null ? null : String(row.title),
    openedAt: String(row.opened_at),
  };
}

export function saveReaderState(input: { pdfPath: string; page: number; pageCount?: number | null; title?: string | null }) {
  getDb()
    .prepare(
      `INSERT INTO reader_state (pdf_path, page, page_count, title, opened_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(pdf_path) DO UPDATE SET
         page = excluded.page,
         page_count = COALESCE(excluded.page_count, reader_state.page_count),
         title = COALESCE(excluded.title, reader_state.title),
         opened_at = excluded.opened_at`,
    )
    .run(input.pdfPath, Math.max(1, Math.round(input.page)), input.pageCount ?? null, input.title ?? null, now());
}

export function listAnnotations(pdfPath: string): Annotation[] {
  const rows = getDb()
    .prepare(
      `SELECT id, pdf_path, page, crop_id, kind, color, quote, body, rects, created_at
       FROM annotations WHERE pdf_path = ? ORDER BY page ASC, created_at ASC`,
    )
    .all(pdfPath) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    pdfPath: String(row.pdf_path),
    page: Number(row.page),
    cropId: row.crop_id === null ? null : String(row.crop_id),
    kind: (String(row.kind) as AnnotationKind) ?? "highlight",
    color: String(row.color),
    quote: String(row.quote ?? ""),
    body: String(row.body ?? ""),
    rects: parseRects(row.rects),
    createdAt: String(row.created_at),
  }));
}

export function addAnnotation(input: {
  pdfPath: string;
  page: number;
  cropId?: string | null;
  kind?: AnnotationKind;
  color?: string;
  quote?: string;
  body?: string;
  rects?: Rect[];
}): Annotation {
  const annotation: Annotation = {
    id: crypto.randomUUID(),
    pdfPath: input.pdfPath,
    page: Math.max(1, Math.round(input.page)),
    cropId: input.cropId ?? null,
    kind: input.kind ?? "highlight",
    color: input.color ?? "accent",
    quote: (input.quote ?? "").slice(0, 4000),
    body: (input.body ?? "").slice(0, 8000),
    rects: (input.rects ?? []).slice(0, 200),
    createdAt: now(),
  };
  getDb()
    .prepare(
      `INSERT INTO annotations (id, pdf_path, page, crop_id, kind, color, quote, body, rects, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      annotation.id,
      annotation.pdfPath,
      annotation.page,
      annotation.cropId,
      annotation.kind,
      annotation.color,
      annotation.quote,
      annotation.body,
      JSON.stringify(annotation.rects),
      annotation.createdAt,
    );
  return annotation;
}

export function updateAnnotation(id: string, body: string) {
  getDb().prepare("UPDATE annotations SET body = ? WHERE id = ?").run(body.slice(0, 8000), id);
}

export function deleteAnnotation(id: string) {
  getDb().prepare("DELETE FROM annotations WHERE id = ?").run(id);
}

export function listCrops(pdfPath: string): Crop[] {
  const rows = getDb()
    .prepare(
      `SELECT c.id, c.pdf_path, c.page, c.name, c.rect, c.created_at,
              (SELECT COUNT(*) FROM annotations a WHERE a.crop_id = c.id) AS note_count
       FROM crops c WHERE c.pdf_path = ? ORDER BY c.created_at ASC`,
    )
    .all(pdfPath) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    pdfPath: String(row.pdf_path),
    page: Number(row.page),
    name: String(row.name),
    rect: parseRect(row.rect),
    createdAt: String(row.created_at),
    noteCount: Number(row.note_count) || 0,
  }));
}

export function createCrop(input: { pdfPath: string; page: number; name: string; rect: Rect }): Crop {
  const crop: Crop = {
    id: crypto.randomUUID(),
    pdfPath: input.pdfPath,
    page: Math.max(1, Math.round(input.page)),
    name: input.name.trim().slice(0, 80) || "Untitled crop",
    rect: input.rect,
    createdAt: now(),
    noteCount: 0,
  };
  getDb()
    .prepare("INSERT INTO crops (id, pdf_path, page, name, rect, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(crop.id, crop.pdfPath, crop.page, crop.name, JSON.stringify(crop.rect), crop.createdAt);
  return crop;
}

export function renameCrop(id: string, name: string) {
  getDb().prepare("UPDATE crops SET name = ? WHERE id = ?").run(name.trim().slice(0, 80) || "Untitled crop", id);
}

export function deleteCrop(id: string) {
  const db = getDb();
  db.prepare("DELETE FROM annotations WHERE crop_id = ?").run(id);
  db.prepare("DELETE FROM ai_messages WHERE thread_key = ?").run(id);
  db.prepare("DELETE FROM crops WHERE id = ?").run(id);
}

export function listMessages(threadKey: string): AiMessage[] {
  const rows = getDb()
    .prepare(
      `SELECT id, thread_key, role, content, scope, pages, provider, created_at
       FROM ai_messages WHERE thread_key = ? ORDER BY created_at ASC`,
    )
    .all(threadKey) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    threadKey: String(row.thread_key),
    role: String(row.role) === "user" ? "user" : "assistant",
    content: String(row.content),
    scope: String(row.scope),
    pages: String(row.pages ?? ""),
    provider: String(row.provider ?? ""),
    createdAt: String(row.created_at),
  }));
}

export function addMessage(input: Omit<AiMessage, "id" | "createdAt">): AiMessage {
  const message: AiMessage = { ...input, id: crypto.randomUUID(), createdAt: now() };
  getDb()
    .prepare(
      `INSERT INTO ai_messages (id, thread_key, role, content, scope, pages, provider, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      message.id,
      message.threadKey,
      message.role,
      message.content,
      message.scope,
      message.pages,
      message.provider,
      message.createdAt,
    );
  return message;
}

/** Papers from every linked station, with reading progress merged in. */
export function getLibrary(): { station: Station; papers: LibraryPaper[] }[] {
  const db = getDb();
  const states = new Map(
    (db.prepare("SELECT pdf_path, page, page_count, opened_at FROM reader_state").all() as Record<string, unknown>[]).map(
      (row) => [String(row.pdf_path), row],
    ),
  );

  return getStations().map((station) => ({
    station,
    papers: station.pdfs.map((pdf) => {
      const state = states.get(pdf.path);
      return {
        path: pdf.path,
        paperId: registerPdfPath(pdf.path),
        name: pdf.name,
        size: pdf.size,
        modified: pdf.modified,
        stationId: station.id,
        stationName: station.name,
        page: state ? Number(state.page) : null,
        pageCount: state?.page_count === null || state?.page_count === undefined ? null : Number(state.page_count),
        openedAt: state ? String(state.opened_at) : null,
      };
    }),
  }));
}

/** The most recently opened papers that still exist on disk. */
export function getRecentPapers(limit = 6): LibraryPaper[] {
  const rows = getDb()
    .prepare("SELECT pdf_path, page, page_count, title, opened_at FROM reader_state ORDER BY opened_at DESC LIMIT ?")
    .all(limit * 3) as Record<string, unknown>[];

  const papers: LibraryPaper[] = [];
  for (const row of rows) {
    const pdfPath = String(row.pdf_path);
    let stats: fs.Stats;
    try {
      stats = fs.statSync(pdfPath);
    } catch {
      continue;
    }
    papers.push({
      path: pdfPath,
      paperId: registerPdfPath(pdfPath),
      name: path.basename(pdfPath),
      size: stats.size,
      modified: stats.mtime.toISOString(),
      stationId: "",
      stationName: String(row.title ?? "On this machine"),
      page: Number(row.page),
      pageCount: row.page_count === null ? null : Number(row.page_count),
      openedAt: String(row.opened_at),
    });
    if (papers.length >= limit) break;
  }
  return papers;
}

export function countOpenAnnotations(pdfPath: string) {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS count FROM annotations WHERE pdf_path = ? AND kind = 'note' AND body <> ''")
    .get(pdfPath) as { count: number };
  return Number(row.count) || 0;
}
