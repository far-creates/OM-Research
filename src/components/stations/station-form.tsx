"use client";

import { FolderOpen, Plus } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { createStationAction } from "@/app/stations/actions";
import { initialStationState } from "@/app/stations/state";
import { useDesktop } from "@/components/desktop/use-desktop";
import { FolderPicker } from "@/components/fs/folder-picker";

export function StationForm() {
  const [state, formAction, pending] = useActionState(createStationAction, initialStationState);
  const desktop = useDesktop();
  const formRef = useRef<HTMLFormElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (state.status !== "ok") return;
    formRef.current?.reset();
  }, [state]);

  async function pickFolder() {
    if (desktop) {
      const picked = await desktop.chooseFolder();
      if (picked && folderRef.current) folderRef.current.value = picked.path;
      return;
    }
    setPickerOpen(true);
  }

  return (
    <form ref={formRef} action={formAction} className="card p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">New station</h2>
        <span className="text-2xs text-faint">Name it, then point it at a folder of PDFs</span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="eyebrow">Station name</span>
          <input
            name="name"
            required
            maxLength={80}
            placeholder="e.g. Dissertation sources"
            className="mt-1.5 h-10 w-full rounded-[var(--radius-sm)] border border-line bg-surface-2 px-3 text-sm text-ink placeholder:text-faint focus:border-accent-line focus:bg-surface focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="eyebrow">Folder with PDFs</span>
          <span className="mt-1.5 flex gap-2">
            <input
              ref={folderRef}
              name="folderPath"
              required
              placeholder="~/Research/LLM-in-Education"
              spellCheck={false}
              autoComplete="off"
              className="h-10 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-line bg-surface-2 px-3 font-mono text-xs text-ink placeholder:text-faint focus:border-accent-line focus:bg-surface focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void pickFolder()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 text-xs font-medium hover:bg-surface-2"
            >
              <FolderOpen size={14} aria-hidden="true" />
              Browse…
            </button>
          </span>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
        >
          <Plus size={14} aria-hidden="true" />
          {pending ? "Adding…" : "Add station"}
        </button>
        {state.status !== "idle" ? (
          <p
            role="status"
            className={`text-xs ${state.status === "error" ? "text-[var(--danger)]" : "text-positive"}`}
          >
            {state.message}
          </p>
        ) : null}
      </div>

      <FolderPicker
        open={pickerOpen}
        mode="folder"
        title="Choose the folder of PDFs"
        onClose={() => setPickerOpen(false)}
        onPick={(picked) => {
          setPickerOpen(false);
          if (folderRef.current) folderRef.current.value = picked;
        }}
      />
    </form>
  );
}
