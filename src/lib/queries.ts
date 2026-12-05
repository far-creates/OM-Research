import fs from "node:fs";
import { getDb, dbPath } from "./db";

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
  title: string;
  authors: string;
  year: number;
  stationName: string;
  pageCount: number;
  currentPage: number;
  minutesLeft: number;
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

  const resume = db
    .prepare(
      `SELECT p.id, p.title, p.authors, p.year, p.page_count AS pageCount,
              p.current_page AS currentPage, p.minutes_left AS minutesLeft,
              p.last_opened AS lastOpened, s.name AS stationName
         FROM papers p JOIN stations s ON s.id = p.station_id
        WHERE p.current_page > 0
        ORDER BY p.last_opened DESC
        LIMIT 1`,
    )
    .get() as ResumePaper | undefined;

  const openQuestions = resume
    ? (
        db
          .prepare(
            `SELECT body FROM questions
              WHERE paper_id = ? AND answered = 0
              ORDER BY created_at DESC LIMIT 4`,
          )
          .all(resume.id) as { body: string }[]
      ).map((row) => row.body)
    : [];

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
