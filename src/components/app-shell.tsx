"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DesktopBridge } from "@/components/desktop/desktop-bridge";
import {
  BookOpen,
  Boxes,
  CalendarClock,
  FolderTree,
  LayoutGrid,
  Library,
  Menu,
  Settings,
  Share2,
  X,
} from "lucide-react";

const workspaces = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/stations", label: "Stations", icon: Library },
  { href: "/reader", label: "Reader", icon: BookOpen },
  { href: "/canvas", label: "Canvas", icon: Share2 },
  { href: "/matrix", label: "Matrix", icon: Boxes },
  { href: "/organize", label: "Organize", icon: FolderTree },
];

const tools = [
  { href: "/pomodoro", label: "Pomodoro", icon: CalendarClock },
  { href: "/settings", label: "Provider keys", icon: Settings },
];

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  const renderItem = (item: (typeof workspaces)[number]) => {
    const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
    const Icon = item.icon;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={`group flex min-h-11 items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 text-sm transition-colors duration-[var(--dur-fast)] ${
            active
              ? "bg-surface font-medium text-ink shadow-[var(--shadow-1)] ring-1 ring-line"
              : "text-muted hover:bg-sunken hover:text-ink"
          }`}
        >
          <Icon
            aria-hidden="true"
            size={16}
            strokeWidth={active ? 2 : 1.6}
            className={active ? "text-accent" : "text-faint group-hover:text-muted"}
          />
          <span>{item.label}</span>
          {active ? (
            <span aria-hidden="true" className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" />
          ) : null}
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      <div>
        <p className="eyebrow px-2.5 pb-2">Workspaces</p>
        <ul className="flex flex-col gap-0.5">{workspaces.map(renderItem)}</ul>
      </div>
      <div>
        <p className="eyebrow px-2.5 pb-2">Tools</p>
        <ul className="flex flex-col gap-0.5">{tools.map(renderItem)}</ul>
      </div>
    </nav>
  );
}

export function AppShell({
  children,
  providerCount,
  topbarStatus,
}: {
  children: React.ReactNode;
  providerCount: number;
  topbarStatus: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const crumb =
    [...workspaces, ...tools].find((item) => item.href !== "/" && pathname.startsWith(item.href))?.label ??
    "This machine";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <DesktopBridge />
      <a href="#main" className="skip-link">
        Skip to workspace
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden border-r border-line bg-surface/70 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-8 lg:overflow-y-auto lg:px-3 lg:py-5">
        <Link href="/" className="flex items-center gap-2.5 px-2" aria-label="OM Research Hub home">
          <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] bg-ink text-[11px] font-semibold tracking-[0.08em] text-white">
            OM
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-semibold tracking-tight">OM Research Hub</span>
            <span className="text-2xs text-faint">Local · v0.1 preview</span>
          </span>
        </Link>

        <NavList />

        <div className="mt-auto rounded-[var(--radius-sm)] border border-line bg-surface-2 p-3">
          <p className="eyebrow">Providers</p>
          <p className="mt-1 text-sm text-body">
            {providerCount === 0
              ? "No API keys yet"
              : `${providerCount} of 3 keys detected`}
          </p>
          <Link
            href="/settings"
            className="mt-2 inline-flex min-h-9 items-center text-sm font-medium text-accent underline-offset-4 hover:underline"
          >
            Manage keys
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
              aria-expanded={open}
              aria-controls="mobile-nav"
              className="grid h-11 w-11 place-items-center rounded-[var(--radius-sm)] text-muted transition-colors hover:bg-sunken hover:text-ink lg:hidden"
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <Link href="/" className="flex items-center gap-2 lg:hidden">
              <span className="grid h-7 w-7 place-items-center rounded-[var(--radius-sm)] bg-ink text-[10px] font-semibold text-white">
                OM
              </span>
              <span className="text-sm font-semibold tracking-tight">Research Hub</span>
            </Link>

            <p className="hidden text-sm text-muted lg:block">
              Overview
              <span aria-hidden="true" className="px-2 text-line-strong">
                /
              </span>
              <span className="text-ink">{crumb}</span>
            </p>

            <div className="ml-auto flex items-center gap-2">{topbarStatus}</div>
          </div>
        </header>

        <main id="main" className="min-w-0 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
          <div className="mx-auto w-full max-w-[1180px]">{children}</div>
        </main>
      </div>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink/35"
          />
          <div
            id="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-[min(84vw,320px)] flex-col gap-6 overflow-y-auto border-r border-line bg-surface px-3 py-5 shadow-[var(--shadow-2)]"
          >
            <div className="flex items-center justify-between px-2">
              <span className="text-sm font-semibold tracking-tight">OM Research Hub</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="grid h-11 w-11 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-sunken hover:text-ink"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <NavList onNavigate={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
