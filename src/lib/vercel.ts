import "server-only";
import type { Environment } from "./constants";
import { providerError } from "./providers/util";

// NOTE: written from the public Vercel REST API docs and NOT yet run against a live account.
// Verify endpoints and body shapes at https://vercel.com/docs/rest-api before relying on it.
// Prerequisite: the Vercel GitHub integration must have access to the repository.
const BASE = "https://api.vercel.com";

export interface VercelCredentials {
  token: string;
  teamId?: string;
}

function url(path: string, creds: VercelCredentials, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams(extra);
  if (creds.teamId) params.set("teamId", creds.teamId);
  const query = params.toString();
  return `${BASE}${path}${query ? `?${query}` : ""}`;
}

const headers = (creds: VercelCredentials) => ({
  Authorization: `Bearer ${creds.token}`,
  "Content-Type": "application/json",
});

export async function createVercelProject(
  creds: VercelCredentials,
  args: { name: string; repoFullName: string; framework: string | null },
): Promise<{ id: string }> {
  const res = await fetch(url("/v10/projects", creds), {
    method: "POST",
    headers: headers(creds),
    body: JSON.stringify({
      name: args.name,
      framework: args.framework ?? undefined,
      gitRepository: { type: "github", repo: args.repoFullName },
    }),
  });
  if (!res.ok) throw await providerError("Vercel", res);
  return (await res.json()) as { id: string };
}

export interface EnvPush {
  environment: Environment;
  key: string;
  value: string;
  isSecret: boolean;
}

/** Upsert env vars on the Vercel project. Secrets are sent as "sensitive" where Vercel allows it. */
export async function pushEnvVars(creds: VercelCredentials, vercelProjectId: string, vars: EnvPush[]): Promise<void> {
  if (vars.length === 0) return;
  const body = vars.map((v) => ({
    key: v.key,
    value: v.value,
    // Vercel does not allow "sensitive" variables in the development target.
    type: !v.isSecret ? "plain" : v.environment === "development" ? "encrypted" : "sensitive",
    target: [v.environment],
  }));
  const res = await fetch(
    url(`/v10/projects/${encodeURIComponent(vercelProjectId)}/env`, creds, { upsert: "true" }),
    { method: "POST", headers: headers(creds), body: JSON.stringify(body) },
  );
  if (!res.ok) throw await providerError("Vercel", res);
}

export async function createDeployment(
  creds: VercelCredentials,
  args: { name: string; vercelProjectId: string; repoId: number; ref: string },
): Promise<{ id: string; url: string }> {
  const res = await fetch(url("/v13/deployments", creds), {
    method: "POST",
    headers: headers(creds),
    body: JSON.stringify({
      name: args.name,
      project: args.vercelProjectId,
      target: "production",
      gitSource: { type: "github", repoId: args.repoId, ref: args.ref },
    }),
  });
  if (!res.ok) throw await providerError("Vercel", res);
  const data = (await res.json()) as { id: string; url: string };
  return { id: data.id, url: data.url };
}

export type DeployState = "queued" | "building" | "ready" | "error" | "canceled";

export async function getDeploymentState(
  creds: VercelCredentials,
  deploymentId: string,
): Promise<{ state: DeployState; url: string | null }> {
  const res = await fetch(url(`/v13/deployments/${encodeURIComponent(deploymentId)}`, creds), {
    headers: headers(creds),
  });
  if (!res.ok) throw await providerError("Vercel", res);
  const data = (await res.json()) as { readyState?: string; url?: string };
  const map: Record<string, DeployState> = {
    QUEUED: "queued",
    INITIALIZING: "queued",
    BUILDING: "building",
    READY: "ready",
    ERROR: "error",
    CANCELED: "canceled",
  };
  return { state: map[data.readyState ?? ""] ?? "building", url: data.url ?? null };
}
