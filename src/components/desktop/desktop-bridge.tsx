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
      void fetch("/api/reader/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: selection.path }),
      })
        .then((response) => response.json())
        .then((data: { ok: boolean; paperId?: string }) => {
          if (data.ok && data.paperId) router.push(`/reader/${data.paperId}`);
        })
        .catch(() => undefined);
    });
  }, [router]);

  return null;
}
