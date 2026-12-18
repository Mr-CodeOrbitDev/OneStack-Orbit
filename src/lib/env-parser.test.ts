import { test } from "node:test";
import assert from "node:assert/strict";
import { isClientExposedKey, parseDotenv, serializeDotenv } from "./env-parser.ts";
import { maskValue } from "./mask.ts";

const toObject = (text: string) => Object.fromEntries(parseDotenv(text).entries.map((e) => [e.key, e.value]));

test("parses plain, quoted, export-prefixed and commented lines", () => {
  const env = toObject(`
# a comment
PLAIN=value
export EXPORTED=yes
SPACED = padded
DOUBLE="with spaces # not a comment"
SINGLE='raw $value \\n'
INLINE=value # trailing comment
EMPTY=
URL=postgres://u:p@host/db?sslmode=require
`);
  assert.deepEqual(env, {
    PLAIN: "value",
    EXPORTED: "yes",
    SPACED: "padded",
    DOUBLE: "with spaces # not a comment",
    SINGLE: "raw $value \\n",
    INLINE: "value",
    EMPTY: "",
    URL: "postgres://u:p@host/db?sslmode=require",
  });
});

test("handles escapes and multi-line double-quoted values", () => {
  const env = toObject('ESC="a\\nb\\t\\"q\\""\nKEY="-----BEGIN-----\nabc\n-----END-----"\nAFTER=1\n');
  assert.equal(env.ESC, 'a\nb\t"q"');
  assert.equal(env.KEY, "-----BEGIN-----\nabc\n-----END-----");
  assert.equal(env.AFTER, "1");
});

test("later duplicates win, BOM and CRLF are tolerated", () => {
  const env = toObject("﻿A=1\r\nB=2\r\nA=3\r\n");
  assert.deepEqual(env, { A: "3", B: "2" });
});

test("reports bad lines without throwing", () => {
  const parsed = parseDotenv("GOOD=1\nthis is not valid\n1BAD=2\nUNTERMINATED=\"abc\n");
  assert.deepEqual(parsed.entries, [{ key: "GOOD", value: "1" }]);
  assert.equal(parsed.errors.length, 3);
  assert.equal(parsed.errors[0].line, 2);
});

test("serialize then parse round-trips tricky values", () => {
  const entries = [
    { key: "A", value: "simple" },
    { key: "B", value: "has space" },
    { key: "C", value: 'quote " and \\ backslash' },
    { key: "D", value: "multi\nline" },
    { key: "E", value: "" },
    { key: "F", value: "hash # inside" },
  ];
  assert.deepEqual(parseDotenv(serializeDotenv(entries)).entries, entries);
});

test("client-exposed prefixes are detected", () => {
  assert.equal(isClientExposedKey("NEXT_PUBLIC_API_URL"), true);
  assert.equal(isClientExposedKey("VITE_KEY"), true);
  assert.equal(isClientExposedKey("DATABASE_URL"), false);
  assert.equal(isClientExposedKey("STRIPE_SECRET_KEY"), false);
});

test("maskValue never reveals a short value and keeps long ones to prefix + last 4", () => {
  assert.equal(maskValue(""), "");
  assert.equal(maskValue("short"), "••••••••");
  assert.equal(maskValue("123456789012345"), "••••••••");
  assert.equal(maskValue("sk_live_abcdefghijklmnop1234"), "sk_••••1234");
  assert.equal(maskValue("abcdefghijklmnopqrstuvwxyz"), "••••wxyz");
  assert.ok(!maskValue("sk_live_abcdefghijklmnop1234").includes("abcdefgh"));
});
