import type { ProviderAdapter } from "./types.ts";
import { providerError, resourceName } from "./util.ts";

// NOTE: written from the public Neon API docs and NOT yet run against a live account.
// Verify against https://neon.com/docs/reference/api-reference before relying on it.
const BASE = "https://console.neon.tech/api/v2";

const headers = (apiKey: string) => ({
  Authorization: `Bearer ${apiKey}`,
  "Content-Type": "application/json",
  Accept: "application/json",
});

export const neon: ProviderAdapter = {
  id: "neon",
  label: "Neon Postgres",
  kind: "postgres",

  async provision({ projectName, credentials }) {
    const res = await fetch(`${BASE}/projects`, {
      method: "POST",
      headers: headers(credentials.apiKey),
      body: JSON.stringify({ project: { name: resourceName(projectName) } }),
    });
    if (!res.ok) throw await providerError("Neon", res);
    const data = (await res.json()) as {
      project?: { id: string };
      connection_uris?: { connection_uri: string }[];
    };
    const uri = data.connection_uris?.[0]?.connection_uri;
    if (!data.project?.id || !uri) throw new Error("Neon did not return a project id and connection URI");
    return { externalId: data.project.id, env: { DATABASE_URL: uri } };
  },

  async destroy(externalId, credentials) {
    const res = await fetch(`${BASE}/projects/${encodeURIComponent(externalId)}`, {
      method: "DELETE",
      headers: headers(credentials.apiKey),
    });
    if (!res.ok && res.status !== 404) throw await providerError("Neon", res);
  },
};
