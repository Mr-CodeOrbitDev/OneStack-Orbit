import { z } from "zod";
import { audit } from "@/lib/audit";
import { ENVIRONMENTS } from "@/lib/constants";
import { parseDotenv } from "@/lib/env-parser";
import { upsertEnvVar } from "@/lib/env-service";
import { HttpError, assertSameOrigin, readJson, route } from "@/lib/http";
import { getOwnedProject } from "@/lib/projects";
import { rateLimit } from "@/lib/rate-limit";
import { requireApiUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

const MAX_ENTRIES = 500;

const body = z.object({
  environment: z.enum(ENVIRONMENTS),
  text: z.string().min(1).max(200_000),
});

/** Import the contents of a .env file into one environment. Existing keys are overwritten. */
export const POST = route<Ctx>(async (req, ctx) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const project = await getOwnedProject((await ctx.params).id, user.id);
  await rateLimit(`env-import:${user.id}`, 10, 60);
  const { environment, text } = await readJson(req, body);

  const parsed = parseDotenv(text);
  if (parsed.entries.length === 0) {
    throw new HttpError(400, "No KEY=VALUE lines found", "empty_import");
  }
  if (parsed.entries.length > MAX_ENTRIES) {
    throw new HttpError(400, `Too many variables (limit ${MAX_ENTRIES})`);
  }

  // Empty values are skipped: an empty secret is almost always a placeholder from .env.example.
  const entries = parsed.entries.filter((e) => e.value !== "");
  for (let i = 0; i < entries.length; i += 10) {
    await Promise.all(
      entries.slice(i, i + 10).map((e) =>
        upsertEnvVar({ projectId: project.id, environment, key: e.key, value: e.value, source: "import", actorId: user.id }),
      ),
    );
  }

  await audit({
    req,
    actorId: user.id,
    projectId: project.id,
    action: "env.import",
    target: environment,
    metadata: { count: entries.length, keys: entries.map((e) => e.key) },
  });
  return Response.json({
    imported: entries.length,
    skippedEmpty: parsed.entries.length - entries.length,
    errors: parsed.errors,
  });
});
