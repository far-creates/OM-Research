"use client";

import Link from "next/link";
import { FileText, FolderCheck, FolderOpen, FolderSearch, FolderX } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { locateStationFolderAction } from "@/app/stations/actions";
import { initialStationState } from "@/app/stations/state";
import { useDesktop } from "@/components/desktop/use-desktop";
import { FolderPicker } from "@/components/fs/folder-picker";
import { formatBytes } from "@/lib/format";
import type { FolderState, Station } from "@/lib/stations";

const STATE_META: Record<FolderState, { label: string; className: string; icon: typeof FolderCheck }> = {
  linked: { label: "Linked", className: "bg-positive-soft text-positive", icon: FolderCheck },
  relinked: { label: "Found after rename", className: "bg-positive-soft text-positive", icon: FolderCheck },
  empty: { label: "No PDFs yet", className: "bg-warn-soft text-warn", icon: FolderOpen },
  missing: { label: "Folder not found", className: "bg-[var(--danger)]/10 text-[var(--danger)]", icon: FolderX },
};

export function StationCard({ station }: { station: Station }) {
  const [state, formAction, pending] = useActionState(locateStationFolderAction, initialStationState);
  const desktop = useDesktop();
  const folderRef = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const meta = STATE_META[station.state];
  const Icon = meta.icon;

  async function pickFolder() {
    if (desktop) {
      const picked = await desktop.chooseFolder();
      if (picked && folderRef.current) folderRef.current.value = picked.path;
      return;
    }
    setPickerOpen(true);
  }

  return (
    <article className="card flex flex-col">
      <header className="flex items-start gap-3 border-b border-line px-4 py-3.5">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-line bg-surface-2 text-muted">
          <FolderSearch size={16} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{station.name}</h3>
          <p className="mt-1 break-all font-mono text-2xs text-faint">{station.folderPath}</p>
          {station.previousPath ? (
            <p className="mt-1 break-all font-mono text-2xs text-muted">
              was {station.previousPath}
            </p>
          ) : null}
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium ${meta.className}`}
        >
          <Icon size={11} aria-hidden="true" />
          {meta.label}
        </span>
      </header>

      {station.pdfs.length > 0 ? (
        <>
          <div className="flex items-center justify-between gap-2 px-4 pt-3 text-2xs text-faint">
            <span className="tnum">
              {station.pdfs.length} PDF{station.pdfs.length === 1 ? "" : "s"}
            </span>
            <span className="tnum">{formatBytes(station.totalBytes)}</span>
          </div>
          <ul className="mt-1.5 max-h-64 divide-y divide-line overflow-y-auto">
            {station.pdfs.map((pdf) => (
              <li key={pdf.path}>
                <Link
                  href={`/reader?path=${encodeURIComponent(pdf.path)}`}
                  className="group flex min-h-11 items-center gap-2.5 px-4 py-2 hover:bg-surface-2"
                >
                  <FileText size={13} aria-hidden="true" className="shrink-0 text-faint group-hover:text-accent" />
                  <span className="min-w-0 flex-1 truncate text-xs text-body group-hover:text-ink">{pdf.name}</span>
                  <span className="tnum shrink-0 text-2xs text-faint">{formatBytes(pdf.size)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="px-4 py-4 text-xs text-muted">
          {station.state === "missing"
            ? "The folder this station was linked to is no longer at that path. A rename or move is repaired automatically once the folder is found again; otherwise link it below."
            : "Drop PDFs into the folder and reload — they show up here."}
        </p>
      )}

      {station.state === "missing" ? (
        <form action={formAction} className="mt-auto border-t border-line px-4 py-3">
          <input type="hidden" name="id" value={station.id} />
          <label className="eyebrow" htmlFor={`locate-${station.id}`}>
            Link the folder again
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              ref={folderRef}
              id={`locate-${station.id}`}
              name="folderPath"
              required
              placeholder="/path/to/the/folder"
              spellCheck={false}
              autoComplete="off"
              className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-line bg-surface-2 px-2.5 font-mono text-2xs text-ink placeholder:text-faint focus:border-accent-line focus:bg-surface focus:outline-none"
            />
            <button
              type="button"
              onClick={pickFolder}
              className="inline-flex h-9 shrink-0 items-center rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 text-2xs font-medium hover:bg-surface-2"
            >
              Browse…
            </button>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-9 shrink-0 items-center rounded-[var(--radius-sm)] bg-accent px-2.5 text-2xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
            >
              {pending ? "Checking…" : "Link"}
            </button>
          </div>
          {state.status !== "idle" ? (
            <p
              role="status"
              className={`mt-2 text-2xs ${state.status === "error" ? "text-[var(--danger)]" : "text-positive"}`}
            >
              {state.message}
            </p>
          ) : null}
        </form>
      ) : null}

      <FolderPicker
        open={pickerOpen}
        mode="folder"
        title={`Choose the folder for ${station.name}`}
        onClose={() => setPickerOpen(false)}
        onPick={(picked) => {
          setPickerOpen(false);
          if (folderRef.current) folderRef.current.value = picked;
        }}
      />
    </article>
  );
}
