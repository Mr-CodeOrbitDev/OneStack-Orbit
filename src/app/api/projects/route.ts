import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { audit } from "@/lib/audit";
import { githubTokenFor } from "@/lib/credentials";
import { getRepo, readFirstRepoFile, readRepoFile } from "@/lib/github";
import { HttpError, assertSameOrigin, readJson, route } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { scanProject, type ScanInput } from "@/lib/scanner";
import { requireApiUser } from "@/lib/session";

const body = z.object({
  repoFullName: z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, "Expected owner/repo"),
});

const ENV_EXAMPLE_FILES = [".env.example", ".env.sample", ".env.template", ".env.local.example"];

/** Import a GitHub repo: read its manifest files and detect which services it needs. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  await rateLimit(`import:${user.id}`, 20, 60);
  const { repoFullName } = await readJson(req, body);

  const token = githubTokenFor(user);
  const repo = await getRepo(token, repoFullName);

  const [existing] = await db()
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.ownerId, user.id), eq(projects.repoFullName, repo.fullName)))
    .limit(1);
  if (existing) return Response.json({ id: existing.id, alreadyImported: true });

  const ref = repo.defaultBranch;
  const [packageText, envExample, prismaSchema] = await Promise.all([
    readRepoFile(token, repo.fullName, "package.json", ref),
    readFirstRepoFile(token, repo.fullName, ENV_EXAMPLE_FILES, ref),
    readRepoFile(token, repo.fullName, "prisma/schema.prisma", ref),
  ]);

  let packageJson: ScanInput["packageJson"] = {};
  if (packageText) {
    try {
      packageJson = JSON.parse(packageText);
    } catch {
      throw new HttpError(422, "package.json in this repository is not valid JSON");
    }
  }

  const scan = scanProject({ packageJson, envExample, prismaSchema });
  const [project] = await db()
    .insert(projects)
    .values({
      ownerId: user.id,
      name: repo.fullName.split("/")[1],
      repoFullName: repo.fullName,
      repoId: repo.id,
      defaultBranch: repo.defaultBranch,
      framework: scan.framework,
      scan,
    })
    .returning({ id: projects.id });

  await audit({
    req,
    actorId: user.id,
    projectId: project.id,
    action: "project.import",
    target: repo.fullName,
    metadata: { services: scan.services.map((s) => s.id) },
  });
  return Response.json({ id: project.id }, { status: 201 });
});
