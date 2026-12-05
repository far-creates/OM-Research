"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronUp, FileText, Folder, Loader2, X } from "lucide-react";

type Entry = { name: string; path: string; kind: "dir" | "pdf"; pdfs?: number };
type Listing = {
  ok: boolean;
  path?: string;
  home?: string;
  parent?: string | null;
  places?: { label: string; path: string }[];
  entries?: Entry[];
  error?: string;
};

/**
 * Folder browser for the machine this app runs on. Desktop builds use the
 * native dialog; in a browser this replaces typing an absolute path.
 */
export function FolderPicker({
  open,
  mode,
  title,
  initialPath,
  onClose,
  onPick,
}: {
  open: boolean;
  mode: "folder" | "pdf";
  title: string;
  initialPath?: string;
  onClose: () => void;
  onPick: (path: string) => void;
}) {
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (target: string) => {
      setLoading(true);
      setError("");
      try {
        const query = new URLSearchParams({ path: target, mode });
        const response = await fetch(`/api/fs/list?${query}`);
        const data = (await response.json()) as Listing;
        if (!data.ok) throw new Error(data.error ?? "That folder cannot be opened");
        setListing(data);
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "That folder cannot be opened");
      } finally {
        setLoading(false);
      }
    },
    [mode],
  );

  useEffect(() => {
    if (!open) return;
    // Deferred a tick so the dialog paints before the listing request starts.
    const timer = setTimeout(() => void load(initialPath ?? "~"), 0);
    return () => clearTimeout(timer);
  }, [open, initialPath, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[var(--radius-md)] border border-line bg-surface shadow-[var(--shadow-2)] outline-none sm:rounded-[var(--radius-md)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
          <button
            type="button"
            onClick={() => listing?.parent && void load(listing.parent)}
            disabled={!listing?.parent || loading}
            aria-label="Up one folder"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-line text-body transition-colors hover:bg-surface-2 disabled:opacity-40"
          >
            <ChevronUp size={15} aria-hidden="true" />
          </button>
          <p className="min-w-0 flex-1 truncate font-mono text-2xs text-muted" title={listing?.path}>
            {listing?.path ?? "Loading…"}
          </p>
        </div>

        {listing?.places?.length ? (
          <div className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2">
            {listing.places.map((place) => (
              <button
                key={place.path}
                type="button"
                onClick={() => void load(place.path)}
                className="inline-flex min-h-8 items-center rounded-full border border-line bg-surface-2 px-2.5 text-2xs font-medium text-body transition-colors hover:border-accent-line hover:text-ink"
              >
                {place.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="min-h-[180px] flex-1 overflow-y-auto px-2 py-2">
          {loading ? (
            <p className="flex items-center gap-2 px-2 py-3 text-xs text-muted">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              Reading this folder…
            </p>
          ) : error ? (
            <p role="alert" className="mx-2 my-2 rounded-[var(--radius-sm)] border border-line bg-surface-2 px-3 py-2 text-xs text-[color:var(--danger)]">
              {error}
            </p>
          ) : listing?.entries?.length ? (
            <ul className="flex flex-col">
              {listing.entries.map((entry) =>
                entry.kind === "dir" ? (
                  <li key={entry.path}>
                    <button
                      type="button"
                      onClick={() => void load(entry.path)}
                      className="flex min-h-11 w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2 text-left text-sm text-body transition-colors hover:bg-sunken hover:text-ink"
                    >
                      <Folder size={15} className="shrink-0 text-accent" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                      {entry.pdfs ? <span className="tnum shrink-0 text-2xs text-faint">{entry.pdfs} PDF{entry.pdfs === 1 ? "" : "s"}</span> : null}
                    </button>
                  </li>
                ) : (
                  <li key={entry.path}>
                    <button
                      type="button"
                      onClick={() => onPick(entry.path)}
                      className="flex min-h-11 w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2 text-left text-sm text-body transition-colors hover:bg-accent-soft hover:text-ink"
                    >
                      <FileText size={15} className="shrink-0 text-muted" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                    </button>
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p className="px-2 py-3 text-xs text-muted">
              {mode === "pdf" ? "No PDFs here — open a folder with papers in it." : "No sub-folders here."}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            Cancel
          </button>
          {mode === "folder" ? (
            <button
              type="button"
              onClick={() => listing?.path && onPick(listing.path)}
              disabled={!listing?.path || loading}
              className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              Use this folder
            </button>
          ) : (
            <span className="text-2xs text-faint">Pick a PDF above</span>
          )}
        </div>
      </div>
    </div>
  );
}
