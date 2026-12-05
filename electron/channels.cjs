"use strict";

// The whole IPC surface between the renderer and the main process.
// Invoke-style channels are request/response; event channels are main -> renderer.
const CHANNELS = Object.freeze({
  choosePdf: "desktop:choose-pdf",
  chooseFolder: "desktop:choose-folder",
  appInfo: "desktop:app-info",
  menuOpenPdf: "desktop:menu-open-pdf",
});

const ALLOWED_INVOKE = new Set([CHANNELS.choosePdf, CHANNELS.chooseFolder, CHANNELS.appInfo]);
const ALLOWED_EVENTS = new Set([CHANNELS.menuOpenPdf]);

module.exports = { CHANNELS, ALLOWED_INVOKE, ALLOWED_EVENTS };
