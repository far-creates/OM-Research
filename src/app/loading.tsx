import { AppShell } from "@/components/app-shell";

function Block({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-[var(--radius-sm)] bg-sunken ${className ?? ""}`} />;
}

export default function OverviewLoading() {
  return (
    <AppShell
      providerCount={0}
      topbarStatus={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-body">
          <span className="h-1.5 w-1.5 rounded-full bg-line-strong" aria-hidden="true" />
          Opening library
        </span>
      }
    >
      <div aria-busy="true" aria-live="polite" className="flex flex-col gap-5">
        <span className="sr-only">Loading your workspace overview</span>
        <div className="grid gap-4 lg:grid-cols-[1.02fr_1fr]">
          <div className="flex flex-col justify-center gap-3 py-6">
            <Block className="h-3 w-32" />
            <Block className="h-10 w-[80%]" />
            <Block className="h-10 w-[62%]" />
            <Block className="mt-2 h-4 w-full max-w-[46ch]" />
            <Block className="h-4 w-[70%] max-w-[40ch]" />
            <div className="mt-3 flex gap-2">
              <Block className="h-11 w-36" />
              <Block className="h-11 w-40" />
            </div>
          </div>
          <div className="card h-[320px] p-4">
            <Block className="h-3 w-40" />
            <Block className="mt-5 h-5 w-[85%]" />
            <Block className="mt-2 h-4 w-[55%]" />
            <Block className="mt-6 h-1.5 w-full" />
            <Block className="mt-6 h-11 w-full" />
          </div>
        </div>
        <div className="card grid gap-4 p-4 sm:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="space-y-2">
              <Block className="h-3 w-20" />
              <Block className="h-4 w-32" />
              <Block className="h-3 w-40" />
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((key) => (
            <div key={key} className="card h-[164px] p-4">
              <Block className="h-9 w-9" />
              <Block className="mt-4 h-4 w-24" />
              <Block className="mt-2 h-3 w-full" />
              <Block className="mt-1.5 h-3 w-[80%]" />
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
