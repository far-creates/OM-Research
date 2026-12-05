"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const { CHANNELS, ALLOWED_INVOKE, ALLOWED_EVENTS } = require("./channels.cjs");

// Nothing on Node or `ipcRenderer` reaches the page: only these calls do.
function invoke(channel, payload) {
  if (!ALLOWED_INVOKE.has(channel)) {
    return Promise.reject(new Error(`Blocked channel: ${channel}`));
  }
  return ipcRenderer.invoke(channel, payload);
}

function subscribe(channel, listener) {
  if (!ALLOWED_EVENTS.has(channel)) return () => {};
  const handler = (_event, payload) => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("desktop", {
  isDesktop: true,
  choosePdf: () => invoke(CHANNELS.choosePdf),
  chooseFolder: () => invoke(CHANNELS.chooseFolder),
  getAppInfo: () => invoke(CHANNELS.appInfo),
  onMenuOpenPdf: (listener) => subscribe(CHANNELS.menuOpenPdf, listener),
});
