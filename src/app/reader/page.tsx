import type { Metadata } from "next";
import path from "node:path";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ReaderHub } from "@/components/reader/reader-hub";
import { checkPdfPath } from "@/lib/pdf";
import { configuredProviderCount } from "@/lib/queries";
import { getLibrary, getRecentPapers, registerPdfPath } from "@/lib/reader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reader — OM Research Hub",
  description: "Open a paper from a station, mark it up, crop a region and ask the AI about exact pages.",
};

export default async function ReaderPage({
  searchParams,
}: {
  searchParams: Promise<{ path?: string; sample?: string }>;
}) {
  const { path: requested, sample } = await searchParams;
  const samplePath = path.join(process.cwd(), "public", "samples", "reader-sample.pdf");
  // The sample button links straight to its paper id; `?sample=1` is kept for old links.
  const target = sample === "1" ? samplePath : requested;
  const configured = configuredProviderCount();
  const statusChip = (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body">
      <span className={`h-1.5 w-1.5 rounded-full ${configured > 0 ? "bg-positive" : "bg-warn"}`} aria-hidden="true" />
      {configured > 0 ? "AI keys ready" : "No AI key"}
    </span>
  );

  let openError = "";
  if (target) {
    const checked = checkPdfPath(target);
    if (checked.ok) redirect(`/reader/${registerPdfPath(checked.path)}`);
    openError = checked.error;
  }

  const groups = getLibrary().map(({ station, papers }) => ({
    id: station.id,
    name: station.name,
    path: station.folderPath,
    state: station.state,
    papers,
  }));
  const recent = getRecentPapers(4);

  return (
    <AppShell providerCount={configured} topbarStatus={statusChip}>
      <ReaderHub
        groups={groups}
        recent={recent}
        dbPath=".data/research-hub.db"
        openError={openError}
        samplePaperId={registerPdfPath(samplePath)}
      />
    </AppShell>
  );
}
