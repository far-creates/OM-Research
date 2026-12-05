"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import type { AiMessage, ProviderInfo } from "@/types/reader";

type Selection = { page: number; text: string; rects: unknown[] } | null;

type Props = {
  paperId: string;
  threadKey: string;
  page: number;
  pageCount: number;
  providers: ProviderInfo[];
  messages: AiMessage[];
  selection: Selection;
  cropName?: string | null;
  onMessages: (messages: AiMessage[]) => void;
};

const scopes = [
  { id: "pages", label: "Page range" },
  { id: "selection", label: "Selection" },
  { id: "crop", label: "Crop" },
] as const;

export function AiPanel({ paperId, threadKey, page, pageCount, providers, messages, selection, cropName, onMessages }: Props) {
  const configured = providers.filter((provider) => provider.configured);
  const [provider, setProvider] = useState(configured[0]?.id ?? "");
  const [scope, setScope] = useState<(typeof scopes)[number]["id"]>(cropName ? "crop" : "pages");
  const [range, setRange] = useState("");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [meta, setMeta] = useState<{ provider: string; pages: string; chars: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    if (!configured.length) {
      setError("No provider key detected. Add GEMINI_API_KEY, OPENAI_API_KEY or ANTHROPIC_API_KEY and restart the app.");
      return;
    }
    setBusy(true);
    setError("");
    setQuestion("");

    try {
      const response = await fetch("/api/reader/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          paperId,
          page,
          threadKey,
          scope,
          pages: range,
          selection: selection?.text ?? "",
          cropName: cropName ?? undefined,
          provider,
          question: text,
        }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        error?: string;
        message?: AiMessage;
        provider?: string;
        model?: string;
        pagesUsed?: string;
        chars?: number;
      };
      if (!data.ok || !data.message) {
        setError(data.error ?? "The model call failed");
        // The question is already stored server-side; reload the thread so the
        // reader sees what was asked even when the provider refused.
        void refresh();
        return;
      }
      await refresh();
      setMeta({
        provider: `${data.provider}${data.model ? ` · ${data.model}` : ""}`,
        pages: data.pagesUsed ?? range,
        chars: data.chars ?? 0,
      });
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "The request could not be sent");
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    try {
      const response = await fetch("/api/reader/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paperId, page: "history", threadKey }),
      });
      const data = (await response.json()) as { ok: boolean; history?: AiMessage[] };
      if (data.ok && data.history) onMessages(data.history);
    } catch {
      // keep the visible thread; the next send reloads it again
    }
  };

  const activeScopeNote =
    scope === "selection"
      ? selection
        ? `${selection.text.length.toLocaleString()} characters selected on page ${selection.page}`
        : "Select text on the page first"
      : scope === "crop"
        ? cropName
          ? `Only the words inside “${cropName}” are sent`
          : "Open a crop to ask about it"
        : "Only these pages are extracted and sent";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 border-b border-line px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="eyebrow">Ask this document</span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium ${
              configured.length ? "bg-positive-soft text-positive" : "bg-warn-soft text-warn"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            {configured.length ? `${configured[0].name} connected` : "No key"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-2xs text-muted">
            Send
            <select
              value={scope}
              onChange={(event) => setScope(event.target.value as typeof scope)}
              className="min-h-9 rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
            >
              {scopes.map((option) => (
                <option key={option.id} value={option.id} disabled={option.id === "selection" && !selection}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-2xs text-muted">
            {scope === "pages" ? "Pages" : "Provider"}
            {scope === "pages" ? (
              <input
                value={range}
                onChange={(event) => setRange(event.target.value)}
                placeholder={pageCount > page ? `${page}-${Math.min(pageCount, page + 2)}` : `${page}`}
                inputMode="numeric"
                className="tnum min-h-9 rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
              />
            ) : (
              <select
                value={provider}
                onChange={(event) => setProvider(event.target.value)}
                className="min-h-9 rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
              >
                {configured.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            )}
          </label>
        </div>
        <p className="text-2xs text-faint">{activeScopeNote}</p>
      </div>

      <div ref={listRef} className="scroll-thin min-h-[180px] flex-1 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <div className="rounded-[var(--radius-sm)] border border-dashed border-line-strong bg-surface-2 p-3">
            <Sparkles size={15} aria-hidden="true" className="text-accent" />
            <p className="mt-1.5 text-xs font-medium">Answers come from the pages you send</p>
            <p className="mt-1 text-2xs leading-relaxed text-muted">
              Keep the range small for sharp answers. A question about a method on pages 41–43 costs a
              fraction of the whole paper.
            </p>
          </div>
        ) : (
          <ol className="flex flex-col gap-3">
            {messages.map((message) => (
              <li key={message.id} className={message.role === "user" ? "flex justify-end" : ""}>
                <div
                  className={
                    message.role === "user"
                      ? "max-w-[92%] rounded-[var(--radius-md)] rounded-br-[3px] bg-accent px-3 py-2 text-xs leading-relaxed text-white"
                      : "max-w-[95%] rounded-[var(--radius-md)] rounded-bl-[3px] border border-line bg-surface-2 px-3 py-2"
                  }
                >
                  <p className={`whitespace-pre-wrap ${message.role === "user" ? "" : "text-xs leading-relaxed text-body"}`}>
                    {message.content}
                  </p>
                  {message.role === "assistant" ? (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-1.5 text-2xs text-faint">
                      <span className="font-medium text-muted">{message.pages ? `pages ${message.pages}` : "context"}</span>
                      {message.provider ? <span>· {message.provider}</span> : null}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
            {busy ? (
              <li className="flex items-center gap-2 text-2xs text-muted">
                <Loader2 size={13} aria-hidden="true" className="animate-spin" />
                Reading the pages you sent…
              </li>
            ) : null}
          </ol>
        )}
      </div>

      <form onSubmit={send} className="border-t border-line p-3">
        {error ? (
          <p role="alert" className="mb-2 rounded-[var(--radius-sm)] border border-line bg-warn-soft px-2 py-1.5 text-2xs leading-relaxed text-warn">
            {error}
          </p>
        ) : null}
        {meta ? (
          <p className="mb-2 tnum text-2xs text-faint">
            Last answer: {meta.provider} · pages {meta.pages} · {meta.chars.toLocaleString()} chars sent
          </p>
        ) : null}
        <label className="sr-only" htmlFor="ai-question">
          Question
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="ai-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send(event as unknown as React.FormEvent);
              }
            }}
            rows={2}
            placeholder="What does this passage claim, and on what evidence?"
            className="min-h-11 flex-1 resize-none rounded-[var(--radius-sm)] border border-line bg-surface px-2.5 py-2 text-xs leading-relaxed text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !question.trim()}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-accent text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-line-strong"
            aria-label="Send question"
          >
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
          </button>
        </div>
      </form>
    </div>
  );
}
