/** Types shared by the reader's server routes and its client components. */
export type Rect = { x: number; y: number; w: number; h: number };

export type AnnotationKind = "highlight" | "note" | "underline";

export type Annotation = {
  id: string;
  pdfPath: string;
  page: number;
  cropId: string | null;
  kind: AnnotationKind;
  color: string;
  quote: string;
  body: string;
  rects: Rect[];
  createdAt: string;
};

export type Crop = {
  id: string;
  pdfPath: string;
  page: number;
  name: string;
  rect: Rect;
  createdAt: string;
  noteCount: number;
};

export type AiMessage = {
  id: string;
  threadKey: string;
  role: "user" | "assistant";
  content: string;
  scope: string;
  pages: string;
  provider: string;
  createdAt: string;
};

export type ReaderState = {
  pdfPath: string;
  page: number;
  pageCount: number | null;
  title: string | null;
  openedAt: string;
};

export type LibraryPaper = {
  paperId: string;
  path: string;
  name: string;
  size: number;
  modified: string;
  stationId: string;
  stationName: string;
  page: number | null;
  pageCount: number | null;
  openedAt: string | null;
};

export type ProviderInfo = { id: string; name: string; model: string; envKey: string; configured: boolean };

export type PdfMeta = {
  pageCount: number;
  title: string | null;
  metadata: Record<string, string>;
  sizes: { page: number; width: number; height: number }[];
};
