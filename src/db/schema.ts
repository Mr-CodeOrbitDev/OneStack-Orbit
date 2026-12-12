import {
  bigint,
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const environmentEnum = pgEnum("environment", ["development", "preview", "production"]);
export const envSourceEnum = pgEnum("env_source", ["manual", "import", "provider", "generated"]);
export const serviceStatusEnum = pgEnum("service_status", [
  "provisioning",
  "ready",
  "failed",
  "destroyed",
]);
export const deployStatusEnum = pgEnum("deploy_status", [
  "queued",
  "building",
  "ready",
  "error",
  "canceled",
]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  githubId: bigint("github_id", { mode: "number" }).notNull().unique(),
  login: text("login").notNull(),
  name: text("name"),
  email: text("email"),
  avatarUrl: text("avatar_url"),
  /** GitHub access token, sealed by the vault. */
  githubToken: text("github_token"),
  createdAt: createdAt(),
});

/** The user's own tokens for third-party providers (Neon, Upstash, Vercel). Sealed JSON. */
export const providerCredentials = pgTable(
  "provider_credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    sealedValues: text("sealed_values").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("provider_credentials_user_provider").on(t.userId, t.provider)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    repoFullName: text("repo_full_name").notNull(),
    repoId: bigint("repo_id", { mode: "number" }).notNull(),
    defaultBranch: text("default_branch").notNull().default("main"),
    /** Vercel framework preset slug detected by the scanner. */
    framework: text("framework"),
    /** Result of the repo scan (detected services, required env keys). No secret values. */
    scan: jsonb("scan").$type<import("../lib/scanner.ts").ScanResult>(),
    vercelProjectId: text("vercel_project_id"),
    liveUrl: text("live_url"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("projects_owner_repo").on(t.ownerId, t.repoFullName)],
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** Scanner service id, e.g. "postgres". */
    serviceId: text("service_id").notNull(),
    /** Adapter that created it, e.g. "neon". */
    provider: text("provider").notNull(),
    status: serviceStatusEnum("status").notNull().default("provisioning"),
    /** The provider's own id for the resource (Neon project id, Upstash database id). */
    externalId: text("external_id"),
    error: text("error"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("services_project").on(t.projectId)],
);

export const envVariables = pgTable(
  "env_variables",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    environment: environmentEnum("environment").notNull(),
    key: text("key").notNull(),
    /** Vault payload. The plaintext is never stored. */
    sealedValue: text("sealed_value").notNull(),
    /** Display hint such as "sk_••••a1f2". Empty for public (client-exposed) variables. */
    maskedHint: text("masked_hint").notNull().default(""),
    /** False for NEXT_PUBLIC_-style keys that end up in the browser bundle anyway. */
    isSecret: boolean("is_secret").notNull().default(true),
    source: envSourceEnum("source").notNull().default("manual"),
    serviceRowId: uuid("service_row_id").references(() => services.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("env_variables_project_env_key").on(t.projectId, t.environment, t.key)],
);

export const deployments = pgTable(
  "deployments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    status: deployStatusEnum("status").notNull().default("queued"),
    vercelDeploymentId: text("vercel_deployment_id"),
    url: text("url"),
    error: text("error"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("deployments_project_created").on(t.projectId, t.createdAt)],
);

/** Append-only. Never put secret values in `metadata`. */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    target: text("target"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_logs_project_created").on(t.projectId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Service = typeof services.$inferSelect;
export type EnvVariable = typeof envVariables.$inferSelect;
export type Deployment = typeof deployments.$inferSelect;
