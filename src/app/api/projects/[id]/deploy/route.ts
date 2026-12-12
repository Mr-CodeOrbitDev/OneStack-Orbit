import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { deployments, projects } from "@/db/schema";
import { audit } from "@/lib/audit";
import { loadCredentials } from "@/lib/credentials";
import { loadPlainEnv } from "@/lib/env-service";
import { HttpError, assertSameOrigin, route } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { rateLimit } from "@/lib/rate-limit";
import { requireApiUser } from "@/lib/session";
import {
  createDeployment,
  createVercelProject,
  getDeploymentState,
  pushEnvVars,
  type VercelCredentials,
} from "@/lib/vercel";

type Ctx = { params: Promise<{ id: string }> };

async function vercelCredentials(userId: string): Promise<VercelCredentials> {
  const raw = await loadCredentials(userId, "vercel");
  if (!raw?.token) throw new HttpError(409, "Connect your Vercel account first", "credentials_required");
  return { token: raw.token, teamId: raw.teamId };
}

const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "app";

/** Push the project's env vars to Vercel and start a production deployment. */
export const POST = route<Ctx>(async (req, ctx) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  let project = await getOwnedProject((await ctx.params).id, user.id);
  await rateLimit(`deploy:${user.id}`, 5, 60);
  const creds = await vercelCredentials(user.id);

  try {
    if (!project.vercelProjectId) {
      const created = await createVercelProject(creds, {
        name: slug(project.name),
        repoFullName: project.repoFullName,
        framework: project.framework,
      });
      [project] = await db()
        .update(projects)
        .set({ vercelProjectId: created.id })
        .where(eq(projects.id, project.id))
        .returning();
    }
    const vercelProjectId = project.vercelProjectId!;

    // Secrets are decrypted here, on the server, and sent straight to Vercel. They are never returned to the browser.
    await pushEnvVars(creds, vercelProjectId, await loadPlainEnv(project.id));

    const deployment = await createDeployment(creds, {
      name: slug(project.name),
      vercelProjectId,
      repoId: project.repoId,
      ref: project.defaultBranch,
    });
    const [row] = await db()
      .insert(deployments)
      .values({
        projectId: project.id,
        status: "building",
        vercelDeploymentId: deployment.id,
        url: `https://${deployment.url}`,
        createdBy: user.id,
      })
      .returning({ id: deployments.id });

    await audit({ req, actorId: user.id, projectId: project.id, action: "deploy.trigger", target: row.id });
    return Response.json({ id: row.id, url: `https://${deployment.url}` }, { status: 202 });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const message = (err instanceof Error ? err.message : "Deployment failed").slice(0, 500);
    await db().insert(deployments).values({ projectId: project.id, status: "error", error: message, createdBy: user.id });
    throw new HttpError(502, message, "deploy_failed");
  }
});

/** Refresh the status of in-flight deployments from Vercel and return the latest ones. */
export const GET = route<Ctx>(async (_req, ctx) => {
  const user = await requireApiUser();
  const project = await getOwnedProject((await ctx.params).id, user.id);
  await rateLimit(`deploy-status:${user.id}`, 30, 60);

  const recent = await db()
    .select()
    .from(deployments)
    .where(eq(deployments.projectId, project.id))
    .orderBy(desc(deployments.createdAt))
    .limit(10);

  const pending = recent.filter((d) => (d.status === "queued" || d.status === "building") && d.vercelDeploymentId);
  if (pending.length > 0) {
    const creds = await vercelCredentials(user.id);
    for (const d of pending) {
      const { state, url } = await getDeploymentState(creds, d.vercelDeploymentId!);
      if (state === d.status) continue;
      const done = state === "ready" || state === "error" || state === "canceled";
      await db()
        .update(deployments)
        .set({ status: state, finishedAt: done ? new Date() : null })
        .where(eq(deployments.id, d.id));
      if (state === "ready" && url) {
        await db().update(projects).set({ liveUrl: `https://${url}` }).where(eq(projects.id, project.id));
      }
      d.status = state;
    }
  }

  return Response.json({
    deployments: recent.map((d) => ({ id: d.id, status: d.status, url: d.url, error: d.error, createdAt: d.createdAt.toISOString() })),
  });
});
