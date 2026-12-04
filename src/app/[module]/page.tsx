import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Boxes,
  Clock3,
  FolderTree,
  KeyRound,
  Library,
  Share2,
  type LucideIcon,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { OpenPdfButton } from "@/components/desktop/open-pdf-button";
import { getModule, modules } from "@/lib/modules";
import { extractPdf } from "@/lib/pdf";
import { getDashboard } from "@/lib/queries";

export const dynamic = "force-dynamic";

const icons: Record<string, LucideIcon> = {
  stations: Library,
  reader: BookOpen,
  canvas: Share2,
  matrix: Boxes,
  organize: FolderTree,
  pomodoro: Clock3,
  settings: KeyRound,
};

export async function generateMetadata({
  params,
}: PageProps<"/[module]">): Promise<Metadata> {
  const { module: slug } = await params;
  const definition = getModule(slug);
  return { title: definition ? `${definition.name} — OM Research Hub` : "Not found" };
}

export default async function ModulePage({ params, searchParams }: PageProps<"/[module]">) {
  const { module: slug } = await params;
  const definition = getModule(slug);
  if (!definition) notFound();

  const data = getDashboard();
  const Icon = icons[definition.slug] ?? Library;
  const configured = data.providers.filter((provider) => provider.configured);
  const query = await searchParams;
  const requestedPath = typeof query.path === "string" ? query.path : null;
  const readerPath = definition.slug === "reader" ? requestedPath : null;

  if (readerPath) {
    const { result } = await extractPdf(readerPath);
    return (
      <AppShell
        providerCount={configured.length}
        topbarStatus={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body">
            <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden="true" />
            Local library
          </span>
        }
      >
        <div className="mx-auto max-w-[820px] py-2">
          <Link
            href="/reader"
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            Close paper
          </Link>

          <div className="mt-4 flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-line bg-surface text-accent shadow-[var(--shadow-1)]">
              <BookOpen size={19} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">
                Reader · {result.ok ? `${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"}` : "unavailable"}
              </p>
              <h1 className="mt-1 truncate text-xl font-semibold tracking-tight">
                {result.ok ? (result.title ?? readerPath.split("/").pop()) : "Could not open this paper"}
              </h1>
            </div>
          </div>

          <p className="mt-2 break-all font-mono text-2xs text-faint">{readerPath}</p>

          {result.ok ? (
            <div className="mt-5 space-y-3">
              {result.pages.map((page) => (
                <article key={page.page} className="card p-4 sm:p-5">
                  <h2 className="eyebrow flex items-center justify-between">
                    <span>Page {page.page}</span>
                    <span className="tnum text-faint">{page.chars} chars</span>
                  </h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-body">
                    {page.preview || "This page has no extractable text (it may be a scanned image)."}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-[var(--radius-sm)] border border-line bg-surface p-3 text-sm text-body">
              {result.error}
            </p>
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      providerCount={configured.length}
      topbarStatus={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body">
          <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden="true" />
          Local library
        </span>
      }
    >
      <div className="mx-auto max-w-[820px] py-2">
        <Link
          href="/"
          className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
        >
          <ArrowLeft size={13} aria-hidden="true" />
          Workspace overview
        </Link>

        <div className="mt-4 flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-line bg-surface text-accent shadow-[var(--shadow-1)]">
            <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">Workspace element</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight">{definition.name}</h1>
          </div>
          <span className="ml-auto mt-1 rounded-full border border-line bg-surface px-2.5 py-1 text-2xs font-semibold uppercase tracking-[0.07em] text-warn">
            {definition.status === "preview" ? "Live" : "In build"}
          </span>
        </div>

        <p className="mt-4 max-w-[62ch] text-md leading-relaxed text-body">{definition.summary}</p>

        {definition.slug === "reader" ? <OpenPdfButton /> : null}

        <div className="mt-6 grid gap-3 sm:grid-cols-[1.25fr_1fr]">
          <section className="card p-4 sm:p-5">
            <h2 className="eyebrow">Ships next</h2>
            <ol className="mt-3 space-y-2.5">
              {definition.next.map((item, index) => (
                <li key={item} className="flex gap-3 text-sm leading-relaxed text-body">
                  <span className="tnum mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full border border-line bg-surface-2 text-2xs font-semibold text-faint">
                    {index + 1}
                  </span>
                  {item}
                </li>
              ))}
            </ol>
          </section>

          {definition.slug === "settings" ? (
            <section className="card p-4 sm:p-5">
              <h2 className="eyebrow">Keys detected</h2>
              <ul className="mt-3 space-y-2">
                {data.providers.map((provider) => (
                  <li key={provider.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      <span className="block font-medium">{provider.name}</span>
                      <span className="block font-mono text-2xs text-faint">{provider.model}</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-2xs font-medium ${
                        provider.configured
                          ? "bg-positive-soft text-positive"
                          : "bg-sunken text-muted"
                      }`}
                    >
                      {provider.configured ? "Connected" : "No key"}
                    </span>
                  </li>
                ))}
              </ul>
              <pre className="mt-4 overflow-x-auto rounded-[var(--radius-sm)] border border-line bg-surface-2 p-3 font-mono text-2xs leading-relaxed text-body">
{`# .env.local
GEMINI_API_KEY=...
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...`}
              </pre>
            </section>
          ) : (
            <section className="card p-4 sm:p-5">
              <h2 className="eyebrow">On this machine</h2>
              <dl className="mt-3 space-y-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Papers indexed</dt>
                  <dd className="tnum font-medium">{data.library.papers}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Stations</dt>
                  <dd className="tnum font-medium">{data.library.stations}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Database</dt>
                  <dd className="font-mono text-2xs text-body">{data.library.path}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Providers</dt>
                  <dd className="tnum font-medium">{configured.length} of 3</dd>
                </div>
              </dl>
            </section>
          )}
        </div>

        <nav aria-label="Other workspaces" className="mt-6 border-t border-line pt-4">
          <p className="eyebrow">Jump to</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {modules
              .filter((module) => module.slug !== definition.slug)
              .map((module) => (
                <li key={module.slug}>
                  <Link
                    href={`/${module.slug}`}
                    className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface px-3 text-xs font-medium text-body transition-colors hover:border-line-strong hover:text-ink"
                  >
                    {module.name}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </div>
    </AppShell>
  );
}
