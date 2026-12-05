"use client";

import { FolderOpen, Loader2, Plus } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { createStationAction } from "@/app/stations/actions";
import { initialStationState } from "@/app/stations/state";
import { useDesktop } from "@/components/desktop/use-desktop";

export function StationForm() {
  const [state, formAction, pending] = useActionState(createStationAction, initialStationState);
  const desktop = useDesktop();
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const directoryRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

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
    directoryRef.current?.click();
  }

  async function uploadFolder(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).filter((file) => file.name.toLowerCase().endsWith(".pdf"));
    event.target.value = "";
    if (files.length === 0) {
      setUploadError("That folder has no PDFs in it");
      return;
    }

    const folderName = files[0].webkitRelativePath.split("/")[0] || "Station papers";
    setUploading(true);
    setUploadError("");
    try {
      const body = new FormData();
      body.append("folderName", folderName);
      for (const file of files) body.append("files", file, file.webkitRelativePath || file.name);
      const response = await fetch("/api/stations/upload", { method: "POST", body });
      const data = (await response.json()) as { ok: boolean; folderPath?: string; error?: string };
      if (!data.ok || !data.folderPath) throw new Error(data.error ?? "That folder could not be added");
      if (folderRef.current) folderRef.current.value = data.folderPath;
      if (nameRef.current && !nameRef.current.value.trim()) nameRef.current.value = folderName;
    } catch (issue) {
      setUploadError(issue instanceof Error ? issue.message : "That folder could not be added");
    } finally {
      setUploading(false);
    }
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
            ref={nameRef}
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
              disabled={uploading}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 text-xs font-medium hover:bg-surface-2 disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <FolderOpen size={14} aria-hidden="true" />
              )}
              {uploading ? "Adding…" : "Choose folder…"}
            </button>
            <input
              ref={directoryRef}
              type="file"
              multiple
              className="sr-only"
              onChange={(event) => void uploadFolder(event)}
              {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
            />
          </span>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          <Plus size={16} aria-hidden="true" />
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
        {uploadError ? (
          <p role="alert" className="text-xs text-[var(--danger)]">
            {uploadError}
          </p>
        ) : null}
      </div>
    </form>
  );
}
