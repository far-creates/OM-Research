import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { StatusStrip } from "@/components/dashboard/status-strip";
import { ResumeHero } from "@/components/dashboard/resume-hero";
import { ModuleGrid } from "@/components/dashboard/module-grid";
import { RecentStations } from "@/components/dashboard/recent-stations";
import { FocusCard } from "@/components/dashboard/focus-card";
import { getDashboard } from "@/lib/queries";
import { getPdfEngineStatus } from "@/lib/health";
import { relativeTime } from "@/lib/format";
import { Database } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Overview — OM Research Hub",
};

export default function OverviewPage() {
  const data = getDashboard();
  const engine = getPdfEngineStatus();
  const configured = data.providers.filter((provider) => provider.configured).length;

  return (
    <AppShell
      providerCount={configured}
      topbarStatus={
        <>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body">
            <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden="true" />
            <span className="hidden sm:inline">Local library</span>
            <span className="sm:hidden">Local</span>
            <span className="tnum text-faint">· {data.library.papers} PDFs</span>
          </span>
          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body sm:inline-flex">
            <Database size={12} className="text-faint" aria-hidden="true" />
            <span>SQLite</span>
            <span className="tnum text-faint">{data.library.sizeLabel}</span>
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <ResumeHero data={data} />

        <StatusStrip library={data.library} providers={data.providers} engine={engine} />

        <ModuleGrid
          stationCount={data.library.stations}
          paperCount={data.library.papers}
          focusTodayMinutes={data.focusTodayMinutes}
        />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <RecentStations
            stations={data.stations.map((station) => ({
              id: station.id,
              name: station.name,
              summary: station.summary,
              folderPath: station.folderPath,
              paperCount: station.paperCount,
              updatedLabel: relativeTime(station.lastOpened),
            }))}
          />
          <FocusCard days={data.focus} todayMinutes={data.focusTodayMinutes} />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-faint">
          <p>
            OM Research Hub · v0.1 preview · Next.js, Node and SQLite on this machine
          </p>
          <p className="font-mono text-2xs">
            Python engine: {engine.ok ? `${engine.python} · ${engine.pypdf}` : "not detected"}
          </p>
        </footer>
      </div>
    </AppShell>
  );
}
