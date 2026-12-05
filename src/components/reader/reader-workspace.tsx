"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { DocumentInitParameters } from "pdfjs-dist/types/src/display/api";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Crop as CropIcon,
  Download,
  Highlighter,
  Loader2,
  Maximize2,
  MessageSquare,
  Minus,
  PanelRight,
  Plus,
  Search,
  StickyNote,
  X,
} from "lucide-react";
import { PdfPage, type SelectionInfo } from "@/components/reader/pdf-page";
import { AiPanel } from "@/components/reader/ai-panel";
import { DetailsPanel } from "@/components/reader/details-panel";
import { MarksList } from "@/components/reader/marks-list";
import type { AiMessage, Annotation, Crop, ProviderInfo, Rect } from "@/types/reader";

type Props = {
  pdfPath: string;
  paperId: string;
  fileName: string;
  fileSize: number;
  initialPage: number;
  initialPageCount: number | null;
  annotations: Annotation[];
  crops: Crop[];
  messages: AiMessage[];
  providers: ProviderInfo[];
  meta: { pageCount: number; title: string | null; metadata: Record<string, string>; sizes: { page: number; width: number; height: number }[] } | null;
  exports: { name: string; size: number; modified: string; download: string }[];
};

type Tab = "marks" | "ask" | "details";

const TABS: { id: Tab; label: string; icon: typeof Highlighter }[] = [
  { id: "marks", label: "Marks", icon: Highlighter },
  { id: "ask", label: "Ask AI", icon: MessageSquare },
  { id: "details", label: "Details", icon: PanelRight },
];

export function ReaderWorkspace({
  pdfPath,
  paperId,
  fileName,
  fileSize,
  initialPage,
  initialPageCount,
  annotations,
  crops,
  messages,
  providers,
  meta,
  exports,
}: Props) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState("");
  const [pageCount, setPageCount] = useState(initialPageCount ?? 0);
  const [page, setPage] = useState(initialPage);
  const [natural, setNatural] = useState({ width: 612, height: 792 });
  const [zoom, setZoom] = useState<number | "fit">("fit");

  const [marks, setMarks] = useState(annotations);
  const [cropList, setCropList] = useState(crops);
  const [thread, setThread] = useState(messages);
  const [stageWidth, setStageWidth] = useState(0);
  const [cropSelection, setCropSelection] = useState<{ page: number; text: string; rects: Rect[] } | null>(null);

  const [selection, setSelection] = useState<SelectionInfo | null>(null);
  const [noteFor, setNoteFor] = useState<SelectionInfo | null>(null);
  const [noteText, setNoteText] = useState("");
  const [cropMode, setCropMode] = useState(false);
  const [pendingCrop, setPendingCrop] = useState<Rect | null>(null);
  const [cropName, setCropName] = useState("");
  const [activeCropId, setActiveCropId] = useState<string | null>(null);
  const [renamingCrop, setRenamingCrop] = useState(false);
  const [cropNameDraft, setCropNameDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [tab, setTab] = useState<Tab>("marks");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<Record<number, { text: string; lower: string }> | null>(null);
  const [indexing, setIndexing] = useState(false);

  const stageArea = useRef<HTMLDivElement>(null);
  const cropViewport = useRef<HTMLDivElement>(null);
  const pageInput = useRef<HTMLInputElement>(null);

  const activeCrop = useMemo(() => cropList.find((crop) => crop.id === activeCropId) ?? null, [cropList, activeCropId]);

  // "Fit" is derived from the measured stage rather than stored, so resizing
  // never needs a second render and an explicit zoom always wins.
  const fitScale = stageWidth && natural.width ? Number(Math.min(2.4, Math.max(0.45, (stageWidth - 40) / natural.width)).toFixed(2)) : 1.1;
  const scale = zoom === "fit" ? fitScale : zoom;

  /* ---------------- document ---------------- */

  useEffect(() => {
    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf-worker.min.mjs";
        const source = `/api/reader/file/${encodeURIComponent(paperId)}`;
        // Fetch first so a refused path shows the route's reason instead of
        // pdf.js's generic "Invalid PDF structure".
        const response = await fetch(source);
        if (!response.ok) {
          let reason = `HTTP ${response.status}`;
          try {
            const body = (await response.json()) as { error?: string };
            if (body?.error) reason = `${reason} — ${body.error}`;
          } catch {
            // The body was not our JSON error; the status alone is the reason.
          }
          throw new Error(`The PDF could not be loaded (${reason})`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        const parameters: DocumentInitParameters = {
          data: bytes,
          cMapUrl: "/cmaps/",
          cMapPacked: true,
          standardFontDataUrl: "/standard_fonts/",
        };
        const task = pdfjs.getDocument(parameters);
        const document = await task.promise;
        if (cancelled) {
          void document.destroy();
          return;
        }
        opened = document;
        setDoc(document);
        setPageCount(document.numPages);
        const first = await document.getPage(1);
        const viewport = first.getViewport({ scale: 1 });
        setNatural({ width: viewport.width, height: viewport.height });
      } catch (issue) {
        if (!cancelled) setLoadError(issue instanceof Error ? issue.message : "This PDF could not be opened");
      }
    })();
    return () => {
      cancelled = true;
      void opened?.destroy();
    };
  }, [paperId]);

  // Measure the stage once it exists so the page fits without reading refs in
  // render. ResizeObserver also covers sidebar and window changes.
  useEffect(() => {
    const element = stageArea.current;
    if (!element) return;
    const measure = () => setStageWidth(element.clientWidth);
    const observer = new ResizeObserver(() => requestAnimationFrame(measure));
    observer.observe(element);
    const frame = requestAnimationFrame(measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  // Remember where the reader stopped, once per page turn.
  useEffect(() => {
    if (!pageCount) return;
    const timer = window.setTimeout(() => {
      void fetch("/api/reader/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paperId, page, pageCount }),
      }).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [paperId, page, pageCount]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const goTo = useCallback(
    (next: number) => {
      const total = pageCount || 1;
      setPage(Math.min(total, Math.max(1, Math.round(next))));
    },
    [pageCount],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        goTo(page + 1);
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        goTo(page - 1);
      } else if (event.key === "/") {
        event.preventDefault();
        setSearchOpen(true);
      } else if (event.key === "Escape") {
        setSelection(null);
        setCropMode(false);
        setPendingCrop(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, page]);

  /* ---------------- marks ---------------- */

  const createMark = async (kind: Annotation["kind"], body: string, source: SelectionInfo | null, cropId: string | null = null) => {
    if (!source) return;
    setBusy(true);
    try {
      const response = await fetch("/api/reader/annotations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          paperId,
          page: source.page,
          cropId,
          kind,
          quote: source.text,
          body,
          rects: source.rects,
        }),
      });
      const data = (await response.json()) as { ok: boolean; annotation?: Annotation; error?: string };
      if (!data.ok || !data.annotation) {
        setNotice(data.error ?? "That mark could not be saved");
        return;
      }
      setMarks((current) => [...current, data.annotation as Annotation]);
      setSelection(null);
      setNoteFor(null);
      setNoteText("");
      setNotice(kind === "note" ? "Note saved" : "Highlight saved");
    } catch (issue) {
      setNotice(issue instanceof Error ? issue.message : "That mark could not be saved");
    } finally {
      setBusy(false);
    }
  };

  const updateMark = async (id: string, body: string) => {
    setMarks((current) => current.map((mark) => (mark.id === id ? { ...mark, body } : mark)));
    await fetch("/api/reader/annotations", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, body }),
    }).catch(() => setNotice("The note was not saved"));
  };

  const deleteMark = async (id: string) => {
    setMarks((current) => current.filter((mark) => mark.id !== id));
    await fetch("/api/reader/annotations", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => setNotice("The mark was not deleted"));
  };

  /* ---------------- crops ---------------- */

  // Text layer spans are clipped by the crop frame itself, so the host box is
  // the region filter — no extra rect maths needed.
  const cropText = () => {
    const host = cropViewport.current;
    if (!host) return "";
    const spans = Array.from(host.querySelectorAll<HTMLElement>(".textLayer span"));
    const pieces = spans
      .map((span) => ({ span, box: span.getBoundingClientRect() }))
      .filter(({ box }) => {
        if (!box.width || !box.height) return false;
        const hostBox = host.getBoundingClientRect();
        return box.bottom > hostBox.top && box.top < hostBox.bottom && box.right > hostBox.left && box.left < hostBox.right;
      })
      .sort((a, b) => (Math.abs(a.box.top - b.box.top) < 4 ? a.box.left - b.box.left : a.box.top - b.box.top));
    return pieces.map(({ span }) => span.textContent ?? "").join(" ").replace(/\s+/g, " ").trim();
  };

  const createCrop = async () => {
    if (!pendingCrop) return;
    setBusy(true);
    try {
      const response = await fetch("/api/reader/crops", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paperId, page, rect: pendingCrop, name: cropName }),
      });
      const data = (await response.json()) as { ok: boolean; crop?: Crop; error?: string };
      if (!data.ok || !data.crop) {
        setNotice(data.error ?? "That crop could not be saved");
        return;
      }
      setCropList((current) => [...current, data.crop as Crop]);
      setActiveCropId((data.crop as Crop).id);
      setPendingCrop(null);
      setCropMode(false);
      setTab("marks");
      setNotice("Crop saved — it has its own notes and AI thread");
    } catch (issue) {
      setNotice(issue instanceof Error ? issue.message : "That crop could not be saved");
    } finally {
      setBusy(false);
    }
  };

  const renameCrop = async (id: string, name: string) => {
    setCropList((current) => current.map((crop) => (crop.id === id ? { ...crop, name } : crop)));
    setRenamingCrop(false);
    await fetch("/api/reader/crops", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, name }),
    }).catch(() => setNotice("The crop name was not saved"));
  };

  const deleteCrop = async (id: string) => {
    setCropList((current) => current.filter((crop) => crop.id !== id));
    setMarks((current) => current.filter((mark) => mark.cropId !== id));
    if (activeCropId === id) setActiveCropId(null);
    await fetch("/api/reader/crops", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() =>
      setNotice("The crop was not deleted"),
    );
  };

  const exportCrop = async (crop: Crop) => {
    setBusy(true);
    try {
      const response = await fetch("/api/reader/ops", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "crop",
          paperId,
          page: crop.page,
          box: `${crop.rect.x},${crop.rect.y},${crop.rect.x + crop.rect.w},${crop.rect.y + crop.rect.h}`,
        }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string; download?: string };
      if (!data.ok || !data.download) {
        setNotice(data.error ?? "The crop could not be exported");
        return;
      }
      window.location.href = data.download;
      setNotice("Cropped PDF ready in .data/reader-exports");
      setTab("details");
    } catch (issue) {
      setNotice(issue instanceof Error ? issue.message : "The crop could not be exported");
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- search ---------------- */

  const runSearch = async (term: string) => {
    setQuery(term);
    if (!term.trim()) return;
    if (!index) {
      setIndexing(true);
      try {
        const response = await fetch("/api/pdf", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ path: pdfPath, pages: "all", full: true }),
        });
        const data = (await response.json()) as {
          ok: boolean;
          error?: string;
          pages?: { page: number; text?: string; preview: string }[];
        };
        if (!data.ok || !data.pages) {
          setNotice(data.error ?? "Search could not read this document");
          return;
        }
        const built: Record<number, { text: string; lower: string }> = {};
        for (const entry of data.pages) {
          const text = entry.text ?? entry.preview ?? "";
          built[entry.page] = { text, lower: text.toLowerCase() };
        }
        setIndex(built);
      } catch (issue) {
        setNotice(issue instanceof Error ? issue.message : "Search could not read this document");
      } finally {
        setIndexing(false);
      }
    }
  };

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle || !index) return [];
    return Object.entries(index)
      .map(([pageNumber, page]) => {
        const at = page.lower.indexOf(needle);
        if (at === -1) return null;
        const count = page.lower.split(needle).length - 1;
        return {
          page: Number(pageNumber),
          count,
          snippet: `…${page.text.slice(Math.max(0, at - 50), at + needle.length + 70)}…`,
        };
      })
      .filter((entry): entry is { page: number; count: number; snippet: string } => Boolean(entry))
      .sort((a, b) => a.page - b.page);
  }, [index, query]);

  /* ---------------- crop geometry ---------------- */

  // The words inside the open crop come from the rendered text layer, after
  // paint, so the AI panel can quote exactly what is visible in the frame.
  useEffect(() => {
    if (!activeCrop) return;
    const timer = window.setTimeout(() => {
      const text = cropText();
      setCropSelection(text ? { page: activeCrop.page, text, rects: [activeCrop.rect] } : null);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [activeCrop, scale, page]);

  const visibleMarks = activeCrop ? marks.filter((mark) => mark.cropId === activeCrop.id) : marks;
  const selectionText = activeCrop ? (cropSelection?.text ?? "") : (selection?.text ?? "");
  const selectionForAi = activeCrop ? cropSelection : selection;

  const cropGeometry = activeCrop
    ? (() => {
        const stage = Math.min(stageWidth || 720, 860);
        const unscaledWidth = Math.max(0.1, activeCrop.rect.w) * natural.width;
        const factor = Math.min(3.2, stage / unscaledWidth);
        return {
          factor,
          width: Math.round(activeCrop.rect.w * natural.width * factor),
          height: Math.round(activeCrop.rect.h * natural.height * factor),
          offsetX: Math.round(activeCrop.rect.x * natural.width * factor),
          offsetY: Math.round(activeCrop.rect.y * natural.height * factor),
        };
      })()
    : null;

  /* ---------------- render ---------------- */

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/reader" className="inline-flex min-h-7 items-center gap-1 text-xs font-medium text-muted hover:text-ink">
            <ArrowLeft size={12} aria-hidden="true" />
            All papers
          </Link>
          <div className="mt-1 flex items-end gap-2">
            <h1 className="truncate text-lg font-semibold tracking-tight" title={fileName}>
              {fileName}
            </h1>
            <span className="tnum shrink-0 pb-0.5 text-2xs text-faint">
              {pageCount ? `${pageCount} pages` : "reading…"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((open) => !open)}
            aria-expanded={searchOpen}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-surface px-3 text-xs font-medium text-body hover:border-line-strong hover:text-ink"
          >
            <Search size={13} aria-hidden="true" />
            Search
            <kbd className="ml-1 hidden rounded border border-line px-1 font-mono text-2xs text-faint sm:inline">/</kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              setCropMode((mode) => !mode);
              setPendingCrop(null);
              setActiveCropId(null);
            }}
            aria-pressed={cropMode}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 text-xs font-medium transition-colors ${
              cropMode
                ? "border-accent bg-accent text-white"
                : "border-line bg-surface text-body hover:border-line-strong hover:text-ink"
            }`}
          >
            <CropIcon size={13} aria-hidden="true" />
            Crop
          </button>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_368px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          {/* toolbar */}
          <div className="sticky top-14 z-20 flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface/95 px-2 py-1.5 shadow-[var(--shadow-1)] backdrop-blur">
            {activeCrop ? (
              <>
                <span className="inline-flex min-h-8 max-w-[42%] items-center gap-1.5 rounded-full border border-accent-line bg-accent-soft px-2.5 text-2xs font-semibold text-accent">
                  <CropIcon size={11} aria-hidden="true" />
                  <span className="truncate">{activeCrop.name}</span>
                </span>
                <span className="tnum text-2xs text-muted">p{activeCrop.page}</span>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingCrop(true);
                    setCropNameDraft(activeCrop.name);
                  }}
                  className="min-h-8 rounded-[var(--radius-sm)] px-2 text-2xs font-medium text-muted hover:bg-sunken hover:text-ink"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => void exportCrop(activeCrop)}
                  className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-2xs font-medium text-muted hover:bg-sunken hover:text-ink"
                >
                  <Download size={11} aria-hidden="true" />
                  Save as PDF
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCropId(null)}
                  className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-sm)] bg-ink px-2.5 text-2xs font-medium text-white"
                >
                  <X size={11} aria-hidden="true" />
                  Whole page
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => goTo(page - 1)}
                    disabled={page <= 1}
                    aria-label="Previous page"
                    className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-sunken hover:text-ink disabled:opacity-35"
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                  </button>
                  <form
                    className="flex items-center gap-1"
                    onSubmit={(event) => {
                      event.preventDefault();
                      goTo(Number(pageInput.current?.value ?? page));
                    }}
                  >
                    <label className="sr-only" htmlFor="page-number">
                      Page
                    </label>
                    <input
                      id="page-number"
                      ref={pageInput}
                      key={page}
                      defaultValue={page}
                      inputMode="numeric"
                      className="tnum h-9 w-11 rounded-[var(--radius-sm)] border border-line bg-surface text-center text-xs focus:border-accent focus:outline-none"
                    />
                  </form>
                  <span className="tnum px-1 text-2xs text-muted">/ {pageCount || "—"}</span>
                  <button
                    type="button"
                    onClick={() => goTo(page + 1)}
                    disabled={pageCount > 0 && page >= pageCount}
                    aria-label="Next page"
                    className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-sunken hover:text-ink disabled:opacity-35"
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>

                <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setZoom(Number(Math.max(0.45, scale - 0.15).toFixed(2)))}
                    aria-label="Zoom out"
                    className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-sunken hover:text-ink"
                  >
                    <Minus size={14} aria-hidden="true" />
                  </button>
                  <span className="tnum w-10 text-center text-2xs text-muted">{Math.round(scale * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setZoom(Number(Math.min(3, scale + 0.15).toFixed(2)))}
                    aria-label="Zoom in"
                    className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-sunken hover:text-ink"
                  >
                    <Plus size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom("fit")}
                    className="inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-2xs font-medium text-muted hover:bg-sunken hover:text-ink"
                  >
                    <Maximize2 size={12} aria-hidden="true" />
                    Fit
                  </button>
                </div>

                <span className="ml-auto text-2xs text-faint">
                  {cropMode ? "Drag a region on the page" : "Select text to mark it"}
                </span>
              </>
            )}
          </div>

          {notice ? (
            <p role="status" className="rounded-[var(--radius-sm)] border border-line bg-accent-soft px-3 py-2 text-xs text-accent">
              {notice}
            </p>
          ) : null}

          {searchOpen ? (
            <section aria-label="Search this document" className="card p-3">
              <div className="flex items-center gap-2">
                <Search size={14} aria-hidden="true" className="text-muted" />
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => void runSearch(event.target.value)}
                  placeholder="Find a word or phrase in this PDF"
                  className="min-h-9 flex-1 rounded-[var(--radius-sm)] border border-line bg-surface-2 px-2.5 text-xs text-ink placeholder:text-faint focus:border-accent focus:bg-surface focus:outline-none"
                />
                {indexing ? <Loader2 size={13} className="animate-spin text-muted" aria-hidden="true" /> : null}
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setQuery("");
                  }}
                  aria-label="Close search"
                  className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-sunken hover:text-ink"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              {query.trim() ? (
                <ul className="scroll-thin mt-2 max-h-56 divide-y divide-line overflow-y-auto rounded-[var(--radius-sm)] border border-line">
                  {results.length === 0 ? (
                    <li className="px-2.5 py-2 text-xs text-muted">
                      {indexing ? "Reading all pages…" : `No page contains “${query.trim()}”.`}
                    </li>
                  ) : (
                    results.slice(0, 40).map((hit) => (
                      <li key={hit.page}>
                        <button
                          type="button"
                          onClick={() => {
                            goTo(hit.page);
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-start gap-2 px-2.5 py-1.5 text-left hover:bg-accent-soft/50"
                        >
                          <span className="tnum mt-0.5 w-9 shrink-0 text-2xs font-medium text-accent">p{hit.page}</span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-2xs leading-relaxed text-body">{hit.snippet}</span>
                            <span className="tnum text-2xs text-faint">{hit.count} match{hit.count === 1 ? "" : "es"}</span>
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              ) : (
                <p className="mt-2 text-2xs text-faint">
                  The first search reads every page once ({pageCount || "…"} pages), then stays instant.
                </p>
              )}
            </section>
          ) : null}

          {/* selection bar */}
          {!activeCrop && selection ? (
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-accent-line bg-accent-soft px-3 py-2">
              <p className="min-w-0 flex-1 truncate text-2xs italic text-body">“{selection.text}”</p>
              <span className="tnum text-2xs text-muted">{selection.text.length} chars</span>
              <button
                type="button"
                onClick={() => void createMark("highlight", "", selection)}
                className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-sm)] bg-accent px-2.5 text-2xs font-medium text-white hover:bg-accent-hover"
              >
                <Highlighter size={11} aria-hidden="true" />
                Highlight
              </button>
              <button
                type="button"
                onClick={() => {
                  setNoteFor(selection);
                  setNoteText("");
                }}
                className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-accent-line bg-surface px-2.5 text-2xs font-medium text-ink hover:border-accent"
              >
                <StickyNote size={11} aria-hidden="true" />
                Note
              </button>
              <button
                type="button"
                onClick={() => setTab("ask")}
                className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-accent-line bg-surface px-2.5 text-2xs font-medium text-ink hover:border-accent"
              >
                <MessageSquare size={11} aria-hidden="true" />
                Ask AI
              </button>
              <button
                type="button"
                onClick={() => setSelection(null)}
                aria-label="Clear selection"
                className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] text-muted hover:bg-surface hover:text-ink"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* stage */}
          <div
            ref={stageArea}
            className="relative min-h-[420px] overflow-auto rounded-[var(--radius-md)] border border-line bg-sunken p-4 hairline-grid"
          >
            {loadError ? (
              <div className="mx-auto max-w-[46ch] rounded-[var(--radius-md)] border border-line bg-surface p-5 text-center">
                <p className="text-sm font-medium">This PDF could not be opened</p>
                <p className="mt-1 break-words text-xs text-muted">{loadError}</p>
                <Link href="/reader" className="mt-3 inline-flex min-h-9 items-center text-xs font-medium text-accent hover:underline">
                  Choose another paper
                </Link>
              </div>
            ) : !doc ? (
              <div className="mx-auto flex w-[min(100%,560px)] flex-col items-center gap-2 py-16 text-muted">
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                <p className="text-xs">Opening the PDF…</p>
              </div>
            ) : activeCrop && cropGeometry ? (
              <div className="flex flex-col items-center gap-2">
                <div
                  ref={cropViewport}
                  className="crop-frame scroll-thin max-w-full"
                  style={{ width: cropGeometry.width, height: cropGeometry.height }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: -cropGeometry.offsetX,
                      top: -cropGeometry.offsetY,
                    }}
                  >
                    <PdfPage
                      pdf={doc}
                      pageNumber={activeCrop.page}
                      scale={Number(cropGeometry.factor.toFixed(3))}
                      annotations={marks}
                      activeCropId={activeCrop.id}
                      onSelection={setSelection}
                    />
                  </div>
                </div>
                <p className="text-2xs text-muted">
                  Watching <span className="font-medium text-ink">{activeCrop.name}</span> · page {activeCrop.page} ·{" "}
                  {selectionText ? `${selectionText.length.toLocaleString()} chars inside` : "no selectable text inside"}
                </p>
              </div>
            ) : (
              <PdfPage
                pdf={doc}
                pageNumber={page}
                scale={scale}
                annotations={marks}
                cropMode={cropMode}
                onSelection={setSelection}
                onCropRect={(rect) => {
                  setPendingCrop(rect);
                  setCropName(`Page ${page} region`);
                }}
              />
            )}
          </div>
        </div>

        {/* rail */}
        <aside className="flex min-w-0 flex-col rounded-[var(--radius-md)] border border-line bg-surface-2 lg:sticky lg:top-16 lg:h-[calc(100dvh-5.5rem)]">
          <div role="tablist" aria-label="Reader panels" className="flex gap-1 border-b border-line p-1.5">
            {TABS.map((entry) => {
              const Icon = entry.icon;
              const active = tab === entry.id;
              return (
                <button
                  key={entry.id}
                  role="tab"
                  id={`reader-tab-${entry.id}`}
                  aria-selected={active}
                  aria-controls={`reader-panel-${entry.id}`}
                  onClick={() => setTab(entry.id)}
                  className="reader-rail-tab inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-transparent text-xs font-medium text-muted transition-colors hover:text-ink"
                >
                  <Icon size={13} aria-hidden="true" />
                  {entry.label}
                  {entry.id === "marks" ? (
                    <span className="tnum text-2xs text-faint">{marks.length + cropList.length}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`reader-panel-${tab}`}
            aria-labelledby={`reader-tab-${tab}`}
            className="flex min-h-[320px] flex-1 flex-col overflow-hidden"
          >
            {tab === "marks" ? (
              <MarksList
                annotations={visibleMarks}
                crops={cropList}
                page={page}
                activeCropId={activeCropId}
                onJump={(target) => goTo(target)}
                onOpenCrop={(crop) => {
                  goTo(crop.page);
                  setActiveCropId(crop.id);
                  setCropMode(false);
                }}
                onDeleteAnnotation={(id) => void deleteMark(id)}
                onUpdateAnnotation={(id, body) => void updateMark(id, body)}
                onRenameCrop={(id, name) => void renameCrop(id, name)}
                onDeleteCrop={(id) => void deleteCrop(id)}
                onDeleteCropExport={(crop) => void exportCrop(crop)}
              />
            ) : null}
            {tab === "ask" ? (
              <AiPanel
                key={activeCrop ? activeCrop.id : pdfPath}
                paperId={paperId}
                threadKey={activeCrop ? activeCrop.id : paperId}
                page={activeCrop ? activeCrop.page : page}
                pageCount={pageCount}
                providers={providers}
                messages={thread}
                selection={selectionForAi}
                cropName={activeCrop?.name ?? null}
                onMessages={setThread}
              />
            ) : null}
            {tab === "details" ? (
              <DetailsPanel
                pdfPath={pdfPath}
                paperId={paperId}
                fileName={fileName}
                size={fileSize}
                meta={meta}
                initialExports={exports}
              />
            ) : null}
          </div>
        </aside>
      </div>

      {/* note composer */}
      {noteFor ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-3 sm:items-center">
          <div role="dialog" aria-modal="true" aria-labelledby="note-heading" className="w-full max-w-[520px] rounded-[var(--radius-md)] border border-line bg-surface p-4 shadow-[var(--shadow-2)]">
            <h2 id="note-heading" className="text-sm font-semibold">
              Note on page {noteFor.page}
            </h2>
            <blockquote className="mt-1.5 line-clamp-3 border-l-2 border-accent-line pl-2 text-2xs italic text-muted">
              {noteFor.text}
            </blockquote>
            <textarea
              autoFocus
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              rows={4}
              placeholder="Why does this matter? What does it contradict?"
              className="mt-2.5 w-full resize-none rounded-[var(--radius-sm)] border border-line bg-surface-2 px-2.5 py-2 text-xs leading-relaxed text-ink placeholder:text-faint focus:border-accent focus:bg-surface focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteFor(null)}
                className="min-h-9 rounded-[var(--radius-sm)] border border-line px-3 text-xs font-medium text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !noteText.trim()}
                onClick={() => void createMark("note", noteText, noteFor)}
                className="min-h-9 rounded-[var(--radius-sm)] bg-accent px-3 text-xs font-medium text-white hover:bg-accent-hover disabled:bg-line-strong"
              >
                Save note
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* crop naming */}
      {pendingCrop ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-3 sm:items-center">
          <div role="dialog" aria-modal="true" aria-labelledby="crop-heading" className="w-full max-w-[460px] rounded-[var(--radius-md)] border border-line bg-surface p-4 shadow-[var(--shadow-2)]">
            <h2 id="crop-heading" className="text-sm font-semibold">
              Keep this region
            </h2>
            <p className="mt-0.5 text-2xs text-muted">
              {Math.round(pendingCrop.w * 100)}% × {Math.round(pendingCrop.h * 100)}% of page {page}. The name shows as a
              badge while you read it.
            </p>
            <input
              autoFocus
              value={cropName}
              onChange={(event) => setCropName(event.target.value)}
              className="mt-2.5 min-h-10 w-full rounded-[var(--radius-sm)] border border-line bg-surface-2 px-2.5 text-sm focus:border-accent focus:bg-surface focus:outline-none"
              aria-label="Crop name"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingCrop(null);
                  setCropMode(false);
                }}
                className="min-h-9 rounded-[var(--radius-sm)] border border-line px-3 text-xs font-medium text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void createCrop()}
                className="min-h-9 rounded-[var(--radius-sm)] bg-accent px-3 text-xs font-medium text-white hover:bg-accent-hover disabled:bg-line-strong"
              >
                Save crop
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* crop rename */}
      {renamingCrop && activeCrop ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-3 sm:items-center">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-heading"
            className="w-full max-w-[420px] rounded-[var(--radius-md)] border border-line bg-surface p-4 shadow-[var(--shadow-2)]"
            onSubmit={(event) => {
              event.preventDefault();
              void renameCrop(activeCrop.id, cropNameDraft);
            }}
          >
            <h2 id="rename-heading" className="text-sm font-semibold">
              Crop name
            </h2>
            <input
              autoFocus
              value={cropNameDraft}
              onChange={(event) => setCropNameDraft(event.target.value)}
              className="mt-2.5 min-h-10 w-full rounded-[var(--radius-sm)] border border-line bg-surface-2 px-2.5 text-sm focus:border-accent focus:bg-surface focus:outline-none"
              aria-label="Crop name"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingCrop(false)}
                className="min-h-9 rounded-[var(--radius-sm)] border border-line px-3 text-xs font-medium text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button type="submit" className="min-h-9 rounded-[var(--radius-sm)] bg-ink px-3 text-xs font-medium text-white">
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
