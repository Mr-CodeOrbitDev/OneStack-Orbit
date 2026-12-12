import { z } from "zod";
import { audit } from "@/lib/audit";
import { ENVIRONMENTS } from "@/lib/constants";
import { ENV_KEY_RE } from "@/lib/env-parser";
import { deleteEnvVar, upsertEnvVar } from "@/lib/env-service";
import { assertSameOrigin, readJson, route } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { rateLimit } from "@/lib/rate-limit";
import { requireApiUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

const keySchema = z.string().max(128).regex(ENV_KEY_RE, "Use letters, digits and underscores; do not start with a digit");

const putBody = z.object({
  key: keySchema,
  value: z.string().min(1, "Value cannot be empty").max(65536),
  environments: z.array(z.enum(ENVIRONMENTS)).min(1),
});

const deleteBody = z.object({ key: keySchema, environment: z.enum(ENVIRONMENTS) });

/** Create or replace one variable in one or more environments. The value is encrypted before it touches the database. */
export const PUT = route<Ctx>(async (req, ctx) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const project = await getOwnedProject((await ctx.params).id, user.id);
  await rateLimit(`env:${user.id}`, 60, 60);
  const { key, value, environments } = await readJson(req, putBody);

  for (const environment of new Set(environments)) {
    await upsertEnvVar({ projectId: project.id, environment, key, value, source: "manual", actorId: user.id });
  }
  // Audit records the key name and environments, never the value.
  await audit({ req, actorId: user.id, projectId: project.id, action: "env.set", target: key, metadata: { environments } });
  return Response.json({ ok: true });
});

export const DELETE = route<Ctx>(async (req, ctx) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const project = await getOwnedProject((await ctx.params).id, user.id);
  await rateLimit(`env:${user.id}`, 60, 60);
  const { key, environment } = await readJson(req, deleteBody);

  const removed = await deleteEnvVar(project.id, environment, key);
  if (removed) {
    await audit({ req, actorId: user.id, projectId: project.id, action: "env.delete", target: key, metadata: { environment } });
  }
  return Response.json({ ok: true, removed });
});
