import "server-only";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { clientIp } from "./http";

export type AuditAction =
  | "auth.login"
  | "project.import"
  | "project.delete"
  | "env.set"
  | "env.delete"
  | "env.import"
  | "env.generate"
  | "service.provision"
  | "credentials.set"
  | "credentials.delete"
  | "deploy.trigger"
  | "assistant.ask";

/**
 * Record who did what. `target` is a key name or resource id, never a value.
 * `metadata` must not contain secrets.
 */
export async function audit(args: {
  req?: Request;
  actorId: string | null;
  projectId?: string | null;
  action: AuditAction;
  target?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db().insert(auditLogs).values({
      actorId: args.actorId,
      projectId: args.projectId ?? null,
      action: args.action,
      target: args.target ?? null,
      metadata: args.metadata ?? null,
      ip: args.req ? clientIp(args.req) : null,
    });
  } catch (err) {
    // Auditing must never break the user's action, but the failure must be visible in logs.
    console.error("audit write failed:", err instanceof Error ? err.message : "unknown error");
  }
}
