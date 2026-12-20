import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, deployments, envVariables, projects } from "@/db/schema";
import { LocalTime } from "@/components/LocalTime";
import { Card, EmptyState, PageHeader, Pill, SectionTitle, StatCard, deployTone, primaryButton } from "@/components/ui";
import { actionLabel } from "@/lib/audit-labels";
import { connectedProviders } from "@/lib/credentials";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const user = await requireUser();

  const [mine, connected, envTotal, deployTotal, recentDeploys, recentActivity] = await Promise.all([
    db().select().from(projects).where(eq(projects.ownerId, user.id)).orderBy(desc(projects.createdAt)),
    connectedProviders(user.id),
    db()
      .select({ n: count() })
      .from(envVariables)
      .innerJoin(projects, eq(envVariables.projectId, projects.id))
      .where(eq(projects.ownerId, user.id)),
    db()
      .select({ n: count() })
      .from(deployments)
      .innerJoin(projects, eq(deployments.projectId, projects.id))
      .where(eq(projects.ownerId, user.id)),
    db()
      .select({
        id: deployments.id,
        status: deployments.status,
        url: deployments.url,
        createdAt: deployments.createdAt,
        projectId: projects.id,
        projectName: projects.name,
      })
      .from(deployments)
      .innerJoin(projects, eq(deployments.projectId, projects.id))
      .where(eq(projects.ownerId, user.id))
      .orderBy(desc(deployments.createdAt))
      .limit(5),
    db()
      .select({ action: auditLogs.action, target: auditLogs.target, createdAt: auditLogs.createdAt })
      .from(auditLogs)
      .where(eq(auditLogs.actorId, user.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(6),
  ]);

  const envCount = envTotal[0]?.n ?? 0;
  const deployCount = deployTotal[0]?.n ?? 0;
  const liveCount = mine.filter((p) => p.liveUrl).length;
  const serviceCount = mine.reduce((sum, p) => sum + (p.scan?.services.length ?? 0), 0);
  const first = mine[0];

  const steps = [
    { label: "Import a repository", done: mine.length > 0, href: "/dashboard/projects#import" },
    { label: "Connect Vercel (and Neon / Upstash if you need them)", done: connected.length > 0, href: "/dashboard/integrations" },
    { label: "Add environment variables", done: envCount > 0, href: first ? `/dashboard/projects/${first.id}#env` : "/dashboard/projects" },
    { label: "Deploy to production", done: deployCount > 0, href: first ? `/dashboard/projects/${first.id}` : "/dashboard/projects" },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const percent = Math.round((doneCount / steps.length) * 100);

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.name?.split(" ")[0] || user.login}`}
        subtitle="Here is where everything stands."
        action={
          <Link href="/dashboard/projects#import" className={primaryButton}>
            Import repository
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Projects" value={mine.length} hint={`${liveCount} live`} />
        <StatCard label="Services found" value={serviceCount} hint="detected in your repos" />
        <StatCard label="Variables" value={envCount} hint="encrypted in the vault" />
        <StatCard label="Deployments" value={deployCount} hint={`${connected.length} provider(s) connected`} />
      </div>

      {doneCount < steps.length && (
        <>
          <SectionTitle>Getting started</SectionTitle>
          <Card className="p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-300">
                {doneCount} of {steps.length} done
              </span>
              <span className="text-zinc-500">{percent}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
              <div className="bar-grow h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400" style={{ width: `${percent}%` }} />
            </div>
            <ul className="mt-4 space-y-1">
              {steps.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-zinc-800/60">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                        s.done ? "border-emerald-500 bg-emerald-500/20 text-emerald-300" : "border-zinc-600 text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                    <span className={s.done ? "text-zinc-500 line-through" : "text-zinc-200"}>{s.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <SectionTitle
        action={
          <Link href="/dashboard/projects" className="text-sm text-indigo-300 hover:underline">
            View all
          </Link>
        }
      >
        Recent projects
      </SectionTitle>
      {mine.length === 0 ? (
        <EmptyState
          title="No projects yet"
          text="Import a GitHub repository and OneStack will work out which services it needs."
          action={
            <Link href="/dashboard/projects#import" className={primaryButton}>
              Import repository
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {mine.slice(0, 4).map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/projects/${p.id}`} className="block rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 hover:border-indigo-500/60">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{p.name}</span>
                  {p.liveUrl ? <Pill tone="green">Live</Pill> : <Pill>Not deployed</Pill>}
                </div>
                <div className="mt-0.5 truncate text-xs text-zinc-500">{p.repoFullName}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 grid gap-6 md:grid-cols-2">
        <div>
          <SectionTitle>Latest deployments</SectionTitle>
          {recentDeploys.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-800 p-5 text-sm text-zinc-500">Nothing deployed yet.</p>
          ) : (
            <Card className="divide-y divide-zinc-800 text-sm">
              {recentDeploys.map((d) => (
                <Link key={d.id} href={`/dashboard/projects/${d.projectId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-800/40">
                  <Pill tone={deployTone(d.status)}>{d.status}</Pill>
                  <span className="truncate">{d.projectName}</span>
                  <LocalTime iso={d.createdAt.toISOString()} className="ml-auto shrink-0 text-xs text-zinc-500" />
                </Link>
              ))}
            </Card>
          )}
        </div>
        <div>
          <SectionTitle
            action={
              <Link href="/dashboard/activity" className="text-sm text-indigo-300 hover:underline">
                View all
              </Link>
            }
          >
            Recent activity
          </SectionTitle>
          {recentActivity.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-800 p-5 text-sm text-zinc-500">No activity yet.</p>
          ) : (
            <Card className="divide-y divide-zinc-800 text-sm">
              {recentActivity.map((a, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <span className="truncate">{actionLabel(a.action)}</span>
                  {a.target && <span className="truncate text-xs text-zinc-500">{a.target}</span>}
                  <LocalTime iso={a.createdAt.toISOString()} className="ml-auto shrink-0 text-xs text-zinc-500" />
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
