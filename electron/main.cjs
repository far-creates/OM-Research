"use strict";

const { app, BrowserWindow, Menu, dialog, ipcMain, session, shell } = require("electron");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");

const { CHANNELS } = require("./channels.cjs");
const { loadWindowState, trackWindowState } = require("./window-state.cjs");

const DEV_URL = process.env.OM_DEV_URL || "http://127.0.0.1:3000";
const isDev = !app.isPackaged;
const smokeTest = process.env.OM_SMOKE === "1";

let mainWindow = null;
let nextServer = null;
let serverUrl = DEV_URL;
let smokeDone = false;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// In a packaged build the Next server runs in the same Electron binary, but as a
// plain Node process (ELECTRON_RUN_AS_NODE), listening only on loopback.
async function startPackagedServer() {
  const port = await freePort();
  const appRoot = path.join(app.getAppPath(), "app.asar.unpacked");
  const root = fs.existsSync(appRoot) ? appRoot : app.getAppPath();
  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

  nextServer = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: root,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      OM_RESOURCES_PATH: process.resourcesPath,
      PYTHONPATH: [
        path.join(process.resourcesPath, "python-lib"),
        process.env.PYTHONPATH,
      ]
        .filter(Boolean)
        .join(path.delimiter),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  nextServer.stdout.on("data", (chunk) => process.stdout.write(`[next] ${chunk}`));
  nextServer.stderr.on("data", (chunk) => process.stderr.write(`[next] ${chunk}`));

  serverUrl = `http://127.0.0.1:${port}`;
  await waitForServer(serverUrl, 30_000);
  return serverUrl;
}

function waitForServer(url, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      fetch(url, { method: "HEAD" })
        .then((response) => {
          if (response.ok) resolve();
          else retry();
        })
        .catch(retry);
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`Next server did not answer at ${url} within ${timeoutMs} ms`));
        return;
      }
      setTimeout(attempt, 300);
    };
    attempt();
  });
}

function stopServer() {
  if (!nextServer) return;
  nextServer.kill("SIGTERM");
  nextServer = null;
}

function pickPdfFile() {
  const result = dialog.showOpenDialogSync(mainWindow, {
    title: "Open a PDF",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    properties: ["openFile"],
  });
  if (!result || result.length === 0) return null;
  return { path: result[0], name: path.basename(result[0]) };
}

function pickFolder() {
  const result = dialog.showOpenDialogSync(mainWindow, {
    title: "Choose a folder of PDFs",
    properties: ["openDirectory", "createDirectory"],
  });
  if (!result || result.length === 0) return null;
  return { path: result[0], name: path.basename(result[0]) };
}

function sendMenuPdf(selection) {
  if (selection && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(CHANNELS.menuOpenPdf, selection);
  }
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "Open PDF…",
          accelerator: "CmdOrCtrl+O",
          click: () => sendMenuPdf(pickPdfFile()),
        },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload", accelerator: "CmdOrCtrl+R" },
        { role: "forceReload" },
        ...(isDev ? [{ role: "toggleDevTools", accelerator: "CmdOrCtrl+Shift+I" }] : []),
        { type: "separator" },
        { role: "resetZoom", accelerator: "CmdOrCtrl+0" },
        { role: "zoomIn", accelerator: "CmdOrCtrl+Plus" },
        { role: "zoomOut", accelerator: "CmdOrCtrl+-" },
        { type: "separator" },
        { role: "togglefullscreen", accelerator: isMac ? "Ctrl+Cmd+F" : "F11" },
      ],
    },
    {
      label: "Window",
      submenu: [{ role: "minimize" }, { role: "zoom" }, ...(isMac ? [{ role: "front" }] : [])],
    },
    {
      role: "help",
      submenu: [
        {
          label: "Research Hub on GitHub",
          click: () => shell.openExternal("https://github.com"),
        },
        ...(isMac ? [] : [{ role: "about" }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function hardenSession() {
  // The renderer only ever loads the local Next server.
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [
          "default-src 'self'; " +
            "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; " +
            "worker-src 'self' blob:; " +
            "child-src 'self' blob:; " +
            "style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob:; " +
            "font-src 'self' data:; " +
            "connect-src 'self' blob: data:; " +
            "object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        ],
      },
    });
  });

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === "clipboard-sanitized-write");
  });
}

async function createWindow() {
  const state = loadWindowState(app.getPath("userData"));

  mainWindow = new BrowserWindow({
    ...state,
    minWidth: 880,
    minHeight: 600,
    show: false,
    backgroundColor: "#F4F5F7",
    title: "OM Research Hub",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: true,
    },
  });

  if (state.maximized) mainWindow.maximize();
  trackWindowState(mainWindow, app.getPath("userData"));

  // External links open in the user's browser; nothing opens a second Electron window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) {
      return { action: "allow" };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(serverUrl)) event.preventDefault();
  });

  mainWindow.once("ready-to-show", () => {
    if (!smokeTest) mainWindow.show();
  });

  mainWindow.webContents.once("did-finish-load", () => {
    const title = mainWindow.webContents.getTitle();
    console.log(`[desktop] loaded "${title}" from ${serverUrl}`);
    if (smokeTest && !smokeDone) {
      smokeDone = true;
      setTimeout(() => {
        console.log("[desktop] smoke test ok");
        app.quit();
      }, 500);
    }
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, description) => {
    console.error(`[desktop] renderer failed to load (${code}): ${description}`);
    if (smokeTest) app.exit(1);
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(serverUrl);
}

function registerIpc() {
  ipcMain.handle(CHANNELS.choosePdf, () => pickPdfFile());
  ipcMain.handle(CHANNELS.chooseFolder, () => pickFolder());

  ipcMain.handle(CHANNELS.appInfo, () => ({
    version: app.getVersion(),
    platform: process.platform,
    packaged: app.isPackaged,
  }));
}

function handleDeepLink(url) {
  // omresearch://reader?path=/… focuses the app and forwards the path to the reader route.
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "omresearch:") return;
    const target = parsed.hostname === "reader" ? "/reader" : "/";
    const filePath = parsed.searchParams.get("path");
    const urlWithQuery = filePath ? `${target}?path=${encodeURIComponent(filePath)}` : target;
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
      mainWindow.loadURL(`${serverUrl}${urlWithQuery}`);
    }
  } catch (error) {
    console.error("[desktop] bad deep link:", error);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const deepLink = argv.find((arg) => arg.startsWith("omresearch://"));
    if (deepLink) handleDeepLink(deepLink);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient("omresearch", process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient("omresearch");
  }

  app.on("open-url", (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });

  app.whenReady().then(async () => {
    registerIpc();
    hardenSession();
    buildMenu();

    if (!isDev) {
      try {
        await startPackagedServer();
      } catch (error) {
        dialog.showErrorBox(
          "Research Hub could not start",
          `The local server did not come up.\n\n${error instanceof Error ? error.message : String(error)}`,
        );
        app.exit(1);
        return;
      }
    }

    await createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("before-quit", () => {
    stopServer();
  });

  app.on("will-quit", () => {
    stopServer();
  });

  process.on("SIGINT", () => {
    stopServer();
    app.quit();
  });
}
