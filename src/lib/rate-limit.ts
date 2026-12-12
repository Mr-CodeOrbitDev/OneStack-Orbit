import "server-only";
import { Redis } from "@upstash/redis";
import { config } from "./config";
import { HttpError } from "./http";

let redis: Redis | null | undefined;

function client(): Redis | null {
  if (redis === undefined) {
    const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = config();
    redis = url && token ? new Redis({ url, token }) : null;
  }
  return redis;
}

/**
 * Fixed-window rate limit. Throws a 429 when exceeded.
 * Skipped (allowed) when Redis is not configured, which is fine for local development only.
 */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number): Promise<void> {
  const r = client();
  if (!r) return;
  const key = `rl:${bucket}`;
  const count = await r.incr(key);
  if (count === 1) await r.expire(key, windowSeconds);
  if (count > limit) throw new HttpError(429, "Too many requests, try again shortly", "rate_limited");
}
