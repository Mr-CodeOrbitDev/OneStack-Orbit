import "server-only";
import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

const schema = z.object({
  // A trailing slash would make the OAuth redirect_uri differ from the one registered at GitHub.
  APP_URL: z.string().url().transform((v) => v.replace(/\/+$/, "")),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  ONESTACK_KEYRING: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
  UPSTASH_REDIS_REST_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  UPSTASH_REDIS_REST_TOKEN: z.preprocess(emptyToUndefined, z.string().optional()),
  // Optional AI assistant. A custom OpenAI-compatible provider needs both AI_BASE_URL and AI_API_KEY.
  // Plain string on purpose: a typo here must switch the custom provider off, not break the whole app.
  AI_BASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  AI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  AI_MODEL: z.preprocess(emptyToUndefined, z.string().max(200).optional()),
  // Free-tier presets (see src/lib/ai-providers.ts). Each key switches that provider on.
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  GROQ_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  OPENROUTER_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  // Optional comma-separated model overrides, best first, for when a provider renames a model.
  GEMINI_MODELS: z.preprocess(emptyToUndefined, z.string().max(500).optional()),
  GROQ_MODELS: z.preprocess(emptyToUndefined, z.string().max(500).optional()),
  OPENROUTER_MODELS: z.preprocess(emptyToUndefined, z.string().max(500).optional()),
});

export type ServerConfig = z.infer<typeof schema>;

let cached: ServerConfig | undefined;

/** Validated server configuration. Throws with the names (never the values) of bad variables. */
export function config(): ServerConfig {
  if (!cached) {
    const result = schema.safeParse(process.env);
    if (!result.success) {
      const names = result.error.issues.map((i) => i.path.join(".")).join(", ");
      throw new Error(`Invalid server environment: ${names}`);
    }
    cached = result.data;
  }
  return cached;
}
