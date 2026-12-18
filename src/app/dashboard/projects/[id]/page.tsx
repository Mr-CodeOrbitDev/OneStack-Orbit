import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, deployments, services, users } from "@/db/schema";
import { DeployPanel } from "@/components/DeployPanel";
import { EnvEditor } from "@/components/EnvEditor";
import { Logo } from "@/components/Logo";
import { ServicesPanel, type ServiceCard } from "@/components/ServicesPanel";
import { CREDENTIAL_SPECS, type ProviderId } from "@/lib/credential-specs";
import { connectedProviders } from "@/lib/credentials";
import { listEnvForDisplay } from "@/lib/env-service";
import { HttpError } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { requireUser } from "@/lib/session";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;

  let project;
  try {
    project = await getOwnedProject(id, user.id);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }

  const [envRows, serviceRows, deployRows, connected, activity] = await Promise.all([
    listEnvForDisplay(project.id),
    db().select().from(services).where(eq(services.projectId, project.id)).orderBy(desc(services.createdAt)),
    db().select().from(deployments).where(eq(deployments.projectId, project.id)).orderBy(desc(deployments.createdAt)).limit(10),
    connectedProviders(user.id),
    db()
      .select({
        action: auditLogs.action,
        target: auditLogs.target,
        createdAt: auditLogs.createdAt,
        actor: users.login,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .where(eq(auditLogs.projectId, project.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(15),
  ]);

  const cards: ServiceCard[] = (project.scan?.services ?? []).map((s) => {
    // newest row first, so the first match is the current state
    const row = serviceRows.find((r) => r.serviceId === s.id && r.status !== "destroyed");
    const provider = s.providerAdapter;
    return {
      id: s.id,
      label: s.label,
      evidence: s.evidence,
      envKeys: s.envKeys,
      oneTap: s.oneTap,
      provider,
      providerLabel: provider ? CREDENTIAL_SPECS[provider as ProviderId]?.label ?? provider : null,
      providerConnected: provider ? connected.includes(provider) : false,
      status: row ? (row.status === "destroyed" ? "none" : row.status) : "none",
      error: row?.status === "failed" ? row.error : null,
    };
  });

  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <header className="flex items-center justify-between">
        <Link href="/dashboard" aria-label="Back to projects">
          <Logo />
        </Link>
        <span className="text-sm text-zinc-400">{user.login}</span>
      </header>

      <div className="mt-10">
        <h1 className="text-2xl font-semibold">{project.name}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {project.repoFullName} · {project.defaultBranch}
          {project.framework && <> · {project.framework}</>}
          {project.liveUrl && (
            <>
              {" · "}
              <a href={project.liveUrl} target="_blank" rel="noreferrer" className="text-emerald-400 hover:underline">
                {project.liveUrl.replace("https://", "")}
              </a>
            </>
          )}
        </p>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Services</h2>
        <ServicesPanel projectId={project.id} services={cards} />
      </section>

      <section id="env" className="mt-12 scroll-mt-6">
        <h2 className="mb-4 text-lg font-semibold">Environment variables</h2>
        <EnvEditor projectId={project.id} rows={envRows} requiredKeys={project.scan?.requiredKeys ?? []} />
      </section>

      <section className="mt-12">
        <h2 className="mb-4 text-lg font-semibold">Deploy</h2>
        <DeployPanel
          projectId={project.id}
          vercelConnected={connected.includes("vercel")}
          initial={deployRows.map((d) => ({
            id: d.id,
            status: d.status,
            url: d.url,
            error: d.error,
            createdAt: d.createdAt.toISOString(),
          }))}
        />
      </section>

      <section className="mt-12 pb-16">
        <h2 className="mb-4 text-lg font-semibold">Activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-zinc-500">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-900/40 text-sm">
            {activity.map((a, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 px-4 py-2.5">
                <span className="font-mono text-xs text-zinc-300">{a.action}</span>
                {a.target && <span className="text-zinc-500">{a.target}</span>}
                <span className="ml-auto text-xs text-zinc-500">
                  {a.actor ?? "system"} · {a.createdAt.toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
