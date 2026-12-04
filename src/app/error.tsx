"use client";

import Link from "next/link";
import { Database, RotateCcw } from "lucide-react";

export default function OverviewError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col justify-center px-5 py-16">
      <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-sm)] border border-line bg-surface text-warn">
        <Database size={18} aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-xl font-semibold tracking-tight">The local library did not load</h1>
      <p className="mt-2 text-sm leading-relaxed text-body">
        The dashboard reads <code className="font-mono text-xs">.data/research-hub.db</code> on this
        machine. The file may be locked by another window, or the folder may not be writable.
      </p>
      {error.message ? (
        <pre className="mt-4 overflow-x-auto rounded-[var(--radius-sm)] border border-line bg-surface-2 p-3 font-mono text-xs text-muted">
          {error.message}
        </pre>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          <RotateCcw size={14} aria-hidden="true" />
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-surface-2"
        >
          Back to the overview
        </Link>
      </div>
    </div>
  );
}
