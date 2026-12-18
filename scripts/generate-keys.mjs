// Prints fresh secrets for .env.local. Nothing is written to disk.
import { randomBytes } from "node:crypto";

const b64 = (bytes) => randomBytes(bytes).toString("base64");

console.log("# Paste these into .env.local (never commit them)\n");
console.log(`SESSION_SECRET=${b64(48)}`);
console.log(`ONESTACK_KEYRING=v1:${b64(32)}`);
console.log("\n# To rotate the vault key later, generate a new 32-byte key and PREPEND it:");
console.log("#   ONESTACK_KEYRING=v2:<new key>,v1:<old key>");
console.log("# New writes use v2; old values keep working until they are re-wrapped.");
console.log("# Do not remove v1 from the keyring until every secret has been re-wrapped.");
