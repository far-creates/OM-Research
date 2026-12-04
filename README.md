# OM Research Hub

A local-first research workspace for reading PDFs. Your library is a SQLite file on
your own disk; AI passes use API keys from your own provider account.

This is the **v0.1 preview**: the workspace overview is live and reads from SQLite.
The Reader, Canvas, Matrix, Organize and Pomodoro surfaces are scaffolded as routes
with their scope written up — see the "Ships next" list on each one.

## Stack

| Layer | Choice |
| --- | --- |
| UI | Next.js 16 (App Router) + React 19 + Tailwind CSS 4 |
| Server | Node 24 route handlers, built-in `node:sqlite` |
| Data | SQLite at `.data/research-hub.db` |
| PDF | Python 3 + `pypdf` via `scripts/pdf_extract.py` and `POST /api/pdf` |

## Desktop app (Electron)

The same Next server runs inside an Electron shell, so this is a real desktop app
rather than a browser tab.

```bash
npm run dev          # terminal 1: Next dev server on :3000
npm run desktop:dev  # terminal 2: Electron window pointed at it

npm run desktop      # build, then run the packaged-style app (production server inside Electron)
npm run package      # build + electron-builder --dir  -> release/linux-unpacked
npm run dist         # build + installers (AppImage/deb, dmg, nsis)
```

**Why Electron, not Tauri:** the whole data path is Node (`node:sqlite`,
`child_process` to Python). A Rust shell would mean re-implementing the database
and PDF layer, so the desktop shell stays on Electron.

Security model: `contextIsolation: true`, `nodeIntegration: false`,
`sandbox: true`, a strict CSP injected on every response, permission requests
denied except clipboard sanitised write, and external links handed to the system
browser. The renderer's entire privilege comes from `electron/preload.cjs`, which
exposes three calls (`choosePdf`, `getAppInfo`, `onMenuOpenPdf`) and refuses every
other channel (`electron/channels.cjs`).

Desktop behaviour: native menu (File ▸ Open PDF… ⌘/Ctrl+O, reload ⌘/Ctrl+R, zoom,
fullscreen F11, quit), window size/position saved to `window-state.json` in the
user data directory and restored only if it still lands on a connected display,
`single-instance` lock, `omresearch://` deep links (`omresearch://reader?path=…`),
and a graceful quit that terminates the child Next server.

The packaged build expects `python3` with `pypdf` on `PATH` (or a `python/bin/python`
shipped under `resources/`, or `RESEARCH_HUB_PYTHON` pointing at one). The Python
script itself ships with the app; only the interpreter is external.

## Run it

```bash
npm install
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env.local   # optional: provider keys
npm run dev                  # http://localhost:3000
```

The database is created and seeded with a small sample library on first request.
Delete `.data/` to start over.

## Layout

```
src/app/page.tsx                     dashboard (server-rendered from SQLite)
src/app/[module]/page.tsx            stations, reader, canvas, matrix, organize, pomodoro, settings
src/app/api/pdf/route.ts             POST { path, pages? } -> JSON page text
src/components/app-shell.tsx         sidebar, mobile drawer, top bar
src/components/dashboard/*           resume card, system status, module grid, stations, focus
src/components/desktop/*             native menu bridge and "Open PDF…" button
src/lib/db.ts                        schema + first-run seed
src/lib/queries.ts                   dashboard queries
src/lib/pdf.ts                       path checks + spawns the extractor (shared by API and reader)
src/lib/fixtures/seed-data.ts        labelled sample library — replace with a real import
scripts/pdf_extract.py               pypdf text extraction, called through src/lib/pdf.ts
electron/main.cjs                    window, menu, IPC handlers, packaged Next server, quit
electron/preload.cjs                 the three-call bridge; every other channel is refused
electron/window-state.cjs            window bounds persistence with on-screen validation
electron-builder.yml                 packaging config (no certificates in the repo)
```

## AI providers

Keys are read from the environment, never stored in the database and never sent
anywhere except the provider you choose:

```bash
GEMINI_API_KEY=...
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
```

The status strip on the dashboard reports which keys the server actually sees.

## Scripts

- `npm run dev` — dev server with hot reload
- `npm run build` / `npm start` — production build
- `npm run typecheck` — TypeScript, no emit
- `npm run pdf:check <file.pdf>` — run the Python extractor directly
- `npm run desktop:dev` / `desktop` / `package` / `dist` — Electron shell (see above)
