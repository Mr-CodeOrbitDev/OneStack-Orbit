import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { envVariables } from "@/db/schema";
import type { Environment, EnvSource } from "./constants";
import { isClientExposedKey } from "./env-parser";
import { maskValue } from "./mask";
import { contexts, open, seal } from "./vault";

export async function upsertEnvVar(args: {
  projectId: string;
  environment: Environment;
  key: string;
  value: string;
  source: EnvSource;
  actorId: string;
  serviceRowId?: string | null;
}): Promise<void> {
  const isPublic = isClientExposedKey(args.key);
  const sealedValue = seal(args.value, contexts.env(args.projectId, args.environment, args.key));
  const maskedHint = isPublic ? "" : maskValue(args.value);
  const now = new Date();
  await db()
    .insert(envVariables)
    .values({
      projectId: args.projectId,
      environment: args.environment,
      key: args.key,
      sealedValue,
      maskedHint,
      isSecret: !isPublic,
      source: args.source,
      serviceRowId: args.serviceRowId ?? null,
      updatedBy: args.actorId,
    })
    .onConflictDoUpdate({
      target: [envVariables.projectId, envVariables.environment, envVariables.key],
      set: {
        sealedValue,
        maskedHint,
        isSecret: !isPublic,
        source: args.source,
        serviceRowId: args.serviceRowId ?? null,
        updatedBy: args.actorId,
        updatedAt: now,
      },
    });
}

export async function deleteEnvVar(projectId: string, environment: Environment, key: string): Promise<boolean> {
  const deleted = await db()
    .delete(envVariables)
    .where(
      and(
        eq(envVariables.projectId, projectId),
        eq(envVariables.environment, environment),
        eq(envVariables.key, key),
      ),
    )
    .returning({ id: envVariables.id });
  return deleted.length > 0;
}

/** What the browser is allowed to see. Secret values are NEVER included, only a masked hint. */
export interface EnvRowDTO {
  environment: Environment;
  key: string;
  isSecret: boolean;
  source: EnvSource;
  /** Full value for client-exposed (public) keys, masked hint for secrets. */
  display: string;
  updatedAt: string;
}

export async function listEnvForDisplay(projectId: string): Promise<EnvRowDTO[]> {
  const rows = await db()
    .select()
    .from(envVariables)
    .where(eq(envVariables.projectId, projectId))
    .orderBy(asc(envVariables.key));
  return rows.map((r) => ({
    environment: r.environment,
    key: r.key,
    isSecret: r.isSecret,
    source: r.source,
    display: r.isSecret
      ? r.maskedHint
      : open(r.sealedValue, contexts.env(projectId, r.environment, r.key)),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

/** Decrypted values for pushing to the hosting provider. Server-side only, never return from an API. */
export async function loadPlainEnv(
  projectId: string,
): Promise<{ environment: Environment; key: string; value: string; isSecret: boolean }[]> {
  const rows = await db().select().from(envVariables).where(eq(envVariables.projectId, projectId));
  return rows.map((r) => ({
    environment: r.environment,
    key: r.key,
    isSecret: r.isSecret,
    value: open(r.sealedValue, contexts.env(projectId, r.environment, r.key)),
  }));
}
