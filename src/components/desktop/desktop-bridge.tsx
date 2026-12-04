"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Listens for File > Open PDF from the native menu and opens that paper in the reader.
 * Renders nothing, and does nothing in a plain browser where `window.desktop` is absent.
 */
export function DesktopBridge() {
  const router = useRouter();

  useEffect(() => {
    const bridge = window.desktop;
    if (!bridge) return;
    return bridge.onMenuOpenPdf((selection) => {
      if (!selection) return;
      router.push(`/reader?path=${encodeURIComponent(selection.path)}`);
    });
  }, [router]);

  return null;
}
