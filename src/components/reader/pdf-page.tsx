"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Annotation, Rect } from "@/types/reader";

export type SelectionInfo = { page: number; text: string; rects: Rect[] };

type Props = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  annotations: Annotation[];
  cropMode?: boolean;
  activeCropId?: string | null;
  onSelection: (selection: SelectionInfo | null) => void;
  onCropRect?: (rect: Rect) => void;
};

const MIN_CROP = 0.025;

function normalizeRects(range: Range, stage: DOMRect): Rect[] {
  return Array.from(range.getClientRects())
    .filter((rect) => rect.width > 1 && rect.height > 1)
    .map((rect) => {
      const left = Math.max(rect.left, stage.left);
      const top = Math.max(rect.top, stage.top);
      const right = Math.min(rect.right, stage.right);
      const bottom = Math.min(rect.bottom, stage.bottom);
      if (right <= left || bottom <= top) return null;
      return {
        x: (left - stage.left) / stage.width,
        y: (top - stage.top) / stage.height,
        w: (right - left) / stage.width,
        h: (bottom - top) / stage.height,
      };
    })
    .filter((rect): rect is Rect => Boolean(rect));
}

export function PdfPage({
  pdf,
  pageNumber,
  scale,
  annotations,
  cropMode = false,
  activeCropId = null,
  onSelection,
  onCropRect,
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [drag, setDrag] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;
    let textLayer: { cancel?: () => void } | null = null;

    async function render() {
      setStatus("loading");
      setError("");
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const textContainer = textRef.current;
        if (!canvas || !textContainer) return;

        const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        setSize({ width: Math.floor(viewport.width), height: Math.floor(viewport.height) });

        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is unavailable in this browser");
        context.clearRect(0, 0, canvas.width, canvas.height);
        renderTask = page.render({
          canvasContext: context,
          canvas,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        });
        await (renderTask as unknown as { promise: Promise<void> }).promise;
        if (cancelled) return;

        // Selection is only useful when the page carries real text; pdf.js
        // still renders a layer for scanned pages, so this stays harmless.
        textContainer.replaceChildren();
        textContainer.style.width = `${Math.floor(viewport.width)}px`;
        textContainer.style.height = `${Math.floor(viewport.height)}px`;
        textContainer.style.setProperty("--total-scale-factor", String(scale));
        textContainer.style.setProperty("--scale-factor", String(scale));
        const { TextLayer } = await import("pdfjs-dist");
        const content = await page.getTextContent();
        const layer = new TextLayer({ textContentSource: content, container: textContainer, viewport });
        textLayer = layer;
        await layer.render();
        if (!cancelled) setStatus("ready");
      } catch (issue) {
        if (cancelled) return;
        const message = issue instanceof Error ? issue.message : "This page could not be rendered";
        if (message.includes("cancelled")) return;
        setError(message);
        setStatus("error");
      }
    }

    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel?.();
    };
  }, [pdf, pageNumber, scale]);

  const handleMouseUp = useCallback(() => {
    if (cropMode) return;
    const stage = stageRef.current;
    const selection = window.getSelection();
    if (!stage || !selection || selection.isCollapsed) {
      onSelection(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!stage.contains(range.commonAncestorContainer)) {
      onSelection(null);
      return;
    }
    const rects = normalizeRects(range, stage.getBoundingClientRect());
    const text = selection.toString().replace(/\s+/g, " ").trim();
    onSelection(text && rects.length > 0 ? { page: pageNumber, text, rects } : null);
  }, [cropMode, onSelection, pageNumber]);

  const pointFromEvent = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    dragStart.current = null;
    const current = drag;
    setDrag(null);
    if (!start || !current || !onCropRect) return;
    if (current.w < MIN_CROP || current.h < MIN_CROP) return;
    onCropRect(current);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const pageMarks = annotations.filter((annotation) => annotation.page === pageNumber);
  const cropMarks = pageMarks.filter((annotation) => !annotation.cropId || annotation.cropId === activeCropId);

  return (
    <div className="relative">
      <div
        ref={stageRef}
        className="pdf-stage select-text"
        style={{ width: size.width || undefined, height: size.height || undefined }}
        onMouseUp={handleMouseUp}
      >
        {status === "loading" ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse rounded-[2px] bg-surface-sunken"
            style={{ width: size.width || 520, height: size.height || 700 }}
          />
        ) : null}
        <canvas ref={canvasRef} aria-label={`Page ${pageNumber}`} role="img" />
        <div ref={textRef} className="textLayer" aria-hidden="true" />

        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ zIndex: 1 }}>
          {cropMarks.flatMap((annotation) =>
            annotation.rects.map((rect, index) => (
              <span
                key={`${annotation.id}-${index}`}
                className="mark-highlight"
                data-kind={annotation.kind}
                style={{
                  left: `${rect.x * 100}%`,
                  top: `${rect.y * 100}%`,
                  width: `${rect.w * 100}%`,
                  height: `${rect.h * 100}%`,
                }}
              />
            )),
          )}
        </div>

        {cropMode ? (
          <div
            className="crop-drag"
            role="presentation"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              const point = pointFromEvent(event);
              dragStart.current = point;
              setDrag({ x: point.x, y: point.y, w: 0, h: 0 });
            }}
            onPointerMove={(event) => {
              const start = dragStart.current;
              if (!start) return;
              const point = pointFromEvent(event);
              setDrag({
                x: Math.min(start.x, point.x),
                y: Math.min(start.y, point.y),
                w: Math.abs(point.x - start.x),
                h: Math.abs(point.y - start.y),
              });
            }}
            onPointerUp={finishDrag}
            onPointerCancel={() => {
              dragStart.current = null;
              setDrag(null);
            }}
          >
            <div className="absolute inset-0 border border-dashed border-accent/40" />
            {drag ? (
              <div
                className="crop-selection"
                style={{
                  left: `${drag.x * 100}%`,
                  top: `${drag.y * 100}%`,
                  width: `${drag.w * 100}%`,
                  height: `${drag.h * 100}%`,
                }}
              />
            ) : null}
          </div>
        ) : null}

        {status === "error" ? (
          <div
            className="absolute inset-0 grid place-items-center p-6 text-center"
            style={{ width: size.width || 520, height: size.height || 700 }}
          >
            <p className="max-w-[36ch] text-sm text-body">
              {error || "This page could not be rendered."}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
