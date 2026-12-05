import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { seedPapers, seedQuestions, seedStations, seedSessions } from "./fixtures/seed-data";

const DB_DIR = path.join(process.cwd(), ".data");
const DB_PATH = process.env.RESEARCH_HUB_DB ?? path.join(DB_DIR, "research-hub.db");

let db: DatabaseSync | null = null;

function migrate(conn: DatabaseSync) {
  conn.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS stations (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      summary     TEXT NOT NULL,
      folder_path TEXT NOT NULL,
      created_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS papers (
      id            TEXT PRIMARY KEY,
      station_id    TEXT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
      title         TEXT NOT NULL,
      authors       TEXT NOT NULL,
      year          INTEGER NOT NULL,
      page_count    INTEGER NOT NULL,
      current_page  INTEGER NOT NULL DEFAULT 0,
      minutes_left  INTEGER NOT NULL DEFAULT 0,
      last_opened   TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id         TEXT PRIMARY KEY,
      paper_id   TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
      body       TEXT NOT NULL,
      answered   INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS providers (
      id      TEXT PRIMARY KEY,
      name    TEXT NOT NULL,
      model   TEXT NOT NULL,
      env_key TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS focus_sessions (
      id         TEXT PRIMARY KEY,
      station_id TEXT REFERENCES stations(id) ON DELETE SET NULL,
      started_at TEXT NOT NULL,
      minutes    INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_papers_station ON papers(station_id);
    CREATE INDEX IF NOT EXISTS idx_focus_started ON focus_sessions(started_at);

    -- Reader URLs use a short registry id so paths never appear in the URL.
    CREATE TABLE IF NOT EXISTS papers_registry (
      id         TEXT PRIMARY KEY,
      pdf_path   TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    -- Reader state is keyed by the PDF's path, not by a seeded paper id:
    -- a station folder is the source of truth for what exists on disk.
    CREATE TABLE IF NOT EXISTS reader_state (
      pdf_path    TEXT PRIMARY KEY,
      page        INTEGER NOT NULL DEFAULT 1,
      page_count  INTEGER,
      title       TEXT,
      opened_at   TEXT NOT NULL
    );

    -- An annotation belongs to one PDF page. crop_id is set when the mark was
    -- made inside a crop session; rects are fractions of the page so the mark
    -- survives zoom changes.
    CREATE TABLE IF NOT EXISTS annotations (
      id         TEXT PRIMARY KEY,
      pdf_path   TEXT NOT NULL,
      page       INTEGER NOT NULL,
      crop_id    TEXT,
      kind       TEXT NOT NULL DEFAULT 'highlight',
      color      TEXT NOT NULL DEFAULT 'accent',
      quote      TEXT NOT NULL DEFAULT '',
      body       TEXT NOT NULL DEFAULT '',
      rects      TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_annotations_pdf ON annotations(pdf_path, page);
    CREATE INDEX IF NOT EXISTS idx_annotations_crop ON annotations(crop_id);

    -- A crop is a named region of a page opened as its own reading session.
    CREATE TABLE IF NOT EXISTS crops (
      id         TEXT PRIMARY KEY,
      pdf_path   TEXT NOT NULL,
      page       INTEGER NOT NULL,
      name       TEXT NOT NULL,
      rect       TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crops_pdf ON crops(pdf_path, page);

    -- One thread per PDF (thread_key = pdf_path) or per crop (thread_key = crop id).
    CREATE TABLE IF NOT EXISTS ai_messages (
      id         TEXT PRIMARY KEY,
      thread_key TEXT NOT NULL,
      role       TEXT NOT NULL,
      content    TEXT NOT NULL,
      scope      TEXT NOT NULL DEFAULT 'pages',
      pages      TEXT NOT NULL DEFAULT '',
      provider   TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ai_thread ON ai_messages(thread_key, created_at);
  `);

  // Folder identity: a station keeps its folder across renames and moves.
  addColumnIfMissing(conn, "stations", "folder_device", "TEXT");
  addColumnIfMissing(conn, "stations", "folder_inode", "TEXT");
  addColumnIfMissing(conn, "stations", "folder_signature", "TEXT");
  addColumnIfMissing(conn, "stations", "previous_path", "TEXT");
  addColumnIfMissing(conn, "stations", "verified_at", "TEXT");
}

function addColumnIfMissing(conn: DatabaseSync, table: string, column: string, definition: string) {
  const columns = conn.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (columns.some((existing) => existing.name === column)) return;
  conn.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function seedIfEmpty(conn: DatabaseSync) {
  const { count } = conn.prepare("SELECT COUNT(*) AS count FROM stations").get() as {
    count: number;
  };
  if (count > 0) return;

  const now = Date.now();
  const ago = (ms: number) => new Date(now - ms).toISOString();

  conn.exec("BEGIN");
  try {
    const insertStation = conn.prepare(
      "INSERT INTO stations (id, name, summary, folder_path, created_at) VALUES (?, ?, ?, ?, ?)",
    );
    for (const station of seedStations) {
      insertStation.run(station.id, station.name, station.summary, station.folderPath, ago(station.createdMsAgo));
    }

    const insertPaper = conn.prepare(
      `INSERT INTO papers (id, station_id, title, authors, year, page_count, current_page, minutes_left, last_opened)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const paper of seedPapers) {
      insertPaper.run(
        paper.id,
        paper.stationId,
        paper.title,
        paper.authors,
        paper.year,
        paper.pageCount,
        paper.currentPage,
        paper.minutesLeft,
        ago(paper.openedMsAgo),
      );
    }

    const insertQuestion = conn.prepare(
      "INSERT INTO questions (id, paper_id, body, answered, created_at) VALUES (?, ?, ?, ?, ?)",
    );
    for (const question of seedQuestions) {
      insertQuestion.run(question.id, question.paperId, question.body, question.answered ? 1 : 0, ago(question.createdMsAgo));
    }

    const insertProvider = conn.prepare(
      "INSERT INTO providers (id, name, model, env_key) VALUES (?, ?, ?, ?)",
    );
    insertProvider.run("gemini", "Google Gemini", "gemini-2.5-pro", "GEMINI_API_KEY");
    insertProvider.run("openai", "OpenAI", "gpt-5.1", "OPENAI_API_KEY");
    insertProvider.run("anthropic", "Anthropic", "claude-sonnet-4-5", "ANTHROPIC_API_KEY");

    const insertSession = conn.prepare(
      "INSERT INTO focus_sessions (id, station_id, started_at, minutes) VALUES (?, ?, ?, ?)",
    );
    for (const session of seedSessions(now)) {
      insertSession.run(session.id, session.stationId, session.startedAt, session.minutes);
    }

    conn.exec("COMMIT");
  } catch (error) {
    conn.exec("ROLLBACK");
    throw error;
  }
}

/**
 * The bundled PDFs are the one folder that is guaranteed to exist on a fresh
 * install, so a station for it means there is always a paper that opens.
 */
function ensureSampleStation(conn: DatabaseSync) {
  const samples = path.join(process.cwd(), "public", "samples");
  if (!fs.existsSync(samples)) return;

  const real = fs.realpathSync(samples);
  const rows = conn.prepare("SELECT id, folder_path FROM stations").all() as {
    id: string;
    folder_path: string;
  }[];
  const linked = rows.some((row) => {
    try {
      return fs.realpathSync(row.folder_path) === real;
    } catch {
      return false;
    }
  });
  if (linked) return;

  conn
    .prepare(
      "INSERT OR IGNORE INTO stations (id, name, summary, folder_path, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      "stn-samples",
      "Sample library",
      "Papers that ship with the app, so the reader can be tried before you import your own.",
      real,
      new Date().toISOString(),
    );
}

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new DatabaseSync(DB_PATH);
  migrate(db);
  seedIfEmpty(db);
  ensureSampleStation(db);
  return db;
}

export const dbPath = DB_PATH;
