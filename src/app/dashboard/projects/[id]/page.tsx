import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, deployments, services, users } from "@/db/schema";
import { DeleteProjectButton } from "@/components/DeleteProjectButton";
import { DeployPanel } from "@/components/DeployPanel";
import { EnvEditor } from "@/components/EnvEditor";
import { LocalTime } from "@/components/LocalTime";
import { ServicesPanel, type ServiceCard } from "@/components/ServicesPanel";
import { Card, Pill, SectionTitle, StatCard, deployTone, primaryButton, secondaryButton } from "@/components/ui";
import { actionLabel } from "@/lib/audit-labels";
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

  const latest = deployRows[0];
  const missingKeys = (project.scan?.requiredKeys ?? []).filter(
    (k) => !envRows.some((r) => r.environment === "production" && r.key === k),
  );

  return (
    <>
      <Link href="/dashboard/projects" className="text-sm text-zinc-400 hover:text-zinc-200">
        ← Projects
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{project.name}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {project.repoFullName} · {project.defaultBranch}
            {project.framework && <> · {project.framework}</>}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/dashboard/assistant?project=${project.id}`} className={secondaryButton}>
            Ask AI
          </Link>
          <a href={`https://github.com/${project.repoFullName}`} target="_blank" rel="noreferrer" className={secondaryButton}>
            GitHub
          </a>
          {project.liveUrl && (
            <a href={project.liveUrl} target="_blank" rel="noreferrer" className={primaryButton}>
              Open live site
            </a>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Services" value={cards.length} hint={`${cards.filter((c) => c.status === "ready").length} ready`} />
        <StatCard label="Variables" value={envRows.length} hint="across all environments" />
        <StatCard
          label="Missing (prod)"
          value={missingKeys.length}
          hint={missingKeys.length === 0 ? "all required keys set" : "required but not set"}
        />
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wide text-zinc-500">Last deploy</div>
          <div className="mt-2">{latest ? <Pill tone={deployTone(latest.status)}>{latest.status}</Pill> : <Pill>None yet</Pill>}</div>
          {latest && <LocalTime iso={latest.createdAt.toISOString()} className="mt-2 block text-xs text-zinc-500" />}
        </Card>
      </div>

      <SectionTitle>Services</SectionTitle>
      <ServicesPanel projectId={project.id} services={cards} />

      <section id="env" className="scroll-mt-20">
        <SectionTitle>Environment variables</SectionTitle>
        <EnvEditor projectId={project.id} rows={envRows} requiredKeys={project.scan?.requiredKeys ?? []} />
      </section>

      <SectionTitle>Deploy</SectionTitle>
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

      <SectionTitle>Activity</SectionTitle>
      {activity.length === 0 ? (
        <p className="text-sm text-zinc-500">No activity yet.</p>
      ) : (
        <Card className="divide-y divide-zinc-800 text-sm">
          {activity.map((a, i) => (
            <div key={i} className="flex flex-wrap items-center gap-x-3 px-4 py-2.5">
              <span className="font-medium">{actionLabel(a.action)}</span>
              {a.target && <span className="font-mono text-xs text-zinc-500">{a.target}</span>}
              <span className="ml-auto text-xs text-zinc-500">
                {a.actor ?? "system"} · <LocalTime iso={a.createdAt.toISOString()} />
              </span>
            </div>
          ))}
        </Card>
      )}

      <SectionTitle>Danger zone</SectionTitle>
      <div className="rounded-2xl border border-red-950 bg-red-950/10 p-5">
        <DeleteProjectButton projectId={project.id} name={project.name} />
      </div>
    </>
  );
}
