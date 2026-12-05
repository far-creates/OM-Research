import { getDb } from "./db";

/**
 * One thin server-side adapter for the user's own provider keys. The browser
 * never sees a key: every call goes through /api/ai. When no key is present the
 * UI gets a plain "not connected" answer instead of a broken request.
 */

export type ProviderId = "gemini" | "openai" | "anthropic";

export type ProviderInfo = { id: ProviderId; name: string; model: string; envKey: string; configured: boolean };

type ProviderRow = { id: string; name: string; model: string; env_key: string };

export function listProviders(): ProviderInfo[] {
  const rows = getDb().prepare("SELECT id, name, model, env_key FROM providers").all() as ProviderRow[];
  return rows.map((row) => ({
    id: row.id as ProviderId,
    name: row.name,
    model: row.model,
    envKey: row.env_key,
    configured: Boolean(process.env[row.env_key]),
  }));
}

/** Model names can be overridden per provider without touching the database. */
function modelFor(row: ProviderRow) {
  const override = process.env[`${row.env_key.replace(/_API_KEY$/, "")}_MODEL`];
  return override?.trim() || row.model;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type AskResult =
  | { ok: true; answer: string; provider: ProviderId; model: string }
  | { ok: false; error: string; status: number };

const MAX_TOKENS = 1200;
const TIMEOUT_MS = 60_000;

export async function askModel(input: {
  system: string;
  question: string;
  history?: ChatTurn[];
  preferred?: string;
}): Promise<AskResult> {
  const rows = getDb().prepare("SELECT id, name, model, env_key FROM providers").all() as ProviderRow[];
  const available = rows.filter((row) => Boolean(process.env[row.env_key]));
  if (available.length === 0) {
    return {
      ok: false,
      status: 400,
      error:
        "No AI key on this machine. Add GEMINI_API_KEY, OPENAI_API_KEY or ANTHROPIC_API_KEY to the environment (see .env.example) and restart the app.",
    };
  }
  const row = available.find((candidate) => candidate.id === input.preferred) ?? available[0];
  const apiKey = process.env[row.env_key] as string;
  const model = modelFor(row);
  const history = (input.history ?? []).slice(-8);

  try {
    const answer = await callProvider(row.id as ProviderId, model, apiKey, input.system, history, input.question);
    return { ok: true, answer, provider: row.id as ProviderId, model };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The provider call failed";
    return { ok: false, status: 502, error: `${row.name}: ${message}` };
  }
}

async function callProvider(
  provider: ProviderId,
  model: string,
  apiKey: string,
  system: string,
  history: ChatTurn[],
  question: string,
): Promise<string> {
  if (provider === "gemini") {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [
            ...history.map((turn) => ({
              role: turn.role === "assistant" ? "model" : "user",
              parts: [{ text: turn.content }],
            })),
            { role: "user", parts: [{ text: question }] },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: MAX_TOKENS },
        }),
      },
    );
    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    };
    if (!response.ok) throw new Error(data.error?.message ?? `HTTP ${response.status}`);
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    if (!text.trim()) throw new Error("The model returned an empty answer");
    return text.trim();
  }

  if (provider === "openai") {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_completion_tokens: MAX_TOKENS,
        messages: [{ role: "system", content: system }, ...history, { role: "user", content: question }],
      }),
    });
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      error?: { message?: string };
    };
    if (!response.ok) throw new Error(data.error?.message ?? `HTTP ${response.status}`);
    const text = data.choices?.[0]?.message?.content ?? "";
    if (!text.trim()) throw new Error("The model returned an empty answer");
    return text.trim();
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model,
      max_tokens: MAX_TOKENS,
      temperature: 0.2,
      system,
      messages: [...history, { role: "user", content: question }],
    }),
  });
  const data = (await response.json()) as {
    content?: { type: string; text?: string }[];
    error?: { message?: string };
  };
  if (!response.ok) throw new Error(data.error?.message ?? `HTTP ${response.status}`);
  const text = data.content?.filter((part) => part.type === "text").map((part) => part.text ?? "").join("") ?? "";
  if (!text.trim()) throw new Error("The model returned an empty answer");
  return text.trim();
}

/** Prompt builder shared by every scope: always names the evidence it was given. */
export function buildSystemPrompt() {
  return [
    "You are a research reading assistant inside a local PDF reader.",
    "Answer only from the supplied document text and the reader's question.",
    "Quote short passages with page numbers when they support a claim.",
    "If the supplied pages do not contain the answer, say so plainly instead of guessing.",
    "Be concise: at most six short paragraphs, no preamble.",
  ].join(" ");
}
