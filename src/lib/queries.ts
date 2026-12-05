import fs from "node:fs";
import { getDb, dbPath } from "./db";
import { registerPdfPath } from "./reader";

export type StationRow = {
  id: string;
  name: string;
  summary: string;
  folderPath: string;
  paperCount: number;
  lastOpened: string | null;
};

export type ResumePaper = {
  id: string;
  paperId: string;
  path: string;
  title: string;
  pageCount: number;
  currentPage: number;
  lastOpened: string;
};

export type FocusDay = { date: string; sessions: number; minutes: number };

export type ProviderRow = { id: string; name: string; model: string; configured: boolean };

export type Dashboard = {
  library: { papers: number; stations: number; sizeLabel: string; path: string };
  resume: ResumePaper | null;
  openQuestions: string[];
  stations: StationRow[];
  focus: FocusDay[];
  focusTodayMinutes: number;
  providers: ProviderRow[];
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function configuredProviderCount(): number {
  const rows = getDb().prepare("SELECT env_key AS envKey FROM providers").all() as { envKey: string }[];
  return rows.filter((row) => Boolean(process.env[row.envKey])).length;
}

export function getDashboard(): Dashboard {
  const db = getDb();

  const totals = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM papers) AS papers, (SELECT COUNT(*) FROM stations) AS stations`,
    )
    .get() as { papers: number; stations: number };

  // Resume points at a file that still exists: reader_state is the only place
  // that knows a real path was opened.
  type ResumeRow = {
    path: string;
    currentPage: number;
    pageCount: number;
    title: string | null;
    lastOpened: string;
  };
  const recentStates = db
    .prepare(
      `SELECT pdf_path AS path, page AS currentPage, page_count AS pageCount,
              title, opened_at AS lastOpened
         FROM reader_state
        ORDER BY opened_at DESC
        LIMIT 10`,
    )
    .all() as ResumeRow[];
  const recent = recentStates.find((row) => {
    try {
      return fs.statSync(row.path).isFile();
    } catch {
      return false;
    }
  });
  const resume: ResumePaper | undefined = recent
    ? {
        id: recent.path,
        paperId: registerPdfPath(recent.path),
        path: recent.path,
        title: recent.title || recent.path.split("/").pop() || "Untitled paper",
        pageCount: recent.pageCount,
        currentPage: recent.currentPage,
        lastOpened: recent.lastOpened,
      }
    : undefined;

  const openQuestions: string[] = [];

  const stations = db
    .prepare(
      `SELECT s.id, s.name, s.summary, s.folder_path AS folderPath,
              COUNT(p.id) AS paperCount,
              MAX(p.last_opened) AS lastOpened
         FROM stations s
         LEFT JOIN papers p ON p.station_id = s.id
        GROUP BY s.id
        ORDER BY COALESCE(MAX(p.last_opened), s.created_at) DESC`,
    )
    .all() as StationRow[];

  const since = new Date(Date.now() - 27 * 24 * 60 * 60 * 1000);
  since.setUTCHours(0, 0, 0, 0);
  const focusRows = db
    .prepare(
      `SELECT substr(started_at, 1, 10) AS date, COUNT(*) AS sessions, SUM(minutes) AS minutes
         FROM focus_sessions
        WHERE started_at >= ?
        GROUP BY date
        ORDER BY date`,
    )
    .all(since.toISOString()) as FocusDay[];

  const byDate = new Map(focusRows.map((row) => [row.date, row]));
  const focus: FocusDay[] = [];
  for (let i = 27; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const row = byDate.get(key);
    focus.push({ date: key, sessions: row?.sessions ?? 0, minutes: row?.minutes ?? 0 });
  }

  const todayKey = new Date().toISOString().slice(0, 10);
  const focusTodayMinutes = focus.find((day) => day.date === todayKey)?.minutes ?? 0;

  const providers = (
    db.prepare("SELECT id, name, model, env_key AS envKey FROM providers ORDER BY name").all() as {
      id: string;
      name: string;
      model: string;
      envKey: string;
    }[]
  ).map((row) => ({
    id: row.id,
    name: row.name,
    model: row.model,
    configured: Boolean(process.env[row.envKey]),
  }));

  let sizeLabel = "0 KB";
  try {
    sizeLabel = formatBytes(fs.statSync(dbPath).size);
  } catch {
    /* database file is created lazily on first write */
  }

  return {
    library: {
      papers: totals.papers,
      stations: totals.stations,
      sizeLabel,
      path: ".data/research-hub.db",
    },
    resume: resume ?? null,
    openQuestions,
    stations,
    focus,
    focusTodayMinutes,
    providers,
  };
}
