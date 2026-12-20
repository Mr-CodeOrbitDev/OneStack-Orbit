import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-zinc-800 bg-zinc-900/60 ${className}`}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-10 flex items-center justify-between">
      <h2 className="text-base font-semibold text-zinc-200">{children}</h2>
      {action}
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-1.5 text-3xl font-semibold tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
    </Card>
  );
}

type Tone = "green" | "amber" | "red" | "gray" | "indigo";
const TONES: Record<Tone, string> = {
  green: "bg-emerald-900/50 text-emerald-300",
  amber: "bg-amber-900/50 text-amber-300",
  red: "bg-red-900/50 text-red-300",
  gray: "bg-zinc-800 text-zinc-300",
  indigo: "bg-indigo-900/50 text-indigo-300",
};

export function Pill({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs ${TONES[tone]}`}>{children}</span>;
}

export function deployTone(status: string): Tone {
  if (status === "ready") return "green";
  if (status === "building" || status === "queued") return "amber";
  if (status === "error") return "red";
  return "gray";
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center">
      <h3 className="font-medium">{title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-400">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const primaryButton =
  "inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50";
export const secondaryButton =
  "inline-flex items-center justify-center rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800 disabled:opacity-50";
