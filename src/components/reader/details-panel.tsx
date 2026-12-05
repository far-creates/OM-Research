"use client";

import { useCallback, useState } from "react";
import { Download, FilePlus2, Scissors } from "lucide-react";

type Exported = { name: string; size: number; modified: string; download: string };
type Meta = {
  pageCount: number;
  title: string | null;
  metadata: Record<string, string>;
  sizes: { page: number; width: number; height: number }[];
};

type Props = { pdfPath: string; paperId: string; fileName: string; size: number; meta: Meta | null; initialExports: Exported[] };

export function DetailsPanel({ pdfPath, paperId, fileName, size, meta, initialExports }: Props) {
  const [pages, setPages] = useState("");
  const [mergeInputs, setMergeInputs] = useState("");
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState<{ download: string; out: string; pages: number } | null>(null);
  const [error, setError] = useState("");
  const [exports, setExports] = useState<Exported[]>(initialExports);

  const loadExports = useCallback(async () => {
    try {
      const response = await fetch("/api/reader/ops");
      const data = (await response.json()) as { ok: boolean; files?: Exported[] };
      if (data.ok && data.files) setExports(data.files);
    } catch {
      // the list is a convenience; a failed fetch leaves the last known state
    }
  }, []);

  const metaError = meta ? "" : "Metadata is unavailable for this file";

  const runOp = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/reader/ops", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, paperId, ...extra }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string; out?: string; pages?: number; download?: string };
      if (!data.ok || !data.out || !data.download) {
        setError(data.error ?? "That operation failed");
        return;
      }
      setResult({ out: data.out, pages: data.pages ?? 0, download: data.download });
      void loadExports();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "That operation failed");
    } finally {
      setBusy("");
    }
  };

  const rows: [string, string][] = meta
    ? [
        ["Pages", String(meta.pageCount)],
        ...(meta.title ? ([["Title", meta.title]] as [string, string][]) : []),
        ...Object.entries(meta.metadata),
        ["File size", size < 1024 * 1024 ? `${Math.round(size / 1024)} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`],
      ]
    : [];

  return (
    <div className="scroll-thin flex flex-col gap-4 overflow-y-auto px-3 py-3">
      <section>
        <h3 className="eyebrow">File</h3>
        <p className="mt-1 break-all font-mono text-2xs leading-relaxed text-muted">{pdfPath}</p>
        {metaError ? <p className="mt-2 text-2xs text-[color:var(--danger)]">{metaError}</p> : null}
        {meta ? (
          <dl className="mt-2 divide-y divide-line rounded-[var(--radius-sm)] border border-line bg-surface">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline gap-3 px-2.5 py-1.5">
                <dt className="w-[84px] shrink-0 text-2xs uppercase tracking-[0.06em] text-faint">{label}</dt>
                <dd className="tnum min-w-0 break-words text-xs text-body">{value}</dd>
              </div>
            ))}
            {meta.sizes.length > 0 ? (
              <div className="px-2.5 py-1.5">
                <dt className="text-2xs uppercase tracking-[0.06em] text-faint">Page sizes</dt>
                <dd className="tnum mt-0.5 text-2xs text-muted">
                  {meta.sizes.map((entry) => `p${entry.page} ${Math.round(entry.width)}×${Math.round(entry.height)}`).join(" · ")}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </section>

      <section className="border-t border-line pt-3">
        <h3 className="eyebrow">Save and split</h3>
        <button
          type="button"
          onClick={() => runOp("save-as")}
          disabled={busy !== ""}
          className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-surface px-3 text-xs font-medium text-body transition-colors hover:border-line-strong hover:text-ink disabled:opacity-60"
        >
          <FilePlus2 size={13} aria-hidden="true" />
          {busy === "save-as" ? "Copying…" : "Save a copy"}
        </button>

        <div className="mt-3 flex flex-col gap-1.5">
          <label htmlFor="split-pages" className="text-2xs text-muted">
            Keep pages (e.g. 2-4,7)
          </label>
          <div className="flex gap-2">
            <input
              id="split-pages"
              value={pages}
              onChange={(event) => setPages(event.target.value)}
              placeholder="2-4,7"
              className="tnum min-h-9 w-full rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={() => runOp("split", { pages })}
              disabled={busy !== "" || !pages.trim()}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] bg-ink px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Scissors size={13} aria-hidden="true" />
              {busy === "split" ? "Splitting…" : "Split"}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor="merge-inputs" className="text-2xs text-muted">
            Merge — one PDF path per line
          </label>
          <textarea
            id="merge-inputs"
            value={mergeInputs}
            onChange={(event) => setMergeInputs(event.target.value)}
            rows={3}
            spellCheck={false}
            placeholder={`${pdfPath}\n/Users/you/Research/second-paper.pdf`}
            className="rounded-[var(--radius-sm)] border border-line bg-surface px-2 py-1.5 font-mono text-2xs leading-relaxed text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              value={pages}
              onChange={(event) => setPages(event.target.value)}
              placeholder="pages of each (blank = all)"
              className="min-h-9 w-full rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-2xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
              aria-label="Pages of each file to merge"
            />
            <button
              type="button"
              onClick={() =>
                runOp("merge", {
                  inputs: mergeInputs
                    .split("\n")
                    .map((line) => line.trim())
                    .filter(Boolean),
                  pages: pages.trim() || undefined,
                })
              }
              disabled={busy !== "" || mergeInputs.trim().split("\n").filter(Boolean).length < 2}
              className="inline-flex min-h-9 shrink-0 items-center rounded-[var(--radius-sm)] bg-ink px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {busy === "merge" ? "Merging…" : "Merge"}
            </button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="mt-2 rounded-[var(--radius-sm)] bg-warn-soft px-2 py-1.5 text-2xs leading-relaxed text-warn">
            {error}
          </p>
        ) : null}
        {result ? (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-positive/30 bg-positive-soft px-2 py-1.5">
            <span className="min-w-0 truncate text-2xs text-positive" title={result.out}>
              {result.pages > 0 ? `${result.pages} pages ready` : "Copy ready"}
            </span>
            <a
              href={result.download}
              download
              className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-[var(--radius-sm)] bg-positive px-2 text-2xs font-medium text-white hover:opacity-90"
            >
              <Download size={11} aria-hidden="true" />
              Download
            </a>
          </div>
        ) : null}
      </section>

      <section className="border-t border-line pt-3">
        <div className="flex items-baseline justify-between">
          <h3 className="eyebrow">Generated files</h3>
          <span className="tnum text-2xs text-faint">{exports.length}</span>
        </div>
        {exports.length === 0 ? (
          <p className="mt-1.5 text-2xs leading-relaxed text-muted">
            Splits, merges and copies land in <span className="font-mono">.data/reader-exports</span> and appear here.
          </p>
        ) : (
          <ul className="mt-1.5 divide-y divide-line rounded-[var(--radius-sm)] border border-line bg-surface">
            {exports.slice(0, 6).map((file) => (
              <li key={file.name} className="flex items-center gap-2 px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate text-2xs text-body" title={file.name}>
                  {file.name}
                </span>
                <a
                  href={file.download}
                  download
                  aria-label={`Download ${file.name}`}
                  className="grid h-7 w-7 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-sunken hover:text-ink"
                >
                  <Download size={12} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 truncate text-2xs text-faint" title={fileName}>
          Source: {fileName}
        </p>
      </section>
    </div>
  );
}
