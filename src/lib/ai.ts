import "server-only";
import { config } from "./config";
import { HttpError } from "./http";
import { activeProviders, buildCandidates, type AiCandidate } from "./ai-providers";
import { parseCompletion } from "./assistant";

/**
 * Calls OpenAI-compatible `/chat/completions` endpoints with automatic fallback.
 * The candidate list (Gemini, Groq, OpenRouter presets and/or a custom provider) comes from
 * src/lib/ai-providers.ts. If one provider is rate limited, down or returns nothing, the next one
 * is tried. API keys stay on the server and are never put in an error message or a log line.
 */

const TOTAL_BUDGET_MS = 55_000; // the route allows 60 s
const PER_TRY_MS = 20_000;
const MIN_TRY_MS = 4_000;

function candidates(): AiCandidate[] {
  return buildCandidates(config(), process.env.NODE_ENV === "production");
}

export function aiConfigured(): boolean {
  return candidates().length > 0;
}

/** Provider ids that are switched on, for the Settings page. Never includes keys. */
export function aiProviders(): string[] {
  return activeProviders(candidates());
}

export interface UpstreamMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

type Attempt = { ok: true; text: string } | { ok: false; reason: string };

async function attempt(c: AiCandidate, messages: UpstreamMessage[], timeoutMs: number): Promise<Attempt> {
  let res: Response;
  try {
    res = await fetch(`${c.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.apiKey}` },
      body: JSON.stringify({
        model: c.model,
        messages,
        temperature: 0.3,
        max_tokens: 2000,
        stream: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return { ok: false, reason: timedOut ? "timeout" : "unreachable" };
  }

  if (!res.ok) return { ok: false, reason: String(res.status) };
  const json: unknown = await res.json().catch(() => null);
  const text = parseCompletion(json);
  return text ? { ok: true, text } : { ok: false, reason: "empty" };
}

export async function complete(messages: UpstreamMessage[]): Promise<string> {
  const list = candidates();
  if (list.length === 0) throw new HttpError(503, "The AI assistant is not set up yet", "ai_not_configured");

  const started = Date.now();
  const failures: string[] = [];
  for (const c of list) {
    const left = TOTAL_BUDGET_MS - (Date.now() - started);
    if (left < MIN_TRY_MS) break;
    const result = await attempt(c, messages, Math.min(PER_TRY_MS, left));
    if (result.ok) return result.text;
    failures.push(`${c.provider} ${c.model}: ${result.reason}`);
    console.error(`AI attempt failed: ${c.provider} ${c.model} ${result.reason}`);
  }

  // Provider ids, model ids and status codes only. Never keys, headers or response bodies.
  const detail = failures.slice(0, 4).join("; ");
  throw new HttpError(502, `No AI provider could answer right now (${detail}). Try again in a minute.`, "ai_unavailable");
}
