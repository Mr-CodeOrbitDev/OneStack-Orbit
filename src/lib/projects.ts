import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects, type Project } from "@/db/schema";
import { HttpError } from "./http";

/** Load a project only if the user owns it. Unknown and foreign ids both give 404 (no existence leak). */
export async function getOwnedProject(projectId: string, userId: string): Promise<Project> {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) throw new HttpError(404, "Project not found");
  const [project] = await db()
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.ownerId, userId)))
    .limit(1);
  if (!project) throw new HttpError(404, "Project not found");
  return project;
}
