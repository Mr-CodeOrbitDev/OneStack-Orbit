/**
 * Which AI providers and models the assistant may call, and in what order.
 * Pure (no network, no secrets of its own), so it is unit-tested.
 *
 * Presets are the free tiers that are strongest for code and UI/UX work. Model ids change often,
 * so each preset can be overridden with a comma-separated env var (GEMINI_MODELS, GROQ_MODELS,
 * OPENROUTER_MODELS) without touching code.
 */
import { isSafeBaseUrl, normalizeBaseUrl } from "./assistant.ts";

export interface AiCandidate {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AiEnv {
  AI_BASE_URL?: string;
  AI_API_KEY?: string;
  AI_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODELS?: string;
  GROQ_API_KEY?: string;
  GROQ_MODELS?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODELS?: string;
}

interface Preset {
  id: "gemini" | "groq" | "openrouter";
  baseUrl: string;
  keyVar: "GEMINI_API_KEY" | "GROQ_API_KEY" | "OPENROUTER_API_KEY";
  modelsVar: "GEMINI_MODELS" | "GROQ_MODELS" | "OPENROUTER_MODELS";
  /** Best first. */
  models: string[];
}

export const PRESETS: Preset[] = [
  {
    id: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyVar: "GEMINI_API_KEY",
    modelsVar: "GEMINI_MODELS",
    models: ["gemini-3.8-flash", "gemini-3.6-flash"],
  },
  {
    id: "groq",
    baseUrl: "https://api.groq.com/openai/v1",
    keyVar: "GROQ_API_KEY",
    modelsVar: "GROQ_MODELS",
    models: ["qwen/qwen3.8-27b", "openai/gpt-oss-120b"],
  },
  {
    id: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    keyVar: "OPENROUTER_API_KEY",
    modelsVar: "OPENROUTER_MODELS",
    models: ["z-ai/glm-5.3:free", "nvidia/nemotron-3-ultra-550b-a55b:free"],
  },
];

const MAX_MODELS_PER_PROVIDER = 6;

/** "a, b ,,c" -> ["a","b","c"]. Falls back to the defaults when the variable is empty. */
export function parseModelList(raw: string | undefined, fallback: string[]): string[] {
  const list = (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_MODELS_PER_PROVIDER);
  return list.length > 0 ? list : fallback;
}

/**
 * The ordered list of (provider, model) pairs to try.
 * 1. A custom provider (AI_BASE_URL + AI_API_KEY) goes first when set.
 * 2. Presets are interleaved: every provider's best model first, then every provider's second model.
 *    That way a rate limit on one provider moves on to a different provider, not to the same one.
 * Providers without a key are skipped. A custom URL that is not https (in production) is ignored.
 */
export function buildCandidates(env: AiEnv, production: boolean): AiCandidate[] {
  const out: AiCandidate[] = [];

  if (env.AI_BASE_URL && env.AI_API_KEY) {
    const baseUrl = normalizeBaseUrl(env.AI_BASE_URL);
    if (isSafeBaseUrl(baseUrl, production)) {
      out.push({ provider: "custom", baseUrl, apiKey: env.AI_API_KEY, model: env.AI_MODEL || "auto" });
    }
  }

  const active = PRESETS.flatMap((p) => {
    const apiKey = env[p.keyVar];
    return apiKey ? [{ preset: p, apiKey, models: parseModelList(env[p.modelsVar], p.models) }] : [];
  });
  const rounds = Math.max(0, ...active.map((a) => a.models.length));
  for (let i = 0; i < rounds; i++) {
    for (const a of active) {
      const model = a.models[i];
      if (model) out.push({ provider: a.preset.id, baseUrl: a.preset.baseUrl, apiKey: a.apiKey, model });
    }
  }
  return out;
}

/** Provider ids that are switched on, in order, without duplicates. */
export function activeProviders(candidates: AiCandidate[]): string[] {
  return [...new Set(candidates.map((c) => c.provider))];
}
