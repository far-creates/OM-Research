"use client";

import { useRouter } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { useState } from "react";
import { useDesktop } from "./use-desktop";

/** Native file dialog through the preload bridge; absent in a plain browser. */
export function OpenPdfButton() {
  const router = useRouter();
  const desktop = useDesktop();
  const [busy, setBusy] = useState(false);

  const open = async () => {
    if (!desktop) return;
    setBusy(true);
    try {
      const selection = await desktop.choosePdf();
      if (selection) router.push(`/reader?path=${encodeURIComponent(selection.path)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={open}
      disabled={busy}
      className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
    >
      <FolderOpen size={16} aria-hidden="true" />
      {busy ? "Opening…" : "Open PDF…"}
    </button>
  );
}
