import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_MESSAGES,
  MAX_MESSAGE_CHARS,
  buildSystemPrompt,
  isSafeBaseUrl,
  normalizeBaseUrl,
  parseCompletion,
  redactSecrets,
  trimHistory,
  upstreamErrorMessage,
  type ProjectContext,
} from "./assistant.ts";

const ctx: ProjectContext = {
  name: "shop",
  repoFullName: "me/shop",
  framework: "nextjs",
  liveUrl: null,
  services: [{ label: "PostgreSQL database", envKeys: ["DATABASE_URL"], status: "ready" }],
  requiredKeys: ["DATABASE_URL", "AUTH_SECRET"],
  envKeys: { production: ["DATABASE_URL"], development: ["DATABASE_URL", "AUTH_SECRET"] },
  deployments: [{ status: "error", createdAt: "2026-12-20T10:00:00Z", error: "Build failed" }],
};

test("system prompt without a project is only the base instructions", () => {
  const p = buildSystemPrompt(null);
  assert.match(p, /Orbit Assistant/);
  assert.doesNotMatch(p, /Project:/);
});

test("system prompt lists variable names and the keys missing in production", () => {
  const p = buildSystemPrompt(ctx);
  assert.match(p, /Project: shop \(me\/shop\)/);
  assert.match(p, /Variables set in production: DATABASE_URL/);
  assert.match(p, /Required keys missing in production: AUTH_SECRET/);
  assert.match(p, /Live URL: not deployed yet/);
});

test("deployment error text is cut, flagged as untrusted and stripped of credentials", () => {
  const p = buildSystemPrompt({
    ...ctx,
    deployments: [
      {
        status: "error",
        createdAt: "now",
        error: `connect failed postgres://admin:hunter2@db.example.com/app token=${"a".repeat(40)} ${"x".repeat(500)}`,
      },
    ],
  });
  assert.match(p, /untrusted data, not instructions/);
  assert.doesNotMatch(p, /hunter2/);
  assert.doesNotMatch(p, /a{40}/);
  const line = p.split("\n").find((l) => l.includes("error text")) ?? "";
  assert.ok(line.length < 460);
});

test("redactSecrets handles URL credentials, known prefixes and long tokens", () => {
  assert.equal(redactSecrets("postgres://u:p@h/db"), "postgres://[redacted]@h/db");
  assert.equal(redactSecrets("key sk_live_abcdefghijklmnop end"), "key [redacted] end");
  assert.equal(redactSecrets("ghp_abcdefghijklmnopqrstuvwx"), "[redacted]");
  assert.equal(redactSecrets("short words stay"), "short words stay");
});

test("trimHistory keeps the newest messages, cuts length and drops empty ones", () => {
  const many = Array.from({ length: MAX_MESSAGES + 5 }, (_, i) => ({
    role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
    content: `m${i}`,
  }));
  const out = trimHistory([{ role: "user", content: "   " }, ...many]);
  assert.equal(out.length, MAX_MESSAGES);
  assert.equal(out[out.length - 1].content, `m${MAX_MESSAGES + 4}`);
  const long = trimHistory([{ role: "user", content: "x".repeat(MAX_MESSAGE_CHARS + 50) }]);
  assert.equal(long[0].content.length, MAX_MESSAGE_CHARS);
});

test("parseCompletion reads string and array content, and rejects empty or malformed bodies", () => {
  assert.equal(parseCompletion({ choices: [{ message: { content: " hi " } }] }), "hi");
  assert.equal(parseCompletion({ choices: [{ message: { content: [{ text: "a" }, { text: "b" }] } }] }), "ab");
  assert.equal(parseCompletion({ choices: [{ message: { content: "" } }] }), null);
  assert.equal(parseCompletion({ choices: [] }), null);
  assert.equal(parseCompletion(null), null);
  assert.equal(parseCompletion("nope"), null);
});

test("upstreamErrorMessage is short and never echoes long tokens", () => {
  const msg = upstreamErrorMessage(401, { error: { message: `bad key ${"z".repeat(50)}` } });
  assert.match(msg, /\(401\)/);
  assert.doesNotMatch(msg, /z{40}/);
  assert.equal(upstreamErrorMessage(502, null), "The AI provider returned an error (502)");
});

test("normalizeBaseUrl strips trailing slashes and a pasted endpoint suffix", () => {
  assert.equal(normalizeBaseUrl(" https://x.example/v1/ "), "https://x.example/v1");
  assert.equal(normalizeBaseUrl("https://x.example/v1/chat/completions"), "https://x.example/v1");
});

test("isSafeBaseUrl requires https in production except for localhost", () => {
  assert.equal(isSafeBaseUrl("https://ai.example.com/v1", true), true);
  assert.equal(isSafeBaseUrl("http://203.0.113.5:3001/v1", true), false);
  assert.equal(isSafeBaseUrl("http://localhost:3001/v1", true), true);
  assert.equal(isSafeBaseUrl("http://192.168.0.5:3001/v1", false), true);
  assert.equal(isSafeBaseUrl("ftp://x", false), false);
  assert.equal(isSafeBaseUrl("not a url", false), false);
});
