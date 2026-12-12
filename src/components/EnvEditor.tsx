"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api, errorMessage } from "@/lib/client-api";
import { ENVIRONMENTS, type Environment } from "@/lib/constants";
import { isClientExposedKey } from "@/lib/env-parser";
import { isGeneratableSecret } from "@/lib/scanner";

/** Mirror of EnvRowDTO from the server. Secret values never reach this component, only masked hints. */
export interface EnvRow {
  environment: Environment;
  key: string;
  isSecret: boolean;
  source: "manual" | "import" | "provider" | "generated";
  display: string;
  updatedAt: string;
}

const inputClass =
  "w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm outline-none focus:border-indigo-400";
const secondaryButton =
  "rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800 disabled:opacity-50";

export function EnvEditor({
  projectId,
  rows,
  requiredKeys,
}: {
  projectId: string;
  rows: EnvRow[];
  requiredKeys: string[];
}) {
  const router = useRouter();
  const [env, setEnv] = useState<Environment>("production");
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [applyAll, setApplyAll] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const rowsForEnv = useMemo(() => rows.filter((r) => r.environment === env), [rows, env]);
  const missing = useMemo(
    () => requiredKeys.filter((k) => !rowsForEnv.some((r) => r.key === k)),
    [requiredKeys, rowsForEnv],
  );

  async function run(task: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ kind: "ok", text: await task() });
      router.refresh();
    } catch (e) {
      setMessage({ kind: "error", text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const environments = applyAll ? [...ENVIRONMENTS] : [env];
      await api(`/api/projects/${projectId}/env`, { method: "PUT", body: { key: key.trim(), value, environments } });
      setValue("");
      return `${key.trim()} saved to ${environments.join(", ")}`;
    });
  };

  const remove = (row: EnvRow) =>
    window.confirm(`Delete ${row.key} from ${row.environment}?`)
      ? run(async () => {
          await api(`/api/projects/${projectId}/env`, { method: "DELETE", body: { key: row.key, environment: row.environment } });
          return `${row.key} deleted`;
        })
      : undefined;

  const generate = (k: string) =>
    run(async () => {
      await api(`/api/projects/${projectId}/secrets`, { method: "POST", body: { key: k, environments: [env] } });
      return `${k} generated for ${env}`;
    });

  const importEnv = () =>
    run(async () => {
      const r = await api<{ imported: number; skippedEmpty: number }>(`/api/projects/${projectId}/env/import`, {
        method: "POST",
        body: { environment: env, text: importText },
      });
      setImportText("");
      setImportOpen(false);
      return `Imported ${r.imported} variable(s) into ${env}${r.skippedEmpty ? `, skipped ${r.skippedEmpty} empty` : ""}`;
    });

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60">
      <div role="tablist" className="flex gap-1 border-b border-zinc-800 p-2">
        {ENVIRONMENTS.map((e) => (
          <button
            key={e}
            role="tab"
            aria-selected={env === e}
            onClick={() => setEnv(e)}
            className={`rounded-md px-3 py-1.5 text-sm capitalize ${
              env === e ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {e}
          </button>
        ))}
      </div>

      <div className="space-y-5 p-5">
        {missing.length > 0 && (
          <div>
            <p className="mb-2 text-xs text-amber-300">
              {missing.length} variable{missing.length > 1 ? "s" : ""} from .env.example not set for {env}:
            </p>
            <div className="flex flex-wrap gap-2">
              {missing.map((k) => (
                <span key={k} className="inline-flex items-center overflow-hidden rounded-md border border-amber-900/60 bg-amber-950/40 text-xs">
                  <button onClick={() => setKey(k)} className="px-2 py-1 font-mono text-amber-200 hover:bg-amber-900/40">
                    {k}
                  </button>
                  {isGeneratableSecret(k) && (
                    <button
                      onClick={() => generate(k)}
                      disabled={busy}
                      className="border-l border-amber-900/60 px-2 py-1 text-amber-300 hover:bg-amber-900/40"
                    >
                      Generate
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}

        {rowsForEnv.length === 0 ? (
          <p className="text-sm text-zinc-500">No variables in {env} yet.</p>
        ) : (
          <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
            {rowsForEnv.map((r) => (
              <li key={r.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                <span className="font-mono text-sm">{r.key}</span>
                <span className="font-mono text-sm text-zinc-500">{r.display || "••••••••"}</span>
                <span className="ml-auto flex items-center gap-3 text-xs text-zinc-500">
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5">{r.isSecret ? "secret" : "public"}</span>
                  <span>{r.source}</span>
                  <button onClick={() => setKey(r.key)} className="text-indigo-300 hover:underline">
                    Replace
                  </button>
                  <button onClick={() => remove(r)} className="text-red-400 hover:underline">
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={save} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className={`${inputClass} font-mono`}
              placeholder="KEY_NAME"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              required
              autoComplete="off"
              spellCheck={false}
            />
            <input
              className={`${inputClass} font-mono`}
              placeholder="value"
              type={isClientExposedKey(key) ? "text" : "password"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
              autoComplete="new-password"
              spellCheck={false}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              disabled={busy}
              className="rounded-lg bg-indigo-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save variable"}
            </button>
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              <input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} />
              Apply to all environments
            </label>
            <button type="button" onClick={() => setImportOpen((o) => !o)} className={`${secondaryButton} ml-auto`}>
              Import .env
            </button>
          </div>
          <p className="text-xs text-zinc-500">
            Values are encrypted on the server and cannot be read back here. To change one, save it again.
          </p>
        </form>

        {importOpen && (
          <div className="space-y-2">
            <textarea
              className={`${inputClass} h-40 font-mono`}
              placeholder={"DATABASE_URL=postgres://...\nSTRIPE_SECRET_KEY=sk_live_..."}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              spellCheck={false}
              autoComplete="off"
            />
            <div className="flex items-center gap-3">
              <button onClick={importEnv} disabled={busy || !importText.trim()} className={secondaryButton}>
                Import into {env}
              </button>
              <span className="text-xs text-zinc-500">Existing keys are overwritten. Empty values are skipped.</span>
            </div>
          </div>
        )}

        {message && (
          <p role="status" className={`text-sm ${message.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}>
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}
