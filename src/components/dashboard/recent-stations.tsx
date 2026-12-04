"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, FolderClosed, Search, X } from "lucide-react";

export type StationListItem = {
  id: string;
  name: string;
  summary: string;
  folderPath: string;
  paperCount: number;
  updatedLabel: string;
};

export function RecentStations({ stations }: { stations: StationListItem[] }) {
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return stations;
    return stations.filter(
      (station) =>
        station.name.toLowerCase().includes(term) ||
        station.summary.toLowerCase().includes(term) ||
        station.folderPath.toLowerCase().includes(term),
    );
  }, [query, stations]);

  return (
    <section aria-labelledby="stations-heading" className="card flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 id="stations-heading" className="text-sm font-semibold">
          Recent stations
        </h2>
        <Link
          href="/stations"
          className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
        >
          View all
          <ArrowUpRight size={12} aria-hidden="true" />
        </Link>
      </div>

      <div className="border-b border-line px-4 py-2.5 sm:px-5">
        <label htmlFor="station-search" className="sr-only">
          Filter stations by name or folder
        </label>
        <div className="relative">
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            id="station-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter by name, folder or summary"
            className="h-9 w-full rounded-[var(--radius-sm)] border border-line bg-surface-2 pl-9 pr-9 text-sm text-ink placeholder:text-faint focus:border-accent-line focus:bg-surface focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-[var(--radius-sm)] text-faint hover:bg-sunken hover:text-ink"
            >
              <X size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {results.length > 0 ? (
        <ul className="divide-y divide-line">
          {results.map((station) => (
            <li key={station.id}>
              <Link
                href="/stations"
                className="group flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 sm:px-5"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-line bg-surface-2 text-muted group-hover:border-accent-line group-hover:text-accent">
                  <FolderClosed size={15} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{station.name}</span>
                  <span className="mt-0.5 block truncate font-mono text-2xs text-faint">
                    {station.folderPath}
                  </span>
                </span>
                <span className="hidden shrink-0 text-right sm:block">
                  <span className="tnum block text-xs font-medium text-body">
                    {station.paperCount} {station.paperCount === 1 ? "PDF" : "PDFs"}
                  </span>
                  <span className="tnum block text-2xs text-faint">{station.updatedLabel}</span>
                </span>
                <span className="tnum shrink-0 text-2xs text-faint sm:hidden">
                  {station.paperCount} PDFs
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-sunken text-faint">
            <Search size={16} aria-hidden="true" />
          </span>
          <p className="text-sm font-medium">No station matches “{query.trim()}”</p>
          <p className="max-w-[34ch] text-xs text-muted">
            Stations match on name, folder path and summary. Clear the filter to see all{" "}
            {stations.length}.
          </p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-1 min-h-11 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 text-xs font-medium hover:bg-surface-2"
          >
            Clear filter
          </button>
        </div>
      )}
    </section>
  );
}
