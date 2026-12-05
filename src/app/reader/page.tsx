import type { Metadata } from "next";
import fs from "node:fs";
import Link from "next/link";
import path from "node:path";
import { ArrowLeft, FileWarning } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ReaderHub } from "@/components/reader/reader-hub";
import { ReaderWorkspace } from "@/components/reader/reader-workspace";
import { listProviders } from "@/lib/ai";
import { checkPdfPath, extractPdf, listExports } from "@/lib/pdf";
import { configuredProviderCount } from "@/lib/queries";
import { getLibrary, getReaderState, getRecentPapers, listAnnotations, listCrops, listMessages } from "@/lib/reader";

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
  // The sample button links to `?sample=1` so the path is resolved here.
  const target = sample === "1" ? samplePath : requested;
  const providers = listProviders();
  const configured = configuredProviderCount();
  const statusChip = (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body">
      <span className={`h-1.5 w-1.5 rounded-full ${configured > 0 ? "bg-positive" : "bg-warn"}`} aria-hidden="true" />
      {configured > 0 ? "AI keys ready" : "No AI key"}
    </span>
  );

  if (!target) {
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
        <ReaderHub groups={groups} recent={recent} dbPath=".data/research-hub.db" />
      </AppShell>
    );
  }

  const checked = checkPdfPath(target);
  if (!checked.ok) {
    return (
      <AppShell providerCount={configured} topbarStatus={statusChip}>
        <div className="mx-auto max-w-[620px] py-4">
          <Link href="/reader" className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
            <ArrowLeft size={13} aria-hidden="true" />
            All papers
          </Link>
          <div className="card mt-3 p-5">
            <FileWarning size={20} aria-hidden="true" className="text-warn" />
            <h1 className="mt-2 text-lg font-semibold tracking-tight">That file cannot be opened</h1>
            <p className="mt-1 text-sm text-body">{checked.error}</p>
            <p className="mt-2 break-all font-mono text-2xs text-faint">{requested}</p>
            <Link
              href="/reader"
              className="mt-4 inline-flex min-h-9 items-center rounded-[var(--radius-sm)] bg-accent px-3 text-xs font-medium text-white hover:bg-accent-hover"
            >
              Choose a paper from a station
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const stats = fs.statSync(checked.path);
  const state = getReaderState(checked.path);
  const fileName = path.basename(checked.path);
  const meta = await extractPdf(checked.path, "1-5", { timeoutMs: 20_000 })
    .then((extraction) =>
      extraction.result.ok
        ? {
            pageCount: extraction.result.pageCount,
            title: extraction.result.title,
            metadata: extraction.result.metadata ?? {},
            sizes: extraction.result.sizes ?? [],
          }
        : null,
    )
    .catch(() => null);

  return (
    <AppShell providerCount={configured} topbarStatus={statusChip}>
      <ReaderWorkspace
        key={checked.path}
        pdfPath={checked.path}
        fileName={fileName}
        fileSize={stats.size}
        initialPage={state?.page ?? 1}
        initialPageCount={state?.pageCount ?? null}
        annotations={listAnnotations(checked.path)}
        crops={listCrops(checked.path)}
        messages={listMessages(checked.path)}
        providers={providers}
        meta={meta}
        exports={listExports()}
      />
    </AppShell>
  );
}
