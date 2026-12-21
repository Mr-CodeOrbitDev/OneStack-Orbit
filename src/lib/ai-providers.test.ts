import { test } from "node:test";
import assert from "node:assert/strict";
import { activeProviders, buildCandidates, parseModelList } from "./ai-providers.ts";

const order = (env: Parameters<typeof buildCandidates>[0], prod = true) =>
  buildCandidates(env, prod).map((c) => `${c.provider}:${c.model}`);

test("no keys means no candidates", () => {
  assert.deepEqual(buildCandidates({}, true), []);
});

test("one preset key gives that provider's models, best first", () => {
  assert.deepEqual(order({ GROQ_API_KEY: "gsk_x" }), ["groq:qwen/qwen3.8-27b", "groq:openai/gpt-oss-120b"]);
});

test("presets are interleaved so a limit on one provider falls over to another", () => {
  assert.deepEqual(order({ GEMINI_API_KEY: "a", GROQ_API_KEY: "b", OPENROUTER_API_KEY: "c" }), [
    "gemini:gemini-3.8-flash",
    "groq:qwen/qwen3.8-27b",
    "openrouter:z-ai/glm-5.3:free",
    "gemini:gemini-3.6-flash",
    "groq:openai/gpt-oss-120b",
    "openrouter:nvidia/nemotron-3-ultra-550b-a55b:free",
  ]);
});

test("each candidate carries its own provider's key and url", () => {
  const c = buildCandidates({ GEMINI_API_KEY: "g-key", GROQ_API_KEY: "q-key" }, true);
  assert.equal(c[0].apiKey, "g-key");
  assert.match(c[0].baseUrl, /generativelanguage/);
  assert.equal(c[1].apiKey, "q-key");
  assert.match(c[1].baseUrl, /groq/);
});

test("model overrides replace the defaults for that provider only", () => {
  assert.deepEqual(order({ GEMINI_API_KEY: "a", GEMINI_MODELS: " m1 , m2 ,, m3 ", GROQ_API_KEY: "b" }), [
    "gemini:m1",
    "groq:qwen/qwen3.8-27b",
    "gemini:m2",
    "groq:openai/gpt-oss-120b",
    "gemini:m3",
  ]);
});

test("a custom provider goes first and defaults its model to auto", () => {
  assert.deepEqual(order({ AI_BASE_URL: "https://ai.example.com/v1/", AI_API_KEY: "k", GROQ_API_KEY: "b" }).slice(0, 2), [
    "custom:auto",
    "groq:qwen/qwen3.8-27b",
  ]);
  const c = buildCandidates({ AI_BASE_URL: "https://ai.example.com/v1/", AI_API_KEY: "k", AI_MODEL: "my-model" }, true);
  assert.equal(c[0].baseUrl, "https://ai.example.com/v1");
  assert.equal(c[0].model, "my-model");
});

test("a custom provider needs both url and key, and https in production", () => {
  assert.deepEqual(order({ AI_BASE_URL: "https://ai.example.com/v1" }), []);
  assert.deepEqual(order({ AI_API_KEY: "k" }), []);
  assert.deepEqual(order({ AI_BASE_URL: "http://203.0.113.5:3001/v1", AI_API_KEY: "k" }, true), []);
  assert.deepEqual(order({ AI_BASE_URL: "http://localhost:3001/v1", AI_API_KEY: "k" }, true), ["custom:auto"]);
  assert.deepEqual(order({ AI_BASE_URL: "http://192.168.0.5:3001/v1", AI_API_KEY: "k" }, false), ["custom:auto"]);
});

test("parseModelList trims, drops empties, caps the list and falls back", () => {
  assert.deepEqual(parseModelList(undefined, ["d"]), ["d"]);
  assert.deepEqual(parseModelList(" , ", ["d"]), ["d"]);
  assert.equal(parseModelList("a,b,c,d,e,f,g,h", ["d"]).length, 6);
});

test("activeProviders lists each provider once, in order", () => {
  assert.deepEqual(activeProviders(buildCandidates({ GROQ_API_KEY: "b", GEMINI_API_KEY: "a" }, true)), ["gemini", "groq"]);
});
