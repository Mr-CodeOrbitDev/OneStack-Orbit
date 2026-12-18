"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api, errorMessage } from "@/lib/client-api";
import { CredentialsForm } from "./CredentialsForm";

export interface DeploymentRow {
  id: string;
  status: "queued" | "building" | "ready" | "error" | "canceled";
  url: string | null;
  error: string | null;
  createdAt: string;
}

const STATUS_STYLE: Record<DeploymentRow["status"], string> = {
  queued: "bg-zinc-800 text-zinc-300",
  building: "bg-amber-900/60 text-amber-300",
  ready: "bg-emerald-900/60 text-emerald-300",
  error: "bg-red-900/60 text-red-300",
  canceled: "bg-zinc-800 text-zinc-400",
};

export function DeployPanel({
  projectId,
  vercelConnected,
  initial,
}: {
  projectId: string;
  vercelConnected: boolean;
  initial: DeploymentRow[];
}) {
  const router = useRouter();
  const [deployments, setDeployments] = useState(initial);
  const [busy, setBusy] = useState<"deploy" | "refresh" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsToken, setNeedsToken] = useState(!vercelConnected);

  async function refresh() {
    setBusy("refresh");
    setError(null);
    try {
      const data = await api<{ deployments: DeploymentRow[] }>(`/api/projects/${projectId}/deploy`);
      setDeployments(data.deployments);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function deploy() {
    setBusy("deploy");
    setError(null);
    try {
      await api(`/api/projects/${projectId}/deploy`, { method: "POST" });
      await refresh();
    } catch (e) {
      if (e instanceof ApiError && e.code === "credentials_required") setNeedsToken(true);
      else setError(errorMessage(e));
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={deploy}
          disabled={busy !== null || needsToken}
          className="rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy === "deploy" ? "Deploying…" : "Deploy to production"}
        </button>
        <button
          onClick={refresh}
          disabled={busy !== null || needsToken}
          className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy === "refresh" ? "Checking…" : "Refresh status"}
        </button>
        <p className="text-xs text-zinc-500">Variables are pushed to Vercel from the server right before each deploy.</p>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
      {needsToken && (
        <CredentialsForm
          provider="vercel"
          onSaved={() => {
            setNeedsToken(false);
            router.refresh();
          }}
        />
      )}

      {deployments.length > 0 && (
        <ul className="mt-5 divide-y divide-zinc-800 rounded-lg border border-zinc-800">
          {deployments.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <span className={`rounded-full px-2.5 py-0.5 text-xs ${STATUS_STYLE[d.status]}`}>{d.status}</span>
              {d.url && (
                <a href={d.url} target="_blank" rel="noreferrer" className="text-indigo-300 hover:underline">
                  {d.url.replace("https://", "")}
                </a>
              )}
              {d.error && <span className="text-xs text-red-400">{d.error}</span>}
              <time className="ml-auto text-xs text-zinc-500" dateTime={d.createdAt}>
                {new Date(d.createdAt).toLocaleString()}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
