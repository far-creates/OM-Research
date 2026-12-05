"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, FileText, FolderOpen, Search, Upload } from "lucide-react";
import type { LibraryPaper } from "@/types/reader";
import { useDesktop } from "@/components/desktop/use-desktop";

type Group = { id: string; name: string; path: string; state: string; papers: LibraryPaper[] };

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function progressLabel(paper: LibraryPaper) {
  if (!paper.page) return "Not opened yet";
  if (paper.pageCount) return `Page ${paper.page} of ${paper.pageCount}`;
  return `Page ${paper.page}`;
}

export function ReaderHub({
  groups,
  recent,
  dbPath,
  openError,
  samplePaperId,
}: {
  groups: Group[];
  recent: LibraryPaper[];
  dbPath: string;
  openError?: string;
  samplePaperId: string;
}) {
  const router = useRouter();
  const desktop = useDesktop();
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [pathInput, setPathInput] = useState("");
  const [pathError, setPathError] = useState(openError ?? "");
  const [openingFile, setOpeningFile] = useState(false);
  const [dragging, setDragging] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return groups;
    return groups
      .map((group) => ({
        ...group,
        papers: group.papers.filter(
          (paper) =>
            paper.name.toLowerCase().includes(needle) ||
            group.name.toLowerCase().includes(needle) ||
            paper.path.toLowerCase().includes(needle),
        ),
      }))
      .filter((group) => group.papers.length > 0);
  }, [groups, query]);

  const total = groups.reduce((sum, group) => sum + group.papers.length, 0);
  const shown = filtered.reduce((sum, group) => sum + group.papers.length, 0);

  const openLocalFile = async () => {
    if (openingFile) return;
    if (desktop) {
      setOpeningFile(true);
      try {
        const selection = await desktop.choosePdf();
        if (selection) await openPathValue(selection.path);
      } finally {
        setOpeningFile(false);
      }
    }
  };

  const openPathValue = async (value: string) => {
    const cleaned = value.trim().replace(/^["'`]|["'`]$/g, "").trim();
    if (!cleaned) {
      setPathError("Choose a PDF, or paste a path and press Open path");
      return false;
    }
    setOpeningFile(true);
    setPathError("");
    try {
      const response = await fetch("/api/reader/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: cleaned }),
      });
      const data = (await response.json()) as { ok: boolean; paperId?: string; error?: string };
      if (!data.ok || !data.paperId) throw new Error(data.error ?? "That path cannot be opened");
      router.push(`/reader/${data.paperId}`);
      return true;
    } catch (issue) {
      setPathError(issue instanceof Error ? issue.message : "That path cannot be opened");
      return false;
    } finally {
      setOpeningFile(false);
    }
  };

  const openPath = async (event: React.FormEvent) => {
    event.preventDefault();
    await openPathValue(pathInput);
  };

  const uploadFile = async (file: File) => {
    setOpeningFile(true);
    setPathError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/reader/upload", { method: "POST", body });
      const data = (await response.json()) as { ok: boolean; paperId?: string; error?: string };
      if (!data.ok || !data.paperId) throw new Error(data.error ?? "That file could not be opened");
      router.push(`/reader/${data.paperId}`);
    } catch (issue) {
      setPathError(issue instanceof Error ? issue.message : "That file could not be opened");
    } finally {
      setOpeningFile(false);
    }
  };

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <div>
          <p className="eyebrow">Reader</p>
          <h1 className="mt-1 text-xl">Open a paper, keep your place</h1>
        </div>
        <p className="max-w-[68ch] text-sm leading-relaxed text-body">
          Pick a PDF from a station, or point the reader at any file on this machine. Marks, crops and
          AI threads are stored beside the library in <span className="font-mono text-2xs text-faint">{dbPath}</span>
          , never inside the PDF.
        </p>
      </header>

      <section
        aria-label="Open a PDF"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`card p-4 transition-colors sm:p-5 ${
          dragging ? "border-accent bg-accent-soft/40" : ""
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">Open a paper</h2>
            <p className="mt-0.5 text-xs text-muted">
              Drop a PDF here, or choose one from this computer.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/reader/${samplePaperId}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-surface px-3 text-xs font-medium text-body transition-colors hover:border-line-strong hover:text-ink"
            >
              <BookOpen size={14} aria-hidden="true" />
              Open the sample paper
            </Link>
            {desktop ? (
              <button
                type="button"
                onClick={() => void openLocalFile()}
                disabled={openingFile}
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                <Upload size={16} aria-hidden="true" />
                {openingFile ? "Opening…" : "Open PDF…"}
              </button>
            ) : (
              <label
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${
                  openingFile ? "opacity-60" : ""
                }`}
              >
                <Upload size={16} aria-hidden="true" />
                {openingFile ? "Opening…" : "Open PDF…"}
                <input
                  ref={fileInput}
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={openingFile}
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void uploadFile(file);
                  }}
                />
              </label>
            )}
          </div>
        </div>

        <form onSubmit={openPath} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="pdf-path" className="sr-only">
            Path to a PDF on this computer
          </label>
          <input
            id="pdf-path"
            value={pathInput}
            onChange={(event) => setPathInput(event.target.value)}
            placeholder="/Users/you/Papers/attention.pdf"
            aria-invalid={pathError ? true : undefined}
            aria-describedby={pathError ? "pdf-path-error" : undefined}
            className="min-h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-line bg-surface px-2.5 font-mono text-xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={openingFile}
            className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-surface px-3 text-xs font-medium text-body transition-colors hover:border-line-strong hover:text-ink disabled:opacity-60"
          >
            Open path
          </button>
        </form>
        {pathError ? (
          <p id="pdf-path-error" role="alert" className="mt-2 text-xs text-[color:var(--danger)]">
            {pathError}
          </p>
        ) : null}
        <p className="mt-2 text-2xs text-faint">
          {desktop
            ? "The desktop app opens the native file dialog."
            : "In the browser, choose a file above; a path opens only a file the server can read."}
        </p>
      </section>

      {recent.length > 0 ? (
        <section aria-labelledby="recent-heading">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="recent-heading" className="eyebrow">
              Pick up where you stopped
            </h2>
            <span className="tnum text-2xs text-faint">{recent.length} recent</span>
          </div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {recent.map((paper) => (
              <li key={paper.path} className="min-w-0">
                <Link
                  href={`/reader/${paper.paperId}`}
                  className="group flex h-full min-w-0 flex-col gap-1.5 rounded-[var(--radius-md)] border border-line bg-surface p-3 shadow-[var(--shadow-1)] transition-colors hover:border-accent-line hover:bg-accent-soft/40"
                >
                  <span className="flex items-center gap-2">
                    <FileText size={14} aria-hidden="true" className="text-accent" />
                    <span className="truncate text-sm font-medium">{paper.name}</span>
                  </span>
                  <span className="tnum text-xs text-muted">{progressLabel(paper)}</span>
                  <span className="mt-auto truncate font-mono text-2xs text-faint">{paper.path}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="library-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="library-heading" className="eyebrow">
            From your stations
          </h2>
          <label className="flex min-h-9 items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-surface px-2.5 text-xs text-muted focus-within:border-accent">
            <Search size={13} aria-hidden="true" />
            <span className="sr-only">Search papers</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, station or path"
              className="w-[min(46vw,240px)] bg-transparent py-1 text-xs text-ink placeholder:text-faint focus:outline-none"
            />
          </label>
        </div>

        {total === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-dashed border-line-strong bg-surface/60 p-6 text-center">
            <FolderOpen size={20} aria-hidden="true" className="mx-auto text-faint" />
            <p className="mt-2 text-sm font-medium">No PDFs in any station yet</p>
            <p className="mx-auto mt-1 max-w-[46ch] text-xs text-muted">
              Add a station pointed at a folder of PDFs, or open a single file by path above.
            </p>
            <Link
              href="/stations"
              className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-surface px-3 text-xs font-medium text-body hover:border-line-strong hover:text-ink"
            >
              Go to stations
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        ) : shown === 0 ? (
          <p className="rounded-[var(--radius-sm)] border border-line bg-surface p-3 text-sm text-body">
            Nothing matches “{query}”. {total} paper{total === 1 ? "" : "s"} in the library.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {filtered.map((group) => (
              <div key={group.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line bg-surface-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{group.name}</p>
                    <p className="truncate font-mono text-2xs text-faint">{group.path}</p>
                  </div>
                  <span className="tnum text-2xs text-muted">
                    {group.papers.length} PDF{group.papers.length === 1 ? "" : "s"}
                    {group.state === "missing" ? " · folder offline" : ""}
                  </span>
                </div>
                <ul className="divide-y divide-line">
                  {group.papers.map((paper) => (
                    <li key={paper.path}>
                      <Link
                        href={`/reader/${paper.paperId}`}
                        className="flex min-h-12 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent-soft/40"
                      >
                        <FileText size={15} aria-hidden="true" className="shrink-0 text-faint" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-ink">{paper.name}</span>
                          <span className="tnum block text-2xs text-muted">
                            {formatSize(paper.size)} · {progressLabel(paper)}
                          </span>
                        </span>
                        <ArrowRight
                          size={14}
                          aria-hidden="true"
                          className="shrink-0 text-line-strong transition-transform duration-150 group-hover:translate-x-0.5"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
