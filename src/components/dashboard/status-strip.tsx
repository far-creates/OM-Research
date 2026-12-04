import Link from "next/link";
import { ArrowUpRight, CircleCheck, CircleDashed, Database, FileText, Server } from "lucide-react";
import type { PdfEngineStatus } from "@/lib/health";
import type { Dashboard } from "@/lib/queries";

type Signal = {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone: "ok" | "idle" | "warn";
  icon: typeof Database;
};

export function StatusStrip({
  library,
  providers,
  engine,
}: {
  library: Dashboard["library"];
  providers: Dashboard["providers"];
  engine: PdfEngineStatus;
}) {
  const configured = providers.filter((provider) => provider.configured);
  const providerValue =
    configured.length > 0
      ? `${configured.map((provider) => provider.name.split(" ").pop()).join(", ")} key detected`
      : "No key in this environment";
  const providerDetail =
    configured.length > 0
      ? "AI passes run with your own key; nothing is proxied."
      : "Add GEMINI_API_KEY to .env.local to unlock AI passes.";

  const signals: Signal[] = [
    {
      key: "library",
      label: "Local library",
      value: `${library.papers} papers · ${library.stations} stations`,
      detail: `SQLite at ${library.path} · ${library.sizeLabel}`,
      tone: "ok",
      icon: Database,
    },
    {
      key: "providers",
      label: "Providers",
      value: providerValue,
      detail: providerDetail,
      tone: configured.length > 0 ? "ok" : "warn",
      icon: Server,
    },
    {
      key: "engine",
      label: "PDF engine",
      value: engine.ok ? engine.pypdf : (engine.reason ?? "not ready"),
      detail: engine.ok ? `${engine.python} · page text and crops` : "Run pip install -r requirements.txt",
      tone: engine.ok ? "ok" : "warn",
      icon: FileText,
    },
  ];

  return (
    <section aria-labelledby="system-status" className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 sm:px-5">
        <h2 id="system-status" className="eyebrow">
          System status
        </h2>
        <p className="text-xs text-faint">Checked on this machine, not in the cloud</p>
      </div>
      <ul className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {signals.map((signal) => {
          const Icon = signal.icon;
          return (
            <li key={signal.key} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
              <span
                aria-hidden="true"
                className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-sm)] ${
                  signal.tone === "ok"
                    ? "bg-positive-soft text-positive"
                    : signal.tone === "warn"
                      ? "bg-warn-soft text-warn"
                      : "bg-sunken text-muted"
                }`}
              >
                <Icon size={14} strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-2xs font-semibold uppercase tracking-[0.08em] text-faint">
                    {signal.label}
                  </p>
                  {signal.tone === "ok" ? (
                    <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-positive/60 motion-safe:opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-positive" />
                    </span>
                  ) : signal.tone === "warn" ? (
                    <CircleDashed size={11} className="text-warn" aria-hidden="true" />
                  ) : (
                    <CircleCheck size={11} className="text-muted" aria-hidden="true" />
                  )}
                </div>
                <p className="mt-0.5 truncate text-sm font-medium text-ink">{signal.value}</p>
                <p className="mt-0.5 text-xs leading-snug text-muted">{signal.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {configured.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2 px-4 py-2.5 sm:px-5">
          <p className="text-xs text-muted">
            Bring your own key — Gemini, OpenAI or Anthropic. Keys stay on disk, never in a repo.
          </p>
          <Link
            href="/settings"
            className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
          >
            Set up a provider
            <ArrowUpRight size={12} aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </section>
  );
}
