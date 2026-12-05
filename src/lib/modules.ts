export type ModuleDefinition = {
  slug: string;
  name: string;
  summary: string;
  status: "preview" | "in-build";
  next: string[];
};

export const modules: ModuleDefinition[] = [
  {
    slug: "stations",
    name: "Stations",
    summary:
      "Stations are named views over folders of PDFs. The folder is remembered by identity, so a renamed or moved folder is re-linked instead of lost.",
    status: "preview",
    next: [
      "Reading progress per PDF in the station",
      "Tags and last-opened sorting across stations",
      "Watching a folder so new PDFs appear without a reload",
    ],
  },
  {
    slug: "reader",
    name: "Reader",
    summary:
      "A single-paper reading surface: page text from Python, region crops, selection splitting and merge, inline memos, and AI chat scoped to the whole document or one crop.",
    status: "in-build",
    next: [
      "PDF.js page rendering bound to the Python text extractor",
      "Crop, split and merge selections stored as rows",
      "Ask-this-paper chat with citation back to the crop",
    ],
  },
  {
    slug: "canvas",
    name: "Canvas",
    summary:
      "An infinite canvas of memo circles inspired by the grasshopper Rhino plugin. Each memo carries an emoji and a name, opens on click, and can be grouped, connected or scribbled on.",
    status: "in-build",
    next: ["Memo nodes with emoji labels", "Right-click group, connect and remove", "Scribble layer above the memo graph"],
  },
  {
    slug: "matrix",
    name: "Matrix",
    summary:
      "Columns of resources crossed with rows of papers. Fill a cell by hand or run one API pass for a whole column, with every change recorded as manual or model-written.",
    status: "in-build",
    next: ["Column and resource definitions", "Batched provider pass with per-cell provenance", "Change history per cell"],
  },
  {
    slug: "organize",
    name: "Organize",
    summary:
      "One query surface over papers, facts, memos, crops and notes. Filter by station, metadata, matrix column or memo tag, then export the result.",
    status: "in-build",
    next: ["Cross-table filter builder", "Saved views", "CSV and Markdown export"],
  },
  {
    slug: "pomodoro",
    name: "Pomodoro",
    summary:
      "Focus sessions logged against a station or a single resource, with a GitHub-style heatmap of the last four weeks.",
    status: "in-build",
    next: ["Persisting sessions from the dashboard timer", "Station and resource attribution", "Four-week heatmap view"],
  },
  {
    slug: "settings",
    name: "Provider keys",
    summary:
      "Provider keys are read from environment variables on this machine — they are never sent to a server you do not run and never committed with the library.",
    status: "preview",
    next: [
      "Add GEMINI_API_KEY, OPENAI_API_KEY or ANTHROPIC_API_KEY to .env.local",
      "Restart the app so the server picks the key up",
      "Per-provider model selection lands with the Matrix surface",
    ],
  },
];

export function getModule(slug: string) {
  return modules.find((module) => module.slug === slug);
}
