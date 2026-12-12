import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { services } from "@/db/schema";
import { audit } from "@/lib/audit";
import { ENVIRONMENTS } from "@/lib/constants";
import { loadCredentials } from "@/lib/credentials";
import { upsertEnvVar } from "@/lib/env-service";
import { HttpError, assertSameOrigin, readJson, route } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { getAdapter } from "@/lib/providers";
import { rateLimit } from "@/lib/rate-limit";
import { requireApiUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  serviceId: z.string().max(40),
  // One database shared by every environment is a bad idea, so production is the default.
  environments: z.array(z.enum(ENVIRONMENTS)).min(1).default(["production"]),
});

/**
 * One-tap setup: create the resource at the provider using the user's own token,
 * then store the connection details it returns as encrypted env vars.
 */
export const POST = route<Ctx>(async (req, ctx) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const project = await getOwnedProject((await ctx.params).id, user.id);
  await rateLimit(`provision:${user.id}`, 5, 60);
  const { serviceId, environments } = await readJson(req, body);

  const detected = project.scan?.services.find((s) => s.id === serviceId);
  if (!detected || !detected.providerAdapter) {
    throw new HttpError(400, "This service has no one-tap setup, configure it manually", "not_one_tap");
  }
  const adapter = getAdapter(detected.providerAdapter);
  if (!adapter) throw new HttpError(400, "Provider is not available");

  const credentials = await loadCredentials(user.id, adapter.id);
  if (!credentials) {
    throw new HttpError(409, `Connect your ${adapter.label} account first`, "credentials_required");
  }

  // Provisioning creates real (possibly billable) resources, so never do it twice for the same service.
  const [active] = await db()
    .select({ id: services.id })
    .from(services)
    .where(
      and(
        eq(services.projectId, project.id),
        eq(services.serviceId, serviceId),
        inArray(services.status, ["provisioning", "ready"]),
      ),
    )
    .limit(1);
  if (active) throw new HttpError(409, "This service is already set up", "already_provisioned");

  const [row] = await db()
    .insert(services)
    .values({ projectId: project.id, serviceId, provider: adapter.id, status: "provisioning" })
    .returning({ id: services.id });

  try {
    const result = await adapter.provision({ projectName: project.name, credentials });
    // Record the external id immediately so the resource can be found and cleaned up if a later step fails.
    await db().update(services).set({ externalId: result.externalId, updatedAt: new Date() }).where(eq(services.id, row.id));

    for (const environment of new Set(environments)) {
      for (const [key, value] of Object.entries(result.env)) {
        await upsertEnvVar({
          projectId: project.id,
          environment,
          key,
          value,
          source: "provider",
          actorId: user.id,
          serviceRowId: row.id,
        });
      }
    }
    await db().update(services).set({ status: "ready", updatedAt: new Date() }).where(eq(services.id, row.id));
    await audit({
      req,
      actorId: user.id,
      projectId: project.id,
      action: "service.provision",
      target: serviceId,
      metadata: { provider: adapter.id, environments, envKeys: Object.keys(result.env) },
    });
    return Response.json({ ok: true, envKeys: Object.keys(result.env) });
  } catch (err) {
    const message = (err instanceof Error ? err.message : "Provisioning failed").slice(0, 500);
    await db()
      .update(services)
      .set({ status: "failed", error: message, updatedAt: new Date() })
      .where(eq(services.id, row.id));
    throw new HttpError(502, message, "provision_failed");
  }
});
