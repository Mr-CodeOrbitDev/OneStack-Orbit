/**
 * Repo scanner: works out which backend services a project needs
 * from package.json, .env.example and (optionally) prisma/schema.prisma.
 * Pure functions, no network access.
 */
import { parseDotenv } from "./env-parser.ts";

export type ServiceKind =
  | "postgres"
  | "redis"
  | "auth"
  | "payments"
  | "email"
  | "storage"
  | "ai"
  | "monitoring";

interface ServiceRule {
  id: string;
  label: string;
  kind: ServiceKind;
  /** npm packages that prove the service is used. */
  deps: string[];
  /** Env vars this service usually needs. */
  envKeys: string[];
  /** Provider adapter that can provision it with one tap, if one exists. */
  providerAdapter?: string;
}

export const SERVICE_RULES: ServiceRule[] = [
  {
    id: "postgres",
    label: "PostgreSQL database",
    kind: "postgres",
    deps: ["pg", "postgres", "@neondatabase/serverless", "@vercel/postgres"],
    envKeys: ["DATABASE_URL"],
    providerAdapter: "neon",
  },
  {
    id: "redis",
    label: "Redis",
    kind: "redis",
    deps: ["redis", "ioredis", "@upstash/redis", "bullmq"],
    envKeys: ["REDIS_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
    providerAdapter: "upstash",
  },
  {
    id: "authjs",
    label: "Auth.js",
    kind: "auth",
    deps: ["next-auth", "@auth/core"],
    envKeys: ["AUTH_SECRET", "AUTH_URL"],
  },
  {
    id: "clerk",
    label: "Clerk",
    kind: "auth",
    deps: ["@clerk/nextjs", "@clerk/clerk-react"],
    envKeys: ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"],
  },
  {
    id: "stripe",
    label: "Stripe",
    kind: "payments",
    deps: ["stripe", "@stripe/stripe-js"],
    envKeys: ["STRIPE_SECRET_KEY", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "STRIPE_WEBHOOK_SECRET"],
  },
  {
    id: "resend",
    label: "Resend (email)",
    kind: "email",
    deps: ["resend"],
    envKeys: ["RESEND_API_KEY"],
  },
  {
    id: "s3",
    label: "S3-compatible storage",
    kind: "storage",
    deps: ["@aws-sdk/client-s3"],
    envKeys: ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION", "S3_BUCKET"],
  },
  {
    id: "vercel-blob",
    label: "Vercel Blob",
    kind: "storage",
    deps: ["@vercel/blob"],
    envKeys: ["BLOB_READ_WRITE_TOKEN"],
  },
  {
    id: "openai",
    label: "OpenAI",
    kind: "ai",
    deps: ["openai"],
    envKeys: ["OPENAI_API_KEY"],
  },
  {
    id: "anthropic",
    label: "Anthropic",
    kind: "ai",
    deps: ["@anthropic-ai/sdk"],
    envKeys: ["ANTHROPIC_API_KEY"],
  },
  {
    id: "sentry",
    label: "Sentry",
    kind: "monitoring",
    deps: ["@sentry/nextjs"],
    envKeys: ["SENTRY_DSN", "SENTRY_AUTH_TOKEN"],
  },
];

export interface DetectedService {
  id: string;
  label: string;
  kind: ServiceKind;
  evidence: string[];
  envKeys: string[];
  oneTap: boolean;
  providerAdapter: string | null;
}

export interface ScanInput {
  packageJson: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  envExample?: string | null;
  prismaSchema?: string | null;
}

export interface ScanResult {
  /** Vercel framework preset slug, or null if unknown. */
  framework: string | null;
  services: DetectedService[];
  /** Keys listed in .env.example. These are treated as required. */
  requiredKeys: string[];
}

const FRAMEWORKS: [dep: string, preset: string][] = [
  ["next", "nextjs"],
  ["@remix-run/react", "remix"],
  ["astro", "astro"],
  ["nuxt", "nuxtjs"],
  ["@sveltejs/kit", "sveltekit-1"],
  ["gatsby", "gatsby"],
  ["react-scripts", "create-react-app"],
  ["vite", "vite"],
];

export function detectFramework(deps: Record<string, string>): string | null {
  for (const [dep, preset] of FRAMEWORKS) if (dep in deps) return preset;
  return null;
}

export function scanProject(input: ScanInput): ScanResult {
  const deps = { ...input.packageJson.devDependencies, ...input.packageJson.dependencies };
  const example = parseDotenv(input.envExample ?? "").entries;
  const exampleKeys = example.map((e) => e.key);
  const services: DetectedService[] = [];

  for (const rule of SERVICE_RULES) {
    const evidence: string[] = [];
    for (const dep of rule.deps) if (dep in deps) evidence.push(`dependency: ${dep}`);
    for (const key of rule.envKeys) {
      // DATABASE_URL is too generic to count on its own; handled below.
      if (key !== "DATABASE_URL" && exampleKeys.includes(key)) evidence.push(`.env.example: ${key}`);
    }
    if (rule.id === "postgres") {
      if (/provider\s*=\s*"postgres(ql)?"/.test(input.prismaSchema ?? "")) {
        evidence.push("prisma schema: postgresql");
      }
      const dbUrl = example.find((e) => e.key === "DATABASE_URL");
      if (dbUrl && /^postgres(ql)?:/.test(dbUrl.value)) evidence.push(".env.example: DATABASE_URL (postgres)");
    }
    if (evidence.length === 0) continue;
    services.push({
      id: rule.id,
      label: rule.label,
      kind: rule.kind,
      evidence,
      envKeys: rule.envKeys,
      oneTap: Boolean(rule.providerAdapter),
      providerAdapter: rule.providerAdapter ?? null,
    });
  }

  return { framework: detectFramework(deps), services, requiredKeys: [...new Set(exampleKeys)] };
}

/** Secrets that OneStack can generate itself (random values, no third party involved). */
const GENERATABLE_RE =
  /^(AUTH_SECRET|NEXTAUTH_SECRET|BETTER_AUTH_SECRET|JWT_SECRET|SESSION_SECRET|COOKIE_SECRET|ENCRYPTION_KEY|CRON_SECRET|REVALIDATE_SECRET)$/;

export function isGeneratableSecret(key: string): boolean {
  return GENERATABLE_RE.test(key);
}

/** Env var names referenced by source code (process.env.X, process.env["X"], import.meta.env.X). */
export function extractEnvUsage(source: string): string[] {
  const re =
    /(?:process\.env|import\.meta\.env)\.([A-Za-z_][A-Za-z0-9_]*)|(?:process\.env|import\.meta\.env)\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/g;
  const keys = new Set<string>();
  for (const m of source.matchAll(re)) keys.add(m[1] ?? m[2]);
  return [...keys].sort();
}

const PLATFORM_KEYS =
  /^(NODE_ENV|CI|PORT|VERCEL(_.*)?|NEXT_RUNTIME|NEXT_PHASE|NEXT_TELEMETRY_DISABLED|MODE|DEV|PROD|SSR|BASE_URL)$/;

/** Compare what code reads with what is configured. */
export function findEnvDrift(used: string[], defined: string[]) {
  const definedSet = new Set(defined);
  const usedSet = new Set(used);
  return {
    /** Read by code but not configured: the deploy will probably break. */
    missing: used.filter((k) => !PLATFORM_KEYS.test(k) && !definedSet.has(k)),
    /** Configured but never read by code: candidates for cleanup. */
    unused: defined.filter((k) => !usedSet.has(k)),
  };
}
