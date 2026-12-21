import "server-only";
import { config } from "./config";
import { HttpError } from "./http";
import { isSafeBaseUrl, normalizeBaseUrl, parseCompletion, upstreamErrorMessage } from "./assistant";

/**
 * Thin client for any OpenAI-compatible `/chat/completions` endpoint
 * (OpenAI, Groq, OpenRouter, a self-hosted FreeLLMAPI router, ...).
 * Configured with AI_BASE_URL, AI_API_KEY and optionally AI_MODEL. The key never leaves the server.
 */

const DEFAULT_MODEL = "auto";
const TIMEOUT_MS = 55_000;

export function aiConfigured(): boolean {
  const { AI_BASE_URL, AI_API_KEY } = config();
  return Boolean(AI_BASE_URL && AI_API_KEY);
}

export function aiModelName(): string {
  return config().AI_MODEL ?? DEFAULT_MODEL;
}

export interface UpstreamMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function complete(messages: UpstreamMessage[]): Promise<string> {
  const cfg = config();
  if (!cfg.AI_BASE_URL || !cfg.AI_API_KEY) {
    throw new HttpError(503, "The AI assistant is not set up yet", "ai_not_configured");
  }

  const base = normalizeBaseUrl(cfg.AI_BASE_URL);
  if (!isSafeBaseUrl(base, process.env.NODE_ENV === "production")) {
    throw new HttpError(503, "AI_BASE_URL must use https in production", "ai_not_configured");
  }

  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: aiModelName(),
        messages,
        temperature: 0.3,
        max_tokens: 1200,
        stream: false,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new HttpError(504, timedOut ? "The AI provider took too long to answer" : "Could not reach the AI provider", "ai_unreachable");
  }

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new HttpError(502, upstreamErrorMessage(res.status, json), "ai_upstream_error");

  const reply = parseCompletion(json);
  if (!reply) throw new HttpError(502, "The AI provider returned an empty answer", "ai_empty");
  return reply;
}
