"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/client-api";
import type { ProviderId } from "@/lib/credential-specs";
import { CredentialsForm } from "./CredentialsForm";
import { Pill, secondaryButton } from "./ui";

export function ProviderCard({
  provider,
  label,
  description,
  tokenUrl,
  connected,
}: {
  provider: ProviderId;
  label: string;
  description: string;
  tokenUrl: string;
  connected: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function disconnect() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/credentials", { method: "DELETE", body: { provider } });
      setConfirming(false);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{label}</h3>
          <p className="mt-1 text-sm text-zinc-400">{description}</p>
        </div>
        {connected ? <Pill tone="green">Connected</Pill> : <Pill>Not connected</Pill>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={() => setOpen((v) => !v)} className={secondaryButton}>
          {open ? "Close" : connected ? "Replace token" : "Connect"}
        </button>
        <a href={tokenUrl} target="_blank" rel="noreferrer" className="text-sm text-indigo-300 hover:underline">
          Get a token
        </a>
        {connected && !confirming && (
          <button onClick={() => setConfirming(true)} className="ml-auto text-sm text-red-400 hover:underline">
            Disconnect
          </button>
        )}
        {connected && confirming && (
          <span className="ml-auto flex items-center gap-3 text-sm">
            <button onClick={disconnect} disabled={busy} className="text-red-400 hover:underline disabled:opacity-50">
              {busy ? "Removing…" : "Yes, remove token"}
            </button>
            <button onClick={() => setConfirming(false)} className="text-zinc-400 hover:underline">
              Cancel
            </button>
          </span>
        )}
      </div>

      {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
      {open && (
        <CredentialsForm
          provider={provider}
          onSaved={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </li>
  );
}
