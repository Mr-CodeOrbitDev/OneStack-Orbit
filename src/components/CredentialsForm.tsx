"use client";

import { useState } from "react";
import { api, errorMessage } from "@/lib/client-api";
import { CREDENTIAL_SPECS, type ProviderId } from "@/lib/credential-specs";

interface Props {
  provider: ProviderId;
  onSaved: () => void;
}

/** Collects the user's own token for a provider. The values are sent once and never shown again. */
export function CredentialsForm({ provider, onSaved }: Props) {
  const spec = CREDENTIAL_SPECS[provider];
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/credentials", { method: "POST", body: { provider, values } });
      setValues({});
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
      <p className="text-xs text-zinc-400">
        Connect your {spec.label} account. Your token is encrypted and used only on the server.
      </p>
      {spec.fields.map((f) => (
        <input
          key={f.name}
          type="password"
          autoComplete="off"
          placeholder={f.label}
          required={f.required}
          value={values[f.name] ?? ""}
          onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm outline-none focus:border-indigo-400"
        />
      ))}
      {error && <p className="text-xs text-red-400">{error}</p>}
      <button
        disabled={busy}
        className="rounded-md bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-white disabled:opacity-50"
      >
        {busy ? "Saving…" : `Save ${spec.label} token`}
      </button>
    </form>
  );
}
