import { test } from "node:test";
import assert from "node:assert/strict";
import { extractEnvUsage, findEnvDrift, isGeneratableSecret, scanProject } from "./scanner.ts";

test("detects Postgres, Redis, Stripe and the framework from package.json", () => {
  const result = scanProject({
    packageJson: {
      dependencies: { next: "15.0.0", "@neondatabase/serverless": "1", "@upstash/redis": "1", stripe: "17" },
      devDependencies: { typescript: "5" },
    },
    envExample: "DATABASE_URL=\nSTRIPE_SECRET_KEY=\nCUSTOM_FLAG=1\n",
  });
  assert.equal(result.framework, "nextjs");
  assert.deepEqual(
    result.services.map((s) => s.id).sort(),
    ["postgres", "redis", "stripe"],
  );
  const pg = result.services.find((s) => s.id === "postgres")!;
  assert.equal(pg.oneTap, true);
  assert.equal(pg.providerAdapter, "neon");
  assert.equal(result.services.find((s) => s.id === "stripe")!.oneTap, false);
  assert.deepEqual(result.requiredKeys, ["DATABASE_URL", "STRIPE_SECRET_KEY", "CUSTOM_FLAG"]);
});

test("Prisma schema or a postgres:// example URL is enough to detect Postgres", () => {
  const viaPrisma = scanProject({
    packageJson: { dependencies: { "@prisma/client": "6" } },
    prismaSchema: 'datasource db {\n  provider = "postgresql"\n  url = env("DATABASE_URL")\n}',
  });
  assert.equal(viaPrisma.services[0]?.id, "postgres");

  const viaUrl = scanProject({
    packageJson: {},
    envExample: "DATABASE_URL=postgresql://user:pass@localhost:5432/app",
  });
  assert.equal(viaUrl.services[0]?.id, "postgres");
});

test("a bare DATABASE_URL (could be MySQL or SQLite) does not trigger Postgres", () => {
  const result = scanProject({ packageJson: {}, envExample: "DATABASE_URL=file:./dev.db" });
  assert.equal(result.services.length, 0);
});

test("an empty project yields nothing", () => {
  const result = scanProject({ packageJson: {} });
  assert.deepEqual(result, { framework: null, services: [], requiredKeys: [] });
});

test("generatable secrets", () => {
  assert.equal(isGeneratableSecret("AUTH_SECRET"), true);
  assert.equal(isGeneratableSecret("NEXTAUTH_SECRET"), true);
  assert.equal(isGeneratableSecret("STRIPE_SECRET_KEY"), false);
  assert.equal(isGeneratableSecret("DATABASE_URL"), false);
});

test("extracts env usage from source code", () => {
  const source = `
    const a = process.env.DATABASE_URL;
    const b = process.env["STRIPE_KEY"];
    const c = import.meta.env.VITE_API;
    const d = process.env.NODE_ENV;
    // process.env.NOT_A_VAR_BUT_MATCHED_ANYWAY
  `;
  assert.deepEqual(extractEnvUsage(source), [
    "DATABASE_URL",
    "NODE_ENV",
    "NOT_A_VAR_BUT_MATCHED_ANYWAY",
    "STRIPE_KEY",
    "VITE_API",
  ]);
});

test("env drift ignores platform variables", () => {
  const drift = findEnvDrift(["DATABASE_URL", "NODE_ENV", "VERCEL_URL", "NEW_KEY"], ["DATABASE_URL", "OLD_KEY"]);
  assert.deepEqual(drift.missing, ["NEW_KEY"]);
  assert.deepEqual(drift.unused, ["OLD_KEY"]);
});
