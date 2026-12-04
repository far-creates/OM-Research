import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  Clock3,
  FolderTree,
  Library,
  Share2,
  type LucideIcon,
} from "lucide-react";

type ModuleCard = {
  href: string;
  name: string;
  description: string;
  meta: string;
  icon: LucideIcon;
};

export function ModuleGrid({
  stationCount,
  paperCount,
  focusTodayMinutes,
}: {
  stationCount: number;
  paperCount: number;
  focusTodayMinutes: number;
}) {
  const modules: ModuleCard[] = [
    {
      href: "/stations",
      name: "Stations",
      description:
        "Keep PDF folders as named stations. Annotations, questions and memos stay attached even when the folder is renamed or moved.",
      meta: `${stationCount} stations · ${paperCount} PDFs`,
      icon: Library,
    },
    {
      href: "/reader",
      name: "Reader",
      description:
        "Open one paper, crop a region, ask your model about it, and mark the answer as a memo without leaving the page.",
      meta: "Page text, crops, split selections",
      icon: BookOpen,
    },
    {
      href: "/canvas",
      name: "Canvas",
      description:
        "Lay memos out as circles on an infinite canvas. Right-click to group, connect, scribble — every memo opens where you left it.",
      meta: "Infinite canvas · memo nodes",
      icon: Share2,
    },
    {
      href: "/matrix",
      name: "Matrix",
      description:
        "Define columns and resources, then fill rows by hand or in one batched API pass. Every cell keeps a manual or AI history.",
      meta: "Per-cell provenance",
      icon: Boxes,
    },
    {
      href: "/organize",
      name: "Organize",
      description:
        "Filter papers, facts and memos by station, metadata or matrix column, then export only what survives the filter.",
      meta: "Filters across every table",
      icon: FolderTree,
    },
    {
      href: "/pomodoro",
      name: "Pomodoro",
      description:
        "Log focus time against a station and read four weeks of sessions as a heatmap — the honest record of what you actually read.",
      meta: focusTodayMinutes > 0 ? `${focusTodayMinutes} min focused today` : "No focus logged today",
      icon: Clock3,
    },
  ];

  return (
    <section aria-labelledby="workspaces-heading">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="workspaces-heading" className="text-md font-semibold">
            Workspaces
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Six surfaces, one database. Every row below is live from SQLite.
          </p>
        </div>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {modules.map((module) => {
          const Icon = module.icon;
          return (
            <li key={module.href}>
              <Link
                href={module.href}
                className="group flex h-full flex-col gap-3 rounded-[var(--radius-md)] border border-line bg-surface p-4 shadow-[var(--shadow-1)] transition-[border-color,box-shadow,transform] duration-[var(--dur-fast)] hover:-translate-y-px hover:border-accent-line hover:shadow-[var(--shadow-2)] motion-reduce:hover:transform-none"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] border border-line bg-surface-2 text-accent">
                    <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <ArrowUpRight
                    size={15}
                    aria-hidden="true"
                    className="text-line-strong transition-colors duration-[var(--dur-fast)] group-hover:text-accent"
                  />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{module.name}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted">
                    {module.description}
                  </span>
                </span>
                <span className="mt-auto flex items-center gap-1.5 pt-1 text-2xs font-medium uppercase tracking-[0.07em] text-faint">
                  <span aria-hidden="true" className="h-px w-3 bg-line-strong" />
                  {module.meta}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
