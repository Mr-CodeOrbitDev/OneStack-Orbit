/**
 * Secret vault: envelope encryption with AES-256-GCM.
 *
 *  - Every secret gets its own random 32-byte data key (DEK).
 *  - The value is encrypted with the DEK; the DEK is encrypted ("wrapped") with a master key.
 *  - Master keys live ONLY in the ONESTACK_KEYRING environment variable (or a KMS in production).
 *  - Both layers bind a context string (project / environment / key) as GCM additional
 *    authenticated data, so a ciphertext copied to another row will refuse to decrypt.
 *  - Rotating the master key only needs the small DEK re-wrapped, never the secret re-encrypted.
 *
 * Stored format (all parts base64url, dot separated):
 *   os1.<keyId>.<wrappedDek>.<body>
 *   wrappedDek / body = iv(12) | authTag(16) | ciphertext
 *
 * This module depends only on node:crypto so it can be unit tested without Next.js.
 * Import it from server code only.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "os1";
const ALGO = "aes-256-gcm";
const KEY_LEN = 32;
const IV_LEN = 12;
const TAG_LEN = 16;

export interface Keyring {
  /** Key used for all new encryptions (the first entry of the keyring). */
  activeId: string;
  keys: Map<string, Buffer>;
}

/** Parse "v2:<b64>,v1:<b64>" (newest first). */
export function parseKeyring(raw: string | undefined): Keyring {
  if (!raw || !raw.trim()) throw new Error("ONESTACK_KEYRING is not set");
  const keys = new Map<string, Buffer>();
  let activeId = "";
  for (const part of raw.split(",")) {
    const entry = part.trim();
    if (!entry) continue;
    const sep = entry.indexOf(":");
    if (sep < 1) throw new Error("Invalid keyring entry: expected <id>:<base64 key>");
    const id = entry.slice(0, sep);
    if (!/^[A-Za-z0-9_-]+$/.test(id)) {
      throw new Error(`Invalid key id "${id}": use letters, digits, "_" or "-"`);
    }
    const key = Buffer.from(entry.slice(sep + 1), "base64");
    if (key.length !== KEY_LEN) {
      throw new Error(`Key "${id}" must decode to exactly ${KEY_LEN} bytes`);
    }
    if (keys.has(id)) throw new Error(`Duplicate key id "${id}"`);
    keys.set(id, key);
    if (!activeId) activeId = id;
  }
  if (!activeId) throw new Error("ONESTACK_KEYRING contains no keys");
  return { activeId, keys };
}

let cached: { raw: string; ring: Keyring } | undefined;

/** Keyring from process.env, cached per raw value. */
export function getKeyring(): Keyring {
  const raw = process.env.ONESTACK_KEYRING ?? "";
  if (!cached || cached.raw !== raw) cached = { raw, ring: parseKeyring(raw) };
  return cached.ring;
}

const b64u = (buf: Buffer): string => buf.toString("base64url");
const fromB64u = (s: string): Buffer => Buffer.from(s, "base64url");
const aadFor = (purpose: "dek" | "val", context: string): Buffer =>
  Buffer.from(`onestack:${VERSION}:${purpose}:${context}`, "utf8");

function gcmEncrypt(key: Buffer, plaintext: Buffer, aad: Buffer): Buffer {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

function gcmDecrypt(key: Buffer, blob: Buffer, aad: Buffer): Buffer {
  if (blob.length < IV_LEN + TAG_LEN) throw new Error("Malformed ciphertext");
  const iv = blob.subarray(0, IV_LEN);
  const tag = blob.subarray(IV_LEN, IV_LEN + TAG_LEN);
  const ciphertext = blob.subarray(IV_LEN + TAG_LEN);
  const decipher = createDecipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

interface ParsedPayload {
  keyId: string;
  wrappedDek: Buffer;
  body: Buffer;
}

function parsePayload(payload: string): ParsedPayload {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error("Unsupported vault payload");
  return { keyId: parts[1], wrappedDek: fromB64u(parts[2]), body: fromB64u(parts[3]) };
}

function masterFor(ring: Keyring, keyId: string): Buffer {
  const key = ring.keys.get(keyId);
  if (!key) throw new Error(`Master key "${keyId}" is not in the keyring`);
  return key;
}

/** Encrypt a secret. `context` must be re-supplied, unchanged, to decrypt. */
export function seal(plaintext: string, context: string, ring: Keyring = getKeyring()): string {
  const dek = randomBytes(KEY_LEN);
  try {
    const wrapped = gcmEncrypt(masterFor(ring, ring.activeId), dek, aadFor("dek", context));
    const body = gcmEncrypt(dek, Buffer.from(plaintext, "utf8"), aadFor("val", context));
    return [VERSION, ring.activeId, b64u(wrapped), b64u(body)].join(".");
  } finally {
    dek.fill(0);
  }
}

/** Decrypt a secret. Throws if the payload, key or context does not match. */
export function open(payload: string, context: string, ring: Keyring = getKeyring()): string {
  const { keyId, wrappedDek, body } = parsePayload(payload);
  const dek = gcmDecrypt(masterFor(ring, keyId), wrappedDek, aadFor("dek", context));
  try {
    return gcmDecrypt(dek, body, aadFor("val", context)).toString("utf8");
  } finally {
    dek.fill(0);
  }
}

/** True if the payload was wrapped with a key other than the current active one. */
export function needsRewrap(payload: string, ring: Keyring = getKeyring()): boolean {
  return parsePayload(payload).keyId !== ring.activeId;
}

/** Re-wrap the data key under the active master key. The secret itself is not touched. */
export function rewrap(payload: string, context: string, ring: Keyring = getKeyring()): string {
  const parsed = parsePayload(payload);
  if (parsed.keyId === ring.activeId) return payload;
  const dek = gcmDecrypt(masterFor(ring, parsed.keyId), parsed.wrappedDek, aadFor("dek", context));
  try {
    const wrapped = gcmEncrypt(masterFor(ring, ring.activeId), dek, aadFor("dek", context));
    return [VERSION, ring.activeId, b64u(wrapped), b64u(parsed.body)].join(".");
  } finally {
    dek.fill(0);
  }
}

/**
 * Context builders. Changing any part of a context makes the ciphertext undecryptable,
 * so renaming an env var means decrypt with the old context and seal with the new one.
 */
export const contexts = {
  env: (projectId: string, environment: string, key: string) =>
    `env:${projectId}:${environment}:${key}`,
  credentials: (userId: string, provider: string) => `cred:${userId}:${provider}`,
  githubToken: (userId: string) => `gh:${userId}`,
};
