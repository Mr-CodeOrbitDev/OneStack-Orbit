import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { audit } from "@/lib/audit";
import { assertSameOrigin, route } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { requireApiUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Remove a project from OneStack (its variables, services and deployment history go with it).
 * Anything already created at Vercel, Neon or Upstash is NOT touched.
 */
export const DELETE = route<Ctx>(async (req, ctx) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const project = await getOwnedProject((await ctx.params).id, user.id);
  await db().delete(projects).where(eq(projects.id, project.id));
  // No projectId here: the project's own audit rows are removed with it.
  await audit({ req, actorId: user.id, action: "project.delete", target: project.repoFullName });
  return Response.json({ ok: true });
});
