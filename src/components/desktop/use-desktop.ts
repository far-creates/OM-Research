"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** The preload bridge in the desktop app; undefined in a plain browser, and during SSR. */
export function useDesktop() {
  return useSyncExternalStore(
    subscribe,
    () => window.desktop,
    () => undefined,
  );
}
