"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Pause, Play, RotateCcw } from "lucide-react";

const SESSION_SECONDS = 25 * 60;

export type FocusDayItem = { date: string; sessions: number; minutes: number };

function weekBars(days: FocusDayItem[]) {
  const last7 = days.slice(-7);
  const max = Math.max(25, ...last7.map((day) => day.minutes));
  return last7.map((day) => ({
    ...day,
    height: day.minutes === 0 ? 0 : Math.max(10, Math.round((day.minutes / max) * 100)),
    label: new Date(`${day.date}T12:00:00Z`).toLocaleDateString("en-US", {
      weekday: "short",
      timeZone: "UTC",
    }),
    headline: `${new Date(`${day.date}T12:00:00Z`).toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    })}: ${day.minutes} min across ${day.sessions} sessions`,
  }));
}

export function FocusCard({ days, todayMinutes }: { days: FocusDayItem[]; todayMinutes: number }) {
  const [secondsLeft, setSecondsLeft] = useState(SESSION_SECONDS);
  const [running, setRunning] = useState(false);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!running) return;
    interval.current = setInterval(() => {
      setSecondsLeft((value) => {
        if (value <= 1) {
          setRunning(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => {
      if (interval.current) clearInterval(interval.current);
    };
  }, [running]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const progress = 1 - secondsLeft / SESSION_SECONDS;
  const bars = weekBars(days);
  const weekMinutes = days.slice(-7).reduce((sum, day) => sum + day.minutes, 0);

  return (
    <section aria-labelledby="focus-heading" className="card flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 id="focus-heading" className="text-sm font-semibold">
          Focus
        </h2>
        <Link
          href="/pomodoro"
          className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
        >
          Open pomodoro
          <ArrowUpRight size={12} aria-hidden="true" />
        </Link>
      </div>

      <div className="flex flex-1 flex-col gap-5 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-4">
          <div className="relative grid h-[74px] w-[74px] shrink-0 place-items-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r="44" fill="none" stroke="var(--surface-sunken)" strokeWidth="7" />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 44}
                strokeDashoffset={2 * Math.PI * 44 * (1 - progress)}
                className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
              />
            </svg>
            <span className="tnum text-sm font-semibold" aria-live="off">
              {minutes}:{String(seconds).padStart(2, "0")}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-2xs uppercase tracking-[0.08em] text-faint">Next session</p>
            <p className="mt-0.5 text-sm font-medium">
              {running ? "25 minutes, running" : "25 minutes, ready"}
            </p>
            <p className="tnum mt-0.5 text-xs text-muted">
              {todayMinutes > 0 ? `${todayMinutes} min logged today` : "Nothing logged today yet"}
            </p>
            <div className="mt-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRunning((value) => !value)}
                aria-label={running ? "Pause focus session" : "Start 25 minute focus session"}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover active:bg-accent-hover disabled:opacity-50"
                disabled={secondsLeft === 0}
              >
                {running ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                {running ? "Pause" : "Start"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(SESSION_SECONDS);
                }}
                aria-label="Reset timer"
                className="grid h-10 w-10 place-items-center rounded-[var(--radius-sm)] border border-line-strong bg-surface text-muted transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-2xs text-faint">
            <span className="uppercase tracking-[0.08em]">Last 7 days</span>
            <span className="tnum">{weekMinutes} min</span>
          </div>
          <div className="flex h-16 items-end gap-1.5" role="img" aria-label={`Focus minutes for the last seven days, ${weekMinutes} minutes total`}>
            {bars.map((bar) => (
              <div key={bar.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={`w-full rounded-[3px] ${
                      bar.minutes > 0 ? "bg-accent/85" : "bg-sunken"
                    }`}
                    style={{ height: bar.minutes > 0 ? `${bar.height}%` : "3px" }}
                    title={bar.headline}
                  />
                </div>
                <span className="text-[11px] leading-none text-faint">{bar.label.slice(0, 1)}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-auto border-t border-line pt-3 text-xs leading-relaxed text-muted">
          Timer runs in this window. Sessions save to SQLite once the Pomodoro surface ships.
        </p>
      </div>
    </section>
  );
}
