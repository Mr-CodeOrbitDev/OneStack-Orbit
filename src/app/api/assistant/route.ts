import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { deployments, envVariables, services } from "@/db/schema";
import { complete } from "@/lib/ai";
import {
  MAX_MESSAGES,
  MAX_MESSAGE_CHARS,
  buildSystemPrompt,
  trimHistory,
  type ProjectContext,
} from "@/lib/assistant";
import { audit } from "@/lib/audit";
import { HttpError, assertSameOrigin, readJson, route } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { rateLimit } from "@/lib/rate-limit";
import { requireApiUser } from "@/lib/session";

// The provider call can take a while on free models.
export const maxDuration = 60;

const body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(MAX_MESSAGE_CHARS * 2) }))
    .min(1)
    .max(MAX_MESSAGES * 2),
  projectId: z.string().max(64).optional(),
});

/**
 * Load what the model may see about a project. Only variable NAMES are selected from the database,
 * so sealed values and masked hints never even enter this process's memory for the assistant.
 */
async function projectContext(projectId: string, userId: string): Promise<{ id: string; ctx: ProjectContext }> {
  const project = await getOwnedProject(projectId, userId);

  const [envRows, serviceRows, deployRows] = await Promise.all([
    db()
      .select({ environment: envVariables.environment, key: envVariables.key })
      .from(envVariables)
      .where(eq(envVariables.projectId, project.id)),
    db().select().from(services).where(eq(services.projectId, project.id)).orderBy(desc(services.createdAt)),
    db()
      .select({ status: deployments.status, createdAt: deployments.createdAt, error: deployments.error })
      .from(deployments)
      .where(eq(deployments.projectId, project.id))
      .orderBy(desc(deployments.createdAt))
      .limit(5),
  ]);

  const envKeys: Record<string, string[]> = {};
  for (const r of envRows) (envKeys[r.environment] ??= []).push(r.key);
  for (const list of Object.values(envKeys)) list.sort();

  return {
    id: project.id,
    ctx: {
      name: project.name,
      repoFullName: project.repoFullName,
      framework: project.framework,
      liveUrl: project.liveUrl,
      services: (project.scan?.services ?? []).map((s) => {
        // newest row first, so the first match is the current state
        const row = serviceRows.find((r) => r.serviceId === s.id && r.status !== "destroyed");
        return { label: s.label, envKeys: s.envKeys, status: row ? row.status : "not set up" };
      }),
      requiredKeys: project.scan?.requiredKeys ?? [],
      envKeys,
      deployments: deployRows.map((d) => ({
        status: d.status,
        createdAt: d.createdAt.toISOString(),
        error: d.error,
      })),
    },
  };
}

/** Ask the assistant. Advice only: it has no tools and no access to secret values. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  await rateLimit(`assistant:${user.id}`, 20, 60);
  const input = await readJson(req, body);

  const history = trimHistory(input.messages);
  if (history.length === 0 || history[history.length - 1].role !== "user") {
    throw new HttpError(400, "The last message must be from the user", "invalid_body");
  }

  const project = input.projectId ? await projectContext(input.projectId, user.id) : null;
  const reply = await complete([{ role: "system", content: buildSystemPrompt(project?.ctx) }, ...history]);

  // The audit log records that a question was asked, never what was asked or answered.
  await audit({
    req,
    actorId: user.id,
    projectId: project?.id ?? null,
    action: "assistant.ask",
    metadata: { messages: history.length },
  });

  return Response.json({ reply });
});
