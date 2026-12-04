import Link from "next/link";
import { ArrowRight, Bookmark, Clock3, MessageSquareQuote } from "lucide-react";
import type { Dashboard } from "@/lib/queries";
import { relativeTime } from "@/lib/format";

export function ResumeHero({ data }: { data: Dashboard }) {
  const { resume, openQuestions, library } = data;

  return (
    <section className="grid gap-4 lg:grid-cols-[1.02fr_1fr] lg:items-stretch">
      <div className="flex flex-col justify-center py-2 lg:py-6 lg:pr-6">
        <p className="eyebrow flex items-center gap-2">
          <span aria-hidden="true" className="h-px w-5 bg-line-strong" />
          Workspace overview
        </p>
        <h1 className="mt-3 text-[clamp(2rem,4.4vw,2.625rem)] font-semibold leading-[1.06] tracking-[-0.03em]">
          Your whole shelf,
          <br />
          one screen.
        </h1>
        <p className="mt-4 max-w-[46ch] text-md leading-relaxed text-body">
          Pick up the paper you abandoned mid-section, see every open question you asked about it,
          and know at a glance that your library is stored on this machine.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <Link
            href={resume ? "/reader" : "/stations"}
            className="group inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white shadow-[var(--shadow-1)] transition-colors duration-[var(--dur-fast)] hover:bg-accent-hover active:bg-accent-hover"
          >
            {resume ? "Resume reading" : "Open your first paper"}
            <ArrowRight
              size={15}
              aria-hidden="true"
              className="transition-transform duration-[var(--dur-fast)] group-hover:translate-x-0.5 motion-reduce:transform-none"
            />
          </Link>
          <Link
            href="/stations"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition-colors duration-[var(--dur-fast)] hover:border-ink/25 hover:bg-surface-2"
          >
            Browse {library.stations} stations
          </Link>
        </div>

        <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-4">
          <div>
            <dt className="text-2xs uppercase tracking-[0.08em] text-faint">Papers indexed</dt>
            <dd className="tnum mt-0.5 text-lg font-semibold">{library.papers}</dd>
          </div>
          <div>
            <dt className="text-2xs uppercase tracking-[0.08em] text-faint">Last opened</dt>
            <dd className="mt-0.5 text-lg font-semibold">
              {resume ? relativeTime(resume.lastOpened) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-2xs uppercase tracking-[0.08em] text-faint">Open questions</dt>
            <dd className="tnum mt-0.5 text-lg font-semibold">{openQuestions.length}</dd>
          </div>
        </dl>
      </div>

      <div className="card hairline-grid flex overflow-hidden lg:self-center">
        <div className="relative m-2 flex flex-1 flex-col rounded-[var(--radius-sm)] bg-surface">
          {resume ? (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
                <p className="flex items-center gap-2 text-xs font-medium text-muted">
                  <Bookmark size={13} className="text-accent" aria-hidden="true" />
                  Continue reading
                </p>
                <p className="tnum rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
                  p. {resume.currentPage} / {resume.pageCount}
                </p>
              </div>

              <div className="px-4 pb-4 pt-4 sm:px-5">
                <p className="text-2xs uppercase tracking-[0.08em] text-faint">
                  {resume.stationName} · {resume.year}
                </p>
                <h2 className="mt-1.5 text-md font-semibold leading-snug">{resume.title}</h2>
                <p className="mt-1 text-xs text-muted">{resume.authors}</p>

                <div className="mt-4">
                  <div
                    role="progressbar"
                    aria-label="Reading progress"
                    aria-valuemin={0}
                    aria-valuemax={resume.pageCount}
                    aria-valuenow={resume.currentPage}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-sunken"
                  >
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${Math.round((resume.currentPage / resume.pageCount) * 100)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted">
                    <span className="flex items-center gap-1.5">
                      <Clock3 size={12} aria-hidden="true" />
                      <span className="tnum">{resume.minutesLeft} min left in this paper</span>
                    </span>
                    <span className="tnum">
                      {Math.round((resume.currentPage / resume.pageCount) * 100)}%
                    </span>
                  </div>
                </div>

                <Link
                  href="/reader"
                  className="mt-4 flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-surface-2 px-3.5 text-sm font-medium transition-colors hover:border-accent-line hover:bg-accent-soft"
                >
                  <span>Open at page {resume.currentPage}</span>
                  <ArrowRight size={15} aria-hidden="true" className="text-accent" />
                </Link>
              </div>

              {openQuestions.length > 0 ? (
                <div className="mt-auto border-t border-line px-4 py-3.5 sm:px-5">
                  <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.08em] text-faint">
                    <MessageSquareQuote size={12} aria-hidden="true" />
                    {openQuestions.length} unanswered on this paper
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {openQuestions.slice(0, 3).map((question) => (
                      <li
                        key={question}
                        className="line-clamp-1 text-xs leading-relaxed text-body before:mr-2 before:text-line-strong before:content-['—']"
                      >
                        {question}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <div className="px-5 py-8">
              <h2 className="text-md font-semibold">Nothing open right now</h2>
              <p className="mt-1 text-sm text-muted">
                Add a folder of PDFs as a station and the first paper you open will appear here.
              </p>
              <Link
                href="/stations"
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white"
              >
                Open stations
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
