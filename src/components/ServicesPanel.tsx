"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api, errorMessage } from "@/lib/client-api";
import { ENVIRONMENTS, type Environment } from "@/lib/constants";
import { CredentialsForm } from "./CredentialsForm";
import type { ProviderId } from "@/lib/credential-specs";

export interface ServiceCard {
  id: string;
  label: string;
  evidence: string[];
  envKeys: string[];
  oneTap: boolean;
  /** Provider that would be used for one-tap, e.g. "neon". */
  provider: string | null;
  providerLabel: string | null;
  providerConnected: boolean;
  status: "none" | "provisioning" | "ready" | "failed";
  error: string | null;
}

const STATUS_STYLE: Record<ServiceCard["status"], string> = {
  none: "bg-zinc-800 text-zinc-300",
  provisioning: "bg-amber-900/60 text-amber-300",
  ready: "bg-emerald-900/60 text-emerald-300",
  failed: "bg-red-900/60 text-red-300",
};
const STATUS_LABEL: Record<ServiceCard["status"], string> = {
  none: "Not set up",
  provisioning: "Setting up",
  ready: "Ready",
  failed: "Failed",
};

function Card({ service, projectId }: { service: ServiceCard; projectId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsToken, setNeedsToken] = useState(false);
  const [targets, setTargets] = useState<Environment[]>(["production"]);

  async function oneTap() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/projects/${projectId}/services`, {
        method: "POST",
        body: { serviceId: service.id, environments: targets },
      });
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.code === "credentials_required") setNeedsToken(true);
      else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const showForm = service.oneTap && service.provider && (needsToken || !service.providerConnected);

  return (
    <li className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{service.label}</h3>
          <p className="mt-1 text-xs text-zinc-500">Found via {service.evidence.join(", ")}</p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs ${STATUS_STYLE[service.status]}`}>
          {STATUS_LABEL[service.status]}
        </span>
      </div>

      <p className="mt-3 text-xs text-zinc-400">
        Variables: <span className="font-mono text-zinc-300">{service.envKeys.join(", ")}</span>
      </p>
      {service.error && <p className="mt-2 text-xs text-red-400">{service.error}</p>}

      {service.status !== "ready" && service.status !== "provisioning" && (
        <div className="mt-4 space-y-3">
          {service.oneTap ? (
            <>
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                <span>Use for:</span>
                {ENVIRONMENTS.map((env) => (
                  <label key={env} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={targets.includes(env)}
                      onChange={(e) =>
                        setTargets((t) => (e.target.checked ? [...t, env] : t.filter((x) => x !== env)))
                      }
                    />
                    {env}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={oneTap}
                  disabled={busy || targets.length === 0 || !service.providerConnected}
                  className="rounded-lg bg-indigo-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  {busy ? "Creating…" : `One-tap setup with ${service.providerLabel}`}
                </button>
                <a href="#env" className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800">
                  Configure manually
                </a>
              </div>
            </>
          ) : (
            <a href="#env" className="inline-block rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800">
              Configure manually
            </a>
          )}
          {error && <p className="text-xs text-red-400">{error}</p>}
          {showForm && (
            <CredentialsForm
              provider={service.provider as ProviderId}
              onSaved={() => {
                setNeedsToken(false);
                router.refresh();
              }}
            />
          )}
        </div>
      )}
    </li>
  );
}

export function ServicesPanel({ projectId, services }: { projectId: string; services: ServiceCard[] }) {
  if (services.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-800 p-5 text-sm text-zinc-400">
        No backend services were detected in this repository. You can still add any variable by hand below.
      </p>
    );
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {services.map((s) => (
        <Card key={s.id} service={s} projectId={projectId} />
      ))}
    </ul>
  );
}
