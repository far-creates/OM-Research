"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { screen } = require("electron");

const DEFAULT_BOUNDS = { width: 1280, height: 860 };

function stateFile(userDataDir) {
  return path.join(userDataDir, "window-state.json");
}

function isVisibleOnAnyDisplay(bounds) {
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return (
      bounds.x < area.x + area.width &&
      bounds.x + bounds.width > area.x &&
      bounds.y < area.y + area.height &&
      bounds.y + bounds.height > area.y
    );
  });
}

function loadWindowState(userDataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(userDataDir), "utf8"));
    const bounds = {
      x: Number(parsed.x),
      y: Number(parsed.y),
      width: Number(parsed.width) || DEFAULT_BOUNDS.width,
      height: Number(parsed.height) || DEFAULT_BOUNDS.height,
    };
    // A window saved on a monitor that is no longer attached would open off-screen.
    if (!Number.isFinite(bounds.x) || !Number.isFinite(bounds.y) || !isVisibleOnAnyDisplay(bounds)) {
      return { width: bounds.width, height: bounds.height, maximized: Boolean(parsed.maximized) };
    }
    return { ...bounds, maximized: Boolean(parsed.maximized) };
  } catch {
    return { ...DEFAULT_BOUNDS, maximized: false };
  }
}

function trackWindowState(win, userDataDir) {
  const save = () => {
    try {
      const maximized = win.isMaximized();
      const bounds = maximized ? win.getNormalBounds() : win.getBounds();
      fs.mkdirSync(userDataDir, { recursive: true });
      fs.writeFileSync(stateFile(userDataDir), JSON.stringify({ ...bounds, maximized }, null, 2));
    } catch (error) {
      console.error("[desktop] could not save window state:", error);
    }
  };

  win.on("close", save);
  win.on("resized", save);
  win.on("moved", save);
  return save;
}

module.exports = { loadWindowState, trackWindowState, DEFAULT_BOUNDS };
