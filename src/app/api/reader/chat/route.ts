import { NextResponse } from "next/server";
import { askModel, buildSystemPrompt, listProviders, type ChatTurn } from "@/lib/ai";
import { extractPdf } from "@/lib/pdf";
import { addMessage, listMessages, pdfPathFromBody } from "@/lib/reader";

export const runtime = "nodejs";

/** Budgets that keep one question cheap and inside a model context. */
const MAX_PAGES = 12;
const MAX_CHARS = 60_000;

type Body = {
  paperId?: unknown;
  threadKey?: unknown;
  scope?: unknown;
  pages?: unknown;
  page?: unknown;
  selection?: unknown;
  cropName?: unknown;
  provider?: unknown;
  question?: unknown;
};

export async function GET(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const threadKey = typeof body.threadKey === "string" ? body.threadKey : "";
  return NextResponse.json({
    ok: true,
    providers: listProviders(),
    history: threadKey ? listMessages(threadKey) : [],
  });
}

function normalizeRange(pages: unknown, pageCount: number | null, currentPage: number) {
  if (typeof pages !== "string" || !pages.trim()) {
    const first = Math.max(1, currentPage);
    return pageCount && pageCount > 0 ? `${first}-${Math.min(pageCount, first + 2)}` : `${first}`;
  }
  const value = pages.trim();
  if (/^\d{1,4}(-\d{1,4})?$/.test(value)) {
    const [start, end = start] = value.split("-").map(Number);
    const first = Math.max(1, Math.min(start, end));
    const last = Math.max(start, end);
    if (last - first + 1 > MAX_PAGES) return `${first}-${first + MAX_PAGES - 1}`;
    return first === last ? `${first}` : `${first}-${last}`;
  }
  return `${currentPage}`;
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }

  if (body.page === "history") {
    const historyKey = typeof body.threadKey === "string" ? body.threadKey : "";
    return NextResponse.json({ ok: true, history: historyKey ? listMessages(historyKey) : [] });
  }

  const path = pdfPathFromBody({ paperId: body.paperId, path: (body as { path?: unknown }).path }) ?? "";
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!path || !question) {
    return NextResponse.json({ ok: false, error: "`paperId` and `question` are required" }, { status: 400 });
  }

  const scope = body.scope === "selection" || body.scope === "crop" ? body.scope : "pages";
  const threadKey = typeof body.threadKey === "string" && body.threadKey ? body.threadKey : path;
  const currentPage = Number(body.page) || 1;

  const probe = await extractPdf(path, currentPage > 0 ? `${currentPage}` : undefined);
  if (!probe.result.ok) {
    return NextResponse.json({ ok: false, error: probe.result.error }, { status: probe.status });
  }
  const pageCount = probe.result.pageCount;

  const range = normalizeRange(body.pages, pageCount, currentPage);
  let selection = typeof body.selection === "string" ? body.selection.trim().slice(0, 20_000) : "";
  let context = "";
  let pagesUsed = range;
  let chars = 0;

  if (scope === "selection" || scope === "crop") {
    // Selection and crop answers are grounded in the reader's own words; the
    // page text is added only when the selection is very short.
    if (!selection) {
      return NextResponse.json(
        { ok: false, error: scope === "crop" ? "This crop has no readable text inside it" : "Select some text first" },
        { status: 400 },
      );
    }
    if (selection.length < 240) {
      const pageText = await extractPdf(path, range, { full: true });
      if (pageText.result.ok) {
        const extra = pageText.result.pages.map((page) => `[page ${page.page}] ${page.text ?? page.preview}`).join("\n\n");
        selection = `${selection}\n\nSurrounding page text:\n${extra}`;
      }
    }
    context = `Passage selected by the reader${body.cropName ? ` inside a crop named "${String(body.cropName)}"` : ""}:\n"""\n${selection}\n"""`;
    chars = selection.length;
  } else {
    const extracted = await extractPdf(path, range, { full: true });
    if (!extracted.result.ok) {
      return NextResponse.json({ ok: false, error: extracted.result.error }, { status: extracted.status });
    }
    const pages = extracted.result.pages;
    let budget = MAX_CHARS;
    const parts: string[] = [];
    for (const page of pages) {
      const text = page.text ?? page.preview;
      if (budget <= 0) break;
      const slice = text.slice(0, budget);
      budget -= slice.length;
      chars += slice.length;
      parts.push(`[page ${page.page}]\n${slice}`);
    }
    pagesUsed = pages.length ? `${pages[0].page}-${pages[pages.length - 1].page}` : range;
    context = `Document pages ${pagesUsed} of "${path.split("/").pop()}" follow.\n\n${parts.join("\n\n")}`;
  }

  const history: ChatTurn[] = listMessages(threadKey)
    .slice(-8)
    .map((message) => ({ role: message.role, content: message.content }));

  addMessage({
    threadKey,
    role: "user",
    content: question,
    scope,
    pages: range,
    provider: "",
  });

  const result = await askModel({
    system: buildSystemPrompt(),
    question: `${context}\n\nReader's question: ${question}`,
    history,
    preferred: typeof body.provider === "string" ? body.provider : undefined,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error, providers: listProviders() }, { status: result.status });
  }

  const message = addMessage({
    threadKey,
    role: "assistant",
    content: result.answer,
    scope,
    pages: pagesUsed,
    provider: `${result.provider}:${result.model}`,
  });

  return NextResponse.json({
    ok: true,
    message,
    provider: result.provider,
    model: result.model,
    pagesUsed,
    chars,
  });
}
