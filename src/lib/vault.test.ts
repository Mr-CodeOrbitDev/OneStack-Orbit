import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { contexts, needsRewrap, open, parseKeyring, rewrap, seal } from "./vault.ts";

const newKey = () => randomBytes(32).toString("base64");
const ctx = contexts.env("project-1", "production", "STRIPE_SECRET_KEY");

test("seal/open round trip, including unicode and multiline values", () => {
  const ring = parseKeyring(`v1:${newKey()}`);
  for (const value of ["sk_live_abc123", "", "pässwörd ✓ 日本語", "-----BEGIN KEY-----\nline2\n-----END KEY-----"]) {
    assert.equal(open(seal(value, ctx, ring), ctx, ring), value);
  }
});

test("sealing twice gives different ciphertext (random IV and data key)", () => {
  const ring = parseKeyring(`v1:${newKey()}`);
  assert.notEqual(seal("same", ctx, ring), seal("same", ctx, ring));
});

test("plaintext never appears in the payload", () => {
  const ring = parseKeyring(`v1:${newKey()}`);
  const payload = seal("super-secret-value", ctx, ring);
  assert.ok(!payload.includes("super-secret-value"));
  assert.ok(!Buffer.from(payload.split(".")[3], "base64url").toString("utf8").includes("super-secret-value"));
});

test("a different context fails to decrypt (ciphertext cannot be moved between rows)", () => {
  const ring = parseKeyring(`v1:${newKey()}`);
  const payload = seal("value", ctx, ring);
  assert.throws(() => open(payload, contexts.env("project-2", "production", "STRIPE_SECRET_KEY"), ring));
  assert.throws(() => open(payload, contexts.env("project-1", "preview", "STRIPE_SECRET_KEY"), ring));
  assert.throws(() => open(payload, contexts.env("project-1", "production", "OTHER_KEY"), ring));
});

test("tampering with the body is detected", () => {
  const ring = parseKeyring(`v1:${newKey()}`);
  const parts = seal("value", ctx, ring).split(".");
  const body = Buffer.from(parts[3], "base64url");
  body[body.length - 1] ^= 0xff;
  parts[3] = body.toString("base64url");
  assert.throws(() => open(parts.join("."), ctx, ring));
});

test("tampering with the wrapped data key is detected", () => {
  const ring = parseKeyring(`v1:${newKey()}`);
  const parts = seal("value", ctx, ring).split(".");
  const wrapped = Buffer.from(parts[2], "base64url");
  wrapped[20] ^= 0x01;
  parts[2] = wrapped.toString("base64url");
  assert.throws(() => open(parts.join("."), ctx, ring));
});

test("a payload from another keyring cannot be opened", () => {
  const a = parseKeyring(`v1:${newKey()}`);
  const b = parseKeyring(`v1:${newKey()}`);
  assert.throws(() => open(seal("value", ctx, a), ctx, b));
});

test("master key rotation: old values keep working, then re-wrap moves them to the new key", () => {
  const oldKey = newKey();
  const v1 = parseKeyring(`v1:${oldKey}`);
  const payload = seal("rotate-me", ctx, v1);
  assert.equal(payload.split(".")[1], "v1");

  const v2 = parseKeyring(`v2:${newKey()},v1:${oldKey}`);
  assert.equal(open(payload, ctx, v2), "rotate-me");
  assert.equal(needsRewrap(payload, v2), true);

  const rewrapped = rewrap(payload, ctx, v2);
  assert.equal(rewrapped.split(".")[1], "v2");
  assert.equal(needsRewrap(rewrapped, v2), false);
  assert.equal(open(rewrapped, ctx, v2), "rotate-me");
  // the encrypted body is unchanged: only the data key was re-wrapped
  assert.equal(rewrapped.split(".")[3], payload.split(".")[3]);

  // once v1 is retired, the re-wrapped value still opens; the original no longer does
  const v2Only = parseKeyring(`v2:${v2.keys.get("v2")!.toString("base64")}`);
  assert.equal(open(rewrapped, ctx, v2Only), "rotate-me");
  assert.throws(() => open(payload, ctx, v2Only));
});

test("rewrap is a no-op when already on the active key", () => {
  const ring = parseKeyring(`v1:${newKey()}`);
  const payload = seal("x", ctx, ring);
  assert.equal(rewrap(payload, ctx, ring), payload);
});

test("keyring validation", () => {
  assert.throws(() => parseKeyring(undefined), /not set/);
  assert.throws(() => parseKeyring(""), /not set/);
  assert.throws(() => parseKeyring("nocolon"), /Invalid keyring entry/);
  assert.throws(() => parseKeyring("v1:" + randomBytes(16).toString("base64")), /32 bytes/);
  assert.throws(() => parseKeyring(`bad.id:${newKey()}`), /Invalid key id/);
  const k = newKey();
  assert.throws(() => parseKeyring(`v1:${k},v1:${k}`), /Duplicate/);
  assert.equal(parseKeyring(`v2:${newKey()},v1:${newKey()}`).activeId, "v2");
});

test("default keyring is read from ONESTACK_KEYRING", () => {
  process.env.ONESTACK_KEYRING = `env1:${newKey()}`;
  const payload = seal("from-env", ctx);
  assert.equal(payload.split(".")[1], "env1");
  assert.equal(open(payload, ctx), "from-env");
});
