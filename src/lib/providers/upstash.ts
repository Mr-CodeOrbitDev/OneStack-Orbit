import type { ProviderAdapter } from "./types.ts";
import { providerError, resourceName } from "./util.ts";

// NOTE: written from the public Upstash developer API docs and NOT yet run against a live account.
// Verify against https://upstash.com/docs/devops/developer-api/introduction before relying on it
// (region options in particular change over time).
const BASE = "https://api.upstash.com/v2/redis";

const authHeader = (c: Record<string, string>) =>
  `Basic ${Buffer.from(`${c.email}:${c.apiKey}`).toString("base64")}`;

export const upstash: ProviderAdapter = {
  id: "upstash",
  label: "Upstash Redis",
  kind: "redis",

  async provision({ projectName, credentials }) {
    const res = await fetch(`${BASE}/database`, {
      method: "POST",
      headers: { Authorization: authHeader(credentials), "Content-Type": "application/json" },
      body: JSON.stringify({
        name: resourceName(projectName),
        region: "global",
        primary_region: "us-east-1",
        tls: true,
      }),
    });
    if (!res.ok) throw await providerError("Upstash", res);
    const data = (await res.json()) as {
      database_id?: string;
      endpoint?: string;
      port?: number;
      password?: string;
      rest_token?: string;
    };
    if (!data.database_id || !data.endpoint || !data.rest_token || !data.password) {
      throw new Error("Upstash response was missing connection details");
    }
    return {
      externalId: data.database_id,
      env: {
        UPSTASH_REDIS_REST_URL: `https://${data.endpoint}`,
        UPSTASH_REDIS_REST_TOKEN: data.rest_token,
        REDIS_URL: `rediss://default:${data.password}@${data.endpoint}:${data.port ?? 6379}`,
      },
    };
  },

  async destroy(externalId, credentials) {
    const res = await fetch(`${BASE}/database/${encodeURIComponent(externalId)}`, {
      method: "DELETE",
      headers: { Authorization: authHeader(credentials) },
    });
    if (!res.ok && res.status !== 404) throw await providerError("Upstash", res);
  },
};
