import { randomBytes } from "node:crypto";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { ENVIRONMENTS } from "@/lib/constants";
import { upsertEnvVar } from "@/lib/env-service";
import { HttpError, assertSameOrigin, readJson, route } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { rateLimit } from "@/lib/rate-limit";
import { isGeneratableSecret } from "@/lib/scanner";
import { requireApiUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  key: z.string().max(128),
  environments: z.array(z.enum(ENVIRONMENTS)).min(1),
});

/**
 * Generate a random secret (AUTH_SECRET, JWT_SECRET, ...) server-side.
 * Each environment gets its own value. The value is stored encrypted and is never sent back.
 */
export const POST = route<Ctx>(async (req, ctx) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const project = await getOwnedProject((await ctx.params).id, user.id);
  await rateLimit(`env:${user.id}`, 60, 60);
  const { key, environments } = await readJson(req, body);

  if (!isGeneratableSecret(key)) {
    throw new HttpError(400, `${key} cannot be generated automatically`, "not_generatable");
  }
  for (const environment of new Set(environments)) {
    await upsertEnvVar({
      projectId: project.id,
      environment,
      key,
      value: randomBytes(32).toString("base64"),
      source: "generated",
      actorId: user.id,
    });
  }
  await audit({ req, actorId: user.id, projectId: project.id, action: "env.generate", target: key, metadata: { environments } });
  return Response.json({ ok: true });
});
