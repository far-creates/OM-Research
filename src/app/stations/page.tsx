import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FolderTree } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { StationCard } from "@/components/stations/station-card";
import { StationForm } from "@/components/stations/station-form";
import { getStations } from "@/lib/stations";
import { configuredProviderCount } from "@/lib/queries";
import { registerPdfPath } from "@/lib/reader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Stations — OM Research Hub",
};

export default function StationsPage() {
  const stations = getStations();
  const paperIds = Object.fromEntries(
    stations.flatMap((station) => station.pdfs.map((pdf) => [pdf.path, registerPdfPath(pdf.path)])),
  ) as Record<string, string>;
  const pdfs = stations.reduce((sum, station) => sum + station.pdfs.length, 0);
  const missing = stations.filter((station) => station.state === "missing").length;

  return (
    <AppShell
      providerCount={configuredProviderCount()}
      topbarStatus={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body">
          <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden="true" />
          <span className="tnum">
            {stations.length} station{stations.length === 1 ? "" : "s"}
          </span>
          <span className="tnum text-faint">· {pdfs} PDFs</span>
        </span>
      }
    >
      <div className="flex flex-col gap-5">
        <header className="flex flex-col gap-2">
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft size={12} aria-hidden="true" />
            Overview
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Stations</p>
              <h1 className="mt-1 text-xl">Every folder you study from</h1>
            </div>
            <p className="max-w-[52ch] text-xs text-muted">
              Each station remembers its folder by identity, not just its path — rename or move the
              folder and it is found again on the next visit.
            </p>
          </div>
        </header>

        <StationForm />

        {missing > 0 ? (
          <p className="rounded-[var(--radius-sm)] border border-line bg-warn-soft px-3 py-2 text-xs text-warn">
            {missing} station{missing === 1 ? "" : "s"} cannot find {missing === 1 ? "its" : "their"}{" "}
            folder at the last known path. Sample stations point at folders that never existed on this
            machine; link a real folder to use them.
          </p>
        ) : null}

        {stations.length > 0 ? (
          <section aria-label="Stations" className="grid gap-3 md:grid-cols-2">
            {stations.map((station) => (
              <StationCard key={station.id} station={station} paperIds={paperIds} />
            ))}
          </section>
        ) : (
          <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-sunken text-faint">
              <FolderTree size={16} aria-hidden="true" />
            </span>
            <p className="text-sm font-medium">No stations yet</p>
            <p className="max-w-[40ch] text-xs text-muted">
              Name a station and point it at a folder of PDFs — every file inside becomes one click
              away in the Reader.
            </p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
