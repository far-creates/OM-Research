# OM Research Hub — architecture

Local-first research workspace. Next.js 16 (App Router, src/app) renders from a
SQLite file on the machine; Python does PDF parsing; AI passes use the user's own
provider keys.

## Layers

- `src/app/page.tsx` — dashboard, `export const dynamic = "force-dynamic"` because
  every render reads `.data/research-hub.db`.
- `src/app/[module]/page.tsx` — one route per workspace element (stations, reader,
  canvas, matrix, organize, pomodoro, settings); definitions live in `src/lib/modules.ts`.
- `src/lib/db.ts` — schema, first-run seed, singleton `DatabaseSync` from Node's
  built-in `node:sqlite` (no native dependency).
- `src/lib/queries.ts` — dashboard queries; returns plain objects only (SQLite rows
  have a null prototype and cannot cross the server/client boundary).
- `src/lib/fixtures/seed-data.ts` — labelled sample library, replace with real import.
- `src/lib/health.ts` — probes the PDF engine once per process.
- `src/app/api/pdf/route.ts` — validates a `.pdf` path and shells out to
  `scripts/pdf_extract.py` (pypdf, `.venv` Python preferred).

## Conventions

- Design tokens live in `src/app/globals.css` (`@theme inline`), one accent
  `#1D4ED8`, neutrals, two radii, two shadows. Never hardcode hex in components.
- Database and Python venv are gitignored (`.data/`, `.venv/`).

## Commands

- `npm run dev` / `build` / `typecheck` / `lint`
- `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`
- `npx next typegen` before a bare `tsc` run (generates `LayoutProps`/`PageProps`).
