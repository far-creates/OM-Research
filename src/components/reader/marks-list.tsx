"use client";

import { useState } from "react";
import { Crop as CropIcon, Highlighter, Pencil, StickyNote, Trash2, Underline } from "lucide-react";
import type { Annotation, Crop } from "@/types/reader";

type Props = {
  annotations: Annotation[];
  crops: Crop[];
  page: number;
  activeCropId: string | null;
  onJump: (page: number) => void;
  onOpenCrop: (crop: Crop) => void;
  onDeleteAnnotation: (id: string) => void;
  onUpdateAnnotation: (id: string, body: string) => void;
  onRenameCrop: (id: string, name: string) => void;
  onDeleteCrop: (id: string) => void;
  onDeleteCropExport: (crop: Crop) => void;
};

const kindIcon = { highlight: Highlighter, note: StickyNote, underline: Underline } as const;

export function MarksList({
  annotations,
  crops,
  page,
  activeCropId,
  onJump,
  onOpenCrop,
  onDeleteAnnotation,
  onUpdateAnnotation,
  onRenameCrop,
  onDeleteCrop,
  onDeleteCropExport,
}: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  if (annotations.length === 0 && crops.length === 0) {
    return (
      <div className="px-3 py-4">
        <div className="rounded-[var(--radius-sm)] border border-dashed border-line-strong bg-surface-2 p-3">
          <Highlighter size={15} aria-hidden="true" className="text-accent" />
          <p className="mt-1.5 text-xs font-medium">Select text to make your first mark</p>
          <p className="mt-1 text-2xs leading-relaxed text-muted">
            Highlights keep the quoted words and their place on the page at every zoom level. Crops
            keep a figure or table as its own reading session.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="scroll-thin flex flex-col gap-4 overflow-y-auto px-3 py-3">
      {crops.length > 0 ? (
        <section>
          <div className="flex items-baseline justify-between">
            <h3 className="eyebrow">Crops</h3>
            <span className="tnum text-2xs text-faint">{crops.length}</span>
          </div>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {crops.map((crop) => (
              <li
                key={crop.id}
                className={`rounded-[var(--radius-sm)] border px-2 py-1.5 ${
                  activeCropId === crop.id ? "border-accent-line bg-accent-soft" : "border-line bg-surface"
                }`}
              >
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenCrop(crop)}
                    className="flex min-w-0 flex-1 items-start gap-1.5 text-left"
                    aria-current={activeCropId === crop.id ? "true" : undefined}
                  >
                    <CropIcon size={12} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-ink">{crop.name}</span>
                      <span className="tnum block text-2xs text-muted">
                        p{crop.page} · {crop.noteCount} note{crop.noteCount === 1 ? "" : "s"}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setRenaming(crop.id);
                        setRenameDraft(crop.name);
                      }}
                      aria-label={`Rename ${crop.name}`}
                      className="grid h-7 w-7 place-items-center rounded-[var(--radius-sm)] text-faint hover:bg-sunken hover:text-ink"
                    >
                      <Pencil size={11} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(`crop:${crop.id}`)}
                      aria-label={`Delete ${crop.name}`}
                      className="grid h-7 w-7 place-items-center rounded-[var(--radius-sm)] text-faint hover:bg-sunken hover:text-[color:var(--danger)]"
                    >
                      <Trash2 size={11} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {renaming === crop.id ? (
                  <form
                    className="mt-1.5 flex gap-1.5"
                    onSubmit={(event) => {
                      event.preventDefault();
                      onRenameCrop(crop.id, renameDraft);
                      setRenaming(null);
                    }}
                  >
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      className="min-h-8 w-full rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-xs focus:border-accent focus:outline-none"
                      aria-label="Crop name"
                    />
                    <button type="submit" className="min-h-8 rounded-[var(--radius-sm)] bg-ink px-2 text-2xs font-medium text-white">
                      Save
                    </button>
                  </form>
                ) : null}
                {confirmDelete === `crop:${crop.id}` ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs">
                    <span className="text-muted">Delete crop and its notes?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCrop(crop.id);
                        setConfirmDelete(null);
                      }}
                      className="min-h-7 rounded-[var(--radius-sm)] bg-[color:var(--danger)] px-2 font-medium text-white"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="min-h-7 rounded-[var(--radius-sm)] border border-line px-2 text-muted"
                    >
                      Keep
                    </button>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => onDeleteCropExport(crop)}
                  className="mt-1 inline-flex min-h-7 items-center gap-1 text-2xs font-medium text-accent hover:underline"
                >
                  Save region as PDF
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <div className="flex items-baseline justify-between">
          <h3 className="eyebrow">Marks</h3>
          <span className="tnum text-2xs text-faint">{annotations.length}</span>
        </div>
        {annotations.length === 0 ? (
          <p className="mt-1.5 text-2xs text-muted">No marks yet. Highlights, notes and underlines appear here by page.</p>
        ) : (
          <ul className="mt-1.5 flex flex-col gap-2">
            {annotations.map((annotation) => {
              const Icon = kindIcon[annotation.kind] ?? Highlighter;
              return (
                <li key={annotation.id} className="rounded-[var(--radius-sm)] border border-line bg-surface p-2">
                  <div className="flex items-center gap-1.5">
                    <Icon size={12} aria-hidden="true" className="text-accent" />
                    <button
                      type="button"
                      onClick={() => onJump(annotation.page)}
                      className={`tnum text-2xs font-medium hover:underline ${
                        annotation.page === page ? "text-accent" : "text-muted"
                      }`}
                    >
                      p{annotation.page}
                    </button>
                    <span className="text-2xs text-faint">
                      {annotation.cropId ? "in crop" : annotation.kind}
                    </span>
                    <span className="ml-auto flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(annotation.id);
                          setDraft(annotation.body);
                        }}
                        aria-label={`Edit note on page ${annotation.page}`}
                        className="grid h-7 w-7 place-items-center rounded-[var(--radius-sm)] text-faint hover:bg-sunken hover:text-ink"
                      >
                        <Pencil size={11} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(annotation.id)}
                        aria-label={`Delete mark on page ${annotation.page}`}
                        className="grid h-7 w-7 place-items-center rounded-[var(--radius-sm)] text-faint hover:bg-sunken hover:text-[color:var(--danger)]"
                      >
                        <Trash2 size={11} aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                  {annotation.quote ? (
                    <blockquote className="mt-1 line-clamp-3 border-l-2 border-accent-line pl-2 text-2xs italic leading-relaxed text-muted">
                      {annotation.quote}
                    </blockquote>
                  ) : null}
                  {editing === annotation.id ? (
                    <form
                      className="mt-1.5 flex flex-col gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        onUpdateAnnotation(annotation.id, draft);
                        setEditing(null);
                      }}
                    >
                      <textarea
                        autoFocus
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        rows={3}
                        className="rounded-[var(--radius-sm)] border border-line bg-surface px-2 py-1.5 text-xs leading-relaxed focus:border-accent focus:outline-none"
                        aria-label="Note"
                      />
                      <div className="flex gap-1.5">
                        <button type="submit" className="min-h-8 rounded-[var(--radius-sm)] bg-ink px-2.5 text-2xs font-medium text-white">
                          Save note
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(null)}
                          className="min-h-8 rounded-[var(--radius-sm)] border border-line px-2.5 text-2xs text-muted"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : annotation.body ? (
                    <p className="mt-1 whitespace-pre-wrap text-2xs leading-relaxed text-body">{annotation.body}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
