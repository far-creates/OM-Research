import "react";

export type DesktopPdfSelection = {
  path: string;
  name: string;
} | null;

export type DesktopFolderSelection = {
  path: string;
  name: string;
} | null;

export type DesktopAppInfo = {
  version: string;
  platform: NodeJS.Platform;
  packaged: boolean;
};

export type DesktopBridge = {
  isDesktop: true;
  choosePdf: () => Promise<DesktopPdfSelection>;
  chooseFolder: () => Promise<DesktopFolderSelection>;
  getAppInfo: () => Promise<DesktopAppInfo>;
  /** Fires when File > Open PDF (Ctrl/Cmd+O) is used in the native menu. Returns an unsubscribe fn. */
  onMenuOpenPdf: (listener: (selection: DesktopPdfSelection) => void) => () => void;
};

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}
